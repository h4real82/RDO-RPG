import { RoomSessionLifecycle } from './RoomSessionLifecycle';
import { serverTelemetry } from '../admin/ServerTelemetry';
import { TacticalRoomStreams } from './TacticalRoomStreams';
import { TacticalNpcProjection } from './TacticalNpcProjection';
import { TacticalActivityProjection } from './TacticalActivityProjection';
import { TacticalRaceAdmission } from './TacticalRaceAdmission';
import { Room, Client, ServerError } from 'colyseus';
import { randomBytes, randomUUID } from 'node:crypto';
import {
  PrivateSessionState,
  Direction,
  SessionRole,
  RoomMessage,
  DEFAULT_SPAWN_X,
  DEFAULT_SPAWN_Y,
  DEFAULT_MAP_ID,
  TACTICAL_MAP_ID,
  TACTICAL_DELTA,
  TACTICAL_REQUEST,
  TACTICAL_SNAPSHOT,
  TACTICAL_NPC_PATROLS,
  TACTICAL_RACE_REQUEST,
  TACTICAL_RACE_GRANT,
  canReachMountWaste,
  type MountWasteCleanup,
  type PlayerPairSelection,
  type PlayerPairSpawn,
  type PlayerPairPose,
  type SessionProfileRevision,
} from '@rdo-rpg/shared';
import { createPlayableBoundary, VALENTINE_BOUNDARY, VALENTINE_SCENE_TARGET } from '@rdo-rpg/world-contracts';
import { PlayerPairReservations } from './PlayerPairReservations';
import { closeValentineAppearanceRoom, openValentineAppearanceRoom } from './ValentineAppearanceRuntime';
import { discordActivityAdmission, isDiscordActivityId } from '../accounts/DiscordActivityAdmission';
import { isMountWasteId, MountWasteStore, parseMountWasteMarker } from '../accounts/MountWasteStore';

