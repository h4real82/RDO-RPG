import type { RoomLayout } from '../game/buildings/BuildingTypes';
import type { EditorDoorway, EditorRoomEntry, EditorSurfaceTexture, SelectedSurface } from './WorldEditorPanel';

export function wallTextureKey(edgeIndex: number, side: 'inside' | 'outside'): string {
  return `${edgeIndex}:${side}`;
}

export function applyTextureToSurface(
  rooms: EditorRoomEntry[],
  surface: SelectedSurface,
  texture: EditorSurfaceTexture
): EditorRoomEntry | null {
  const room = rooms.find(r => r.id === surface.roomId);
  if (!room) return null;
  if (surface.kind === 'floor') {
    room.floorTexture = { ...texture };
  } else {
    if (!room.wallTextures) room.wallTextures = {};
    room.wallTextures[wallTextureKey(surface.edgeIndex, surface.side)] = { ...texture };
  }
  return room;
}

export function getSurfaceTexture(
  rooms: EditorRoomEntry[],
  surface: SelectedSurface | null | undefined
): EditorSurfaceTexture | undefined {
  if (!surface) return undefined;
  const room = rooms.find(r => r.id === surface.roomId);
  if (!room) return undefined;
  if (surface.kind === 'floor') return room.floorTexture;
  return room.wallTextures?.[wallTextureKey(surface.edgeIndex, surface.side)];
}

export const ROOM_PALETTE = ['#2563EB', '#C026D3', '#0F766E', '#B45309', '#DC2626'];
export const MIN_DOORWAY_SPAN = 0.06;
export const OUTER_SNAP_THRESHOLD = 0.025;

/** Backwards-compatible accessor returning all doorways on a room. */
export function getRoomDoorways(room: EditorRoomEntry): EditorDoorway[] {
  if (Array.isArray(room.doorways)) return room.doorways;
  if (room.doorway) return [room.doorway];
  return [];
}

function ensureDoorwaysArray(room: EditorRoomEntry): EditorDoorway[] {
  if (!Array.isArray(room.doorways)) {
    room.doorways = room.doorway ? [{ ...room.doorway }] : [];
    delete room.doorway;
  }
  return room.doorways;
}

export function createInitialSaloonRooms(): EditorRoomEntry[] {
  return [
    {
      id: 'saloon-eg-room-1',
      numericId: 1,
      name: 'Gastraum',
      color: ROOM_PALETTE[0],
      polygon: [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
    },
  ];
}

export function createNextRoom(existing: EditorRoomEntry[]): EditorRoomEntry {
  const numericId = existing.reduce((max, r) => Math.max(max, r.numericId), 0) + 1;
  const color = ROOM_PALETTE[(numericId - 1) % ROOM_PALETTE.length];
  if (numericId === 2) {
    return {
      id: `room-${numericId}`,
      numericId,
      name: `Raum ${numericId}`,
      color,
      polygon: [
        [0, 0],
        [0.42, 0],
        [0.42, 0.46],
        [0, 0.46],
      ],
      doorways: [{ edgeIndex: 1, tStart: 0.3, tEnd: 0.65 }],
    };
  }
  if (numericId === 3) {
    return {
      id: `room-${numericId}`,
      numericId,
      name: `Raum ${numericId}`,
      color,
      polygon: [
        [0.42, 0],
        [1, 0],
        [1, 0.4],
        [0.42, 0.4],
      ],
      doorways: [{ edgeIndex: 2, tStart: 0.25, tEnd: 0.65 }],
    };
  }
  const yStart = Math.min(0.68, 0.46 + (numericId - 4) * 0.14);
  return {
    id: `room-${numericId}`,
    numericId,
    name: `Raum ${numericId}`,
    color,
    polygon: [
      [0, yStart],
      [0.36, yStart],
      [0.36, Math.min(1, yStart + 0.28)],
      [0, Math.min(1, yStart + 0.28)],
    ],
    doorways: [{ edgeIndex: 1, tStart: 0.28, tEnd: 0.68 }],
  };
}

export function clampSnap01(value: number): number {
  if (value <= OUTER_SNAP_THRESHOLD) return 0;
  if (value >= 1 - OUTER_SNAP_THRESHOLD) return 1;
  return value;
}

export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, clampSnap01(value)));
}

