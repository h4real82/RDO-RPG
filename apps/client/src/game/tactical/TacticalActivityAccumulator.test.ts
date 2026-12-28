import { describe, expect, it } from 'vitest';
import { TacticalActivityAccumulator } from './TacticalActivityAccumulator';
import type { TacticalActivityMarker } from './TacticalActivityLayer';

function makeMarker(overrides: Partial<TacticalActivityMarker> = {}): TacticalActivityMarker {
  return {
    offer: {
      id: 'poi:stable-race',
      gameId: 'horse-race',
      variantId: 'standard',
      anchorRef: { kind: 'poi', poiId: 'stable-race' },
      label: 'Pferderennen',
      position: { x: -250, y: 120, z: -650 },
      catalogAvailable: true,
    },
    status: 'available',
    personal: false,
    events: [],
    ...overrides,
  };
}

const scopeA = { roomId: 'room-a', profileRevisionId: 'rev-1', generation: 1 };
const scopeB = { roomId: 'room-b', profileRevisionId: 'rev-1', generation: 2 };

describe('TacticalActivityAccumulator (RDO-37)', () => {
  it('deduplicates event start pulses and decays heatmap over time', () => {
    const acc = new TacticalActivityAccumulator({ minX: -320, minZ: -720, maxX: -180, maxZ: -580, cellSize: 12, halfLifeMs: 10_000 });
    const marker = makeMarker({
      status: 'inProgress',
      events: [{
        kind: 'event',
        id: 'evt-1',
        eventKind: 'minigame-round',
        anchorRef: { kind: 'poi', poiId: 'stable-race' },
        startsAtMs: 0,
        expiresAtMs: 20_000,
        visibility: 'room',
      }],
    });

    acc.ingest(scopeA, [marker], 1_000, { reducedMotion: false });
    const firstMax = acc.readHeatmap().maxValue;
    expect(firstMax).toBeGreaterThan(0);
    expect(acc.readPulses(1_200, false).length).toBe(2);

    acc.ingest(scopeA, [marker], 1_500, { reducedMotion: false });
    expect(acc.readPulses(1_600, false).length).toBe(2);

    acc.ingest(scopeA, [], 21_000, { reducedMotion: false });
    expect(acc.readHeatmap().maxValue).toBeLessThan(firstMax * 0.35);
    expect(acc.readPulses(21_000, false)).toHaveLength(0);
  });

  it('resets heatmap and pulses on scope change / reconnect', () => {
    const acc = new TacticalActivityAccumulator({ minX: -320, minZ: -720, maxX: -180, maxZ: -580 });
    acc.ingest(scopeA, [makeMarker({ status: 'inProgress' })], 1_000);
    expect(acc.readHeatmap().maxValue).toBeGreaterThan(0);

    acc.ingest(scopeB, [], 2_000);
    expect(acc.readHeatmap().maxValue).toBe(0);
    expect(acc.readPulses(2_000, false)).toHaveLength(0);
  });

  it('respects visibility filters and emits static state under reduced motion', () => {
    const acc = new TacticalActivityAccumulator({ minX: -320, minZ: -720, maxX: -180, maxZ: -580 });
    const marker = makeMarker({
      status: 'inProgress',
      events: [{
        kind: 'event',
        id: 'evt-2',
        eventKind: 'minigame-round',
        anchorRef: { kind: 'poi', poiId: 'stable-race' },
        startsAtMs: 0,
        expiresAtMs: 20_000,
        visibility: 'room',
      }],
    });

    acc.ingest(scopeA, [marker], 1_000, { reducedMotion: true, visibleEvents: false, visibleMinigames: false });
    expect(acc.readHeatmap().maxValue).toBe(0);
    expect(acc.readPulses(1_000, true)).toHaveLength(0);

    acc.ingest(scopeA, [marker], 1_500, { reducedMotion: true, visibleEvents: true, visibleMinigames: true });
    expect(acc.readHeatmap().maxValue).toBeGreaterThan(0);
    expect(acc.readPulses(1_500, true)).toHaveLength(0);
  });
});
