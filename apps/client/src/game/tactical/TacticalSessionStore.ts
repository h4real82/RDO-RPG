import { TACTICAL_PROTOCOL_VERSION, TACTICAL_STREAMS } from '@rdo-rpg/shared';
import type {
  PairPosition, PlayerMountState, TacticalDelta, TacticalEntry, TacticalPlayerPin, TacticalScope, TacticalSnapshot, TacticalStream,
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
const validEntry = (entry?: TacticalEntry) => Boolean(entry?.id && entry.position
  && [entry.position.x, entry.position.y, entry.position.z].every(Number.isFinite)
  && (entry.expiresAtMs === undefined || Number.isFinite(entry.expiresAtMs)));

let nextGeneration = 0;

export class TacticalSessionStore {
  private scope?: TacticalScope;
  private generation = 0;
  private status: TacticalSessionView['status'] = 'unbound';
  private streams?: Record<TacticalStream, StreamState>;
  private requestSnapshot?: () => void;

  constructor(private readonly localPlayer: () => Pin | undefined, private readonly remotePlayers: () => readonly Pin[]) {}

  begin(scope: TacticalScope, requestSnapshot: (() => void) | undefined): number {
    this.scope = scope;
    this.generation = ++nextGeneration;
    this.requestSnapshot = requestSnapshot;
    this.streams = undefined;
    this.status = requestSnapshot ? 'refreshing' : 'ready';
    return this.generation;
  }

  suspend(): void {
    this.generation = ++nextGeneration;
    this.requestSnapshot = undefined;
    this.streams = undefined;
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
      return state && validSequence(state.seq) && Array.isArray(state.entries) && state.entries.every(validEntry);
    })) return;

    const state = (stream: TacticalStream) => ({ ...message.streams[stream], serverTimeMs: message.serverTimeMs });
    this.streams = { npcs: state('npcs'), activities: state('activities') };
    this.status = 'ready';
  }

  delta(generation: number, message: TacticalDelta): void {
    if (!this.streams || !this.matches(generation, message) || !TACTICAL_STREAMS.includes(message.stream)
      || !validSequence(message.seq)) return;
    const current = this.streams[message.stream];
    if (message.seq <= current.seq) return;
    if (message.seq !== current.seq + 1) {
      this.streams = undefined;
      this.status = 'refreshing';
      this.requestSnapshot?.();
      return;
    }

    const patch = message.patch;
    let entries: readonly TacticalEntry[];
    if (patch?.op === 'remove' && patch.id) {
      entries = current.entries.filter(entry => entry.id !== patch.id);
    } else if (patch?.op === 'upsert' && validEntry(patch.entry)) {
      entries = [...current.entries.filter(entry => entry.id !== patch.entry.id), patch.entry];
    } else {
      return;
    }
    this.streams = { ...this.streams, [message.stream]: { entries, seq: message.seq, serverTimeMs: message.serverTimeMs } };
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
