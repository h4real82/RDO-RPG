import { MapSchema, Schema, type } from '@colyseus/schema';

export type QuakeMatchPhase = 'QUEUE_WARMUP' | 'COUNTDOWN' | 'ACTIVE' | 'POST_MATCH';

export type QuakeWeaponId = 1 | 2 | 3 | 4 | 5 | 6;

export type QuakePickupKind =
  | 'weapon_shotgun'
  | 'weapon_rocket'
  | 'weapon_lightning'
  | 'weapon_railgun'
  | 'ammo_shells'
  | 'ammo_rockets'
  | 'ammo_cells'
  | 'ammo_slugs'
  | 'ammo_bullets'
  | 'health_25'
  | 'health_50'
  | 'health_mega'
  | 'armor_shard'
  | 'armor_combat'
  | 'armor_heavy'
  | 'quad_damage';

export class QuakePlayerState extends Schema {
  @type('string') id: string = '';
  @type('string') sessionId: string = '';
  @type('string') username: string = 'Outlaw';
  @type('boolean') isBot: boolean = false;
  @type('boolean') ready: boolean = false;
  @type('number') x: number = 0;
  @type('number') y: number = 0;
  @type('number') z: number = 0;
  @type('number') vx: number = 0;
  @type('number') vy: number = 0;
  @type('number') vz: number = 0;
  @type('number') yaw: number = 0;
  @type('number') pitch: number = 0;
  @type('number') health: number = 100;
  @type('number') armor: number = 0;
  @type('number') activeWeapon: number = 2;
  @type('number') frags: number = 0;
  @type('number') deaths: number = 0;
  @type('number') railHits: number = 0;
  @type('number') railShots: number = 0;
  @type('number') railStreak: number = 0;
  @type('number') quadRemainingSec: number = 0;
  @type('boolean') alive: boolean = true;
  @type('number') respawnRemainingSec: number = 0;
}

export class QuakePickupState extends Schema {
  @type('string') id: string = '';
  @type('string') kind: string = 'health_25';
  @type('number') x: number = 0;
  @type('number') y: number = 0;
  @type('number') z: number = 0;
  @type('boolean') available: boolean = true;
  @type('number') respawnRemainingSec: number = 0;
}

export class QuakeArenaState extends Schema {
  @type('string') phase: QuakeMatchPhase = 'QUEUE_WARMUP';
  @type('number') countdown: number = 3;
  @type('number') timeRemainingSec: number = 600;
  @type('number') postMatchRemainingSec: number = 10;
  @type('number') fragLimit: number = 20;
  @type('string') leaderSessionId: string = '';
  @type('string') winnerName: string = '';
  @type({ map: QuakePlayerState }) players: MapSchema<QuakePlayerState> = new MapSchema<QuakePlayerState>();
  @type({ map: QuakePickupState }) pickups: MapSchema<QuakePickupState> = new MapSchema<QuakePickupState>();
}
