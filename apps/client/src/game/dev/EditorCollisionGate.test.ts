import { describe, expect, it } from 'vitest';
import type { RoomLayout } from '../buildings/BuildingTypes';
import type { RoomFixture } from './RoomDraft';
import { calculateWallSnap, validatePlacement } from './EditorCollisionGate';

const mockLayout: RoomLayout = {
  key: 'test-room',
  placementId: 'test-room-floor',
  frontDirection: 1,
  x: 0,
  z: 0,
  width: 10,
  depth: 10,
  floorY: 0,
  front: 5,
  doorX: 0,
  doorWidth: 1.2,
  rampStart: 6,
  rampLow: -0.5,
  stairs: [
    {
      id: 'stair-1',
      from: { x: 0, y: -2.5, z: 2 },
      to: { x: 0, y: 0, z: 3.5 },
      width: 1.2,
      toFloorId: 'upper'
    }
  ]
};

describe('EditorCollisionGate', () => {
  it('erkennt Wand-Snap und richtet Rotation an der Wand aus', () => {
    const fixture: RoomFixture = {
      id: 'wall-picture',
      position: { x: -4.8, y: 1.5, z: 0 },
      size: { x: 1, y: 0.8, z: 0.1 },
      color: '#ffffff',
      wallMounted: true,
      collision: false
    };

    // Westwand liegt bei x = -5. Tiefe = 0.1, depthExtent = 0.15.
    // Abstand von x=-4.8 zu (-5 + 0.15 = -4.85) ist 0.05m -> Snapped!
    const snap = calculateWallSnap(mockLayout, fixture, fixture.position, 0.4);
    expect(snap).not.toBeNull();
    expect(snap!.snappedPosition.x).toBeCloseTo(-4.85, 2);
    expect(snap!.snappedYaw).toBeCloseTo(-Math.PI / 2);
  });

  it('lehnt Platzierungen außerhalb der Raumbegrenzung ab', () => {
    const outsideFixture: RoomFixture = {
      id: 'chair-outside',
      position: { x: 8, y: 0, z: 0 }, // Liegt weit außerhalb von [-5, 5]
      size: { x: 0.8, y: 0.8, z: 0.8 },
      color: '#ffffff',
      collision: true
    };

    const result = validatePlacement(mockLayout, [], outsideFixture);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('außerhalb');
  });

  it('blockiert Platzierungen im Treppenaustrittsbereich', () => {
    const fixtureOnStairExit: RoomFixture = {
      id: 'blocking-wardrobe',
      position: { x: 0.1, y: 0, z: 3.6 }, // stair.to liegt bei (0, 0, 3.5)
      size: { x: 1, y: 2, z: 0.8 },
      color: '#ffffff',
      collision: true
    };

    const result = validatePlacement(mockLayout, [], fixtureOnStairExit);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('Treppenaustritt');
  });

  it('erkennt SAT-Kollision mit anderen Objekten', () => {
    const table: RoomFixture = {
      id: 'table',
      position: { x: 1, y: 0, z: 1 },
      size: { x: 2, y: 0.8, z: 2 },
      color: '#ffffff',
      collision: true
    };
    const intersectingChair: RoomFixture = {
      id: 'chair',
      position: { x: 1.5, y: 0, z: 1.5 },
      size: { x: 0.6, y: 0.8, z: 0.6 },
      color: '#ffffff',
      collision: true
    };

    const result = validatePlacement(mockLayout, [table], intersectingChair);
    expect(result.valid).toBe(false);
    expect(result.reason).toContain('Kollidiert');
  });
});