export function pointInPolygon(x: number, y: number, poly: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

export function isOuterWallEdge(a: [number, number], b: [number, number], eps = 0.015): boolean {
  if (Math.abs(a[0]) <= eps && Math.abs(b[0]) <= eps) return true;
  if (Math.abs(a[0] - 1) <= eps && Math.abs(b[0] - 1) <= eps) return true;
  if (Math.abs(a[1]) <= eps && Math.abs(b[1]) <= eps) return true;
  if (Math.abs(a[1] - 1) <= eps && Math.abs(b[1] - 1) <= eps) return true;
  return false;
}

export function roomAtPoint(rooms: EditorRoomEntry[], pt: [number, number]): EditorRoomEntry | null {
  const carved = rooms.filter(r => r.numericId > 1);
  for (let i = carved.length - 1; i >= 0; i--) {
    if (pointInPolygon(pt[0], pt[1], carved[i].polygon)) return carved[i];
  }
  return rooms.find(r => r.numericId === 1) ?? rooms[0] ?? null;
}

function segmentIntersectionT(
  p1: [number, number],
  p2: [number, number],
  a: [number, number],
  b: [number, number]
): { u: number; t: number } | null {
  const rx = p2[0] - p1[0];
  const ry = p2[1] - p1[1];
  const sx = b[0] - a[0];
  const sy = b[1] - a[1];
  const denom = rx * sy - ry * sx;
  if (Math.abs(denom) < 1e-9) return null;
  const qpx = a[0] - p1[0];
  const qpy = a[1] - p1[1];
  const u = (qpx * sy - qpy * sx) / denom;
  const t = (qpx * ry - qpy * rx) / denom;
  if (u >= 0 && u <= 1 && t >= 0 && t <= 1) return { u, t };
  return null;
}

function moveBlockedByWall(rooms: EditorRoomEntry[], from: [number, number], to: [number, number]): boolean {
  for (const room of rooms) {
    if (room.numericId <= 1 || room.polygon.length < 2) continue;
    const doors = getRoomDoorways(room);
    for (let i = 0; i < room.polygon.length; i++) {
      const a = room.polygon[i];
      const b = room.polygon[(i + 1) % room.polygon.length];
      if (isOuterWallEdge(a, b)) continue;
      const hit = segmentIntersectionT(from, to, a, b);
      if (!hit) continue;
      const insideDoor = doors.some(
        d => d.edgeIndex % room.polygon.length === i && hit.t >= d.tStart && hit.t <= d.tEnd
      );
      if (insideDoor) continue;
      return true;
    }
  }
  return false;
}

export function constrainPointToDoorways(
  rooms: EditorRoomEntry[],
  from: [number, number],
  to: [number, number],
  margin = 0.02
): [number, number] {
  const clampedTo: [number, number] = [
    Math.max(margin, Math.min(1 - margin, to[0])),
    Math.max(margin, Math.min(1 - margin, to[1])),
  ];
  if (!moveBlockedByWall(rooms, from, clampedTo)) return clampedTo;

  const slideX: [number, number] = [clampedTo[0], from[1]];
  if (!moveBlockedByWall(rooms, from, slideX)) return slideX;

  const slideY: [number, number] = [from[0], clampedTo[1]];
  if (!moveBlockedByWall(rooms, from, slideY)) return slideY;

  return from;
}

export function polygonCentroid(points: [number, number][]): [number, number] {
  if (points.length === 0) return [0.5, 0.5];
  let sx = 0;
  let sy = 0;
  for (const [x, y] of points) {
    sx += x;
    sy += y;
  }
  return [sx / points.length, sy / points.length];
}

export function room1ComplementCentroid(carvedRooms: EditorRoomEntry[]): [number, number] {
  if (carvedRooms.length === 0) return [0.5, 0.5];
  let bestX = 0.5;
  let bestY = 0.72;
  let bestDistSq = -1;
  const steps = 15;
  for (let gx = 1; gx < steps; gx++) {
    for (let gy = 1; gy < steps; gy++) {
      const px = gx / steps;
      const py = gy / steps;
      if (carvedRooms.some(r => pointInPolygon(px, py, r.polygon))) continue;
      let minDistSq = Math.min(px, 1 - px, py, 1 - py) ** 2;
      for (const r of carvedRooms) {
        for (let i = 0; i < r.polygon.length; i++) {
          const a = r.polygon[i];
          const b = r.polygon[(i + 1) % r.polygon.length];
          const dx = b[0] - a[0];
          const dy = b[1] - a[1];
          const lenSq = dx * dx + dy * dy;
          const t = lenSq > 1e-9 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / lenSq)) : 0;
          const dSq = (px - (a[0] + dx * t)) ** 2 + (py - (a[1] + dy * t)) ** 2;
          if (dSq < minDistSq) minDistSq = dSq;
        }
      }
      if (minDistSq > bestDistSq) {
        bestDistSq = minDistSq;
        bestX = px;
        bestY = py;
      }
    }
  }
  return [bestX, bestY];
}

export function distancePointToEdge(
  a: [number, number],
  b: [number, number],
  p: [number, number]
): { dist: number; t: number; point: [number, number] } {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  const t = lenSq > 1e-9 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lenSq)) : 0;
  const px = a[0] + dx * t;
  const py = a[1] + dy * t;
  return { dist: Math.hypot(p[0] - px, p[1] - py), t, point: [px, py] };
}

