import { Room, Client } from 'colyseus';
import {
  WorldState,
  Player,
  Position,
  Stats,
  ItemStack,
  Direction,
  RoomMessage,
  MoveIntentMessage,
  ChatMessagePayload,
  EagleShotPayload,
  VendorIntimidatePayload,
  PetCommandPayload,
  CatGangFatalityPayload,
  FecesActionPayload,
  CleanerBribePayload,
  CinemaSyncMessage,
  WaypointUpdateMessage,
  CornholeActionPayload,
  FecesActionType,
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
  WeatherState
} from '@rdo-rpg/shared';
import { getMapById, getItemById } from '@rdo-rpg/content';
import { FaunaSimulation } from './FaunaSimulation.js';
import { ChaosSimulation } from './ChaosSimulation.js';

interface JoinOptions {
  discordId?: string;
  username?: string;
  avatar?: string;
}

export class WorldRoom extends Room<WorldState> {
  maxClients = 64;
  private currentMapId = DEFAULT_MAP_ID;
  private faunaSimulation!: FaunaSimulation;
  private chaosSimulation!: ChaosSimulation;

  onCreate(options: any) {
    this.setState(new WorldState());
    this.state.mapId = this.currentMapId;
    this.faunaSimulation = new FaunaSimulation(this.state);
    this.chaosSimulation = new ChaosSimulation(this.state);

    console.log(`[WorldRoom] Initialized 20Hz continuous simulation loop (${TICK_INTERVAL_MS}ms).`);

    // 20Hz Server Simulation Loop
    this.setSimulationInterval((deltaTime) => this.update(deltaTime), TICK_INTERVAL_MS);

    // Register Message Handlers
    this.registerMessageHandlers();
  }

  onJoin(client: Client, options: JoinOptions) {
    console.log(`[WorldRoom] Client joined: ${client.sessionId}, user: ${options?.username || 'Outlaw'}`);

    const player = new Player();
    player.id = client.sessionId;
    player.sessionId = client.sessionId;
    player.discordId = options.discordId || `anon_${client.sessionId.substring(0, 6)}`;
    player.username = options.username || `Gunslinger_${client.sessionId.substring(0, 4)}`;
    player.avatar = options.avatar || '';

    // Continuous world pixel coordinates
    player.position = new Position();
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

    // Initial stats
    player.stats = new Stats();

    // Starter items
    const starterPotion = new ItemStack();
    starterPotion.id = 'item_starter_1';
    starterPotion.itemId = 'potion_red';
    starterPotion.quantity = 3;
    starterPotion.slotIndex = 0;
    player.inventory.push(starterPotion);

    this.state.players.set(client.sessionId, player);

    this.broadcast(RoomMessage.CHAT, {
      sender: 'Sheriff',
      message: `${player.username} has arrived in Valentine.`
    });
  }

  async onLeave(client: Client, consented: boolean) {
    const player = this.state.players.get(client.sessionId);
    const username = player?.username || client.sessionId;

    console.log(`[WorldRoom] Client left: ${client.sessionId} (${username})`);
    this.state.players.delete(client.sessionId);

    this.broadcast(RoomMessage.CHAT, {
      sender: 'Sheriff',
      message: `${username} left town.`
    });
  }

  onDispose() {
    console.log('[WorldRoom] Room disposed.');
  }

  private update(deltaTime: number) {
    this.state.tick += 1;
    this.state.serverTime = Date.now();
    try {
      this.faunaSimulation.update(deltaTime / 1000);
    } catch (err) {
      console.error('[WorldRoom] Error in faunaSimulation.update:', err);
    }
    try {
      this.chaosSimulation.update(deltaTime / 1000);
    } catch (err) {
      console.error('[WorldRoom] Error in chaosSimulation.update:', err);
    }
  }

