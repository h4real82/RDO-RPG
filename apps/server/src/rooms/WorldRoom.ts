import { RoomSessionLifecycle } from './RoomSessionLifecycle';
import { serverTelemetry, TARGET_TICK_HZ } from '../admin/ServerTelemetry';
import { Room, Client, ServerError } from 'colyseus';
import { closeValentineAppearanceRoom, openValentineAppearanceRoom } from './ValentineAppearanceRuntime';
import {
  WorldState,
  ItemStack,
  Direction,
  RoomMessage,
  MoveIntentMessage,
  ChatMessagePayload,
  ModerationReportPayload,
  SessionRole,
  validateChatMessage,
  checkChatRateLimit,
  canPerformModerationAction,
  SESSION_DUPLICATE_CLOSE_CODE,
  TICK_INTERVAL_MS,
  DEFAULT_SPAWN_X,
  DEFAULT_SPAWN_Y,
  DEFAULT_MAP_ID,
  PLAYER_WALK_SPEED,
  PLAYER_SPRINT_SPEED,
  PLAYER_COLLISION_RADIUS,
  PLAYER_FEET_OFFSET_Y,
  WORLD_MAP_WIDTH,
  WORLD_MAP_HEIGHT,
  VALENTINE_OBSTACLES,
  TimeOfDay,
  WeatherState,
  findPlayerModel
} from '@rdo-rpg/shared';
import { getMapById, getItemById } from '@rdo-rpg/content';

interface JoinOptions {
  discordId?: string;
  username?: string;
  avatar?: string;
  role?: string;
  characterId?: string;
}

interface StoredChatMessage {
  id: string;
  senderSessionId: string;
  sender: string;
  senderRole: string;
  message: string;
  timestamp: number;
}

export class WorldRoom extends Room<WorldState> {
  maxClients = 64;
  private readonly sessions = new RoomSessionLifecycle();
  private appearances?: ReturnType<typeof openValentineAppearanceRoom>;
  protected reconnectionTimeoutSeconds?: number;
  private currentMapId = DEFAULT_MAP_ID;
  private elapsedTickMs = 0;

  // Chat, Rate-Limiting & Moderation Store
  private chatRateLimits = new Map<string, number[]>();
  private mutedPlayers = new Map<string, number>(); // sessionId -> muteExpiryTimestamp
  private chatMessages = new Map<string, StoredChatMessage>(); // messageId -> message
  public moderationReports: ModerationReportPayload[] = [];
  public static persistModerationReport?: (entry: {
    roomId: string;
    reporterSessionId: string;
    reporterUsername: string;
    targetSessionId: string;
    targetUsername: string;
    reason: string;
    messageId?: string;
    details?: string;
  }) => Promise<void>;

  onCreate(options: any) {
    this.autoDispose = false;
    this.setState(new WorldState());
    this.state.mapId = this.currentMapId;
    this.appearances = openValentineAppearanceRoom(this.roomId);

    console.log(`[WorldRoom] Initialized 20Hz continuous simulation loop (${TICK_INTERVAL_MS}ms).`);
    serverTelemetry.registerRoom(
      this.roomId,
      this.roomName || 'world_room',
      () => this.clients.length,
      options?.skipSimulationInterval ? null : TARGET_TICK_HZ,
    );

    // 20Hz Server Simulation Loop
    if (!options?.skipSimulationInterval) {
      this.setSimulationInterval((deltaTime) => this.update(deltaTime), TICK_INTERVAL_MS);
    }

    // Register Message Handlers
    this.registerMessageHandlers();
  }