export function findNearestEdge(
  room: EditorRoomEntry,
  p: [number, number],
  interiorOnly = false
): { edgeIndex: number; t: number; dist: number; point: [number, number] } | null {
  let best: { edgeIndex: number; t: number; dist: number; point: [number, number] } | null = null;
  for (let i = 0; i < room.polygon.length; i++) {
    const a = room.polygon[i];
    const b = room.polygon[(i + 1) % room.polygon.length];
    if (interiorOnly && isOuterWallEdge(a, b)) continue;
    const hit = distancePointToEdge(a, b, p);
    if (!best || hit.dist < best.dist) {
      best = { edgeIndex: i, t: hit.t, dist: hit.dist, point: hit.point };
    }
  }
  return best;
}

export function insertVertexOnEdge(room: EditorRoomEntry, edgeIndex: number, point: [number, number]): boolean {
  if (edgeIndex < 0 || edgeIndex >= room.polygon.length) return false;
  const nextPt: [number, number] = [clamp01(point[0]), clamp01(point[1])];
  room.polygon.splice(edgeIndex + 1, 0, nextPt);
  const doors = ensureDoorwaysArray(room);
  for (const door of doors) {
    if (door.edgeIndex > edgeIndex) door.edgeIndex += 1;
  }
  return true;
}

export function removeVertex(room: EditorRoomEntry, vertexIndex: number): boolean {
  if (room.polygon.length <= 3) return false;
  if (vertexIndex < 0 || vertexIndex >= room.polygon.length) return false;
  room.polygon.splice(vertexIndex, 1);
  const doors = ensureDoorwaysArray(room);
  for (const door of doors) {
    if (door.edgeIndex >= room.polygon.length) door.edgeIndex = room.polygon.length - 1;
    else if (door.edgeIndex > vertexIndex) door.edgeIndex -= 1;
  }
  return true;
}

/** Adds an additional doorway centered at parameter t on the given wall edge. */
export function addDoorwayOnEdge(room: EditorRoomEntry, edgeIndex: number, centerT: number, span = 0.28): boolean {
  if (edgeIndex < 0 || edgeIndex >= room.polygon.length) return false;
  const doors = ensureDoorwaysArray(room);
  const half = Math.max(MIN_DOORWAY_SPAN / 2, Math.min(0.25, span / 2));
  const clamped = Math.max(0.02 + half, Math.min(0.98 - half, centerT));
  doors.push({
    edgeIndex,
    tStart: clamped - half,
    tEnd: clamped + half,
  });
  return true;
}

export function removeDoorway(room: EditorRoomEntry, doorwayIndex: number): boolean {
  const doors = ensureDoorwaysArray(room);
  if (doorwayIndex < 0 || doorwayIndex >= doors.length) return false;
  doors.splice(doorwayIndex, 1);
  return true;
}

export function projectPointOnEdge(a: [number, number], b: [number, number], p: [number, number]): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) return 0.5;
  return Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / lenSq));
}

export function moveDoorway(room: EditorRoomEntry, targetCenterT: number, doorwayIndex = 0): void {
  const doors = ensureDoorwaysArray(room);
  const door = doors[doorwayIndex];
  if (!door) return;
  const halfSpan = (door.tEnd - door.tStart) / 2;
  const clamped = Math.max(0.02 + halfSpan, Math.min(0.98 - halfSpan, targetCenterT));
  door.tStart = clamped - halfSpan;
  door.tEnd = clamped + halfSpan;
}

export function moveDoorwayToPoint(room: EditorRoomEntry, pt: [number, number], doorwayIndex = 0): void {
  const doors = ensureDoorwaysArray(room);
  const door = doors[doorwayIndex];
  if (!door) return;
  const nearest = findNearestEdge(room, pt, true) ?? findNearestEdge(room, pt, false);
  if (!nearest) return;
  const span = Math.max(MIN_DOORWAY_SPAN, door.tEnd - door.tStart);
  const half = Math.min(0.45, span / 2);
  const center = Math.max(0.02 + half, Math.min(0.98 - half, nearest.t));
  door.edgeIndex = nearest.edgeIndex;
  door.tStart = center - half;
  door.tEnd = center + half;
}

export function resizeDoorway(room: EditorRoomEntry, end: 'start' | 'end', targetT: number, doorwayIndex = 0): void {
  const doors = ensureDoorwaysArray(room);
  const door = doors[doorwayIndex];
  if (!door) return;
  if (end === 'start') {
    door.tStart = Math.max(0.02, Math.min(door.tEnd - MIN_DOORWAY_SPAN, targetT));
  } else {
    door.tEnd = Math.min(0.98, Math.max(door.tStart + MIN_DOORWAY_SPAN, targetT));
  }
}

export function doorwaySegment(room: EditorRoomEntry, door?: EditorDoorway): { x1: number; y1: number; x2: number; y2: number } | null {
  const active = door ?? getRoomDoorways(room)[0];
  if (!active || room.polygon.length < 2) return null;
  const a = room.polygon[active.edgeIndex % room.polygon.length];
  const b = room.polygon[(active.edgeIndex + 1) % room.polygon.length];
  return {
    x1: a[0] + (b[0] - a[0]) * active.tStart,
    y1: a[1] + (b[1] - a[1]) * active.tStart,
    x2: a[0] + (b[0] - a[0]) * active.tEnd,
    y2: a[1] + (b[1] - a[1]) * active.tEnd,
  };
}

