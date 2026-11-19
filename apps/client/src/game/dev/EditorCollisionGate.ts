import type { Position, RoomLayout } from '../buildings/BuildingTypes';
import { containsRoomPoint } from '../buildings/RoomTransform';
import type { RoomFixture } from './RoomDraft';
import { fixtureToObb3D, getObb2DCorners, testSat3D, type Obb2D } from './ObbMath';

export interface CollisionValidationResult {
  valid: boolean;
  reason?: string;
  position: Position;
  yaw: number;
}

export interface WallSnapInfo {
  snappedPosition: Position;
  snappedYaw: number;
  distance: number;
}

/**
 * Ermittelt die nächste Wand und dockt ggf. an.
 */
export function calculateWallSnap(
  layout: RoomLayout,
  fixture: RoomFixture,
  position: Position,
  maxDistance = 0.35
): WallSnapInfo | null {
  const minX = layout.x - layout.width / 2;
  const maxX = layout.x + layout.width / 2;
  const minZ = layout.z - layout.depth / 2;
  const maxZ = layout.z + layout.depth / 2;

  const hx = fixture.size.x / 2;
  const hz = fixture.size.z / 2;
  const yaw = fixture.yaw ?? 0;
  const extentX = fixture.wallMounted ? 0.15 : Math.abs(Math.cos(yaw)) * hx + Math.abs(Math.sin(yaw)) * hz;
  const extentZ = fixture.wallMounted ? 0.15 : Math.abs(Math.sin(yaw)) * hx + Math.abs(Math.cos(yaw)) * hz;

  // 4 Wand-Kandidaten:
  // West (X = minX): Normale +X (Drehung 90° bzw. -PI/2)
  // Ost  (X = maxX): Normale -X (Drehung -90° bzw. PI/2)
  // Nord (Z = minZ): Normale +Z (Drehung 0)
  // Süd  (Z = maxZ): Normale -Z (Drehung PI)
  const candidates = [
    {
      dist: Math.abs(position.x - (minX + extentX)),
      pos: { x: minX + extentX, y: position.y, z: position.z },
      yaw: -Math.PI / 2
    },
    {
      dist: Math.abs(position.x - (maxX - extentX)),
      pos: { x: maxX - extentX, y: position.y, z: position.z },
      yaw: Math.PI / 2
    },
    {
      dist: Math.abs(position.z - (minZ + extentZ)),
      pos: { x: position.x, y: position.y, z: minZ + extentZ },
      yaw: 0
    },
    {
      dist: Math.abs(position.z - (maxZ - extentZ)),
      pos: { x: position.x, y: position.y, z: maxZ - extentZ },
      yaw: Math.PI
    }
  ];

  candidates.sort((a, b) => a.dist - b.dist);
  const closest = candidates[0];

  if (closest.dist <= maxDistance) {
    return {
      snappedPosition: closest.pos,
      snappedYaw: closest.yaw,
      distance: closest.dist
    };
  }

  return null;
}

export function validatePlacement(
  layout: RoomLayout,
  fixtures: RoomFixture[],
  candidate: RoomFixture,
  options: { enableSnap?: boolean; ignoreId?: string } = {}
): CollisionValidationResult {
  let pos = { ...candidate.position };
  let yaw = candidate.yaw ?? 0;

  // Wand-Snap prüfen
  if (options.enableSnap || candidate.wallMounted) {
    const snapThreshold = candidate.wallMounted ? 0.6 : 0.35;
    const snap = calculateWallSnap(layout, candidate, pos, snapThreshold);
    if (snap) {
      pos = snap.snappedPosition;
      if (candidate.wallMounted) {
        yaw = snap.snappedYaw;
      }
    }
  }

  const testFixture: RoomFixture = {
    ...candidate,
    position: pos,
    yaw
  };

  // 1. Raumgrenzen prüfen
  const isWallMount = Boolean(testFixture.wallMounted || testFixture.kind === 'hotel-mirror');
  const hx = isWallMount ? 0.13 : testFixture.size.x / 2;
  const hz = isWallMount ? 0.13 : testFixture.size.z / 2;

  const obb2D: Obb2D = {
    center: { x: pos.x, z: pos.z },
    halfSize: { x: hx, z: hz },
    yaw
  };
  const corners = getObb2DCorners(obb2D);

  for (const corner of corners) {
    if (!containsRoomPoint(layout, corner, 0.08)) {
      return {
        valid: false,
        reason: 'Objekt liegt außerhalb des begehbaren Bodens.',
        position: pos,
        yaw
      };
    }
  }

  // 2. Treppensperre prüfen (falls vorhanden)
  if (layout.stairs) {
    for (const stair of layout.stairs) {
      // Prüfe, ob das Objekt den Austrittsbereich (Bereich um stair.to) blockiert
      const distToStairExit = Math.hypot(pos.x - stair.to.x, pos.z - stair.to.z);
      if (distToStairExit < 0.65) {
        return {
          valid: false,
          reason: 'Der Treppenaustritt darf nicht verstellt werden.',
          position: pos,
          yaw
        };
      }
    }
  }

  // 3. SAT Kollisionsprüfung gegen alle anderen Fixtures
  if (testFixture.collision) {
    const candidateObb = fixtureToObb3D(testFixture);
    for (const other of fixtures) {
      if (other.id === testFixture.id || other.id === options.ignoreId) continue;
      if (!other.collision) continue;

      const otherObb = fixtureToObb3D(other);
      if (testSat3D(candidateObb, otherObb, 0.02)) {
        return {
          valid: false,
          reason: `Kollidiert mit ${other.id}.`,
          position: pos,
          yaw
        };
      }
    }
  }

  return {
    valid: true,
    position: pos,
    yaw
  };
}
