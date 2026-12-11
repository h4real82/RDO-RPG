import { ARENA_JUMP_PADS, ARENA_PICKUP_SPAWNS, ARENA_SPAWN_POINTS, DEFAULT_QUAKE_VARIANT } from '../arenaMapConfig';
import { applyJumpPadImpulse, stepQuakeMovement, type ArenaCollider, type MovementInput } from '../physics/QuakeMovement';
import { fireActorWeapon, stepRockets, type WorldRaycastFn } from '../weapons/WeaponSystem';
import { ALL_WEAPON_IDS, WEAPON_CATALOG } from '../weapons/WeaponCatalog';
import type {
  ActiveRocket,
  AnnouncerCue,
  ArenaActorState,
  ArenaHitEvent,
  ArenaPickupRuntime,
  ArenaVisualEvent,
  KillFeedEntry,
  QuakeMatchPhase,
  QuakePickupKind,
  QuakeVariantConfig,
  QuakeWeaponId,
  Vec3,
} from '../types';

export class MatchStateMachine {
  phase: QuakeMatchPhase = 'QUEUE_WARMUP';
  countdownSec: number;
  timeRemainingSec: number;
  postMatchRemainingSec: number;
  elapsedSec = 0;
  leaderId = '';
  winnerName = '';

  readonly actors = new Map<string, ArenaActorState>();
  readonly pickups: ArenaPickupRuntime[];
  readonly rockets: ActiveRocket[] = [];
  readonly killFeed: KillFeedEntry[] = [];
  readonly visualEvents: ArenaVisualEvent[] = [];
  readonly hitEvents: ArenaHitEvent[] = [];
  readonly announcerQueue: AnnouncerCue[] = [];

  private lastCountdownWhole = 0;
  private killFeedSeq = 0;

  constructor(readonly config: QuakeVariantConfig = DEFAULT_QUAKE_VARIANT) {
    this.countdownSec = config.countdownDurationSec;
    this.timeRemainingSec = config.timeLimitSec;
    this.postMatchRemainingSec = config.postMatchDurationSec;
    this.pickups = ARENA_PICKUP_SPAWNS.map((def) => ({
      def,
      available: !def.initialDelaySec,
      respawnRemainingSec: def.initialDelaySec ?? 0,
    }));
  }

  private createFreshAmmo(fullForWarmup: boolean): Record<QuakeWeaponId, number> {
    if (fullForWarmup) {
      return {
        1: 0,
        2: WEAPON_CATALOG[2].ammoMax,
        3: WEAPON_CATALOG[3].ammoMax,
        4: WEAPON_CATALOG[4].ammoMax,
        5: WEAPON_CATALOG[5].ammoMax,
        6: WEAPON_CATALOG[6].ammoMax,
      };
    }
    return {
      1: 0,
      2: WEAPON_CATALOG[2].ammoStart,
      3: 0,
      4: 0,
      5: 0,
      6: 0,
    };
  }

  addActor(id: string, username: string, isBot: boolean): ArenaActorState {
    const existing = this.actors.get(id);
    if (existing) return existing;
    const spawn = this.selectBestSpawn(id);
    const warmup = this.phase === 'QUEUE_WARMUP';
    const actor: ArenaActorState = {
      id,
      username,
      isBot,
      ready: isBot,
      position: { ...spawn.position },
      velocity: { x: 0, y: 0, z: 0 },
      yaw: spawn.yaw,
      pitch: 0,
      grounded: true,
      health: 100,
      armor: warmup ? 50 : 0,
      activeWeapon: warmup ? 4 : 2,
      ownedWeapons: new Set<QuakeWeaponId>(warmup ? ALL_WEAPON_IDS : [1, 2]),
      ammo: this.createFreshAmmo(warmup),
      weaponCooldownSec: 0,
      frags: 0,
      deaths: 0,
      railHits: 0,
      railShots: 0,
      railStreak: 0,
      lastKillAtSec: -99,
      quadRemainingSec: 0,
      alive: true,
      respawnRemainingSec: 0,
      damageFlashSec: 0,
    };
    this.actors.set(id, actor);
    return actor;
  }

