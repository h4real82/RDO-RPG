import type { PairPosition, PlayerMountState } from './playerModels.js';
import type { NpcPatrolRoute, NpcTrack } from './simulation/NpcPatrol.js';

export const TACTICAL_MAP_ID = 'valentine';
export const TACTICAL_PROTOCOL_VERSION = 1;
export const TACTICAL_REQUEST = 'request_tactical_snapshot';
export const TACTICAL_SNAPSHOT = 'tactical_snapshot';
export const TACTICAL_DELTA = 'tactical_delta';
export const TACTICAL_STREAMS = ['npcs', 'activities'] as const;

export interface TacticalScope {
  mapId: string;
  roomId: string;
  profileRevisionId: string;
}

export type TacticalStream = typeof TACTICAL_STREAMS[number];

export interface TacticalActivityEntry {
  id: string;
  position: PairPosition;
  expiresAtMs?: number;
}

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
