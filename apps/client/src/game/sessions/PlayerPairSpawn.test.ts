import { describe, expect, it } from 'vitest';
import { findPlayerPairSpawn } from './PlayerPairSpawn';

const start = { x: 10, y: 2, z: 20 };
const footprint = { halfWidth: .5, halfLength: 1, height: 2 };

describe('player pair spawn', () => {
  it('keeps the valid saved player position and tries another side if the first is blocked', () => {
    const pair = findPlayerPairSpawn([start], footprint, {
      stand: point => point,
      height: () => 2,
      clear: point => point.x <= start.x,
      reachable: () => true,
    });
    expect(pair?.player).toEqual(start);
    expect(pair?.mount.x).toBeLessThan(start.x);
  });

  it('uses a checked fallback when a saved position has no reachable mount space', () => {
    const fallback = { x: 30, y: 2, z: 40 };
    const pair = findPlayerPairSpawn([start, fallback], footprint, {
      stand: point => point,
      height: () => 2,
      clear: () => true,
      reachable: from => from.x === fallback.x,
    });
    expect(pair?.player).toEqual(fallback);
  });

  it('rejects positions where the centre is supported but part of the mount overhangs a ledge', () => {
    expect(findPlayerPairSpawn([start], footprint, {
      stand: point => point,
      height: (_x, z) => z === start.z ? 2 : undefined,
      clear: () => true,
      reachable: () => true,
    })).toBeUndefined();
  });
});