  removeActor(id: string): void {
    this.actors.delete(id);
  }

  selectBestSpawn(forActorId: string): (typeof ARENA_SPAWN_POINTS)[number] {
    let best = ARENA_SPAWN_POINTS[0];
    let bestMinDist = -1;
    for (const sp of ARENA_SPAWN_POINTS) {
      let minDist = Infinity;
      for (const other of this.actors.values()) {
        if (other.id === forActorId || !other.alive) continue;
        const d = Math.hypot(sp.position.x - other.position.x, sp.position.z - other.position.z);
        if (d < minDist) minDist = d;
      }
      if (minDist > bestMinDist) {
        bestMinDist = minDist;
        best = sp;
      }
    }
    return best;
  }

  startCountdown(): void {
    if (this.phase === 'COUNTDOWN' || this.phase === 'ACTIVE') return;
    this.phase = 'COUNTDOWN';
    this.countdownSec = this.config.countdownDurationSec;
    this.lastCountdownWhole = Math.ceil(this.countdownSec) + 1;
    this.rockets.length = 0;
    this.killFeed.length = 0;
    this.leaderId = '';
    this.winnerName = '';
    this.resetAllActorsForMatch(false);
    this.resetPickups(true);
  }

  private resetAllActorsForMatch(warmup: boolean): void {
    let idx = 0;
    for (const actor of this.actors.values()) {
      const sp = ARENA_SPAWN_POINTS[idx % ARENA_SPAWN_POINTS.length];
      idx++;
      actor.position = { ...sp.position };
      actor.velocity = { x: 0, y: 0, z: 0 };
      actor.yaw = sp.yaw;
      actor.pitch = 0;
      actor.grounded = true;
      actor.health = 100;
      actor.armor = warmup ? 50 : 0;
      actor.activeWeapon = warmup ? 4 : 2;
      actor.ownedWeapons = new Set<QuakeWeaponId>(warmup ? ALL_WEAPON_IDS : [1, 2]);
      actor.ammo = this.createFreshAmmo(warmup);
      actor.weaponCooldownSec = 0;
      actor.frags = 0;
      actor.deaths = 0;
      actor.railHits = 0;
      actor.railShots = 0;
      actor.railStreak = 0;
      actor.lastKillAtSec = -99;
      actor.quadRemainingSec = 0;
      actor.alive = true;
      actor.respawnRemainingSec = 0;
      actor.damageFlashSec = 0;
    }
  }

  private resetPickups(activeMatch: boolean): void {
    for (const pk of this.pickups) {
      if (activeMatch && pk.def.initialDelaySec) {
        pk.available = false;
        pk.respawnRemainingSec = pk.def.initialDelaySec;
      } else {
        pk.available = true;
        pk.respawnRemainingSec = 0;
      }
    }
  }

  selectWeapon(actorId: string, weaponId: QuakeWeaponId): boolean {
    const actor = this.actors.get(actorId);
    if (!actor || !actor.alive || !actor.ownedWeapons.has(weaponId)) return false;
    actor.activeWeapon = weaponId;
    return true;
  }