export function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = 'VAL-';
  for (let i = 0; i < 4; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

export interface PrivateSessionOptions {
  inviteCode?: string;
  capacity?: number;
  username?: string;
  discordId?: string;
  avatar?: string;
  pairedJoin?: boolean;
  activityId?: string;
  sessionTicket?: string;
  worldKey?: string;
}

export class PrivateSessionRoom extends Room<PrivateSessionState> {
  static wasteStore?: MountWasteStore;
  static loadProfileRevision?: (mode: 'multiplayer' | 'discord') => Promise<SessionProfileRevision>;
  private static openWorlds = new Set<string>();
  maxClients = 8;
  private readonly sessions = new RoomSessionLifecycle();
  protected reconnectionTimeoutSeconds?: number;
  private pairs?: PlayerPairReservations;
  private appearances?: ReturnType<typeof openValentineAppearanceRoom>;
  private activityId?: string;
  private wasteScope?: string;
  private wasteWork: Promise<void> = Promise.resolve();
  private profileRevision?: SessionProfileRevision;
  protected tactical?: TacticalRoomStreams;
  private tacticalActivities?: TacticalActivityProjection;
  private tacticalRaceAdmission?: TacticalRaceAdmission;

  onCreate(options: PrivateSessionOptions) {
    this.autoDispose = true;
    this.setState(new PrivateSessionState());
    this.state.inviteCode = options?.pairedJoin === true
      ? randomBytes(16).toString('hex').toUpperCase()
      : options?.inviteCode || generateInviteCode();
    const capacity = options?.capacity && options.capacity >= 2 && options.capacity <= 8
      ? options.capacity
      : 4;
    this.state.capacity = capacity;
    this.state.isLocked = false;
    this.maxClients = capacity;

    if (this.roomName === 'discord_valentine') {
      if (options?.pairedJoin !== true || !isDiscordActivityId(options.activityId)) throw new ServerError(400, 'INVALID_ACTIVITY');
      this.activityId = options.activityId;
    }
    const { loadProfileRevision } = this.constructor as typeof PrivateSessionRoom;
    if (options?.pairedJoin === true && loadProfileRevision) return loadProfileRevision(this.activityId ? 'discord' : 'multiplayer')
      .then(revision => {
        this.profileRevision = revision;
        return this.configureRoom(options);
      }, () => { throw new ServerError(503, 'SESSION_PROFILE_UNAVAILABLE'); });
    return this.configureRoom(options);
  }

  private configureRoom(options: PrivateSessionOptions): void | Promise<void> {
    if (options?.pairedJoin === true) {
      const boundary = createPlayableBoundary(VALENTINE_BOUNDARY.polygon, VALENTINE_BOUNDARY.playerRadiusMetres);
      this.appearances = openValentineAppearanceRoom(this.roomId);
      this.pairs = new PlayerPairReservations(point => point.y >= 50 && point.y <= 250 && boundary.allowsMove(point, point), this.appearances?.registry);
      this.registerPairJoin(this.pairs);
      if (this.profileRevision) {
        const { content } = this.profileRevision;
        const npcs = content.kind === 'configured-valentine' && !content.publishedRevisions[VALENTINE_SCENE_TARGET]
          ? new TacticalNpcProjection(TACTICAL_NPC_PATROLS) : undefined;
        this.tactical = new TacticalRoomStreams(
          { mapId: TACTICAL_MAP_ID, roomId: this.roomId, profileRevisionId: this.profileRevision.id },
          delta => this.sendJoined(TACTICAL_DELTA, delta),
          npcs,
        );
        if (npcs) {
          const sample = () => {
            for (const patch of npcs.tick()) this.tactical?.publish('npcs', patch);
          };
          sample();
          this.clock.setInterval(sample, 250);
        }
        // The stable action belongs to the configured building register; town model publications do not edit it.
        if (content.kind === 'configured-valentine') {
          this.tacticalActivities = new TacticalActivityProjection(patch => this.tactical?.publish('activities', patch));
          this.tacticalRaceAdmission = new TacticalRaceAdmission(this.tacticalActivities);
          this.clock.setInterval(() => this.tacticalActivities?.expire(), 250);
        }
        this.onMessage(TACTICAL_RACE_REQUEST, client => {
          try {
            if (!client) return;
            const eligible = () => this.pairs?.isJoined(client.sessionId) === true && this.clients.includes(client);
            client.send(TACTICAL_RACE_GRANT, this.tacticalRaceAdmission?.issue(client.sessionId, eligible) ?? null);
          } catch (error) { console.error('Tactical race admission failed.', error); }
        });
        this.onMessage(TACTICAL_REQUEST, client => {
          try {
            if (!client || !this.pairs?.isJoined(client.sessionId) || !this.tactical) return;
            this.tacticalActivities?.expire();
            client.send(TACTICAL_SNAPSHOT, this.tactical.snapshot());
          } catch (error) { console.error('Tactical snapshot request failed.', error); }
        });
      }
      if (PrivateSessionRoom.wasteStore) {
        if (options.worldKey !== undefined && !isMountWasteId(options.worldKey)) throw new ServerError(400, 'INVALID_WORLD');
        const scope = this.activityId ? `discord:${this.activityId}` : `private:${options.worldKey?.toLowerCase() ?? randomUUID()}`;
        if (PrivateSessionRoom.openWorlds.has(scope)) throw new ServerError(409, 'WORLD_ALREADY_OPEN');
        PrivateSessionRoom.openWorlds.add(scope);
        this.wasteScope = scope;
        this.registerMountWaste(PrivateSessionRoom.wasteStore, scope);
      }
    }

    console.log(`[PrivateSessionRoom] Room created, capacity: ${this.state.capacity}`);
    serverTelemetry.registerRoom(this.roomId, this.roomName || 'private_session', () => this.clients.length, null);

    this.registerHandlers();
    if (this.pairs && !this.activityId) return this.setPrivate();
  }

  onDispose(): void {
    serverTelemetry.unregisterRoom(this.roomId);
    this.tacticalRaceAdmission?.dispose();
    this.tacticalActivities?.dispose();
    closeValentineAppearanceRoom(this.roomId);
    if (this.wasteScope) PrivateSessionRoom.openWorlds.delete(this.wasteScope);
  }

  onAuth(client: Client, options: PrivateSessionOptions): boolean | { id: string; username: string } {
    if (Boolean(this.pairs) !== (options?.pairedJoin === true)) {
      throw new ServerError(400, 'SESSION_MODE_MISMATCH');
    }
    // 1. Check if room is locked
    if (this.state.isLocked) {
      throw new ServerError(403, 'ROOM_LOCKED');
    }

    // 2. Check capacity
    if (this.state.players.size >= this.state.capacity) {
      throw new ServerError(403, 'ROOM_FULL');
    }

    // 3. Verify invite code if player is joining an existing session
    if (this.activityId) {
      if (options?.activityId !== this.activityId) throw new ServerError(401, 'INVALID_ACTIVITY');
      const identity = discordActivityAdmission.consume(options.sessionTicket, this.activityId);
      if (!identity) throw new ServerError(401, 'DISCORD_ACTIVITY_MEMBERSHIP_REQUIRED');
      if (!this.sessions.duplicates(this.state.players.values(), identity.id, client.sessionId).next().done) {
        throw new ServerError(409, 'PLAYER_ALREADY_JOINED');
      }
      return identity;
    } else if (this.state.players.size > 0) {
      if (!options?.inviteCode || options.inviteCode.toUpperCase() !== this.state.inviteCode) {
        throw new ServerError(401, 'INVALID_INVITE_CODE');
      }
    }

    return true;
  }

  onJoin(client: Client, options: PrivateSessionOptions) {
    const discord = this.activityId && client.auth?.id ? client.auth as { id: string; username: string } : undefined;
    if (this.activityId && (!discord || !this.sessions.duplicates(this.state.players.values(), discord.id, client.sessionId).next().done)) {
      throw new ServerError(409, 'DISCORD_PLAYER_NOT_ADMITTED');
    }
    const player = this.sessions.createPlayer(client.sessionId, {
      id: discord?.id || (this.pairs ? undefined : options?.discordId),
      username: discord?.username || options?.username,
      avatar: options?.avatar,
    }, 'Outlaw_');
    console.log(`[PrivateSessionRoom] Client joined: ${client.sessionId}`);

    player.position.x = DEFAULT_SPAWN_X;
    player.position.y = DEFAULT_SPAWN_Y;
    player.position.mapId = DEFAULT_MAP_ID;
    player.position.direction = Direction.DOWN;

    // First player is Host, others are Members
    if (!this.state.hostSessionId || !this.state.players.has(this.state.hostSessionId)) {
      player.role = SessionRole.HOST;
      this.state.hostSessionId = client.sessionId;
    } else {
      player.role = SessionRole.MEMBER;
    }

    this.state.players.set(client.sessionId, player);

    // Send authoritative session info to joined client
    if (!this.pairs) client.send('session_info', {
      inviteCode: this.state.inviteCode,
      capacity: this.state.capacity,
      activeCount: this.state.players.size,
      isLocked: this.state.isLocked,
      role: player.role,
      hostSessionId: this.state.hostSessionId
    });
  }

  async onLeave(client: Client, consented?: boolean) {
    this.tacticalRaceAdmission?.revoke(client.sessionId);
    const eligible = !consented && this.pairs?.isJoined(client.sessionId) === true;
    if (eligible && await this.sessions.reconnect(this, client, this.reconnectionTimeoutSeconds)) return;
    if (!this.state.players.has(client.sessionId)) return;
    if (this.pairs) {
      this.pairs.release(client.sessionId);
      this.appearances?.release(client.sessionId);
      this.sendJoined('player_pairs', this.pairs.active());
    }
    const player = this.state.players.get(client.sessionId);
    const username = player?.username || client.sessionId;
    console.log(`[PrivateSessionRoom] Client left: ${client.sessionId} (${username})`);

    this.state.players.delete(client.sessionId);

    // Automatic Host reassignment if Host leaves
    if (this.state.hostSessionId === client.sessionId && this.state.players.size > 0) {
      const nextSessionId = this.state.players.keys().next().value;
      if (nextSessionId) {
        const newHost = this.state.players.get(nextSessionId)!;
        newHost.role = SessionRole.HOST;
        this.state.hostSessionId = nextSessionId;
        console.log(`[PrivateSessionRoom] Host transferred to: ${newHost.username} (${nextSessionId})`);
        this.broadcast(RoomMessage.SESSION_ROLE_CHANGED, {
          sessionId: nextSessionId,
          role: SessionRole.HOST,
          newHost: newHost.username
        });
      }
    } else if (this.state.players.size === 0) {
      this.state.hostSessionId = '';
    }
  }

  private registerPairJoin(pairs: PlayerPairReservations): void {
    this.onMessage('reserve_npc_appearances', (client, requested: unknown) => {
      try {
        if (!client || !this.state.players.has(client.sessionId) || !Array.isArray(requested) || requested.length > 100) return;
        const assigned = Object.create(null) as Record<string, string | null>;
        for (const item of requested) {
          if (!item || typeof item !== 'object' || typeof item.id !== 'string') continue;
          const result = this.appearances?.reserveNpc(client.sessionId, item.id, item.baseUrl);
          if (result !== undefined) assigned[item.id] = result;
        }
        client.send('npc_appearances', assigned);
      } catch (error) { console.error('NPC appearance reservation failed.', error); }
    });
    this.onMessage('request_pair_profile', client => {
      try {
        if (!client || !this.state.players.has(client.sessionId)) return;
        client.send('pair_profile', this.profileRevision);
      } catch (error) { console.error('Room profile request failed.', error); }
    });
    this.onMessage('request_pair_invite', client => {
      try {
        if (!client || !this.state.players.has(client.sessionId)) return;
        client.send('pair_invite', this.state.inviteCode);
      } catch (error) { console.error('Player pair invite request failed.', error); }
    });
    this.onMessage<Partial<PlayerPairSelection> | null>('reserve_player_pair', (client, message) => {
      try {
        if (!client || !this.state.players.has(client.sessionId)) return;
        client.send('player_pair_result', pairs.reserve(client.sessionId, message));
      } catch (error) { console.error('Player model reservation failed.', error); }
    });
    this.onMessage<Partial<PlayerPairSpawn> | null>('commit_player_pair', (client, message) => {
      try {
        if (!client || !this.state.players.has(client.sessionId)) return;
        const result = pairs.commit(client.sessionId, message);
        client.send('player_pair_result', result);
        if (result.status === 'joined') this.sendJoined('player_pairs', pairs.active());
      } catch (error) { console.error('Player pair spawn commit failed.', error); }
    });
    this.onMessage('request_player_pairs', client => {
      try {
        if (!client || !this.state.players.has(client.sessionId)) return;
        client.send('player_pair_snapshot', pairs.isJoined(client.sessionId) ? pairs.active() : pairs.occupancy());
      } catch (error) { console.error('Player pair snapshot failed.', error); }
    });
    this.onMessage<Partial<PlayerPairPose> | null>('update_player_pair_pose', (client, message) => {
      try {
        if (!client || !this.state.players.has(client.sessionId)) return;
        const update = pairs.updatePose(client.sessionId, message, performance.now());
        if (update) this.sendJoined('player_pair_pose', update, client);
      } catch (error) { console.error('Player pair pose failed.', error); }
    });
  }

  private sendJoined(type: string, value: unknown, except?: Client): void {
    for (const client of this.clients) {
      if (client !== except && this.pairs?.isJoined(client.sessionId)) client.send(type, value);
    }
  }

  private registerMountWaste(store: MountWasteStore, scope: string): void {
    this.onMessage('request_mount_waste', client => {
      this.withWasteAccess(client, 'mount_waste_snapshot', async () => {
        client.send('mount_waste_snapshot', { objects: await store.list(scope) });
      });
    });
    this.onMessage('add_mount_waste', (client, message: unknown) => {
      this.withWasteAccess(client, 'mount_waste_result', async () => {
        const marker = parseMountWasteMarker(message, client.sessionId);
        if (!marker) throw new Error('INVALID_MOUNT_WASTE');
        const changed = await store.add(scope, marker);
        const objects = await store.list(scope);
        client.send('mount_waste_result', { changed, objects });
        if (changed) this.broadcast('mount_waste_changed', { objects });
      });
    });
    this.onMessage<MountWasteCleanup>('clean_mount_waste', (client, message) => {
      this.withWasteAccess(client, 'mount_waste_result', async () => {
        const at = parseMountWasteMarker(message, client.sessionId);
        if (!at || !['player', 'town'].includes(message?.actor)
          || message.actor === 'town' && client.sessionId !== this.state.hostSessionId) throw new Error('INVALID_MOUNT_WASTE_CLEANUP');
        const existing = (await store.list(scope)).find(item => item.id === at.id);
        if (existing && !canReachMountWaste(at.position, existing)) throw new Error('MOUNT_WASTE_OUT_OF_REACH');
        const changed = await store.clean(scope, at.id);
        const objects = await store.list(scope);
        client.send('mount_waste_result', { changed, objects });
        if (changed) this.broadcast('mount_waste_changed', { objects });
      });
    });
  }

  private withWasteAccess(client: Client, reply: string, operation: () => Promise<void>): void {
    this.wasteWork = this.wasteWork.then(async () => {
      try {
        if (!client || !this.pairs?.isJoined(client.sessionId)) return;
        await operation();
      } catch (error) {
        client?.send(reply, { error: 'mount_waste_unavailable' });
        console.error('Mount waste operation failed.', error);
      }
    });
  }

  private registerHandlers() {
    // Lock session (Host only)
    this.onMessage(RoomMessage.LOCK_SESSION, (client) => {
      try {
        const player = this.state.players.get(client.sessionId);
        if (player?.role !== SessionRole.HOST) return;
        this.state.isLocked = true;
        this.broadcast('session_lock_changed', { isLocked: true });
      } catch (err) {
        console.error('[PrivateSessionRoom] Error locking session:', err);
      }
    });

    // Unlock session (Host only)
    this.onMessage(RoomMessage.UNLOCK_SESSION, (client) => {
      try {
        const player = this.state.players.get(client.sessionId);
        if (player?.role !== SessionRole.HOST) return;
        this.state.isLocked = false;
        this.broadcast('session_lock_changed', { isLocked: false });
      } catch (err) {
        console.error('[PrivateSessionRoom] Error unlocking session:', err);
      }
    });

    // Update capacity (Host only)
    this.onMessage(RoomMessage.SET_CAPACITY, (client, data: { capacity: number }) => {
      try {
        const player = this.state.players.get(client.sessionId);
        if (player?.role !== SessionRole.HOST) return;
        if (typeof data?.capacity === 'number' && data.capacity >= this.state.players.size && data.capacity <= 8) {
          this.state.capacity = data.capacity;
          this.maxClients = data.capacity;
          this.broadcast('session_capacity_changed', { capacity: this.state.capacity });
        }
      } catch (err) {
        console.error('[PrivateSessionRoom] Error setting capacity:', err);
      }
    });
  }
}
