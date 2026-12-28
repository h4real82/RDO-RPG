import type { TacticalActivityMarker } from './TacticalActivityLayer';

export interface TacticalPulse {
  id: string;
  x: number;
  y: number;
  z: number;
  startedAtMs: number;
  expiresAtMs: number;
  kind: 'event' | 'activity';
}

export interface TacticalHeatmapGrid {
  minX: number;
  minZ: number;
  cellSize: number;
  columns: number;
  rows: number;
  values: Float32Array;
  maxValue: number;
  revision: number;
}

export interface AccumulatorScope {
  roomId: string;
  profileRevisionId: string;
  generation: number;
}

const DEFAULT_CELL_SIZE = 12;
const DEFAULT_HALF_LIFE_MS = 30_000;
const PULSE_DURATION_MS = 2_600;
const MIN_HEAT = 0.01;

/**
 * Aggregates scoped tactical activity transitions and active events into a bounded XZ heatmap
 * and one-shot event start pulses. Individual player movement is never tracked.
 */
export class TacticalActivityAccumulator {
  private readonly seenKeys = new Set<string>();
  private readonly pulses = new Map<string, TacticalPulse>();
  private readonly grid: Float32Array;
  private readonly minX: number;
  private readonly minZ: number;
  private readonly maxX: number;
  private readonly maxZ: number;
  private readonly cellSize: number;
  private readonly columns: number;
  private readonly rows: number;
  private readonly halfLifeMs: number;
  private scopeKey = '';
  private lastTickMs?: number;
  private revision = 0;

  constructor(bounds: {
    minX: number;
    minZ: number;
    maxX: number;
    maxZ: number;
    cellSize?: number;
    halfLifeMs?: number;
  }) {
    this.minX = bounds.minX;
    this.minZ = bounds.minZ;
    this.maxX = bounds.maxX;
    this.maxZ = bounds.maxZ;
    this.cellSize = Math.max(4, bounds.cellSize ?? DEFAULT_CELL_SIZE);
    this.halfLifeMs = Math.max(1_000, bounds.halfLifeMs ?? DEFAULT_HALF_LIFE_MS);
    this.columns = Math.max(1, Math.ceil((this.maxX - this.minX) / this.cellSize));
    this.rows = Math.max(1, Math.ceil((this.maxZ - this.minZ) / this.cellSize));
    this.grid = new Float32Array(this.columns * this.rows);
  }

  reset(): void {
    this.seenKeys.clear();
    this.pulses.clear();
    this.grid.fill(0);
    this.lastTickMs = undefined;
    this.revision++;
  }

  ingest(
    scope: AccumulatorScope | undefined,
    markers: readonly TacticalActivityMarker[],
    nowMs: number,
    options?: { reducedMotion?: boolean; visibleEvents?: boolean; visibleMinigames?: boolean },
  ): void {
    const nextScope = scope ? `${scope.roomId}|${scope.profileRevisionId}|${scope.generation}` : '';
    if (nextScope !== this.scopeKey) {
      this.scopeKey = nextScope;
      this.reset();
    }
    if (!nextScope) return;

    this.decay(nowMs);

    const visibleEvents = options?.visibleEvents ?? true;
    const visibleMinigames = options?.visibleMinigames ?? true;
    const reducedMotion = Boolean(options?.reducedMotion);

    for (const marker of markers) {
      const { x, y, z } = marker.offer.position;
      if (visibleMinigames && marker.status === 'inProgress') {
        const key = `activity:${marker.offer.id}:inProgress`;
        if (!this.seenKeys.has(key)) {
          this.seenKeys.add(key);
          this.addHeat(x, z, 0.75);
          if (!reducedMotion) {
            this.pulses.set(key, {
              id: key,
              x,
              y,
              z,
              startedAtMs: nowMs,
              expiresAtMs: nowMs + PULSE_DURATION_MS,
              kind: 'activity',
            });
          }
        } else {
          // Sustain low heat while the activity stays live so the heatmap reflects ongoing load.
          this.addHeat(x, z, 0.04);
        }
      }

      if (visibleEvents) {
        for (const event of marker.events) {
          if (event.expiresAtMs !== undefined && event.expiresAtMs <= nowMs) continue;
          const seqKey = `event:${event.id}:${event.startsAtMs}`;
          if (!this.seenKeys.has(seqKey)) {
            this.seenKeys.add(seqKey);
            this.addHeat(x, z, 1.0);
            if (!reducedMotion) {
              this.pulses.set(seqKey, {
                id: seqKey,
                x,
                y,
                z,
                startedAtMs: nowMs,
                expiresAtMs: Math.min(nowMs + PULSE_DURATION_MS, event.expiresAtMs ?? nowMs + PULSE_DURATION_MS),
                kind: 'event',
              });
            }
          }
        }
      }
    }

    for (const [id, pulse] of this.pulses) {
      if (reducedMotion || pulse.expiresAtMs <= nowMs) {
        this.pulses.delete(id);
      }
    }
  }

  readPulses(nowMs: number, reducedMotion = false): readonly {
    id: string;
    x: number;
    y: number;
    z: number;
    progress: number;
    kind: 'event' | 'activity';
  }[] {
    if (reducedMotion) return [];
    const active: { id: string; x: number; y: number; z: number; progress: number; kind: 'event' | 'activity' }[] = [];
    for (const pulse of this.pulses.values()) {
      const span = Math.max(1, pulse.expiresAtMs - pulse.startedAtMs);
      const progress = (nowMs - pulse.startedAtMs) / span;
      if (progress >= 0 && progress <= 1) {
        active.push({ id: pulse.id, x: pulse.x, y: pulse.y, z: pulse.z, progress, kind: pulse.kind });
      }
    }
    return active;
  }

  readHeatmap(): TacticalHeatmapGrid {
    let maxValue = 0;
    for (let i = 0; i < this.grid.length; i++) {
      if (this.grid[i] > maxValue) maxValue = this.grid[i];
    }
    return {
      minX: this.minX,
      minZ: this.minZ,
      cellSize: this.cellSize,
      columns: this.columns,
      rows: this.rows,
      values: this.grid,
      maxValue,
      revision: this.revision,
    };
  }

  private decay(nowMs: number): void {
    if (this.lastTickMs === undefined) {
      this.lastTickMs = nowMs;
      return;
    }
    const elapsed = Math.max(0, nowMs - this.lastTickMs);
    if (elapsed === 0) return;
    this.lastTickMs = nowMs;
    const factor = Math.pow(0.5, elapsed / this.halfLifeMs);
    let changed = false;
    for (let i = 0; i < this.grid.length; i++) {
      if (this.grid[i] <= 0) continue;
      const next = this.grid[i] * factor;
      this.grid[i] = next < MIN_HEAT ? 0 : next;
      changed = true;
    }
    if (changed) this.revision++;
  }

  private addHeat(x: number, z: number, weight: number): void {
    const col = Math.floor((x - this.minX) / this.cellSize);
    const row = Math.floor((z - this.minZ) / this.cellSize);
    if (col < 0 || col >= this.columns || row < 0 || row >= this.rows) return;
    // Small 3x3 Gaussian splat so hotspots read smoothly instead of single hard squares.
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const nr = row + dr;
        const nc = col + dc;
        if (nr < 0 || nr >= this.rows || nc < 0 || nc >= this.columns) continue;
        const falloff = dr === 0 && dc === 0 ? 1 : (dr === 0 || dc === 0 ? 0.55 : 0.3);
        const idx = nr * this.columns + nc;
        this.grid[idx] = Math.min(4, this.grid[idx] + weight * falloff);
      }
    }
    this.revision++;
  }
}