  private registerMessageHandlers() {
    // Continuous Movement Intent
    this.onMessage(RoomMessage.MOVE, (client, message: MoveIntentMessage) => {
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
    });

    // Chat broadcast
    this.onMessage(RoomMessage.CHAT, (client, message: ChatMessagePayload) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || !message.message?.trim()) return;

      this.broadcast(RoomMessage.CHAT, {
        sender: player.username,
        message: message.message.slice(0, 120)
      });
    });

    // POI & Travel Interaction
    this.onMessage(RoomMessage.INTERACT, (client, message: { type?: string; poiId?: string; x?: number; y?: number }) => {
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
    });

    // Item Usage
    this.onMessage(RoomMessage.USE_ITEM, (client, { slotIndex }: { slotIndex: number }) => {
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
    });

    // Time of Day Synchronization
    this.onMessage(RoomMessage.SET_TIME_OF_DAY, (client, data: { timeOfDay: string }) => {
      if (Object.values(TimeOfDay).includes(data?.timeOfDay as TimeOfDay)) {
        this.state.timeOfDay = data.timeOfDay;
        console.log(`[WorldRoom] Time of day updated to: ${data.timeOfDay} by ${client.sessionId}`);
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
        console.error('[WorldRoom] Error in SET_WEATHER:', err);
      }
    });

    // Eagle Shot Intervention
    this.onMessage(RoomMessage.EAGLE_SHOT, (client, message: EagleShotPayload) => {
      try {
        const player = this.state.players.get(client.sessionId);
        if (!player || !message?.eagleEntityId) return;

        const res = this.faunaSimulation.handleEagleShot(message.eagleEntityId, client.sessionId);
        if (res.success) {
          this.broadcast(RoomMessage.CHAT, {
            sender: 'Wildlife News',
            message: `🦅💥 ${player.username} hat den Adler abgeschossen und das Tier gerettet! (Loyalty = 100)`
          });
        }
      } catch (err) {
        console.error('[WorldRoom] Error in EAGLE_SHOT:', err);
      }
    });

    // Vendor Intimidation & Robbery
    this.onMessage(RoomMessage.VENDOR_INTIMIDATE, (client, message: VendorIntimidatePayload) => {
      try {
        const player = this.state.players.get(client.sessionId);
        if (!player || !message?.vendorId) return;

        const grudge = this.faunaSimulation.registerVendorGrudge(player.id, message.vendorId, true);
        this.broadcast(RoomMessage.CHAT, {
          sender: 'Valentine Gossip',
          message: `⚠️ ${player.username} bedroht ${message.vendorId}! Der Krämer schwört blutige Rache!`
        });
      } catch (err) {
        console.error('[WorldRoom] Error in VENDOR_INTIMIDATE:', err);
      }
    });

    // Pet Command
    this.onMessage(RoomMessage.PET_COMMAND, (client, message: PetCommandPayload) => {
      try {
        if (!message?.petId) return;
        const pet = this.state.pets.get(message.petId);
        if (!pet || pet.ownerSessionId !== client.sessionId) return;
        // Pet command acknowledged
      } catch (err) {
        console.error('[WorldRoom] Error in PET_COMMAND:', err);
      }
    });

    // Cat Gang Fatality Strike
    this.onMessage(RoomMessage.CAT_GANG_FATALITY, (client, message: CatGangFatalityPayload) => {
      try {
        const player = this.state.players.get(client.sessionId);
        if (!player || !message?.targetEntityId) return;

        this.broadcast(RoomMessage.CHAT, {
          sender: 'Feline Gang',
          message: `🐾⚡ ${player.username} entfesselt das Katzenrudel auf Ziel ${message.targetEntityId}!`
        });
      } catch (err) {
        console.error('[WorldRoom] Error in CAT_GANG_FATALITY:', err);
      }
    });

    // Gizmo Throw into Water Trough Transformation
    this.onMessage(RoomMessage.GIZMO_THROW_TROUGH, (client, message: { gizmoId: string; troughCoords: { x: number; y: number; z: number } }) => {
      try {
        const player = this.state.players.get(client.sessionId);
        if (!player || !message?.gizmoId || !message?.troughCoords) return;

        const res = this.chaosSimulation.triggerWaterTroughTransformation(message.gizmoId, client.sessionId, message.troughCoords);
        if (res.success) {
          this.broadcast(RoomMessage.CHAT, {
            sender: 'Valentine Chaos Watch',
            message: `💥 YEEEHA! ${player.username} hat Gizmo in den Wassertrog geschleudert! Eine gewaltige Detonation zerreißt den Trog und den Zaun! Ein GREMLIN bricht aus den Trümmern hervor!`
          });
        }
      } catch (err) {
        console.error('[WorldRoom] Error in GIZMO_THROW_TROUGH:', err);
      }
    });

    // Feces Action (Care Bear / Saloon)
    this.onMessage(RoomMessage.FECES_ACTION, (client, message: FecesActionPayload) => {
      try {
        const player = this.state.players.get(client.sessionId);
        if (!player || !message?.action) return;

        const res = this.chaosSimulation.handleFecesAction(client.sessionId, message.action as FecesActionType, message.targetEntityId, message.velocity);
        if (res.success) {
          if (res.action === FecesActionType.THROW) {
            this.broadcast(RoomMessage.CHAT, {
              sender: 'Saloon Madness',
              message: `💩🎯 ${player.username} wirft Kot quer durch den Saloon!`
            });
          } else if (res.action === FecesActionType.DUNK_FACE && res.targetEntityId) {
            this.broadcast(RoomMessage.CHAT, {
              sender: 'Saloon Madness',
              message: `🤢💥 ${player.username} tunkt das Gesicht von ${res.targetEntityId} mit voller Wucht in den Kot auf dem Tresen!`
            });
          }
        }
      } catch (err) {
        console.error('[WorldRoom] Error in FECES_ACTION:', err);
      }
    });

    // GSG9 Intervention Request via Smartphone
    this.onMessage(RoomMessage.REPORT_GREMLIN_GSG9, (client, message: { gremlinId: string }) => {
      try {
        const player = this.state.players.get(client.sessionId);
        if (!player || !message?.gremlinId) return;

        const res = this.chaosSimulation.requestGSG9Intervention(message.gremlinId);
        if (res.success) {
          this.broadcast(RoomMessage.CHAT, {
            sender: 'Valentine Dispatch',
            message: `📱🚨 Polizistin verständigt GSG9 via Smartphone! ${res.message}`
          });
        }
      } catch (err) {
        console.error('[WorldRoom] Error in REPORT_GREMLIN_GSG9:', err);
      }
    });

    // Cleaner Bribery
    this.onMessage(RoomMessage.BRIBE_CLEANER, (client, message: CleanerBribePayload) => {
      try {
        const player = this.state.players.get(client.sessionId);
        if (!player || !message?.cleanerNpcId || typeof message.bribeAmount !== 'number') return;

        const res = this.chaosSimulation.bribeCleaningStaff(message.cleanerNpcId, message.bribeAmount);
        if (res.success) {
          this.broadcast(RoomMessage.CHAT, {
            sender: 'Valentine Municipal',
            message: `💸💋 ${player.username}: ${res.message}`
          });
        }
      } catch (err) {
        console.error('[WorldRoom] Error in BRIBE_CLEANER:', err);
      }
    });

    // Cinema Co-Watching Synchronization (H4R-121)
    this.onMessage(RoomMessage.CINEMA_SYNC, (client, message: CinemaSyncMessage) => {
      try {
        const player = this.state.players.get(client.sessionId);
        if (!player || !message?.action) return;

        // Broadcast cinema playback state to all other clients in room
        this.broadcast(
          RoomMessage.CINEMA_SYNC,
          {
            ...message,
            actorSessionId: client.sessionId
          },
          { except: client }
        );
      } catch (err) {
        console.error('[WorldRoom] Error in CINEMA_SYNC:', err);
      }
    });

    // Custom Map Waypoint Synchronization (H4R-122)
    this.onMessage(RoomMessage.SET_WAYPOINT, (client, message: WaypointUpdateMessage) => {
      try {
        const player = this.state.players.get(client.sessionId);
        if (!player) return;

        // Acknowledge custom waypoint to requesting client
        client.send(RoomMessage.SET_WAYPOINT, {
          x: message.x,
          z: message.z,
          active: !!message.active,
          label: message.label || 'Marker'
        });
      } catch (err) {
        console.error('[WorldRoom] Error in SET_WAYPOINT:', err);
      }
    });

    // Cornhole Minigame Multi-Throw Action (H4R-170)
    this.onMessage(RoomMessage.CORNHOLE_ACTION, (client, message: CornholeActionPayload) => {
      try {
        const player = this.state.players.get(client.sessionId);
        if (!player) return;

        this.broadcast(RoomMessage.CORNHOLE_ACTION, {
          ...message,
          actorSessionId: client.sessionId
        });
      } catch (err) {
        console.error('[WorldRoom] Error in CORNHOLE_ACTION:', err);
      }
    });

    // Gremlin Wall-Breaking Event (Chaos & Emergence)
    this.onMessage(RoomMessage.GREMLIN_WALL_BREAK, (client, message: { gremlinId?: string; wallId?: string }) => {
      try {
        if (!message?.gremlinId || !message?.wallId) return;
        const result = this.chaosSimulation.handleGremlinWallBreak(message.gremlinId, message.wallId);
        if (result.success) this.broadcast(RoomMessage.GREMLIN_WALL_BREAK, { ...result, actorSessionId: client.sessionId });
      } catch (err) {
        console.error('[WorldRoom] Error in GREMLIN_WALL_BREAK:', err);
      }
    });

    // Gremlin Firearm Learning via Looting (Chaos & Emergence)
    this.onMessage(RoomMessage.GREMLIN_LOOT, (client, message: { gremlinId?: string; firearmId?: string }) => {
      try {
        if (!message?.gremlinId || !message?.firearmId) return;
        const result = this.chaosSimulation.handleGremlinFirearmLoot(message.gremlinId, message.firearmId);
        if (result.success) this.broadcast(RoomMessage.GREMLIN_LOOT, { ...result, actorSessionId: client.sessionId });
      } catch (err) {
        console.error('[WorldRoom] Error in GREMLIN_LOOT:', err);
      }
    });

    // Server-side Animal/Dynamite Splatter Event (Chaos & Emergence)
    this.onMessage(RoomMessage.SPLATTER_EVENT, (client, message: { cause?: 'dynamite' | 'animal'; targetEntityId?: string }) => {
      try {
        if (!message?.targetEntityId || (message.cause !== 'dynamite' && message.cause !== 'animal')) return;
        const result = this.chaosSimulation.handleSplatter(message.cause, message.targetEntityId);
        if (result.success) this.broadcast(RoomMessage.SPLATTER_EVENT, { ...result, actorSessionId: client.sessionId });
      } catch (err) {
        console.error('[WorldRoom] Error in SPLATTER_EVENT:', err);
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
