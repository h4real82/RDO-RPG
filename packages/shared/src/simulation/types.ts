/**
 * Town Simulation System Types - SSOT for Singleplayer & Admin Logic Console
 */

export type OfficerStatus = 'active' | 'dead' | 'respawning';

export interface PoliceOfficerState {
  id: string;
  name: string;
  badgeNumber: string;
  routeId: string;
  status: OfficerStatus;
  deathCount: number;
  currentLadderIndex: number;
  respawnRemainingSec: number;
  activeServiceSecondsWithoutIncident: number;
  peaceRadiusMeters: number;
  position: { x: number; y: number; z: number };
}

export interface PoliceSystemState {
  protectionLevel: number; // 0 - 100%
  officers: PoliceOfficerState[];
  respawnLadderMinutes: number[]; // [1, 2, 4, 8, 16, 32, 64]
}

export interface ChaosPenalties {
  policePenalty: number;
  drunkNpcPenalty: number;
  aggressiveNpcPenalty: number;
  specialFiguresPenalty: number;
}

export interface ChaosSystemState {
  chaosLevel: number; // 0 - 100%
  penalties: ChaosPenalties;
  activeSpecialFigures: string[];
}

export interface BuildingRepairTicket {
  ticketId: string;
  buildingId: string;
  queuedAtTimestamp: number;
  healthWhenQueued: number;
  targetHealth: number;
  status: 'queued' | 'in_progress' | 'completed';
}

export interface ConstructionWorkerDef {
  id: string;
  name: string;
  role: 'carpenter' | 'foreman' | 'helper';
  assetSlug: string;
}

export interface RepairTeamState {
  workers: ConstructionWorkerDef[];
  activeTicketId: string | null;
  workProgressSeconds: number;
  requiredSeconds: number;
  status: 'idle' | 'repairing' | 'traveling';
}

export interface BuildingSystemState {
  buildingHealth: Record<string, number>; // 0 - 100% per buildingId
  buildingCleanliness: Record<string, number>; // 0 - 100% per buildingId
  repairQueue: BuildingRepairTicket[];
  repairTeam: RepairTeamState;
}

export interface DeliveryWagonState {
  status: 'idle' | 'en_route' | 'unloading';
  currentRoute: string;
  nextDeliverySeconds: number;
  destinationShop: string;
  cargoTypes: string[];
}

export interface TrainDeliveryState {
  status: 'waiting' | 'arriving' | 'unloading_station' | 'departed';
  nextTrainSeconds: number;
  unloadingDurationSeconds: number;
  unloadingRemainingSeconds: number;
  cargoManifest: string[];
}

export interface TradePrices {
  regularGoodsMultiplier: number;
  contrabandMultiplier: number;
}

export interface TradeSystemState {
  tradeIndex: number; // 0 - 100%
  deliveryWagon: DeliveryWagonState;
  trainDelivery: TrainDeliveryState;
  prices: TradePrices;
}

export interface VenueVisitorsDistribution {
  smithfieldsSaloon: number;
  keanesSaloon: number;
  cinemaTent: number;
}

export interface SocialSystemState {
  socialHarmony: number; // 0 - 100%
  venueVisitors: VenueVisitorsDistribution;
  trainPassengersQueue: number;
  drunkCount: number;
  aggressiveCount: number;
  aggressionThreshold: number; // e.g. 40
}

export interface CorpseCleanupTicket {
  ticketId: string;
  corpseId: string;
  location: { x: number; y: number; z: number };
  queuedAtTimestamp: number;
  status: 'pending' | 'in_transit' | 'collected';
}

export interface UndertakerState {
  id: string;
  name: string;
  status: 'idle' | 'hauling' | 'disposing';
  activeTicketId: string | null;
  haulingRemainingSeconds?: number;
}

export interface CleanlinessSystemState {
  townCleanliness: number; // 0 - 100%
  corpseCount: number;
  dirtyDishesCount: number;
  mountWasteCount?: number;
  verminCount: number;
  corpseQueue: CorpseCleanupTicket[];
  undertaker: UndertakerState;
}

export interface TownSimulationState {
  version: number;
  timestamp: number;
  police: PoliceSystemState;
  chaos: ChaosSystemState;
  buildings: BuildingSystemState;
  trade: TradeSystemState;
  social: SocialSystemState;
  cleanliness: CleanlinessSystemState;
}
