import type { Position, RoomLayout } from '../buildings/BuildingTypes';
import type { RoomFixture } from './RoomDraft';
import { testSat2D, type Obb2D } from './ObbMath';

export interface ElevationSnapResult {
  elevation: number;
  snapped: boolean;
  surfaceName?: string;
}

export function snapElevation(
  layout: RoomLayout,
  fixtures: RoomFixture[],
  candidate: RoomFixture,
  currentY: number,
  snapThreshold = 0.18
): ElevationSnapResult {
  const candidate2D: Obb2D = {
    center: { x: candidate.position.x, z: candidate.position.z },
    halfSize: { x: candidate.size.x / 2, z: candidate.size.z / 2 },
    yaw: candidate.yaw ?? 0
  };

  // 1. Suche nach möglichen Trägeroberflächen unter dem Objekt
  let highestSurfaceY = layout.floorY;
  let highestSurfaceName: string | undefined = 'Boden';

  for (const other of fixtures) {
    if (other.id === candidate.id) continue;
    // Nur Objekte mit fester Kollision oder tragender Funktion (z.B. Tisch, Dresser, Nachtschränkchen)
    const otherTopY = other.position.y + other.size.y;

    const other2D: Obb2D = {
      center: { x: other.position.x, z: other.position.z },
      halfSize: { x: other.size.x / 2, z: other.size.z / 2 },
      yaw: other.yaw ?? 0
    };

    // Prüfe, ob das Objekt horizontal über dem Träger liegt
    if (testSat2D(candidate2D, other2D, 0.01)) {
      if (otherTopY > highestSurfaceY) {
        highestSurfaceY = otherTopY;
        highestSurfaceName = other.id;
      }
    }
  }

  // 2. Magnetischer Fang
  if (Math.abs(currentY - highestSurfaceY) <= snapThreshold) {
    return {
      elevation: highestSurfaceY,
      snapped: true,
      surfaceName: highestSurfaceName
    };
  }

  // Bodenfang, falls nahe am Boden
  if (Math.abs(currentY - layout.floorY) <= snapThreshold) {
    return {
      elevation: layout.floorY,
      snapped: true,
      surfaceName: 'Boden'
    };
  }

  return {
    elevation: currentY,
    snapped: false
  };
}

export function checkVerticalPenetration(
  fixtures: RoomFixture[],
  candidate: RoomFixture,
  margin = 0.02
): { penetrating: boolean; blockingId?: string } {
  const candBottom = candidate.position.y;
  const candTop = candidate.position.y + candidate.size.y;

  const candidate2D: Obb2D = {
    center: { x: candidate.position.x, z: candidate.position.z },
    halfSize: { x: candidate.size.x / 2, z: candidate.size.z / 2 },
    yaw: candidate.yaw ?? 0
  };

  for (const other of fixtures) {
    if (other.id === candidate.id || !other.collision) continue;

    const otherBottom = other.position.y;
    const otherTop = other.position.y + other.size.y;

    // Wenn das Objekt sauber auf der Trägeroberfläche aufliegt (candBottom >= otherTop - margin)
    // oder komplett darunter schwebt (candTop <= otherBottom + margin), ist es keine Durchdringung
    if (candBottom >= otherTop - margin || candTop <= otherBottom + margin) {
      continue;
    }

    // Horizontale Überlappung prüfen
    const other2D: Obb2D = {
      center: { x: other.position.x, z: other.position.z },
      halfSize: { x: other.size.x / 2, z: other.size.z / 2 },
      yaw: other.yaw ?? 0
    };

    if (testSat2D(candidate2D, other2D, margin)) {
      return { penetrating: true, blockingId: other.id };
    }
  }

  return { penetrating: false };
}
