import {
  Path,
  Shape,
  ShapeGeometry,
} from 'three';
import type { WallOpening } from '@rdo-rpg/world-contracts';

export interface PolygonPoint {
  x: number;
  z: number;
}

export interface WallSegmentData {
  id: string;
  start: [number, number];
  end: [number, number];
  thickness?: number;
  height?: number;
  openings?: WallOpening[];
  wallFade?: boolean;
}

export interface CollisionBoxData {
  center: { x: number; y: number; z: number };
  size: { x: number; y: number; z: number };
  yaw: number;
}

/**
 * Erzeugt eine Three.js ShapeGeometry aus Außenkontur und Innenlöchern.
 */
export function createFloorGeometry(
  footprint: [number, number][],
  holes: [number, number][][] = [],
  bounds?: { minX: number; minZ: number; width: number; depth: number }
): ShapeGeometry {
  if (footprint.length < 3) {
    throw new Error('Ein Bodenpolygon benötigt mindestens 3 Eckpunkte.');
  }

  const shape = new Shape();
  footprint.forEach(([x, z], index) => {
    if (index === 0) {
      shape.moveTo(x, -z);
    } else {
      shape.lineTo(x, -z);
    }
  });
  shape.closePath();

  for (const holePoints of holes) {
    if (holePoints.length >= 3) {
      const hole = new Path();
      holePoints.forEach(([hx, hz], hIndex) => {
        if (hIndex === 0) {
          hole.moveTo(hx, -hz);
        } else {
          hole.lineTo(hx, -hz);
        }
      });
      hole.closePath();
      shape.holes.push(hole);
    }
  }

  const geometry = new ShapeGeometry(shape);

  // UV Projektion berechnen
  const uv = geometry.getAttribute('uv');
  const position = geometry.getAttribute('position');

  let minX = bounds?.minX;
  let minZ = bounds?.minZ;
  let width = bounds?.width;
  let depth = bounds?.depth;

  if (minX === undefined || minZ === undefined || width === undefined || depth === undefined) {
    let maxX = -Infinity;
    let maxZ = -Infinity;
    minX = Infinity;
    minZ = Infinity;
    for (const [x, z] of footprint) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    width = Math.max(0.1, maxX - minX);
    depth = Math.max(0.1, maxZ - minZ);
  }

  for (let i = 0; i < uv.count; i++) {
    const px = position.getX(i);
    const pz = -position.getY(i);
    uv.setXY(i, (px - minX) / width, (pz - minZ) / depth);
  }
  uv.needsUpdate = true;

  return geometry;
}

/**
 * Standard Point-in-Polygon (Raycasting-Methode)
 */
export function isPointInPolygon(point: [number, number], polygon: [number, number][]): boolean {
  if (polygon.length < 3) return false;
  const [px, pz] = point;
  let inside = false;

  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, zi] = polygon[i];
    const [xj, zj] = polygon[j];

    const intersect =
      zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi) + xi;
    if (intersect) inside = !inside;
  }

  return inside;
}

/**
 * Prüft, ob ein Punkt im Polygon liegt und NICHT in einem der Löcher.
 */
export function isPointInPolygonWithHoles(
  point: [number, number],
  polygon: [number, number][],
  holes: [number, number][][] = []
): boolean {
  if (!isPointInPolygon(point, polygon)) {
    return false;
  }
  for (const hole of holes) {
    if (isPointInPolygon(point, hole)) {
      return false; // Punkt liegt im Loch -> nicht begehbar!
    }
  }
  return true;
}

/**
 * Teilt ein Wandsegment an einem vorgegebenen Schnittpunkt auf.
 */
