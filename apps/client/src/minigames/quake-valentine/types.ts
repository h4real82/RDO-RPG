import type { QuakeMatchPhase, QuakePickupKind, QuakeWeaponId } from '@rdo-rpg/shared';

export type { QuakeMatchPhase, QuakePickupKind, QuakeWeaponId };

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface QuakeVariantConfig {
  id: string;
  gameId: string;
  name: string;
  fragLimit: number;
  timeLimitSec: number;
  respawnDelaySec: number;
  postMatchDurationSec: number;
  countdownDurationSec: number;
  botCount: number;
}

export interface WeaponSpec {
  id: QuakeWeaponId;
  code: string;
  name: string;
  shortName: string;
  color: string;
  damage: number;
  cooldownSec: number;
  range: number;
  spreadRad: number;
  pellets: number;
  projectileSpeed: number;
  splashRadius: number;
  knockback: number;
  selfDamageFactor: number;
  selfKnockbackMultiplier: number;
  ammoStart: number;
  ammoMax: number;
  ammoPerPickup: number;
  usesAmmo: boolean;
}

export interface ArenaSpawnPoint {
  id: string;
  sector: 'A' | 'B';
  label: string;
  position: Vec3;
  yaw: number;
}

export interface ArenaJumpPad {
  id: string;
  sector: 'A' | 'B';
  label: string;
  position: Vec3;
  radius: number;
  velocity: Vec3;
}

export interface ArenaPickupSpawn {
  id: string;
  kind: QuakePickupKind;
  sector: 'A' | 'B';
  position: Vec3;
  respawnSec: number;
  initialDelaySec?: number;
}

export interface ArenaBarricadeSegment {
  id: string;
  label: string;
  from: Vec3;
  to: Vec3;
  wallHeight: number;
  style: 'wagon-fence' | 'timber-fence';
}

export interface ArenaActorState {
  id: string;
  username: string;
  isBot: boolean;
  ready: boolean;
  position: Vec3;
  velocity: Vec3;
  yaw: number;
  pitch: number;
  grounded: boolean;
  health: number;
  armor: number;
  activeWeapon: QuakeWeaponId;
  ownedWeapons: Set<QuakeWeaponId>;
  ammo: Record<QuakeWeaponId, number>;
  weaponCooldownSec: number;
  frags: number;
  deaths: number;
  railHits: number;
  railShots: number;
  railStreak: number;
  lastKillAtSec: number;
  quadRemainingSec: number;
  alive: boolean;
  respawnRemainingSec: number;
  damageFlashSec: number;
}

export interface ActiveRocket {
  id: string;
  ownerId: string;
  position: Vec3;
  velocity: Vec3;
  ageSec: number;
  quad: boolean;
}

export interface ArenaPickupRuntime {
  def: ArenaPickupSpawn;
  available: boolean;
  respawnRemainingSec: number;
}

export type AnnouncerCue =
  | 'FIGHT'
  | 'QUAD_DAMAGE'
  | 'IMPRESSIVE'
  | 'EXCELLENT'
  | 'TAKEN_LEAD'
  | 'THREE'
  | 'TWO'
  | 'ONE';

export interface ArenaHitEvent {
  attackerId: string;
  victimId: string;
  weaponId: QuakeWeaponId;
  damage: number;
  killed: boolean;
  impressive?: boolean;
  excellent?: boolean;
}

export interface ArenaVisualEvent {
  type: 'hitscan' | 'rail' | 'lightning' | 'explosion' | 'jumppad' | 'pickup' | 'respawn';
  weaponId?: QuakeWeaponId;
  pickupKind?: QuakePickupKind;
  from?: Vec3;
  to?: Vec3;
  position?: Vec3;
  normal?: Vec3;
  color?: string;
  radius?: number;
  quad?: boolean;
}

export interface KillFeedEntry {
  id: number;
  attacker: string;
  victim: string;
  weapon: string;
  createdAtSec: number;
}
