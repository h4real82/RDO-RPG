import type { PairPosition, PlayerMountState } from './playerModels.js';
import type { NpcPatrolRoute, NpcTrack } from './simulation/NpcPatrol.js';

export const TACTICAL_MAP_ID = 'valentine';
export const TACTICAL_PROTOCOL_VERSION = 1;
export const TACTICAL_REQUEST = 'request_tactical_snapshot';
export const TACTICAL_SNAPSHOT = 'tactical_snapshot';
export const TACTICAL_DELTA = 'tactical_delta';
export const TACTICAL_RACE_REQUEST = 'request_tactical_race';
export const TACTICAL_RACE_GRANT = 'tactical_race_grant';
export const TACTICAL_STREAMS = ['npcs', 'activities'] as const;

export interface TacticalScope {
  mapId: string;
  roomId: string;
  profileRevisionId: string;
}

export type TacticalStream = typeof TACTICAL_STREAMS[number];

export type TacticalAnchorRef =
  | { kind: 'action'; buildingId: string; floorId: string; actionId: string }
  | { kind: 'poi'; poiId: string };

export function tacticalAnchorId(anchor: TacticalAnchorRef): string {
  return anchor.kind === 'action'
    ? `action:${anchor.buildingId}/${anchor.floorId}/${anchor.actionId}`
    : `poi:${anchor.poiId}`;
}

export interface TacticalOfferRef {
  id: string;
  gameId: string;
  variantId: string;
  anchorRef: TacticalAnchorRef;
}

const stableRaceAnchor = { kind: 'action', buildingId: 'val-03-stable-ext', floorId: 'ground', actionId: 'horse-dealer' } as const;
export const TACTICAL_STABLE_RACE: TacticalOfferRef = {
  id: tacticalAnchorId(stableRaceAnchor), gameId: 'horse-race', variantId: 'stable-menu', anchorRef: stableRaceAnchor,
};

export const TACTICAL_ACTIVITY_STATUSES = ['available', 'inProgress', 'unavailable', 'unknown'] as const;
export interface TacticalActivity extends TacticalOfferRef {
  kind: 'activity';
  status: typeof TACTICAL_ACTIVITY_STATUSES[number];
  updatedAtMs: number;
  expiresAtMs?: number;
}

export interface TacticalEvent {
  kind: 'event';
  id: string;
  eventKind: 'minigame-round' | 'town-state';
  anchorRef: TacticalAnchorRef;
  startsAtMs: number;
  expiresAtMs: number;
  visibility: 'room' | 'personal';
}

export type TacticalActivityEntry = TacticalActivity | TacticalEvent;
export type TacticalEntry = TacticalActivityEntry | NpcTrack;

export function tacticalEntryId(entry: TacticalEntry): string {
  return 'npcId' in entry ? entry.npcId : entry.id;
}

export interface TacticalPlayerPin extends PairPosition {
  id: string;
  heading: number;
  mountState: PlayerMountState;
  local: boolean;
}

export type TacticalPatch = { op: 'upsert'; entry: TacticalEntry } | { op: 'remove'; id: string };

interface TacticalMessage {
  version: typeof TACTICAL_PROTOCOL_VERSION;
  scope: TacticalScope;
  serverTimeMs: number;
}

export interface TacticalSnapshot extends TacticalMessage {
  streams: Record<TacticalStream, { seq: number; entries: readonly TacticalEntry[] }>;
  npcRoutes?: readonly NpcPatrolRoute[];
}

export interface TacticalDelta extends TacticalMessage {
  stream: TacticalStream;
  seq: number;
  patch: TacticalPatch;
}