  stepActorInput(
    actorId: string,
    input: MovementInput,
    firing: boolean,
    fireOrigin: Vec3,
    fireDir: Vec3,
    dt: number,
    collider: ArenaCollider,
    raycastWorld: WorldRaycastFn,
    rng: () => number = Math.random
  ): void {
    const actor = this.actors.get(actorId);
    if (!actor || !actor.alive) return;
    if (this.phase === 'COUNTDOWN' || this.phase === 'POST_MATCH') {
      return;
    }

    actor.yaw = input.yaw;
    stepQuakeMovement(actor, input, dt, collider);

    for (const pad of ARENA_JUMP_PADS) {
      if (applyJumpPadImpulse(actor, pad)) {
        this.visualEvents.push({ type: 'jumppad', position: { ...pad.position } });
        break;
      }
    }

    if (firing) {
      const hits = fireActorWeapon(
        actor,
        fireOrigin,
        fireDir,
        this.actors.values(),
        raycastWorld,
        this.rockets,
        this.visualEvents,
        (attackerId, victimId, weaponId, baseDamage) => this.applyDamage(attackerId, victimId, weaponId, baseDamage),
        rng
      );
      for (const h of hits) {
        this.hitEvents.push(h);
        if (h.impressive) this.announcerQueue.push('IMPRESSIVE');
      }
    }
  }

  applyDamage(
    attackerId: string,
    victimId: string,
    weaponId: QuakeWeaponId,
    baseDamage: number
  ): ArenaHitEvent | undefined {
    if (this.phase === 'COUNTDOWN' || this.phase === 'POST_MATCH') return undefined;
    const victim = this.actors.get(victimId);
    const attacker = this.actors.get(attackerId);
    if (!victim || !victim.alive) return undefined;

    const isSelf = attackerId === victimId;
    const quadBoost = !isSelf && attacker && attacker.quadRemainingSec > 0 ? 3 : 1;
    const totalDamage = Math.max(1, Math.round(baseDamage * quadBoost));

    // Q3 Armor absorbs 66% of incoming damage
    const absorbed = Math.min(victim.armor, Math.floor(totalDamage * 0.66));
    victim.armor = Math.max(0, victim.armor - absorbed);
    const hpDamage = totalDamage - absorbed;
    victim.health = Math.max(0, victim.health - hpDamage);
    victim.damageFlashSec = 0.25;

    let killed = false;
    let excellent = false;
    if (victim.health <= 0) {
      killed = true;
      victim.alive = false;
      victim.deaths += 1;
      victim.quadRemainingSec = 0;
      victim.railStreak = 0;
      victim.respawnRemainingSec = this.phase === 'QUEUE_WARMUP' ? 1.0 : this.config.respawnDelaySec;

      if (attacker) {
        if (isSelf) {
          attacker.frags = Math.max(-99, attacker.frags - 1);
        } else {
          attacker.frags += 1;
          if (this.elapsedSec - attacker.lastKillAtSec <= 4.0) {
            excellent = true;
            this.announcerQueue.push('EXCELLENT');
          }
          attacker.lastKillAtSec = this.elapsedSec;
        }
      }

      this.killFeed.unshift({
        id: ++this.killFeedSeq,
        attacker: attacker ? attacker.username : 'Arena',
        victim: victim.username,
        weapon: WEAPON_CATALOG[weaponId].shortName,
        createdAtSec: this.elapsedSec,
      });
      if (this.killFeed.length > 5) this.killFeed.length = 5;

      this.evaluateLeaderAndVictory();
    }

    const event: ArenaHitEvent = {
      attackerId,
      victimId,
      weaponId,
      damage: totalDamage,
      killed,
      excellent,
    };
    return event;
  }

  private evaluateLeaderAndVictory(): void {
    if (this.phase !== 'ACTIVE') return;

    let topActor: ArenaActorState | undefined;
    let tie = false;
    for (const actor of this.actors.values()) {
      if (!topActor || actor.frags > topActor.frags) {
        topActor = actor;
        tie = false;
      } else if (actor.frags === topActor.frags) {
        tie = true;
      }
    }

    if (topActor && !tie && topActor.frags > 0 && topActor.id !== this.leaderId) {
      this.leaderId = topActor.id;
      if (!topActor.isBot) {
        this.announcerQueue.push('TAKEN_LEAD');
      }
    }

    if (topActor && topActor.frags >= this.config.fragLimit) {
      this.finishMatch(topActor.username);
    }
  }

