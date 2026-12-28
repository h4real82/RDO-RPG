import { Client, Room } from 'colyseus';
import { serverTelemetry, TARGET_TICK_HZ } from '../admin/ServerTelemetry';
import {
  QuakeArenaState,
  QuakePickupState,
  QuakePlayerState,
  type QuakeWeaponId,
} from '@rdo-rpg/shared';

interface SpawnPreset {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

const SERVER_SPAWNS: readonly SpawnPreset[] = [
  { x: -185.5, y: 113.4, z: -638.0, yaw: 0.9 },
  { x: -266.0, y: 112.9, z: -644.0, yaw: -2.2 },
  { x: -232.0, y: 112.9, z: -658.0, yaw: 0.2 },
  { x: -258.0, y: 113.4, z: -698.0, yaw: 0.1 },
  { x: -306.0, y: 116.8, z: -738.0, yaw: 0.0 },
  { x: -248.0, y: 117.1, z: -760.0, yaw: 1.5 },
  { x: -352.0, y: 115.9, z: -790.0, yaw: -1.55 },
  { x: -312.0, y: 118.0, z: -828.0, yaw: 3.1 },
];

export class QuakeValentineRoom extends Room<QuakeArenaState> {
  maxClients = 8;
  private simTimer: ReturnType<typeof setInterval> | null = null;
  private lastTickMs = Date.now();

  onCreate(options?: { fragLimit?: number; timeLimitSec?: number; skipSimulationInterval?: boolean }) {
    this.autoDispose = true;
    this.setState(new QuakeArenaState());
    this.state.phase = 'QUEUE_WARMUP';
    this.state.fragLimit = options?.fragLimit && options.fragLimit > 0 ? options.fragLimit : 20;
    this.state.timeRemainingSec = options?.timeLimitSec && options.timeLimitSec > 0 ? options.timeLimitSec : 600;
    this.state.countdown = 3;
    this.state.postMatchRemainingSec = 10;

    // Seed central Quad Damage pickup
    const quad = new QuakePickupState();
    quad.id = 'pk-quad-mainstreet';
    quad.kind = 'quad_damage';
    quad.x = -306.0;
    quad.y = 117.2;
    quad.z = -788.5;
    quad.available = true;
    this.state.pickups.set(quad.id, quad);

    this.registerHandlers();
    this.lastTickMs = Date.now();
    serverTelemetry.registerRoom(
      this.roomId,
      this.roomName || 'quake_valentine',
      () => this.clients.length,
      options?.skipSimulationInterval ? null : TARGET_TICK_HZ,
    );
    if (!options?.skipSimulationInterval) {
      this.simTimer = setInterval(() => this.tick(), 50);
    }
  }

  onJoin(client: Client, options?: { username?: string }) {
    const sp = SERVER_SPAWNS[this.state.players.size % SERVER_SPAWNS.length];
    const player = new QuakePlayerState();
    player.id = client.sessionId;
    player.sessionId = client.sessionId;
    player.username = options?.username || `Gunslinger_${client.sessionId.slice(0, 4)}`;
    player.x = sp.x;
    player.y = sp.y;
    player.z = sp.z;
    player.yaw = sp.yaw;
    player.health = 100;
    player.armor = this.state.phase === 'QUEUE_WARMUP' ? 50 : 0;
    player.alive = true;
    this.state.players.set(client.sessionId, player);
  }

  onLeave(client: Client) {
    this.state.players.delete(client.sessionId);
  }

  onDispose() {
    serverTelemetry.unregisterRoom(this.roomId);
    if (this.simTimer) {
      clearInterval(this.simTimer);
      this.simTimer = null;
    }
  }

