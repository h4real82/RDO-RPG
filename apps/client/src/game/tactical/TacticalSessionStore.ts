import { TACTICAL_ACTIVITY_STATUSES, TACTICAL_NPC_PATROLS, TACTICAL_PROTOCOL_VERSION, TACTICAL_STREAMS,
  tacticalAnchorId, tacticalEntryId } from '@rdo-rpg/shared';
import type {
  NpcPatrolRoute, NpcTrack, PairPosition, PlayerMountState, TacticalDelta, TacticalEntry, TacticalPlayerPin, TacticalScope,
  TacticalActivityEntry, TacticalSnapshot, TacticalStream,
} from '@rdo-rpg/shared';

type Pin = Omit<TacticalPlayerPin, 'local'>;
type StreamState = { seq: number; serverTimeMs: number; entries: readonly TacticalEntry[] };

export interface TacticalSessionView {
  scope?: TacticalScope;
  generation: number;
  status: 'unbound' | 'refreshing' | 'ready';
  players: readonly TacticalPlayerPin[];
  streams?: Readonly<Record<TacticalStream, StreamState>>;
}

export function tacticalGeometryKey(manifestDigest: string, publications: Record<string, string>, baseOnly = false): string {
  return JSON.stringify([manifestDigest, baseOnly, Object.entries(publications).sort(([a], [b]) => a.localeCompare(b))]);
}

export function tacticalPlayerPin(id: string, { x, y, z, yaw }: PairPosition & { yaw: number }, mountState: PlayerMountState): Pin {
  return { id, x, y, z, heading: yaw, mountState };
}

const validSequence = (seq: number) => Number.isSafeInteger(seq) && seq >= 0;
function validEntry(stream: TacticalStream, entry?: TacticalEntry): entry is TacticalEntry {
  if (!entry || typeof entry !== 'object') return false;
  if ('npcId' in entry) {
    return stream === 'npcs' && !!entry.npcId && !!entry.routeId && !!entry.pose
      && (entry.action === 'patrol' || entry.action === 'idle')
      && [entry.pose.x, entry.pose.z, entry.pose.heading, entry.routeVersion,
        entry.startedAtMs, entry.serverTimeMs, entry.expiresAtMs].every(Number.isFinite)
      && entry.startedAtMs <= entry.serverTimeMs && entry.serverTimeMs < entry.expiresAtMs;
  }
  if (stream !== 'activities' || !entry.id) return false;
  const anchor = entry.anchorRef;
  const id = (value: unknown) => typeof value === 'string' && /^[a-z0-9-]+$/.test(value);
  if (!(anchor?.kind === 'poi' && id(anchor.poiId)
    || anchor?.kind === 'action' && [anchor.buildingId, anchor.floorId, anchor.actionId].every(id))) return false;
  if (entry.kind === 'activity') return entry.id === tacticalAnchorId(anchor) && id(entry.gameId) && id(entry.variantId)
    && TACTICAL_ACTIVITY_STATUSES.includes(entry.status) && Number.isFinite(entry.updatedAtMs)
    && (entry.expiresAtMs === undefined || Number.isFinite(entry.expiresAtMs) && entry.expiresAtMs > entry.updatedAtMs);
  return entry.kind === 'event' && entry.visibility === 'room'
    && (entry.eventKind === 'minigame-round' || entry.eventKind === 'town-state')
    && Number.isFinite(entry.startsAtMs) && Number.isFinite(entry.expiresAtMs) && entry.startsAtMs < entry.expiresAtMs;
}

function approvedRoutes(routes?: readonly NpcPatrolRoute[]): readonly NpcPatrolRoute[] {
  if (!Array.isArray(routes)) return [];
  return TACTICAL_NPC_PATROLS.filter(route => routes.some(candidate => candidate?.id === route.id
    && candidate.npcId === route.npcId && candidate.version === route.version
    && candidate.idleMs === route.idleMs && candidate.speed === route.speed
    && Array.isArray(candidate.waypoints) && candidate.waypoints.length === route.waypoints.length
    && route.waypoints.every(({ x, z }, i) => candidate.waypoints[i]?.x === x && candidate.waypoints[i]?.z === z)));
}

let nextGeneration = 0;

export class TacticalSessionStore {
  private scope?: TacticalScope;
  private generation = 0;
  private status: TacticalSessionView['status'] = 'unbound';
  private streams?: Record<TacticalStream, StreamState>;
  private requestSnapshot?: () => void;
  private npcRoutes: readonly NpcPatrolRoute[] = [];
  private clockOffset = 0;

