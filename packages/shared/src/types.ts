import { Direction } from './constants.js';

export interface MoveIntentMessage {
  x: number;
  y: number;
  vx: number;
  vy: number;
  heading?: number;
  direction?: Direction;
  targetX?: number;
  targetY?: number;
  isMoving: boolean;
  isSprinting?: boolean;
  clientTimestamp: number;
}

export interface InteractMessage {
  targetX: number;
  targetY: number;
}

export interface AttackMessage {
  targetId?: string;
  direction?: Direction;
}

export interface ChatMessagePayload {
  message: string;
}

export interface DiscordAuthPayload {
  code?: string;
  token?: string;
  discordId?: string;
  username?: string;
  avatar?: string;
}

export interface ItemDefinition {
  id: string;
  name: string;
  description: string;
  type: string;
  icon: string;
  stackable: boolean;
  maxStack: number;
  effects?: {
    healHp?: number;
    healMp?: number;
    attackBonus?: number;
    defenseBonus?: number;
  };
}

export interface MapLayerData {
  name: string;
  data: number[];
  width: number;
  height: number;
  collision?: boolean;
}

export interface MapData {
  id: string;
  name: string;
  width: number;
  height: number;
  tileSize: number;
  layers: MapLayerData[];
  collisionLayer: number[]; // 0 = walkable, 1 = solid
}

export interface POIDefinition {
  id: string;
  name: string;
  category: 'saloon' | 'sheriff' | 'store' | 'doctor' | 'stable' | 'travel' | 'church' | 'station';
  x: number;
  y: number;
  radius: number;
  promptText: string;
  icon: string;
  description: string;
}

export interface PetCommandPayload {
  petId: string;
  command: 'follow' | 'stay' | 'hunt' | 'snuggle_npc';
  targetNpcId?: string;
}

export interface EagleShotPayload {
  eagleEntityId: string;
  shooterSessionId?: string;
  hitLocation: { x: number; y: number; z: number };
}

export interface VendorIntimidatePayload {
  vendorId: string;
  weaponDrawn: boolean;
  aiming: boolean;
}

export interface WhistleCompanionPayload {
  callerSessionId: string;
  lootLocation?: { x: number; y: number; z: number };
}

export interface CatGangFatalityPayload {
  casterSessionId: string;
  targetEntityId: string;
}

export interface NestInteractPayload {
  nestId: string;
  action: 'inspect' | 'plunder';
}

export interface AssassinationPayload {
  victimSessionId: string;
  vendorId: string;
  weapon: 'switchblade' | 'shotgun';
}

export interface FaunaZoneState {
  zoneId: string;
  rodentDensity: number;
  birdDensity: number;
  strayCatCount: number;
}

export interface ServerRunStateData {
  runId: string;
  copKillCountStation: number;
  cocainePriceModifier: number;
  cityHygieneLevel: number;
  activeCatCountInSaloon: number;
  chaosIndex: number;
  createdAt: number;
  updatedAt: number;
}

export interface EconomyTransactionPayload {
  dealerId: 'mexican_station_dealer';
  itemId: 'contraband_cocaine';
  calculatedPrice: number;
  buyerCharacterId: string;
}

export interface FecesActionPayload {
  action: 'pickup' | 'throw' | 'dunk_face';
  actorSessionId: string;
  targetEntityId?: string;
  velocity?: { x: number; y: number; z: number };
}

export interface GizmoAddictStateData {
  id: string;
  substanceLevel: number; // 0..100 (0 = sober withdrawal coma)
  sleepingLocation: 'stable' | 'cinema' | 'street';
  isComatose: boolean;
  heldByPlayerSessionId: string | null;
}

export interface GremlinStateData {
  aggressionLevel: number;
  hasLearnedFirearms: boolean;
  targetEntityId: string | null;
  currentWeapon: 'claws' | 'dynamite' | 'dual_revolvers';
  isMounted: boolean;
  activeMountId: string | null;
  bloodlustScore: number;
}

export interface CareBearStateData {
  id: string;
  beaconActive: boolean;
  beamTargetAngle: number;
  saloonRageLevel: number;
}

export interface AlfStateData {
  id: string;
  state: 'inactive' | 'approaching' | 'saloon_breach' | 'cat_feeding_frenzy' | 'saloon_smash' | 'burp_and_retreat';
  position: { x: number; y: number; z: number };
  catsDevoured: number;
  targetCatId: string | null;
}

export interface GSG9SquadStateData {
  squadId: string;
  targetGremlinId: string;
  formation: 'bounding_overwatch' | 'stack_breach' | 'suppression_fire';
  operativesAlive: number;
  reinforcementsPending: number;
  spawnEdgeCoord: { x: number; y: number; z: number };
}

export interface CleanerBribePayload {
  cleanerNpcId: string;
  bribeAmount: number;
}

export interface CinemaSyncMessage {
  action: 'play' | 'pause' | 'seek' | 'change_movie';
  movieId: string;
  timestamp: number;
  actorSessionId?: string;
}

export interface WaypointUpdateMessage {
  x: number;
  z: number;
  active: boolean;
  label?: string;
  senderSessionId?: string;
}

export interface CornholeActionPayload {
  action: 'throw' | 'reset';
  force?: number;
  angle?: number;
  spin?: number;
  actorSessionId?: string;
}