  private finishMatch(winnerName: string): void {
    this.phase = 'POST_MATCH';
    this.postMatchRemainingSec = this.config.postMatchDurationSec;
    this.winnerName = winnerName;
    this.rockets.length = 0;
  }

  private applyPickup(actor: ArenaActorState, kind: QuakePickupKind): boolean {
    switch (kind) {
      case 'health_25':
        if (actor.health >= 100) return false;
        actor.health = Math.min(100, actor.health + 25);
        return true;
      case 'health_50':
        if (actor.health >= 100) return false;
        actor.health = Math.min(100, actor.health + 50);
        return true;
      case 'health_mega':
        actor.health = Math.min(200, actor.health + 100);
        return true;
      case 'armor_shard':
        if (actor.armor >= 200) return false;
        actor.armor = Math.min(200, actor.armor + 5);
        return true;
      case 'armor_combat':
        if (actor.armor >= 100) return false;
        actor.armor = Math.min(100, actor.armor + 50);
        return true;
      case 'armor_heavy':
        if (actor.armor >= 200) return false;
        actor.armor = Math.min(200, actor.armor + 100);
        return true;
      case 'quad_damage':
        actor.quadRemainingSec = 30;
        this.announcerQueue.push('QUAD_DAMAGE');
        return true;
      case 'weapon_shotgun':
        return this.grantWeapon(actor, 3);
      case 'weapon_rocket':
        return this.grantWeapon(actor, 4);
      case 'weapon_lightning':
        return this.grantWeapon(actor, 5);
      case 'weapon_railgun':
        return this.grantWeapon(actor, 6);
      case 'ammo_bullets':
        return this.grantAmmo(actor, 2);
      case 'ammo_shells':
        return this.grantAmmo(actor, 3);
      case 'ammo_rockets':
        return this.grantAmmo(actor, 4);
      case 'ammo_cells':
        return this.grantAmmo(actor, 5);
      case 'ammo_slugs':
        return this.grantAmmo(actor, 6);
    }
  }

  private grantWeapon(actor: ArenaActorState, id: QuakeWeaponId): boolean {
    const spec = WEAPON_CATALOG[id];
    const had = actor.ownedWeapons.has(id);
    if (had && actor.ammo[id] >= spec.ammoMax) return false;
    actor.ownedWeapons.add(id);
    actor.ammo[id] = Math.min(spec.ammoMax, Math.max(actor.ammo[id], spec.ammoStart) + (had ? spec.ammoPerPickup : 0));
    if (!had && id > actor.activeWeapon) {
      actor.activeWeapon = id;
    }
    return true;
  }

  private grantAmmo(actor: ArenaActorState, id: QuakeWeaponId): boolean {
    const spec = WEAPON_CATALOG[id];
    if (actor.ammo[id] >= spec.ammoMax) return false;
    actor.ammo[id] = Math.min(spec.ammoMax, actor.ammo[id] + spec.ammoPerPickup);
    return true;
  }

