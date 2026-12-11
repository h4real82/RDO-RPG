import { describe, expect, it } from 'vitest';
import {
  gameToWorldCoordinates,
  localToWorld,
  normalizeYaw,
  worldToGameCoordinates,
  worldToLocal,
} from '../src/editor/coordinates.js';

describe('Editor Coordinates Transformation Contract', () => {
  it('correctly maps game coordinates to Three.js world coordinates (X=gameX, Y=elevation, Z=-gameY)', () => {
    const gameCoords = { gameX: -284.5, gameY: 692.1, elevation: 118.4 };
    const worldCoords = gameToWorldCoordinates(gameCoords);

    expect(worldCoords.x).toBe(-284.5);
    expect(worldCoords.y).toBe(118.4);
    expect(worldCoords.z).toBe(-692.1);
  });

  it('correctly maps Three.js world coordinates back to game coordinates', () => {
    const worldCoords = { x: -284.5, y: 118.4, z: -692.1 };
    const gameCoords = worldToGameCoordinates(worldCoords);

    expect(gameCoords.gameX).toBe(-284.5);
    expect(gameCoords.elevation).toBe(118.4);
    expect(gameCoords.gameY).toBe(692.1);
  });

  it('normalizes yaw angles to [-PI, PI]', () => {
    expect(normalizeYaw(0)).toBe(0);
    expect(normalizeYaw(Math.PI)).toBe(Math.PI);
    expect(normalizeYaw(3 * Math.PI)).toBeCloseTo(Math.PI);
    expect(normalizeYaw(-3 * Math.PI)).toBeCloseTo(-Math.PI);
  });

  it('performs reversible localToWorld and worldToLocal transformations around an origin', () => {
    const frame = {
      origin: { x: 10, y: 0, z: 20 },
      yaw: Math.PI / 4, // 45 deg rotation
    };

    const localPoint = { x: 12, y: 3.5, z: 24 };
    const worldPoint = localToWorld(localPoint, frame);
    const roundtrip = worldToLocal(worldPoint, frame);

    expect(roundtrip.x).toBeCloseTo(localPoint.x, 5);
    expect(roundtrip.y).toBeCloseTo(localPoint.y, 5);
    expect(roundtrip.z).toBeCloseTo(localPoint.z, 5);
  });
});