/** Splits an edge around ONE or MULTIPLE doorways cleanly. */
export function splitEdgeAroundDoorways(
  a: [number, number],
  b: [number, number],
  doorways: Array<{ tStart: number; tEnd: number }>
): Array<[[number, number], [number, number]]> {
  if (!doorways.length) return [[a, b]];
  const sorted = [...doorways]
    .map(d => ({ tStart: Math.max(0, d.tStart), tEnd: Math.min(1, d.tEnd) }))
    .filter(d => d.tEnd > d.tStart)
    .sort((x, y) => x.tStart - y.tStart);
  const lerp = (t: number): [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const out: Array<[[number, number], [number, number]]> = [];
  let cursor = 0;
  for (const d of sorted) {
    if (d.tStart > cursor + 0.005) out.push([lerp(cursor), lerp(d.tStart)]);
    cursor = Math.max(cursor, d.tEnd);
  }
  if (cursor < 0.995) out.push([lerp(cursor), b]);
  return out;
}

export function splitEdgeAroundDoorway(
  a: [number, number],
  b: [number, number],
  doorway?: { tStart: number; tEnd: number }
): Array<[[number, number], [number, number]]> {
  return splitEdgeAroundDoorways(a, b, doorway ? [doorway] : []);
}

/** Returns the normalized entrance gap on Room 1's front outer edge if a layout is present. */
export function getBuildingEntranceGap(
  layout?: RoomLayout
): { edgeIndex: number; tStart: number; tEnd: number } | null {
  if (!layout || layout.width <= 0) return null;
  const doorRatio = Math.max(0.05, Math.min(0.95, (layout.doorX - (layout.x - layout.width / 2)) / layout.width));
  const doorWRatio = Math.max(0.06, Math.min(0.5, layout.doorWidth / layout.width));
  if (layout.frontDirection >= 0) {
    // Bottom edge [1,1] -> [0,1] (Room 1 edgeIndex 2): t=0 is x=1, t=1 is x=0
    const center = 1 - doorRatio;
    return {
      edgeIndex: 2,
      tStart: Math.max(0, center - doorWRatio / 2),
      tEnd: Math.min(1, center + doorWRatio / 2),
    };
  }
  // Top edge [0,0] -> [1,0] (Room 1 edgeIndex 0)
  return {
    edgeIndex: 0,
    tStart: Math.max(0, doorRatio - doorWRatio / 2),
    tEnd: Math.min(1, doorRatio + doorWRatio / 2),
  };
}

/** Subtracts any collinear outer-wall segments owned by carved rooms from a base wall edge. */
export function subtractSegmentsOnEdge(
  a: [number, number],
  b: [number, number],
  carvedRooms: EditorRoomEntry[],
  eps = 0.015
): Array<[[number, number], [number, number]]> {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) return [];

  const intervals: Array<{ tStart: number; tEnd: number }> = [];
  for (const room of carvedRooms) {
    if (room.polygon.length < 2) continue;
    for (let i = 0; i < room.polygon.length; i++) {
      const p1 = room.polygon[i];
      const p2 = room.polygon[(i + 1) % room.polygon.length];
      if (distancePointToEdge(a, b, p1).dist <= eps && distancePointToEdge(a, b, p2).dist <= eps) {
        const t1 = ((p1[0] - a[0]) * dx + (p1[1] - a[1]) * dy) / lenSq;
        const t2 = ((p2[0] - a[0]) * dx + (p2[1] - a[1]) * dy) / lenSq;
        const lo = Math.max(0, Math.min(t1, t2));
        const hi = Math.min(1, Math.max(t1, t2));
        if (hi > lo + 0.005) intervals.push({ tStart: lo, tEnd: hi });
      }
    }
  }
  return splitEdgeAroundDoorways(a, b, intervals);
}

/** Splits an outer wall segment around the building's main entrance doorway if collinear. */
export function clipSegmentAroundEntrance(
  a: [number, number],
  b: [number, number],
  layout?: RoomLayout,
  eps = 0.015
): Array<[[number, number], [number, number]]> {
  const entrance = getBuildingEntranceGap(layout);
  if (!entrance) return [[a, b]];
  const outerA: [number, number] = entrance.edgeIndex === 2 ? [1, 1] : [0, 0];
  const outerB: [number, number] = entrance.edgeIndex === 2 ? [0, 1] : [1, 0];
  if (distancePointToEdge(outerA, outerB, a).dist > eps || distancePointToEdge(outerA, outerB, b).dist > eps) {
    return [[a, b]];
  }
  const doorA: [number, number] = [
    outerA[0] + (outerB[0] - outerA[0]) * entrance.tStart,
    outerA[1] + (outerB[1] - outerA[1]) * entrance.tStart,
  ];
  const doorB: [number, number] = [
    outerA[0] + (outerB[0] - outerA[0]) * entrance.tEnd,
    outerA[1] + (outerB[1] - outerA[1]) * entrance.tEnd,
  ];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-9) return [[a, b]];
  const t1 = ((doorA[0] - a[0]) * dx + (doorA[1] - a[1]) * dy) / lenSq;
  const t2 = ((doorB[0] - a[0]) * dx + (doorB[1] - a[1]) * dy) / lenSq;
  const lo = Math.max(0, Math.min(t1, t2));
  const hi = Math.min(1, Math.max(t1, t2));
  if (hi <= lo + 0.005) return [[a, b]];
  return splitEdgeAroundDoorways(a, b, [{ tStart: lo, tEnd: hi }]);
}