  step(dt: number, raycastWorld: WorldRaycastFn): void {
    const timerDt = Math.min(Math.max(dt, 0), 1.0);
    const clampedDt = Math.min(Math.max(dt, 0), 0.1);
    this.elapsedSec += timerDt;

    if (this.phase === 'COUNTDOWN') {
      this.countdownSec = Math.max(0, this.countdownSec - timerDt);
      const whole = Math.ceil(this.countdownSec);
      if (whole !== this.lastCountdownWhole && whole >= 1 && whole <= 3) {
        this.lastCountdownWhole = whole;
        this.announcerQueue.push(whole === 3 ? 'THREE' : whole === 2 ? 'TWO' : 'ONE');
      }
      if (this.countdownSec <= 0) {
        this.phase = 'ACTIVE';
        this.timeRemainingSec = this.config.timeLimitSec;
        this.announcerQueue.push('FIGHT');
      }
      return;
    }

    if (this.phase === 'POST_MATCH') {
      this.postMatchRemainingSec = Math.max(0, this.postMatchRemainingSec - timerDt);
      if (this.postMatchRemainingSec <= 0) {
        this.phase = 'QUEUE_WARMUP';
        this.resetAllActorsForMatch(true);
        this.resetPickups(false);
      }
      return;
    }

    if (this.phase === 'ACTIVE') {
      this.timeRemainingSec = Math.max(0, this.timeRemainingSec - clampedDt);
      if (this.timeRemainingSec <= 0) {
        const sorted = Array.from(this.actors.values()).sort((a, b) => b.frags - a.frags);
        this.finishMatch(sorted[0]?.username ?? 'Unentschieden');
        return;
      }
    }

    // Step rockets
    const rocketHits = stepRockets(
      this.rockets,
      clampedDt,
      this.actors.values(),
      raycastWorld,
      this.visualEvents,
      (attackerId, victimId, weaponId, baseDamage) => this.applyDamage(attackerId, victimId, weaponId, baseDamage)
    );
    for (const h of rocketHits) this.hitEvents.push(h);

    // Step pickup timers
    for (const pk of this.pickups) {
      if (!pk.available) {
        pk.respawnRemainingSec = Math.max(0, pk.respawnRemainingSec - clampedDt);
        if (pk.respawnRemainingSec <= 0) {
          pk.available = true;
        }
      }
    }

    // Step actor cooldowns, overheal decay, respawns, pickup collisions
    for (const actor of this.actors.values()) {
      if (actor.weaponCooldownSec > 0) actor.weaponCooldownSec = Math.max(0, actor.weaponCooldownSec - clampedDt);
      if (actor.damageFlashSec > 0) actor.damageFlashSec = Math.max(0, actor.damageFlashSec - clampedDt);
      if (actor.quadRemainingSec > 0) actor.quadRemainingSec = Math.max(0, actor.quadRemainingSec - clampedDt);

      if (!actor.alive) {
        actor.respawnRemainingSec = Math.max(0, actor.respawnRemainingSec - clampedDt);
        if (actor.respawnRemainingSec <= 0) {
          const sp = this.selectBestSpawn(actor.id);
          const warmup = this.phase === 'QUEUE_WARMUP';
          actor.position = { ...sp.position };
          actor.velocity = { x: 0, y: 0, z: 0 };
          actor.yaw = sp.yaw;
          actor.pitch = 0;
          actor.grounded = true;
          actor.health = 100;
          actor.armor = warmup ? 50 : 0;
          actor.ownedWeapons = new Set<QuakeWeaponId>(warmup ? ALL_WEAPON_IDS : [1, 2]);
          actor.ammo = this.createFreshAmmo(warmup);
          actor.activeWeapon = warmup ? 4 : 2;
          actor.alive = true;
          this.visualEvents.push({ type: 'respawn', position: { ...sp.position } });
        }
        continue;
      }

      // Overheal & heavy armor decay (1 HP/s above 100)
      if (actor.health > 100) {
        actor.health = Math.max(100, actor.health - clampedDt);
      }
      if (actor.armor > 100) {
        actor.armor = Math.max(100, actor.armor - clampedDt);
      }

      // Pickups
      for (const pk of this.pickups) {
        if (!pk.available) continue;
        const dx = actor.position.x - pk.def.position.x;
        const dz = actor.position.z - pk.def.position.z;
        const dy = Math.abs(actor.position.y - pk.def.position.y);
        if (dx * dx + dz * dz <= 2.4 && dy <= 2.0) {
          if (this.applyPickup(actor, pk.def.kind)) {
            pk.available = false;
            pk.respawnRemainingSec = pk.def.respawnSec;
            this.visualEvents.push({ type: 'pickup', pickupKind: pk.def.kind, position: { ...pk.def.position } });
          }
        }
      }
    }
  }
}
