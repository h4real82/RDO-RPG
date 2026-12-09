import { TACTICAL_PROTOCOL_VERSION } from '@rdo-rpg/shared';
import type { TacticalDelta, TacticalEntry, TacticalPatch, TacticalScope, TacticalSnapshot, TacticalStream } from '@rdo-rpg/shared';

type Stream = { seq: number; entries: Map<string, TacticalEntry> };
const empty = (): Stream => ({ seq: 0, entries: new Map() });

/** One authoritative stream per layer and room. Only room code publishes changes. */
export class TacticalRoomStreams {
  private readonly streams: Record<TacticalStream, Stream> = { npcs: empty(), activities: empty() };

  constructor(private readonly scope: TacticalScope, private readonly broadcast: (delta: TacticalDelta) => void) {}

  snapshot(): TacticalSnapshot {
    const read = ({ seq, entries }: Stream) => ({ seq, entries: [...entries.values()] });
    return {
      version: TACTICAL_PROTOCOL_VERSION, scope: this.scope, serverTimeMs: Date.now(),
      streams: { npcs: read(this.streams.npcs), activities: read(this.streams.activities) },
    };
  }

  publish(stream: TacticalStream, patch: TacticalPatch): void {
    const state = this.streams[stream];
    if (patch.op === 'upsert') state.entries.set(patch.entry.id, patch.entry);
    else if (!state.entries.delete(patch.id)) return;
    this.broadcast({
      version: TACTICAL_PROTOCOL_VERSION, scope: this.scope, stream, seq: ++state.seq, serverTimeMs: Date.now(), patch,
    });
  }
}