  constructor(private readonly localPlayer: () => Pin | undefined, private readonly remotePlayers: () => readonly Pin[],
    private readonly monotonicNow = () => performance.now()) {}

  begin(scope: TacticalScope, requestSnapshot: (() => void) | undefined): number {
    this.scope = scope;
    this.generation = ++nextGeneration;
    this.requestSnapshot = requestSnapshot;
    this.streams = undefined;
    this.npcRoutes = [];
    this.status = requestSnapshot ? 'refreshing' : 'ready';
    return this.generation;
  }

  suspend(): void {
    this.generation = ++nextGeneration;
    this.requestSnapshot = undefined;
    this.streams = undefined;
    this.npcRoutes = [];
    this.status = this.scope ? 'refreshing' : 'unbound';
  }

  leave(): void {
    this.scope = undefined;
    this.suspend();
  }

  snapshot(generation: number, message: TacticalSnapshot): void {
    if (!this.requestSnapshot || this.status !== 'refreshing' || !this.matches(generation, message)) return;
    if (!TACTICAL_STREAMS.every(stream => {
      const state = message.streams?.[stream];
      return state && validSequence(state.seq) && Array.isArray(state.entries) && state.entries.every(entry => validEntry(stream, entry));
    })) return;

    const state = (stream: TacticalStream) => ({ ...message.streams[stream], serverTimeMs: message.serverTimeMs });
    this.streams = { npcs: state('npcs'), activities: state('activities') };
    this.npcRoutes = approvedRoutes(message.npcRoutes);
    this.clockOffset = message.serverTimeMs - this.monotonicNow();
    this.status = 'ready';
  }

  delta(generation: number, message: TacticalDelta): void {
    if (!this.streams || !this.matches(generation, message) || !TACTICAL_STREAMS.includes(message.stream)
      || !validSequence(message.seq)) return;
    const current = this.streams[message.stream];
    if (message.seq <= current.seq) return;
    if (message.seq !== current.seq + 1) {
      this.streams = undefined;
      this.npcRoutes = [];
      this.status = 'refreshing';
      this.requestSnapshot?.();
      return;
    }

    const patch = message.patch;
    let entries: readonly TacticalEntry[];
    if (patch?.op === 'remove' && patch.id) {
      entries = current.entries.filter(entry => tacticalEntryId(entry) !== patch.id);
    } else if (patch?.op === 'upsert' && validEntry(message.stream, patch.entry)) {
      const id = tacticalEntryId(patch.entry);
      entries = [...current.entries.filter(entry => tacticalEntryId(entry) !== id), patch.entry];
    } else {
      return;
    }
    this.streams = { ...this.streams, [message.stream]: { entries, seq: message.seq, serverTimeMs: message.serverTimeMs } };
    this.clockOffset = Math.max(this.clockOffset, message.serverTimeMs - this.monotonicNow());
  }

  readNpcSource() {
    if (!this.streams || !this.npcRoutes.length) return undefined;
    return { routes: this.npcRoutes, serverTimeMs: this.monotonicNow() + this.clockOffset,
      tracks: this.streams.npcs.entries.filter((entry): entry is NpcTrack => 'npcId' in entry) };
  }

  readActivitySource() {
    if (!this.streams) return undefined;
    return { serverTimeMs: this.monotonicNow() + this.clockOffset,
      entries: this.streams.activities.entries as readonly TacticalActivityEntry[] };
  }

  read(): TacticalSessionView {
    const players: TacticalPlayerPin[] = [];
    if (this.status === 'ready') {
      const local = this.localPlayer();
      if (local) players.push({ ...local, local: true });
      if (this.requestSnapshot) for (const peer of this.remotePlayers()) players.push({ ...peer, local: false });
    }
    return { scope: this.scope, generation: this.generation, status: this.status, players, streams: this.streams };
  }

  private matches(generation: number, message?: TacticalSnapshot | TacticalDelta): boolean {
    const scope = message?.scope;
    return Boolean(this.scope && scope && generation === this.generation
      && message?.version === TACTICAL_PROTOCOL_VERSION && Number.isFinite(message.serverTimeMs)
      && scope.mapId === this.scope.mapId && scope.roomId === this.scope.roomId
      && scope.profileRevisionId === this.scope.profileRevisionId);
  }
}
