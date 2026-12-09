import { TACTICAL_PROTOCOL_VERSION, tacticalEntryId } from '@rdo-rpg/shared';
import type { TacticalDelta, TacticalEntry, TacticalPatch, TacticalScope, TacticalSnapshot, TacticalStream } from '@rdo-rpg/shared';
import type { TacticalNpcProjection } from './TacticalNpcProjection';

type Stream = { seq: number; entries: Map<string, TacticalEntry> };
const empty = (): Stream => ({ seq: 0, entries: new Map() });

/** One authoritative stream per layer and room. Only room code publishes changes. */
export class TacticalRoomStreams {
  private readonly streams: Record<TacticalStream, Stream> = { npcs: empty(), activities: empty() };

  constructor(
    private readonly scope: TacticalScope,
    private readonly broadcast: (delta: TacticalDelta) => void,
    private readonly npcs?: TacticalNpcProjection,
    private readonly now = Date.now,
  ) {}

  snapshot(): TacticalSnapshot {
    const read = ({ seq, entries }: Stream) => ({ seq, entries: [...entries.values()] });
    const serverTimeMs = this.now();
    const npcs = read(this.streams.npcs);
    if (this.npcs) npcs.entries = this.npcs.snapshot(serverTimeMs);
    return {
      version: TACTICAL_PROTOCOL_VERSION, scope: this.scope, serverTimeMs,
      streams: { npcs, activities: read(this.streams.activities) },
      npcRoutes: this.npcs?.routes,
    };
  }

  publish(stream: TacticalStream, patch: TacticalPatch): void {
    const state = this.streams[stream];
    if (patch.op === 'upsert') state.entries.set(tacticalEntryId(patch.entry), patch.entry);
    else if (!state.entries.delete(patch.id)) return;
    this.broadcast({
      version: TACTICAL_PROTOCOL_VERSION, scope: this.scope, stream, seq: ++state.seq, serverTimeMs: this.now(), patch,
    });
  }
}