  onJoin(client: Client, options: JoinOptions) {
    console.log(`[WorldRoom] Client joined: ${client.sessionId}, user: ${options?.username || 'Outlaw'}`);

    if (options?.discordId && !options.discordId.startsWith('anon_')) {
      for (const existing of this.sessions.duplicates(this.state.players.values(), options.discordId, client.sessionId)) {
        const oldClient = this.clients.find(peer => peer.sessionId === existing.sessionId);
        this.sessions.terminate(existing.sessionId, oldClient, SESSION_DUPLICATE_CLOSE_CODE,
          () => this.removePlayer(existing.sessionId, false));
      }
    }

    const player = this.sessions.createPlayer(client.sessionId, {
      id: options?.discordId, username: options?.username, avatar: options?.avatar,
    }, 'Gunslinger_');
    if (this.appearances) {
      const base = findPlayerModel('characters', options?.characterId) ?? findPlayerModel('characters', 'cowboy-01')!;
      const appearance = this.appearances.registry.reserve('player:' + client.sessionId, base.url, 'player');
      if (!appearance) {
        console.warn('[Valentine] Player appearance pool exhausted', { roomId: this.roomId });
        throw new ServerError(409, 'APPEARANCE_POOL_EXHAUSTED');
      }
      player.characterVariantUrl = appearance.url;
    }

    // Assign Session Role (Exactly 1 Host per room; first player or designated host)
    if (!this.state.hostSessionId || !this.state.players.has(this.state.hostSessionId)) {
      player.role = SessionRole.HOST;
      this.state.hostSessionId = client.sessionId;
    } else {
      player.role = options?.role === SessionRole.MODERATOR ? SessionRole.MODERATOR : SessionRole.MEMBER;
    }

    // Continuous world pixel coordinates
    player.position.x = DEFAULT_SPAWN_X;
    player.position.y = DEFAULT_SPAWN_Y;
    player.position.targetX = DEFAULT_SPAWN_X;
    player.position.targetY = DEFAULT_SPAWN_Y;
    player.position.vx = 0;
    player.position.vy = 0;
    player.position.heading = Math.PI / 2; // facing down
    player.position.mapId = this.currentMapId;
    player.position.direction = Direction.DOWN;
    player.position.isMoving = false;
    player.position.isSprinting = false;

    // Starter items
    const starterPotion = new ItemStack();
    starterPotion.id = 'item_starter_1';
    starterPotion.itemId = 'potion_red';
    starterPotion.quantity = 3;
    starterPotion.slotIndex = 0;
    player.inventory.push(starterPotion);

    this.state.players.set(client.sessionId, player);

    this.broadcast(RoomMessage.CHAT, {
      id: `sys_${Date.now()}_join`,
      sender: 'Sheriff',
      senderRole: SessionRole.HOST,
      senderSessionId: 'system',
      message: `${player.username} has arrived in Valentine.`,
      timestamp: Date.now()
    });
  }

  async onLeave(client: Client, consented?: boolean) {
    const eligible = !consented && this.state.players.has(client.sessionId);
    if (eligible && await this.sessions.reconnect(this, client, this.reconnectionTimeoutSeconds)) return;
    this.removePlayer(client.sessionId);
  }

  private removePlayer(sessionId: string, transferHost = true): void {
    const player = this.state.players.get(sessionId);
    if (!player) return;
    const username = player.username;
    this.state.players.delete(sessionId);
    this.appearances?.release(sessionId);
    this.chatRateLimits.delete(sessionId);
    this.mutedPlayers.delete(sessionId);

    // Host transfer if leaving player was host
    if (transferHost && this.state.hostSessionId === sessionId) {
      let candidateSessionId: string | null = null;

      // 1. First priority: any active Moderator
      for (const [sid, p] of this.state.players.entries()) {
        if (p.role === SessionRole.MODERATOR) {
          candidateSessionId = sid;
          break;
        }
      }

      // 2. Second priority: first active Member
      if (!candidateSessionId) {
        for (const [sid] of this.state.players.entries()) {
          candidateSessionId = sid;
          break;
        }
      }

      if (candidateSessionId) {
        const newHost = this.state.players.get(candidateSessionId)!;
        newHost.role = SessionRole.HOST;
        this.state.hostSessionId = candidateSessionId;
        console.log(`[WorldRoom] Host role transferred to ${newHost.username} (${candidateSessionId})`);
        this.broadcast(RoomMessage.SESSION_ROLE_CHANGED, {
          sessionId: candidateSessionId,
          role: SessionRole.HOST,
          previousHost: username,
          newHost: newHost.username
        });
      } else {
        this.state.hostSessionId = '';
      }
    }

    this.broadcast(RoomMessage.CHAT, {
      id: `sys_${Date.now()}_leave`,
      sender: 'Sheriff',
      senderRole: SessionRole.HOST,
      senderSessionId: 'system',
      message: `${username} left town.`,
      timestamp: Date.now()
    });
  }

  onDispose() {
    serverTelemetry.unregisterRoom(this.roomId);
    closeValentineAppearanceRoom(this.roomId);
    console.log('[WorldRoom] Room disposed.');
  }

