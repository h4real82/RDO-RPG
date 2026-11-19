import { describe, expect, it } from 'vitest';
import type { RoomLayout } from '../buildings/BuildingTypes';
import type { RoomFixture } from './RoomDraft';
import { checkVerticalPenetration, snapElevation } from './EditorElevationSnap';

const testLayout: RoomLayout = {
  key: 'room',
  placementId: 'room-floor',
  frontDirection: 1,
  x: 0,
  z: 0,
  width: 10,
  depth: 10,
  floorY: 10.0,
  front: 5,
  doorX: 0,
  doorWidth: 1.2,
  rampStart: 6,
  rampLow: 9.5
};

describe('EditorElevationSnap', () => {
  const table: RoomFixture = {
    id: 'wooden-table',
    position: { x: 0, y: 10.0, z: 0 },
    size: { x: 2.0, y: 0.8, z: 1.2 }, // Oberkante liegt bei 10.0 + 0.8 = 10.8
    color: '#ffffff',
    collision: true
  };

  const lamp: RoomFixture = {
    id: 'table-lamp',
    position: { x: 0, y: 10.75, z: 0 }, // Liegt nahe an 10.8
    size: { x: 0.4, y: 0.5, z: 0.4 },
    color: '#ffffff',
    collision: true
  };

  it('rastet magnetisch auf der Tischoberfläche ein', () => {
    const result = snapElevation(testLayout, [table], lamp, 10.75, 0.15);
    expect(result.snapped).toBe(true);
    expect(result.elevation).toBeCloseTo(10.8, 3);
    expect(result.surfaceName).toBe('wooden-table');
  });

  it('rastet magnetisch auf dem Boden ein, wenn kein Träger darunter liegt', () => {
    const chairAwayFromTable: RoomFixture = {
      id: 'chair',
      position: { x: 3.5, y: 10.08, z: 3.5 }, // Nahe an floorY (10.0)
      size: { x: 0.6, y: 0.9, z: 0.6 },
      color: '#ffffff',
      collision: true
    };

    const result = snapElevation(testLayout, [table], chairAwayFromTable, 10.08, 0.15);
    expect(result.snapped).toBe(true);
    expect(result.elevation).toBe(10.0);
    expect(result.surfaceName).toBe('Boden');
  });

  it('blockiert vertikale Durchdringungen, wenn sich Körper unzulässig überschneiden', () => {
    // Lampe steckt mitten im Tisch (y = 10.4, also zwischen 10.0 und 10.8)
    const penetratingLamp: RoomFixture = {
      id: 'table-lamp',
      position: { x: 0, y: 10.4, z: 0 },
      size: { x: 0.4, y: 0.5, z: 0.4 },
      color: '#ffffff',
      collision: true
    };

    const check = checkVerticalPenetration([table], penetratingLamp);
    expect(check.penetrating).toBe(true);
    expect(check.blockingId).toBe('wooden-table');
  });

  it('erlaubt sauberes Aufliegen ohne Durchdringung', () => {
    // Lampe steht sauber oben auf dem Tisch (y = 10.8)
    const standingLamp: RoomFixture = {
      id: 'table-lamp',
      position: { x: 0, y: 10.8, z: 0 },
      size: { x: 0.4, y: 0.5, z: 0.4 },
      color: '#ffffff',
      collision: true
    };

    const check = checkVerticalPenetration([table], standingLamp);
    expect(check.penetrating).toBe(false);
  });
});
