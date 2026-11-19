import type { Position } from '../buildings/BuildingTypes';
import type { RoomFixture } from './RoomDraft';

export interface Vector2D {
  x: number;
  z: number;
}

export interface Obb2D {
  center: Vector2D;
  halfSize: Vector2D;
  yaw: number;
}

export interface Obb3D {
  center: Position;
  halfSize: Position;
  yaw: number;
}

/**
 * Berechnet die 4 Eckpunkte einer 2D-OBB in der XZ-Ebene.
 */
export function getObb2DCorners(obb: Obb2D): [Vector2D, Vector2D, Vector2D, Vector2D] {
  const cos = Math.cos(obb.yaw);
  const sin = Math.sin(obb.yaw);
  const hx = obb.halfSize.x;
  const hz = obb.halfSize.z;

  const dx1 = cos * hx - sin * hz;
  const dz1 = sin * hx + cos * hz;

  const dx2 = -cos * hx - sin * hz;
  const dz2 = -sin * hx + cos * hz;

  return [
    { x: obb.center.x + dx1, z: obb.center.z + dz1 },
    { x: obb.center.x + dx2, z: obb.center.z + dz2 },
    { x: obb.center.x - dx1, z: obb.center.z - dz1 },
    { x: obb.center.x - dx2, z: obb.center.z - dz2 }
  ];
}

/**
 * Berechnet die 8 Eckpunkte einer 3D-OBB mit Yaw-Drehung um die Y-Achse.
 */
export function getObb3DCorners(obb: Obb3D): Position[] {
  const corners2D = getObb2DCorners({
    center: { x: obb.center.x, z: obb.center.z },
    halfSize: { x: obb.halfSize.x, z: obb.halfSize.z },
    yaw: obb.yaw
  });

  const minY = obb.center.y - obb.halfSize.y;
  const maxY = obb.center.y + obb.halfSize.y;

  const corners: Position[] = [];
  for (const c of corners2D) {
    corners.push({ x: c.x, y: minY, z: c.z });
    corners.push({ x: c.x, y: maxY, z: c.z });
  }
  return corners;
}

/**
 * 2D Separating Axis Theorem (SAT) für rotierte Rechtecke auf der XZ-Ebene.
 * @param margin Toleranz/Abstand (positiver Wert verlangt echten Übertritt > margin)
 */
export function testSat2D(a: Obb2D, b: Obb2D, margin = 0.015): boolean {
  const cornersA = getObb2DCorners(a);
  const cornersB = getObb2DCorners(b);

  // 4 Testachsen: die Normalen der Kanten von A und B
  const axes: Vector2D[] = [
    { x: Math.cos(a.yaw), z: Math.sin(a.yaw) },
    { x: -Math.sin(a.yaw), z: Math.cos(a.yaw) },
    { x: Math.cos(b.yaw), z: Math.sin(b.yaw) },
    { x: -Math.sin(b.yaw), z: Math.cos(b.yaw) }
  ];

  for (const axis of axes) {
    let minA = Infinity;
    let maxA = -Infinity;
    for (const p of cornersA) {
      const proj = p.x * axis.x + p.z * axis.z;
      if (proj < minA) minA = proj;
      if (proj > maxA) maxA = proj;
    }

    let minB = Infinity;
    let maxB = -Infinity;
    for (const p of cornersB) {
      const proj = p.x * axis.x + p.z * axis.z;
      if (proj < minB) minB = proj;
      if (proj > maxB) maxB = proj;
    }

    // Wenn getrennt, Separating Axis gefunden
    if (maxA <= minB + margin || maxB <= minA + margin) {
      return false;
    }
  }

  return true;
}

/**
 * 3D SAT Überlappungstest für zwei yaw-rotierte Boxen.
 */
export function testSat3D(a: Obb3D, b: Obb3D, margin = 0.015): boolean {
  const minY_A = a.center.y - a.halfSize.y;
  const maxY_A = a.center.y + a.halfSize.y;
  const minY_B = b.center.y - b.halfSize.y;
  const maxY_B = b.center.y + b.halfSize.y;

  if (maxY_A <= minY_B + margin || maxY_B <= minY_A + margin) {
    return false;
  }

  return testSat2D(
    {
      center: { x: a.center.x, z: a.center.z },
      halfSize: { x: a.halfSize.x, z: a.halfSize.z },
      yaw: a.yaw
    },
    {
      center: { x: b.center.x, z: b.center.z },
      halfSize: { x: b.halfSize.x, z: b.halfSize.z },
      yaw: b.yaw
    },
    margin
  );
}

/**
 * Konvertiert ein RoomFixture in eine 3D OBB.
 */
export function fixtureToObb3D(fixture: RoomFixture): Obb3D {
  return {
    center: {
      x: fixture.position.x,
      y: fixture.position.y + fixture.size.y / 2,
      z: fixture.position.z
    },
    halfSize: {
      x: fixture.size.x / 2,
      y: fixture.size.y / 2,
      z: fixture.size.z / 2
    },
    yaw: fixture.yaw ?? 0
  };
}