  private update(deltaTime: number) {
    serverTelemetry.recordRoomTick(this.roomId, deltaTime);
    this.elapsedTickMs += deltaTime;
    // Delayed callbacks can cross several fixed simulation intervals.
    const elapsedTicks = Math.floor(this.elapsedTickMs / TICK_INTERVAL_MS);
    if (elapsedTicks === 0) return;
    this.elapsedTickMs -= elapsedTicks * TICK_INTERVAL_MS;
    this.state.tick += elapsedTicks;
    this.state.serverTime = Date.now();
  }

  private registerMessageHandlers() {
    // Continuous Movement Intent
    this.onMessage(RoomMessage.MOVE, (client, message: MoveIntentMessage) => {
      try {
        const player = this.state.players.get(client.sessionId);
        if (!player) return;

        const { x, y, vx, vy, heading, targetX, targetY, isMoving, isSprinting } = message;

        // Validate position against collision boundaries
        if (this.isPositionWalkable(x, y, player.position.mapId)) {
          // Anti-teleport speed sanity check
          const dist = Math.hypot(x - player.position.x, y - player.position.y);
          const maxSpeed = (isSprinting ? PLAYER_SPRINT_SPEED : PLAYER_WALK_SPEED) * 1.8;
          const maxDistPerTick = (maxSpeed * (TICK_INTERVAL_MS / 1000)) + 16; // tolerance buffer for latency spikes

          if (dist <= maxDistPerTick || player.position.isMoving === false) {
            player.position.x = x;
            player.position.y = y;
            player.position.vx = vx;
            player.position.vy = vy;
            if (heading !== undefined) player.position.heading = heading;
            if (targetX !== undefined) player.position.targetX = targetX;
            if (targetY !== undefined) player.position.targetY = targetY;
            player.position.isMoving = isMoving;
            player.position.isSprinting = !!isSprinting;
            player.lastActionTimestamp = Date.now();
          }
        } else {
          // Position was invalid / inside an obstacle; keep last valid position
          client.send(RoomMessage.MOVE, {
            success: false,
            x: player.position.x,
            y: player.position.y
          });
        }
      } catch (err) {
        console.error('[WorldRoom] Error handling MOVE message:', err);
      }
    });

    // Authoritative Chat with Rate-Limiting, Sanitization and Mute Checks
    this.onMessage(RoomMessage.CHAT, (client, message: ChatMessagePayload) => {
      try {
        const player = this.state.players.get(client.sessionId);
        if (!player) return;

        // 1. Mute check
        const muteExpiry = this.mutedPlayers.get(client.sessionId);
        if (player.isMuted || (muteExpiry && muteExpiry > Date.now())) {
          client.send(RoomMessage.CHAT_ERROR, {
            code: 'MUTED',
            message: 'You are currently muted in this session.'
          });
          return;
        }
        if (muteExpiry && muteExpiry <= Date.now()) {
          this.mutedPlayers.delete(client.sessionId);
          player.isMuted = false;
        }

        // 2. Sliding-window rate limit
        const timestamps = this.chatRateLimits.get(client.sessionId) || [];
        const rateCheck = checkChatRateLimit(timestamps);
        this.chatRateLimits.set(client.sessionId, rateCheck.activeTimestamps);

        if (!rateCheck.allowed) {
          serverTelemetry.recordChatRateLimit();
          client.send(RoomMessage.CHAT_ERROR, {
            code: 'RATE_LIMITED',
            message: 'Chat rate limit reached. Please wait before sending another message.',
            retryAfterMs: rateCheck.retryAfterMs
          });
          return;
        }

        // 3. Validation & HTML Sanitization
        const validation = validateChatMessage(message?.message);
        if (!validation.valid) {
          client.send(RoomMessage.CHAT_ERROR, {
            code: validation.error || 'INVALID_MESSAGE',
            message: 'Message was empty or invalid.'
          });
          return;
        }

        const messageId = `msg_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
        const chatEntry: StoredChatMessage = {
          id: messageId,
          senderSessionId: client.sessionId,
          sender: player.username,
          senderRole: player.role,
          message: validation.sanitized,
          timestamp: Date.now()
        };

        this.chatMessages.set(messageId, chatEntry);
        // Bounded ring-buffer for message history
        if (this.chatMessages.size > 200) {
          const oldest = this.chatMessages.keys().next().value;
          if (oldest) this.chatMessages.delete(oldest);
        }

        this.broadcast(RoomMessage.CHAT, chatEntry);
      } catch (err) {
        console.error('[WorldRoom] Error handling CHAT message:', err);
      }
    });

    // Delete / Remove Chat Message
    this.onMessage(RoomMessage.DELETE_CHAT_MESSAGE, (client, data: { messageId: string }) => {
      try {
        const player = this.state.players.get(client.sessionId);
        if (!player || !data?.messageId) return;

        const chatEntry = this.chatMessages.get(data.messageId);
        if (!chatEntry) return;

        const targetPlayer = this.state.players.get(chatEntry.senderSessionId);
        const targetRole = targetPlayer?.role || SessionRole.MEMBER;
        const isOwnContent = chatEntry.senderSessionId === client.sessionId;

        if (!canPerformModerationAction(player.role, targetRole, 'delete_message', isOwnContent)) {
          client.send(RoomMessage.CHAT_ERROR, {
            code: 'UNAUTHORIZED',
            message: 'You lack permissions to delete this message.'
          });
          return;
        }

        this.chatMessages.delete(data.messageId);
        this.broadcast(RoomMessage.CHAT_DELETED, {
          messageId: data.messageId,
          deletedBy: player.username
        });
      } catch (err) {
        console.error('[WorldRoom] Error handling DELETE_CHAT_MESSAGE:', err);
      }
    });

    // Mute Player
    this.onMessage(RoomMessage.MUTE_PLAYER, (client, data: { targetSessionId: string; durationSeconds?: number }) => {
      try {
        const actor = this.state.players.get(client.sessionId);
        if (!actor || !data?.targetSessionId) return;

        const target = this.state.players.get(data.targetSessionId);
        if (!target) return;

        if (!canPerformModerationAction(actor.role, target.role, 'mute')) {
          client.send(RoomMessage.CHAT_ERROR, {
            code: 'UNAUTHORIZED',
            message: 'You lack permissions to mute this player.'
          });
          return;
        }

        const durationSeconds = data.durationSeconds && data.durationSeconds > 0 ? data.durationSeconds : 3600;
        const expiry = Date.now() + durationSeconds * 1000;
        this.mutedPlayers.set(data.targetSessionId, expiry);
        target.isMuted = true;

        const targetClient = this.clients.find((c) => c.sessionId === data.targetSessionId);
        if (targetClient) {
          targetClient.send(RoomMessage.MODERATION_ACTION, {
            action: 'mute',
            durationSeconds,
            reason: 'Muted by session moderator'
          });
        }

        this.broadcast(RoomMessage.CHAT, {
          id: `mod_${Date.now()}_mute`,
          sender: 'Moderator',
          senderRole: actor.role,
          senderSessionId: client.sessionId,
          message: `${target.username} has been muted.`,
          timestamp: Date.now()
        });
      } catch (err) {
        console.error('[WorldRoom] Error handling MUTE_PLAYER:', err);
      }
    });

    // Unmute Player
    this.onMessage(RoomMessage.UNMUTE_PLAYER, (client, data: { targetSessionId: string }) => {
      try {
        const actor = this.state.players.get(client.sessionId);
        if (!actor || !data?.targetSessionId) return;

        const target = this.state.players.get(data.targetSessionId);
        if (!target) return;

        if (!canPerformModerationAction(actor.role, target.role, 'unmute')) {
          client.send(RoomMessage.CHAT_ERROR, {
            code: 'UNAUTHORIZED',
            message: 'You lack permissions to unmute this player.'
          });
          return;
        }

        this.mutedPlayers.delete(data.targetSessionId);
        target.isMuted = false;

        const targetClient = this.clients.find((c) => c.sessionId === data.targetSessionId);
        if (targetClient) {
          targetClient.send(RoomMessage.MODERATION_ACTION, {
            action: 'unmute',
            reason: 'Unmuted by session moderator'
          });
        }
      } catch (err) {
        console.error('[WorldRoom] Error handling UNMUTE_PLAYER:', err);
      }
    });

    // Kick Player
    this.onMessage(RoomMessage.KICK_PLAYER, (client, data: { targetSessionId: string; reason?: string }) => {
      try {
        const actor = this.state.players.get(client.sessionId);
        if (!actor || !data?.targetSessionId) return;

        const target = this.state.players.get(data.targetSessionId);
        if (!target) return;

        if (!canPerformModerationAction(actor.role, target.role, 'kick')) {
          client.send(RoomMessage.CHAT_ERROR, {
            code: 'UNAUTHORIZED',
            message: 'You lack permissions to kick this player.'
          });
          return;
        }

        const targetClient = this.clients.find((c) => c.sessionId === data.targetSessionId);
        if (targetClient) {
          targetClient.send(RoomMessage.MODERATION_ACTION, {
            action: 'kick',
            reason: data.reason || 'Kicked by session moderator'
          });
        }
        this.sessions.terminate(target.sessionId, targetClient, 4001, () => this.removePlayer(target.sessionId));
      } catch (err) {
        console.error('[WorldRoom] Error handling KICK_PLAYER:', err);
      }
    });

    // Promote Member to Moderator (Host only)
    this.onMessage(RoomMessage.PROMOTE_MODERATOR, (client, data: { targetSessionId: string }) => {
      try {
        const actor = this.state.players.get(client.sessionId);
        if (!actor || actor.role !== SessionRole.HOST || !data?.targetSessionId) return;

        const target = this.state.players.get(data.targetSessionId);
        if (!target || target.role !== SessionRole.MEMBER) return;

        target.role = SessionRole.MODERATOR;
        this.broadcast(RoomMessage.SESSION_ROLE_CHANGED, {
          sessionId: target.sessionId,
          role: SessionRole.MODERATOR,
          promotedBy: actor.username
        });
      } catch (err) {
        console.error('[WorldRoom] Error handling PROMOTE_MODERATOR:', err);
      }
    });

    // Demote Moderator to Member (Host only)
    this.onMessage(RoomMessage.DEMOTE_MODERATOR, (client, data: { targetSessionId: string }) => {
      try {
        const actor = this.state.players.get(client.sessionId);
        if (!actor || actor.role !== SessionRole.HOST || !data?.targetSessionId) return;

        const target = this.state.players.get(data.targetSessionId);
        if (!target || target.role !== SessionRole.MODERATOR) return;

        target.role = SessionRole.MEMBER;
        this.broadcast(RoomMessage.SESSION_ROLE_CHANGED, {
          sessionId: target.sessionId,
          role: SessionRole.MEMBER,
          demotedBy: actor.username
        });
      } catch (err) {
        console.error('[WorldRoom] Error handling DEMOTE_MODERATOR:', err);
      }
    });

    // Transfer Host Role (Host only)
    this.onMessage(RoomMessage.TRANSFER_HOST, (client, data: { targetSessionId: string }) => {
      try {
        const actor = this.state.players.get(client.sessionId);
        if (!actor || actor.role !== SessionRole.HOST || !data?.targetSessionId) return;

        const target = this.state.players.get(data.targetSessionId);
        if (!target || target.sessionId === client.sessionId) return;

        actor.role = SessionRole.MODERATOR;
        target.role = SessionRole.HOST;
        this.state.hostSessionId = target.sessionId;

        this.broadcast(RoomMessage.SESSION_ROLE_CHANGED, {
          sessionId: target.sessionId,
          role: SessionRole.HOST,
          previousHost: actor.username,
          newHost: target.username
        });
      } catch (err) {
        console.error('[WorldRoom] Error handling TRANSFER_HOST:', err);
      }
    });

    // Report Player / Content
    this.onMessage(RoomMessage.REPORT_PLAYER, (client, report: ModerationReportPayload) => {
      try {
        const reporter = this.state.players.get(client.sessionId);
        if (!reporter || !report?.targetSessionId || !report?.reason) return;

        const record: ModerationReportPayload = {
          targetSessionId: report.targetSessionId,
          targetUsername: report.targetUsername || this.state.players.get(report.targetSessionId)?.username || 'Unknown',
          reason: report.reason.slice(0, 200),
          messageId: report.messageId,
          details: report.details ? report.details.slice(0, 500) : undefined
        };

        this.moderationReports.push(record);
        const reportId = `rep_${Date.now()}`;
        serverTelemetry.recordModerationReport({
          id: reportId,
          roomId: this.roomId || 'world_room',
          reporterSessionId: client.sessionId,
          reporterUsername: reporter.username || 'Unknown',
          targetSessionId: record.targetSessionId,
          targetUsername: record.targetUsername || 'Unknown',
          reason: record.reason,
          details: record.details,
        });
        void WorldRoom.persistModerationReport?.({
          roomId: this.roomId || 'world_room',
          reporterSessionId: client.sessionId,
          reporterUsername: reporter.username || 'Unknown',
          targetSessionId: record.targetSessionId,
          targetUsername: record.targetUsername || 'Unknown',
          reason: record.reason,
          messageId: record.messageId,
          details: record.details,
        }).catch(() => console.warn('[WorldRoom] Failed to persist moderation report.'));
        console.log(`[WorldRoom] Moderation report received from ${reporter.username}: target ${record.targetUsername} (${record.reason})`);

        client.send(RoomMessage.REPORT_PLAYER, {
          success: true,
          reportId
        });
      } catch (err) {
        console.error('[WorldRoom] Error handling REPORT_PLAYER:', err);
      }
    });

    // POI & Travel Interaction
    this.onMessage(RoomMessage.INTERACT, (client, message: { type?: string; poiId?: string; x?: number; y?: number }) => {
      try {
        const player = this.state.players.get(client.sessionId);
        if (!player) return;

        if (message.type === 'travel' && typeof message.x === 'number' && typeof message.y === 'number') {
          if (this.isPositionWalkable(message.x, message.y, player.position.mapId)) {
            player.position.x = message.x;
            player.position.y = message.y;
            player.position.vx = 0;
            player.position.vy = 0;
            player.position.isMoving = false;
            player.position.isSprinting = false;
            player.lastActionTimestamp = Date.now();
          }
        }
      } catch (err) {
        console.error('[WorldRoom] Error handling INTERACT:', err);
      }
    });

    // Item Usage
    this.onMessage(RoomMessage.USE_ITEM, (client, { slotIndex }: { slotIndex: number }) => {
      try {
        const player = this.state.players.get(client.sessionId);
        if (!player) return;

        const itemStack = player.inventory.find((item) => item.slotIndex === slotIndex);
        if (!itemStack || itemStack.quantity <= 0) return;

        const itemDef = getItemById(itemStack.itemId);
        if (itemDef?.effects?.healHp) {
          player.stats.hp = Math.min(player.stats.maxHp, player.stats.hp + itemDef.effects.healHp);
        }
        if (itemDef?.effects?.healMp) {
          player.stats.mp = Math.min(player.stats.maxMp, player.stats.mp + itemDef.effects.healMp);
        }

        itemStack.quantity -= 1;
        if (itemStack.quantity <= 0) {
          const idx = player.inventory.indexOf(itemStack);
          if (idx !== -1) player.inventory.splice(idx, 1);
        }
      } catch (err) {
        console.error('[WorldRoom] Error handling USE_ITEM:', err);
      }
    });

    // Time of Day Synchronization
    this.onMessage(RoomMessage.SET_TIME_OF_DAY, (client, data: { timeOfDay: string }) => {
      try {
        if (Object.values(TimeOfDay).includes(data?.timeOfDay as TimeOfDay)) {
          this.state.timeOfDay = data.timeOfDay;
          console.log(`[WorldRoom] Time of day updated to: ${data.timeOfDay} by ${client.sessionId}`);
        }
      } catch (err) {
        console.error('[WorldRoom] Error handling SET_TIME_OF_DAY:', err);
      }
    });

    // Weather Synchronization
    this.onMessage(RoomMessage.SET_WEATHER, (client, data: { weather: string }) => {
      try {
        if (Object.values(WeatherState).includes(data?.weather as WeatherState)) {
          this.state.weather = data.weather;
          console.log(`[WorldRoom] Weather updated to: ${data.weather} by ${client.sessionId}`);
        }
      } catch (err) {
        console.error('[WorldRoom] Error handling SET_WEATHER:', err);
      }
    });
  }

  /**
   * Validates if a continuous pixel coordinate (with collision radius) is walkable against 3D obstacle bounding boxes
   */
  public isPositionWalkable(px: number, py: number, _mapId?: string): boolean {
    const radius = PLAYER_COLLISION_RADIUS;

    // Check map boundaries
    if (
      px - radius < 0 ||
      px + radius >= WORLD_MAP_WIDTH ||
      py - radius < 0 ||
      py + radius >= WORLD_MAP_HEIGHT
    ) {
      return false;
    }

    // Check intersecting 3D obstacle bounding boxes (AABBs)
    for (const obs of VALENTINE_OBSTACLES) {
      const closestX = Math.max(obs.x, Math.min(px, obs.x + obs.w));
      const closestY = Math.max(obs.y, Math.min(py, obs.y + obs.h));
      const distX = px - closestX;
      const distY = py - closestY;
      if (distX * distX + distY * distY < radius * radius) {
        return false;
      }
    }

    return true;
  }
}
