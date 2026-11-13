import { Room, Client, ServerError } from 'colyseus';
import {
  PrivateSessionState,
  Player,
  Position,
  Stats,
  Direction,
  SessionRole,
  RoomMessage,
  DEFAULT_SPAWN_X,
  DEFAULT_SPAWN_Y,
  DEFAULT_MAP_ID
} from '@rdo-rpg/shared';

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
}

export class PrivateSessionRoom extends Room<PrivateSessionState> {
  maxClients = 8;

  onCreate(options: PrivateSessionOptions) {
    this.autoDispose = true;
    this.setState(new PrivateSessionState());
    this.state.inviteCode = options?.inviteCode || generateInviteCode();
    const capacity = options?.capacity && options.capacity >= 2 && options.capacity <= 8
      ? options.capacity
      : 4;
    this.state.capacity = capacity;
    this.state.isLocked = false;
    this.maxClients = capacity;

    console.log(`[PrivateSessionRoom] Room created with InviteCode: ${this.state.inviteCode}, capacity: ${capacity}`);

    this.registerHandlers();
  }

  onAuth(client: Client, options: PrivateSessionOptions): boolean {
    // 1. Check if room is locked
    if (this.state.isLocked) {
      throw new ServerError(403, 'ROOM_LOCKED');
    }

    // 2. Check capacity
    if (this.state.players.size >= this.state.capacity) {
      throw new ServerError(403, 'ROOM_FULL');
    }

    // 3. Verify invite code if player is joining an existing session
    if (this.state.players.size > 0) {
      if (!options?.inviteCode || options.inviteCode.toUpperCase() !== this.state.inviteCode) {
        throw new ServerError(401, 'INVALID_INVITE_CODE');
      }
    }

    return true;
  }

  onJoin(client: Client, options: PrivateSessionOptions) {
    console.log(`[PrivateSessionRoom] Client joined: ${client.sessionId} (${options?.username || 'Outlaw'})`);

    const player = new Player();
    player.id = client.sessionId;
    player.sessionId = client.sessionId;
    player.username = options?.username || `Outlaw_${client.sessionId.substring(0, 4)}`;
    player.discordId = options?.discordId || `anon_${client.sessionId.substring(0, 6)}`;
    player.avatar = options?.avatar || '';

    player.position = new Position();
    player.position.x = DEFAULT_SPAWN_X;
    player.position.y = DEFAULT_SPAWN_Y;
    player.position.mapId = DEFAULT_MAP_ID;
    player.position.direction = Direction.DOWN;

    player.stats = new Stats();

    // First player is Host, others are Members
    if (!this.state.hostSessionId || !this.state.players.has(this.state.hostSessionId)) {
      player.role = SessionRole.HOST;
      this.state.hostSessionId = client.sessionId;
    } else {
      player.role = SessionRole.MEMBER;
    }

    this.state.players.set(client.sessionId, player);

    // Send authoritative session info to joined client
    client.send('session_info', {
      inviteCode: this.state.inviteCode,
      capacity: this.state.capacity,
      activeCount: this.state.players.size,
      isLocked: this.state.isLocked,
      role: player.role,
      hostSessionId: this.state.hostSessionId
    });
  }

  async onLeave(client: Client, consented?: boolean) {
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
