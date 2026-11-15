import { Schema, type, MapSchema, ArraySchema } from '@colyseus/schema';
import { Direction, DEFAULT_SPAWN_X, DEFAULT_SPAWN_Y, DEFAULT_MAP_ID } from './constants.js';

export class Position extends Schema {
  @type('number') x: number = DEFAULT_SPAWN_X;
  @type('number') y: number = DEFAULT_SPAWN_Y;
  @type('number') vx: number = 0;
  @type('number') vy: number = 0;
  @type('number') targetX: number = DEFAULT_SPAWN_X;
  @type('number') targetY: number = DEFAULT_SPAWN_Y;
  @type('number') heading: number = 0; // facing angle in radians
  @type('string') mapId: string = DEFAULT_MAP_ID;
  @type('string') direction: string = Direction.DOWN;
  @type('boolean') isMoving: boolean = false;
  @type('boolean') isSprinting: boolean = false;
}

export class Stats extends Schema {
  @type('number') level: number = 1;
  @type('number') exp: number = 0;
  @type('number') maxExp: number = 100;
  @type('number') hp: number = 100;
  @type('number') maxHp: number = 100;
  @type('number') mp: number = 50;
  @type('number') maxMp: number = 50;
  @type('number') stamina: number = 100;
  @type('number') maxStamina: number = 100;
  @type('number') attack: number = 10;
  @type('number') defense: number = 5;
  @type('number') speed: number = 4;
}

export class ItemStack extends Schema {
  @type('string') id: string = '';
  @type('string') itemId: string = '';
  @type('number') quantity: number = 1;
  @type('number') slotIndex: number = 0;
}

export class Player extends Schema {
  @type('string') id: string = '';
  @type('string') sessionId: string = '';
  @type('string') discordId: string = '';
  @type('string') username: string = 'Hero';
  @type('string') avatar: string = '';
  @type(Position) position: Position = new Position();
  @type(Stats) stats: Stats = new Stats();
  @type([ItemStack]) inventory: ArraySchema<ItemStack> = new ArraySchema<ItemStack>();
  @type('boolean') isOnline: boolean = true;
  @type('number') lastActionTimestamp: number = Date.now();
}

export class FaunaEntity extends Schema {
  @type('string') id: string = '';
  @type('string') type: string = 'buzzard'; // FaunaType
  @type('number') x: number = 0;
  @type('number') y: number = 0; // Three.js Y (elevation)
  @type('number') z: number = 0; // Three.js Z
  @type('number') vx: number = 0;
  @type('number') vy: number = 0;
  @type('number') vz: number = 0;
  @type('number') heading: number = 0;
  @type('string') state: string = 'soaring'; // FaunaState
  @type('string') targetId: string = '';
  @type('string') carriedEntityId: string = ''; // Pet or Prey held in claws
  @type('number') health: number = 100;
}

export class NestState extends Schema {
  @type('string') id: string = '';
  @type('string') species: string = 'buzzard';
  @type('number') x: number = 0;
  @type('number') y: number = 0;
  @type('number') z: number = 0;
  @type('number') eggCount: number = 3;
  @type('number') hatchProgress: number = 0; // 0..100
}

export class PetState extends Schema {
  @type('string') id: string = '';
  @type('string') ownerSessionId: string = '';
  @type('string') species: string = 'cat';
  @type('string') name: string = 'Stray Companion';
  @type('number') loyalty: number = 0; // 0..100
  @type('boolean') isRescued: boolean = false;
  @type('number') hunger: number = 20; // 0..100
  @type(['string']) perks: ArraySchema<string> = new ArraySchema<string>();
}

export class VendorGrudgeState extends Schema {
  @type('string') id: string = '';
  @type('string') vendorId: string = '';
  @type('string') characterId: string = '';
  @type('number') grudgeLevel: number = 0; // 0..100
  @type('boolean') assassinationPending: boolean = false;
  @type('string') stalkerEntityId: string = '';
}

export class ServerRunStateSchema extends Schema {
  @type('string') runId: string = 'run_default';
  @type('number') copKillCountStation: number = 0;
  @type('number') cocainePriceModifier: number = 1.0;
  @type('number') cityHygieneLevel: number = 100.0;
  @type('number') activeCatCountInSaloon: number = 0;
  @type('number') chaosIndex: number = 0;
}

export class SpecialEntitySchema extends Schema {
  @type('string') id: string = '';
  @type('string') entityType: string = 'gizmo';
  @type('number') x: number = 0;
  @type('number') y: number = 0;
  @type('number') z: number = 0;
  @type('number') vx: number = 0;
  @type('number') vy: number = 0;
  @type('number') vz: number = 0;
  @type('number') heading: number = 0;
  @type('string') state: string = 'idle';
  @type('number') aggressionLevel: number = 0;
  @type('string') targetEntityId: string = '';
  @type('string') heldItemId: string = '';
}

export class WorldState extends Schema {
  @type({ map: Player }) players: MapSchema<Player> = new MapSchema<Player>();
  @type({ map: FaunaEntity }) fauna: MapSchema<FaunaEntity> = new MapSchema<FaunaEntity>();
  @type({ map: NestState }) nests: MapSchema<NestState> = new MapSchema<NestState>();
  @type({ map: PetState }) pets: MapSchema<PetState> = new MapSchema<PetState>();
  @type({ map: VendorGrudgeState }) vendorGrudges: MapSchema<VendorGrudgeState> = new MapSchema<VendorGrudgeState>();
  @type(ServerRunStateSchema) serverRun: ServerRunStateSchema = new ServerRunStateSchema();
  @type({ map: SpecialEntitySchema }) specialEntities: MapSchema<SpecialEntitySchema> = new MapSchema<SpecialEntitySchema>();
  @type('number') serverTime: number = Date.now();
  @type('string') mapId: string = DEFAULT_MAP_ID;
  @type('number') tick: number = 0;
  @type('string') timeOfDay: string = 'golden_hour';
  @type('string') weather: string = 'clear';
}
