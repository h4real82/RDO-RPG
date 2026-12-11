import { describe, expect, it } from 'vitest';
import { BUILDINGS } from '../buildings/BuildingRegistry';
import { exteriorAccessHeight, toWorld } from '../buildings/RoomTransform';
import { createAuthoredRoom } from './AuthoredBank';
import { TerrainGround } from './TerrainGround';

describe('access support at the November live-test positions', () => {
  it.each([
    ['val-freightstn', -235.4, -747.6, 116.73],
    ['second-saloon', -246.7, -765.1, 117.11],
  ] as const)('%s has support at the measured deck height', (id, x, z, visualHeight) => {
    const layout = BUILDINGS.byId.get(id)!.floors[0].layout;
    const room = createAuthoredRoom(layout);
    const ground = new TerrainGround();
    try {
      ground.add(room.support, 'structure');
      const height = ground.heightAt(x, z, visualHeight);
      expect(height, 'registered deck or stair support').toBeDefined();
      expect(Math.abs(height! - visualHeight)).toBeLessThan(0.15);
    } finally {
      room.dispose();
    }
  });

  it('keeps the projecting station platform connected to the main deck', () => {
    const layout = BUILDINGS.byId.get('station')!.floors[0].layout;
    const room = createAuthoredRoom(layout);
    const ground = new TerrainGround();
    try {
      ground.add(room.support, 'structure');
      const from = toWorld(layout, { x: layout.x - 8, y: 112.95, z: layout.z - 7 });
      const extension = toWorld(layout, { x: layout.x - 8, y: 113.03, z: layout.z - 9 });
      expect(ground.heightAlong(from, extension)).toBeCloseTo(113.03, 2);
      expect(exteriorAccessHeight(layout, extension)).toBeCloseTo(113.03, 2);
    } finally {
      room.dispose();
    }
  });
});