  private registerHandlers() {
    this.onMessage('qv_start_match', () => {
      if (this.state.phase !== 'QUEUE_WARMUP') return;
      this.state.phase = 'COUNTDOWN';
      this.state.countdown = 3;
      this.state.leaderSessionId = '';
      this.state.winnerName = '';
      let i = 0;
      this.state.players.forEach((p) => {
        const sp = SERVER_SPAWNS[i++ % SERVER_SPAWNS.length];
        p.x = sp.x;
        p.y = sp.y;
        p.z = sp.z;
        p.yaw = sp.yaw;
        p.health = 100;
        p.armor = 0;
        p.frags = 0;
        p.deaths = 0;
        p.quadRemainingSec = 0;
        p.alive = true;
        p.respawnRemainingSec = 0;
      });
    });

    this.onMessage('qv_state', (client, msg: { x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; pitch: number; activeWeapon: QuakeWeaponId }) => {
      const p = this.state.players.get(client.sessionId);
      if (!p || !p.alive || this.state.phase === 'COUNTDOWN' || this.state.phase === 'POST_MATCH') return;
      if (![msg.x, msg.y, msg.z, msg.yaw, msg.pitch].every(Number.isFinite)) return;
      p.x = msg.x;
      p.y = msg.y;
      p.z = msg.z;
      p.vx = Number.isFinite(msg.vx) ? msg.vx : 0;
      p.vy = Number.isFinite(msg.vy) ? msg.vy : 0;
      p.vz = Number.isFinite(msg.vz) ? msg.vz : 0;
      p.yaw = msg.yaw;
      p.pitch = msg.pitch;
      p.activeWeapon = msg.activeWeapon;
    });

    this.onMessage('qv_hit', (client, msg: { victimId: string; damage: number; weaponId: QuakeWeaponId }) => {
      if (this.state.phase !== 'ACTIVE' && this.state.phase !== 'QUEUE_WARMUP') return;
      const attacker = this.state.players.get(client.sessionId);
      const victim = this.state.players.get(msg.victimId);
      if (!attacker || !victim || !victim.alive) return;
      const dmg = Math.max(1, Math.min(350, Math.round(msg.damage)));
      const absorbed = Math.min(victim.armor, Math.floor(dmg * 0.66));
      victim.armor = Math.max(0, victim.armor - absorbed);
      victim.health = Math.max(0, victim.health - (dmg - absorbed));
      if (victim.health <= 0) {
        victim.alive = false;
        victim.deaths += 1;
        victim.quadRemainingSec = 0;
        victim.respawnRemainingSec = this.state.phase === 'QUEUE_WARMUP' ? 1 : 3;
        if (attacker.id !== victim.id) attacker.frags += 1;
        if (this.state.phase === 'ACTIVE' && attacker.frags >= this.state.fragLimit) {
          this.state.phase = 'POST_MATCH';
        serverTelemetry.recordMatchEvent('quake_valentine', 'completed');
          this.state.postMatchRemainingSec = 10;
          this.state.winnerName = attacker.username;
        }
      }
      this.broadcast('qv_hit_broadcast', { attackerId: attacker.id, victimId: victim.id, damage: dmg, killed: !victim.alive, weaponId: msg.weaponId });
    });

    this.onMessage('qv_pickup', (client, msg: { pickupId: string }) => {
      const p = this.state.players.get(client.sessionId);
      const pk = this.state.pickups.get(msg.pickupId);
      if (!p || !pk || !pk.available || !p.alive) return;
      if (Math.hypot(p.x - pk.x, p.z - pk.z) > 4.0) return;
      pk.available = false;
      pk.respawnRemainingSec = 60;
      if (pk.kind === 'quad_damage') p.quadRemainingSec = 30;
    });
  }

  private tick() {
    const now = Date.now();
    const deltaMs = now - this.lastTickMs;
    serverTelemetry.recordRoomTick(this.roomId, deltaMs);
    const dt = Math.min(0.2, deltaMs / 1000);
    this.lastTickMs = now;

    if (this.state.phase === 'COUNTDOWN') {
      this.state.countdown = Math.max(0, this.state.countdown - dt);
      if (this.state.countdown <= 0) {
        this.state.phase = 'ACTIVE';
      serverTelemetry.recordMatchEvent('quake_valentine', 'started');
        this.state.timeRemainingSec = 600;
      }
      return;
    }

    if (this.state.phase === 'POST_MATCH') {
      this.state.postMatchRemainingSec = Math.max(0, this.state.postMatchRemainingSec - dt);
      if (this.state.postMatchRemainingSec <= 0) {
        this.state.phase = 'QUEUE_WARMUP';
      }
      return;
    }

    if (this.state.phase === 'ACTIVE') {
      this.state.timeRemainingSec = Math.max(0, this.state.timeRemainingSec - dt);
      if (this.state.timeRemainingSec <= 0) {
        let winner = '';
        let best = -1;
        this.state.players.forEach((p) => {
          if (p.frags > best) {
            best = p.frags;
            winner = p.username;
          }
        });
        this.state.phase = 'POST_MATCH';
        serverTelemetry.recordMatchEvent('quake_valentine', 'completed');
        this.state.postMatchRemainingSec = 10;
        this.state.winnerName = winner;
        return;
      }
    }

    this.state.pickups.forEach((pk) => {
      if (!pk.available) {
        pk.respawnRemainingSec = Math.max(0, pk.respawnRemainingSec - dt);
        if (pk.respawnRemainingSec <= 0) pk.available = true;
      }
    });

    this.state.players.forEach((p) => {
      if (p.quadRemainingSec > 0) p.quadRemainingSec = Math.max(0, p.quadRemainingSec - dt);
      if (p.health > 100) p.health = Math.max(100, p.health - dt);
      if (!p.alive) {
        p.respawnRemainingSec = Math.max(0, p.respawnRemainingSec - dt);
        if (p.respawnRemainingSec <= 0) {
          const sp = SERVER_SPAWNS[Math.floor(Math.random() * SERVER_SPAWNS.length)];
          p.x = sp.x;
          p.y = sp.y;
          p.z = sp.z;
          p.health = 100;
          p.armor = this.state.phase === 'QUEUE_WARMUP' ? 50 : 0;
          p.alive = true;
        }
      }
    });
  }
}