export function splitWallSegment(
  segment: WallSegmentData,
  splitPoint: [number, number]
): [WallSegmentData, WallSegmentData] {
  const [sx, sz] = segment.start;
  const [ex, ez] = segment.end;
  const [px, pz] = splitPoint;

  const totalLength = Math.hypot(ex - sx, ez - sz);
  const part1Length = Math.hypot(px - sx, pz - sz);

  const openings = segment.openings ?? [];
  const part1Openings: WallOpening[] = [];
  const part2Openings: WallOpening[] = [];

  for (const op of openings) {
    if (op.offset + op.width <= part1Length) {
      part1Openings.push(op);
    } else if (op.offset >= part1Length) {
      part2Openings.push({
        ...op,
        offset: op.offset - part1Length,
      });
    }
    // Wenn eine Öffnung genau geschnitten wird, kann sie der größeren Seite zugeteilt werden
  }

  const seg1: WallSegmentData = {
    id: `${segment.id}-part1`,
    start: [sx, sz],
    end: [px, pz],
    thickness: segment.thickness ?? 0.15,
    height: segment.height ?? 2.65,
    openings: part1Openings,
    wallFade: segment.wallFade ?? true,
  };

  const seg2: WallSegmentData = {
    id: `${segment.id}-part2`,
    start: [px, pz],
    end: [ex, ez],
    thickness: segment.thickness ?? 0.15,
    height: segment.height ?? 2.65,
    openings: part2Openings,
    wallFade: segment.wallFade ?? true,
  };

  return [seg1, seg2];
}

/**
 * Erzeugt Kollisionsquader für ein Wandsegment.
 * An Türöffnungen wird auf Spieler-Laufhöhe KEINE Kollision erzeugt!
 */
export function generateWallCollisionBoxes(
  segment: WallSegmentData,
  floorY: number
): CollisionBoxData[] {
  const [sx, sz] = segment.start;
  const [ex, ez] = segment.end;
  const dx = ex - sx;
  const dz = ez - sz;
  const totalLength = Math.hypot(dx, dz);
  if (totalLength < 0.01) return [];

  const yaw = Math.atan2(dx, dz);
  const thickness = segment.thickness ?? 0.15;
  const height = segment.height ?? 2.65;
  const openings = (segment.openings ?? []).slice().sort((a, b) => a.offset - b.offset);

  const boxes: CollisionBoxData[] = [];

  let currentOffset = 0;
  for (const op of openings) {
    // Wandstück vor der Öffnung
    const sectionLength = op.offset - currentOffset;
    if (sectionLength > 0.05) {
      const centerDist = currentOffset + sectionLength / 2;
      const t = centerDist / totalLength;
      boxes.push({
        center: {
          x: sx + dx * t,
          y: floorY + height / 2,
          z: sz + dz * t,
        },
        size: {
          x: thickness,
          y: height,
          z: sectionLength,
        },
        yaw,
      });
    }

    // Wenn es ein Fenster ist (sill > 0), ist die Wand unter der Fensterbank solide
    if (op.type === 'window' && op.sill > 0.05) {
      const centerDist = op.offset + op.width / 2;
      const t = centerDist / totalLength;
      boxes.push({
        center: {
          x: sx + dx * t,
          y: floorY + op.sill / 2,
          z: sz + dz * t,
        },
        size: {
          x: thickness,
          y: op.sill,
          z: op.width,
        },
        yaw,
      });
    }

    // Oberhalb von Türen/Fenstern: Solider Sturz über der Öffnungshöhe
    const openingTop = op.sill + op.height;
    if (openingTop < height - 0.05) {
      const topHeight = height - openingTop;
      const centerDist = op.offset + op.width / 2;
      const t = centerDist / totalLength;
      boxes.push({
        center: {
          x: sx + dx * t,
          y: floorY + openingTop + topHeight / 2,
          z: sz + dz * t,
        },
        size: {
          x: thickness,
          y: topHeight,
          z: op.width,
        },
        yaw,
      });
    }

    // ACHTUNG: Bei Türöffnungen (type === 'door' oder sill === 0) wird AUF BODENHÖHE
    // KEINE KOLLISION erzeugt! Dadurch ist der Durchgang barrierefrei passierbar!

    currentOffset = op.offset + op.width;
  }

  // Restliches Wandstück nach der letzten Öffnung
  const remainingLength = totalLength - currentOffset;
  if (remainingLength > 0.05) {
    const centerDist = currentOffset + remainingLength / 2;
    const t = centerDist / totalLength;
    boxes.push({
      center: {
        x: sx + dx * t,
        y: floorY + height / 2,
        z: sz + dz * t,
      },
      size: {
        x: thickness,
        y: height,
        z: remainingLength,
      },
      yaw,
    });
  }

  return boxes;
}