export interface RoomOverlayOptions {
  rooms: EditorRoomEntry[];
  selectedRoomId: string | null;
  selectedSurface?: SelectedSurface | null;
  roomToolOpen: boolean;
  roomEditMode: boolean;
  width: number;
  height: number;
  floorLayout?: RoomLayout;
  panX?: number;
  panZ?: number;
  zoom?: number;
}

export function renderInterior2DSvg(opts: RoomOverlayOptions): string {
  const rightInset = 288;
  const usableW = Math.max(220, opts.width - rightInset - 120);
  const usableH = Math.max(200, opts.height - 140);
  const realW = opts.floorLayout?.width ?? 16;
  const realD = opts.floorLayout?.depth ?? 12;
  const baseScale = Math.min(usableW / Math.max(1, realW), usableH / Math.max(1, realD));
  const zoom = opts.zoom ?? 1;
  const panX = opts.panX ?? 0;
  const panZ = opts.panZ ?? 0;

  const floorPxW = realW * baseScale * zoom;
  const floorPxH = realD * baseScale * zoom;
  const viewCenterX = (opts.width - rightInset) / 2;
  const viewCenterY = opts.height / 2;
  const fx = viewCenterX - floorPxW / 2 - panX * baseScale * zoom;
  const fy = viewCenterY - floorPxH / 2 - panZ * baseScale * zoom;

  const toPx = (pt: [number, number]): [number, number] => [fx + pt[0] * floorPxW, fy + pt[1] * floorPxH];
  const baseRoom = opts.rooms.find(r => r.numericId === 1) ?? opts.rooms[0];
  const carvedRooms = opts.rooms.filter(r => r !== baseRoom);
  const defs: string[] = [];

  if (baseRoom) {
    const cutouts = carvedRooms
      .map(r => {
        const pts = r.polygon.map(toPx).map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
        return `<polygon points="${pts}" fill="#000000" />`;
      })
      .join('');
    defs.push(`
      <mask id="we-room1-complement-mask">
        <rect x="${fx.toFixed(1)}" y="${fy.toFixed(1)}" width="${floorPxW.toFixed(1)}" height="${floorPxH.toFixed(1)}" fill="#FFFFFF" />
        ${cutouts}
      </mask>
    `);
  }

  for (const room of opts.rooms) {
    if (room.floorTexture?.url) {
      const size = Math.max(18, Math.min(180, room.floorTexture.tileSize * 0.4 * zoom));
      defs.push(`
        <pattern id="we-tex-${room.numericId}" patternUnits="userSpaceOnUse" width="${size.toFixed(1)}" height="${size.toFixed(1)}">
          <image href="${room.floorTexture.url}" width="${size.toFixed(1)}" height="${size.toFixed(1)}" preserveAspectRatio="xMidYMid slice" />
        </pattern>
      `);
    }
    if (room.wallTextures) {
      for (const [k, tex] of Object.entries(room.wallTextures)) {
        if (!tex?.url) continue;
        const safeKey = k.replace(':', '-');
        const size = Math.max(12, Math.min(96, tex.tileSize * 0.25 * zoom));
        defs.push(`
          <pattern id="we-wtex-${room.numericId}-${safeKey}" patternUnits="userSpaceOnUse" width="${size.toFixed(1)}" height="${size.toFixed(1)}">
            <image href="${tex.url}" width="${size.toFixed(1)}" height="${size.toFixed(1)}" preserveAspectRatio="xMidYMid slice" />
          </pattern>
        `);
      }
    }
    if (opts.roomToolOpen) {
      defs.push(`
        <pattern id="we-hatch-${room.numericId}" patternUnits="userSpaceOnUse" width="16" height="16" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="16" stroke="${room.color}" stroke-width="1.5" stroke-opacity="0.28" />
        </pattern>
      `);
    }
  }

  const layout = opts.floorLayout;
  let doorRect = '';
  if (layout && layout.width > 0) {
    const doorRatio = Math.max(0.05, Math.min(0.95, (layout.doorX - (layout.x - layout.width / 2)) / layout.width));
    const doorWRatio = Math.max(0.06, Math.min(0.5, layout.doorWidth / layout.width));
    const dx = fx + (doorRatio - doorWRatio / 2) * floorPxW;
    const dy = layout.frontDirection >= 0 ? fy + floorPxH - 6 : fy - 6;
    doorRect = `<rect x="${dx.toFixed(1)}" y="${dy.toFixed(1)}" width="${(doorWRatio * floorPxW).toFixed(1)}" height="12" fill="#D6B98C" stroke="#4A3423" stroke-width="1.5" />`;
  } else {
    doorRect = `<rect x="${(fx + floorPxW - 6).toFixed(1)}" y="${(fy + floorPxH * 0.58).toFixed(1)}" width="12" height="${(floorPxH * 0.18).toFixed(1)}" fill="#D6B98C" stroke="#4A3423" stroke-width="1.5" />`;
  }

  const floorBase = `
    <rect x="${fx.toFixed(1)}" y="${fy.toFixed(1)}" width="${floorPxW.toFixed(1)}" height="${floorPxH.toFixed(1)}" fill="#6A4C35" stroke="#4A3423" stroke-width="10" />
    ${doorRect}
  `;

  const renderSelectableWallSegment = (
    room: EditorRoomEntry,
    idx: number,
    p1: [number, number],
    p2: [number, number],
    isOuter: boolean,
    inwardRefPx: [number, number]
  ): string => {
    const [x1, y1] = toPx(p1);
    const [x2, y2] = toPx(p2);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.max(1, Math.hypot(dx, dy));
    // Unit normal pointing toward room interior ("inside")
    let nx = -dy / len;
    let ny = dx / len;
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    if ((inwardRefPx[0] - mx) * nx + (inwardRefPx[1] - my) * ny < 0) {
      nx = -nx;
      ny = -ny;
    }
    const offset = isOuter ? 3.5 : 3.2;
    const inKey = `${idx}-inside`;
    const outKey = `${idx}-outside`;
    const inTex = room.wallTextures?.[wallTextureKey(idx, 'inside')];
    const outTex = room.wallTextures?.[wallTextureKey(idx, 'outside')];
    const inSel = opts.selectedSurface?.kind === 'wall' && opts.selectedSurface.roomId === room.id && opts.selectedSurface.edgeIndex === idx && opts.selectedSurface.side === 'inside';
    const outSel = opts.selectedSurface?.kind === 'wall' && opts.selectedSurface.roomId === room.id && opts.selectedSurface.edgeIndex === idx && opts.selectedSurface.side === 'outside';
    const wallKind = isOuter ? 'Außenwand' : 'Wand';

    return `
      <line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${isOuter ? '#4A3423' : '#191B23'}" stroke-width="11" stroke-linecap="square" pointer-events="none" />
      <line x1="${(x1 + nx * offset).toFixed(1)}" y1="${(y1 + ny * offset).toFixed(1)}" x2="${(x2 + nx * offset).toFixed(1)}" y2="${(y2 + ny * offset).toFixed(1)}"
            stroke="${inTex ? `url(#we-wtex-${room.numericId}-${inKey})` : (isOuter ? '#7C5A3E' : '#FFFFFF')}" stroke-width="5.5" stroke-linecap="square"
            style="cursor:pointer;" data-we-wall-room="${room.id}" data-we-wall-edge="${idx}" data-we-wall-side="inside"><title>${wallKind} · Raum ${room.numericId} (Innenseite)</title></line>
      <line x1="${(x1 - nx * offset).toFixed(1)}" y1="${(y1 - ny * offset).toFixed(1)}" x2="${(x2 - nx * offset).toFixed(1)}" y2="${(y2 - ny * offset).toFixed(1)}"
            stroke="${outTex ? `url(#we-wtex-${room.numericId}-${outKey})` : (isOuter ? '#5D4029' : '#F1F5F9')}" stroke-width="5.5" stroke-linecap="square"
            style="cursor:pointer;" data-we-wall-room="${room.id}" data-we-wall-edge="${idx}" data-we-wall-side="outside"><title>${wallKind} · Raum ${room.numericId} (Außenseite)</title></line>
      ${inSel ? `<line x1="${(x1 + nx * offset).toFixed(1)}" y1="${(y1 + ny * offset).toFixed(1)}" x2="${(x2 + nx * offset).toFixed(1)}" y2="${(y2 + ny * offset).toFixed(1)}" stroke="#2563EB" stroke-width="3" stroke-dasharray="6 4" pointer-events="none" />` : ''}
      ${outSel ? `<line x1="${(x1 - nx * offset).toFixed(1)}" y1="${(y1 - ny * offset).toFixed(1)}" x2="${(x2 - nx * offset).toFixed(1)}" y2="${(y2 - ny * offset).toFixed(1)}" stroke="#2563EB" stroke-width="3" stroke-dasharray="6 4" pointer-events="none" />` : ''}
    `;
  };

  let room1Svg = '';
  if (baseRoom) {
    const isSel = baseRoom.id === opts.selectedRoomId;
    const isFloorSel = opts.selectedSurface?.kind === 'floor' && opts.selectedSurface.roomId === baseRoom.id;
    const r1CenterPx = toPx(room1ComplementCentroid(carvedRooms));
    const [cx, cy] = r1CenterPx;
    if (opts.roomToolOpen) {
      room1Svg = `
        <g data-we-room-shape="${baseRoom.id}" data-we-floor-room="${baseRoom.id}" style="cursor:pointer;">
          <g mask="url(#we-room1-complement-mask)">
            <rect x="${fx.toFixed(1)}" y="${fy.toFixed(1)}" width="${floorPxW.toFixed(1)}" height="${floorPxH.toFixed(1)}" fill="url(#we-hatch-${baseRoom.numericId})" />
            <rect x="${fx.toFixed(1)}" y="${fy.toFixed(1)}" width="${floorPxW.toFixed(1)}" height="${floorPxH.toFixed(1)}" fill="${baseRoom.color}" fill-opacity="${isSel ? 0.18 : 0.11}" />
          </g>
          <rect x="${fx.toFixed(1)}" y="${fy.toFixed(1)}" width="${floorPxW.toFixed(1)}" height="${floorPxH.toFixed(1)}" fill="none" stroke="${baseRoom.color}" stroke-width="${isSel ? 2.5 : 1.5}" />
          <text x="${cx.toFixed(1)}" y="${(cy + 10).toFixed(1)}" text-anchor="middle" fill="${baseRoom.color}" font-family="Mulish, sans-serif" font-size="28" font-weight="800" pointer-events="none">${baseRoom.numericId}</text>
        </g>
      `;
    } else {
      const fillAttr = baseRoom.floorTexture?.url ? `url(#we-tex-${baseRoom.numericId})` : 'rgba(255,255,255,0.01)';
      const r1OuterCenterPx = toPx([0.5, 0.5]);
      const r1OuterWallSvg = baseRoom.polygon.flatMap((a, idx) => {
        const b = baseRoom.polygon[(idx + 1) % baseRoom.polygon.length];
        return subtractSegmentsOnEdge(a, b, carvedRooms).flatMap(([sa, sb]) =>
          clipSegmentAroundEntrance(sa, sb, layout).map(([p1, p2]) =>
            renderSelectableWallSegment(baseRoom, idx, p1, p2, true, r1OuterCenterPx)
          )
        );
      }).join('');

      // Exact complement boundary for Room 1: only uncarved outer edges + interior dividing edges of carved rooms.
      const r1DashedBoundary = isFloorSel
        ? [
            ...baseRoom.polygon.flatMap((a, idx) => {
              const b = baseRoom.polygon[(idx + 1) % baseRoom.polygon.length];
              return subtractSegmentsOnEdge(a, b, carvedRooms).map(([p1, p2]) => {
                const [x1, y1] = toPx(p1);
                const [x2, y2] = toPx(p2);
                return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#2563EB" stroke-width="2.5" stroke-dasharray="8 5" pointer-events="none" />`;
              });
            }),
            ...carvedRooms.flatMap(r =>
              r.polygon.flatMap((a, idx) => {
                const b = r.polygon[(idx + 1) % r.polygon.length];
                if (isOuterWallEdge(a, b)) return [];
                const [x1, y1] = toPx(a);
                const [x2, y2] = toPx(b);
                return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#2563EB" stroke-width="2.5" stroke-dasharray="8 5" pointer-events="none" />`;
              })
            ),
          ].join('')
        : '';

      room1Svg = `
        <g data-we-room-shape="${baseRoom.id}" data-we-floor-room="${baseRoom.id}" style="cursor:pointer;">
          <g mask="url(#we-room1-complement-mask)">
            <rect x="${fx.toFixed(1)}" y="${fy.toFixed(1)}" width="${floorPxW.toFixed(1)}" height="${floorPxH.toFixed(1)}" fill="${fillAttr}" data-we-floor-room="${baseRoom.id}" />
          </g>
          ${r1OuterWallSvg}
          ${r1DashedBoundary}
        </g>
      `;
    }
  }

  const carvedSvg = carvedRooms.map(room => {
    const pts = room.polygon.map(toPx).map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const isSel = room.id === opts.selectedRoomId;
    const [cx, cy] = toPx(polygonCentroid(room.polygon));
    const doors = getRoomDoorways(room);

    if (opts.roomToolOpen) {
      const edgeHits = opts.roomEditMode && isSel
        ? room.polygon.map((a, idx) => {
            const b = room.polygon[(idx + 1) % room.polygon.length];
            const [x1, y1] = toPx(a);
            const [x2, y2] = toPx(b);
            return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="transparent" stroke-width="20" pointer-events="stroke" style="cursor:context-menu;" data-we-edge-room="${room.id}" data-we-edge-idx="${idx}"><title>Rechtsklick: + Raumpunkt / + Durchgang</title></line>`;
          }).join('')
        : '';

      const handles = opts.roomEditMode && isSel
        ? room.polygon.map((pt, idx) => {
            const [hx, hy] = toPx(pt);
            return `<circle cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="6.5" fill="#FFFFFF" stroke="${room.color}" stroke-width="2.5" pointer-events="all" style="cursor:grab;" data-we-vertex-room="${room.id}" data-we-vertex-idx="${idx}"><title>Ziehen: verschieben · Rechtsklick: Entfernen</title></circle>`;
          }).join('')
        : '';

      const doorColor = room.numericId === 2 ? '#0F766E' : '#B45309';
      const doorsSvg = doors.map((door, dIdx) => {
        const seg = doorwaySegment(room, door);
        if (!seg) return '';
        const [x1, y1] = toPx([seg.x1, seg.y1]);
        const [x2, y2] = toPx([seg.x2, seg.y2]);
        return `
          <line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#FFFFFF" stroke-width="4" stroke-dasharray="6 5" pointer-events="none" />
          <line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="transparent" stroke-width="18" pointer-events="stroke" style="cursor:move;" data-we-door-move="${room.id}" data-we-door-idx="${dIdx}"><title>Ziehen: Durchgang verschieben · Rechtsklick: Entfernen</title></line>
          <circle cx="${x1.toFixed(1)}" cy="${y1.toFixed(1)}" r="7.5" fill="#FFFFFF" stroke="${doorColor}" stroke-width="2.5" pointer-events="all" style="cursor:ew-resize;" data-we-door-handle="${room.id}" data-we-door-idx="${dIdx}" data-we-door-end="start"><title>Ziehen: Breite ändern</title></circle>
          <circle cx="${x2.toFixed(1)}" cy="${y2.toFixed(1)}" r="7.5" fill="#FFFFFF" stroke="${doorColor}" stroke-width="2.5" pointer-events="all" style="cursor:ew-resize;" data-we-door-handle="${room.id}" data-we-door-idx="${dIdx}" data-we-door-end="end"><title>Ziehen: Breite ändern</title></circle>
        `;
      }).join('');

      return `
        <g data-we-room-shape="${room.id}" style="cursor:pointer;">
          <polygon points="${pts}" fill="url(#we-hatch-${room.numericId})" stroke="${room.color}" stroke-width="${isSel ? 2.5 : 1.5}" />
          <polygon points="${pts}" fill="${room.color}" fill-opacity="0.18" />
          ${edgeHits}
          <text x="${cx.toFixed(1)}" y="${(cy + 10).toFixed(1)}" text-anchor="middle" fill="${room.color}" font-family="Mulish, sans-serif" font-size="28" font-weight="800" pointer-events="none">${room.numericId}</text>
          ${doorsSvg}
          ${handles}
        </g>
      `;
    }

    const fillAttr = room.floorTexture?.url ? `url(#we-tex-${room.numericId})` : 'rgba(255,255,255,0.01)';
    const isFloorSel = opts.selectedSurface?.kind === 'floor' && opts.selectedSurface.roomId === room.id;
    const polyCenterPx = toPx(polygonCentroid(room.polygon));

    const wallEdges = room.polygon.flatMap((a, idx) => {
      const b = room.polygon[(idx + 1) % room.polygon.length];
      const outer = isOuterWallEdge(a, b);
      if (outer) {
        return clipSegmentAroundEntrance(a, b, layout).map(([p1, p2]) =>
          renderSelectableWallSegment(room, idx, p1, p2, true, polyCenterPx)
        );
      }
      const edgeDoors = doors.filter(d => d.edgeIndex % room.polygon.length === idx);
      return splitEdgeAroundDoorways(a, b, edgeDoors).map(([p1, p2]) =>
        renderSelectableWallSegment(room, idx, p1, p2, false, polyCenterPx)
      );
    }).join('');
    const dashed = isFloorSel
      ? `<polygon points="${pts}" fill="none" stroke="#2563EB" stroke-width="2.5" stroke-dasharray="8 5" pointer-events="none" />`
      : '';
    return `
      <g data-we-room-shape="${room.id}">
        <polygon points="${pts}" fill="${fillAttr}" style="cursor:pointer;" data-we-floor-room="${room.id}" />
        ${wallEdges}
        ${dashed}
      </g>
    `;
  }).join('');

  return `
    <svg viewBox="0 0 ${opts.width} ${opts.height}" width="${opts.width}" height="${opts.height}" xmlns="http://www.w3.org/2000/svg"
         data-floor-x="${fx}" data-floor-y="${fy}" data-floor-w="${floorPxW}" data-floor-h="${floorPxH}" data-base-scale="${baseScale}">
      <defs>${defs.join('')}</defs>
      <rect x="0" y="0" width="${opts.width}" height="${opts.height}" fill="#0B0F19" />
      ${floorBase}
      ${room1Svg}
      ${carvedSvg}
    </svg>
  `;
}
