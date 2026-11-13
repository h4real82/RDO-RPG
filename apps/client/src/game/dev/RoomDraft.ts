import type { BuildingDefinition, Position, RoomLayout } from '../buildings/BuildingTypes';
import { containsRoomPoint, toWorld } from '../buildings/RoomTransform';
import { createAuthoredRoom } from '../world/AuthoredBank';
import { hotelBedMarks } from '../venues/HotelScene';
import { VisibleMeshCollision } from '../world/VisibleMeshCollision';

export type RoomFixture = NonNullable<RoomLayout['fixtures']>[number];
type Change = { id: string; source: string; position: Position; yaw: number; size: Position } | { id: string; remove: true };
export interface RoomDraft {
  schemaVersion: 1;
  buildingId: string;
  floorId: string;
  baseRevision: string;
  changes: Change[];
}

const actionByFixture: Record<string, string> = {
  'deluxe-wardrobe': 'hotel-wardrobe-open',
  'deluxe-nightstand': 'hotel-nightstand-search',
  'room-dresser': 'hotel-tv-toggle',
  'room-armchair': 'hotel-tv-chair-use',
  'hotel-upper-sofa': 'hotel-upper-sofa-use',
  'hotel-upper-picture': 'hotel-bedroom-picture-view',
  'hotel-upper-lounge-picture': 'hotel-lounge-picture-view'
};
const dependentFixture: Record<string, string> = {
  'deluxe-nightstand': 'deluxe-bedside-lamp',
  'room-dresser': 'hotel-lounge-tv'
};
const movableKinds = new Set(['rug', 'chair', 'plain-table', 'armchair', 'dresser', 'wardrobe', 'picture', 'hotel-mirror', 'hotel-six-sofa']);
const repeatableKinds = new Set(['rug', 'chair', 'plain-table', 'armchair', 'dresser', 'wardrobe']);
export const canMoveFixture = (fixture: RoomFixture) => movableKinds.has(fixture.kind ?? '');
export const canCopyFixture = (fixture: RoomFixture) => repeatableKinds.has(fixture.kind ?? '');
export const canRemoveFixture = (fixture: RoomFixture) => canMoveFixture(fixture) && !Object.hasOwn(actionByFixture, fixture.id);
export const canRotateFixture = (fixture: RoomFixture) => canMoveFixture(fixture)
  && !fixture.wallMounted && fixture.kind !== 'hotel-mirror' && fixture.kind !== 'hotel-six-sofa';
export const canResizeFixture = (fixture: RoomFixture) => canMoveFixture(fixture) && fixture.kind !== 'hotel-six-sofa';

const same = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right);
const revision = (value: unknown) => {
  let hash = 2166136261;
  for (const char of JSON.stringify(value)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0).toString(16).padStart(8, '0');
};

export function draftFor(building: BuildingDefinition, floorId: string): RoomDraft {
  const floor = building.floors.find(floor => floor.id === floorId);
  if (!floor) throw new Error('Stockwerk fehlt.');
  return {
    schemaVersion: 1, buildingId: building.id, floorId,
    baseRevision: revision([floor.layout, building.actions.filter(action => action.floorId === floorId)]),
    changes: []
  };
}

export function fixtureExtents(fixture: RoomFixture) {
  const cos = Math.abs(Math.cos(fixture.yaw ?? 0)), sin = Math.abs(Math.sin(fixture.yaw ?? 0));
  return { x: (fixture.size.x * cos + fixture.size.z * sin) / 2, z: (fixture.size.x * sin + fixture.size.z * cos) / 2 };
}

export function fixturePlacementExtents(fixture: RoomFixture) {
  return fixture.wallMounted || fixture.kind === 'hotel-mirror'
    ? { x: .13, z: .13 } : fixtureExtents(fixture);
}

function shiftAnchor(point: Position, from: RoomFixture, to: RoomFixture): Position {
  const angle = (to.yaw ?? 0) - (from.yaw ?? 0);
  const dx = point.x - from.position.x, dz = point.z - from.position.z;
  return {
    x: to.position.x + dx * Math.cos(angle) + dz * Math.sin(angle),
    y: point.y + to.position.y - from.position.y,
    z: to.position.z - dx * Math.sin(angle) + dz * Math.cos(angle)
  };
}

export function applyRoomDraft(building: BuildingDefinition, draft: RoomDraft): BuildingDefinition {
  if (!draft || typeof draft !== 'object') throw new Error('Ungültiger Raumentwurf.');
  const identity = draftFor(building, draft.floorId);
  if (draft.schemaVersion !== identity.schemaVersion || draft.buildingId !== identity.buildingId
    || draft.baseRevision !== identity.baseRevision || !Array.isArray(draft.changes) || draft.changes.length > 60) {
    throw new Error('Der Entwurf passt zu keinem aktuellen Hotelstockwerk.');
  }
  const floor = building.floors.find(floor => floor.id === draft.floorId)!;
  const fixtures = new Map(floor.layout.fixtures?.map(fixture => [fixture.id, fixture]));
  const original = new Map(fixtures), changedIds = new Set<string>();
  let actions = building.actions;
  for (const change of draft.changes) {
    if (!change || typeof change.id !== 'string' || changedIds.has(change.id)) throw new Error('Objektkennung im Entwurf ungültig.');
    changedIds.add(change.id);
    const existing = original.get(change.id);
    if ('remove' in change) {
      if (change.remove !== true || !existing || !canRemoveFixture(existing)) throw new Error('Dieses Objekt kann nicht entfernt werden.');
      fixtures.delete(change.id);
      continue;
    }
    const source = original.get(change.source);
    const position = change.position, size = change.size;
    if (!source || !canMoveFixture(source) || (existing ? existing !== source : !canCopyFixture(source) || !/^entwurf-[a-f0-9-]{36}$/.test(change.id))
      || !position || !size || ![position.x, position.y, position.z, size.x, size.y, size.z, change.yaw].every(Number.isFinite)
      || [size.x, size.y, size.z].some(value => value < .02 || value > 12)
      || Math.abs(position.y - source.position.y) > 1.6
      || !canRotateFixture(source) && change.yaw !== (source.yaw ?? 0)
      || !canResizeFixture(source) && !same(source.size, size)) {
      throw new Error('Der Entwurf enthält eine ungültige Änderung für ' + change.id + '.');
    }
    const fixture = { ...source, id: change.id, position: { x: position.x, y: position.y, z: position.z },
      size: { x: size.x, y: size.y, z: size.z }, yaw: change.yaw };
    fixtures.set(fixture.id, fixture);
    const dependent = existing && original.get(dependentFixture[existing.id]);
    if (dependent) {
      const anchor = { ...dependent.position, y: dependent.position.y + fixture.size.y - existing.size.y };
      fixtures.set(dependent.id, {
        ...dependent, position: shiftAnchor(anchor, existing, fixture),
        yaw: (dependent.yaw ?? 0) + fixture.yaw - (existing.yaw ?? 0)
      });
    }
    const actionId = existing && actionByFixture[existing.id];
    if (actionId) actions = actions.map(action => action.id === actionId ? {
      ...action,
      position: action.position && shiftAnchor(action.position, existing, fixture),
      interactionPosition: action.interactionPosition && {
        ...shiftAnchor(action.interactionPosition, existing, fixture), y: action.interactionPosition.y
      }
    } : action);
  }
  return {
    ...building, actions,
    floors: building.floors.map(item => item === floor ? {
      ...item, layout: { ...item.layout, fixtures: [...fixtures.values()] }
    } : item)
  };
}

const overlaps = (a: RoomFixture, b: RoomFixture): boolean => {
  const e = fixtureExtents(a), f = fixtureExtents(b);
  return Math.abs(a.position.x - b.position.x) + .015 < e.x + f.x
    && Math.abs(a.position.z - b.position.z) + .015 < e.z + f.z
    && a.position.y < b.position.y + b.size.y - .015 && b.position.y < a.position.y + a.size.y - .015;
};

export function roomDraftProblems(original: BuildingDefinition, building: BuildingDefinition, draft: RoomDraft): string[] {
  const layout = building.floors.find(floor => floor.id === draft.floorId)!.layout;
  const fixtures = layout.fixtures ?? [];
  const changed = new Set(draft.changes.filter(change => !('remove' in change)).map(change => change.id));
  const problems = new Set<string>();
  const point = (x: number, z: number): Position => ({ x, y: layout.floorY, z });
  const lower = building.floors.find(floor => floor.layout.stairs?.some(stair => stair.toFloorId === draft.floorId));
  const stair = lower?.layout.stairs?.find(stair => stair.toFloorId === draft.floorId);
  for (const fixture of fixtures.filter(fixture => changed.has(fixture.id))) {
    const extents = fixturePlacementExtents(fixture);
    if (![-1, 1].every(x => [-1, 1].every(z => containsRoomPoint(layout, {
      x: fixture.position.x + x * extents.x, z: fixture.position.z + z * extents.z
    })))) problems.add(fixture.id + ' liegt außerhalb des Bodens oder über der Treppe.');
    if (fixture.collision && fixtures.some(other => other !== fixture && other.collision && overlaps(fixture, other))) {
      problems.add(fixture.id + ' überschneidet sich mit einer Wand oder einem Möbel.');
    }
  }
  if (!changed.size || problems.size) return [...problems];

  const room = createAuthoredRoom(layout);
  const collision = new VisibleMeshCollision();
  collision.add(room.walls);
  const world = (position: Position) => toWorld(layout, position);
  const blocked = (position: Position) => !containsRoomPoint(layout, position) || collision.overlapsBody(world(position));
  const clear = (from: Position, to: Position) => !blocked(to) && !collision.blocksTransition(world(from), world(to));
  try {
    if (stair) {
      const length = Math.hypot(stair.to.x - stair.from.x, stair.to.z - stair.from.z);
      const forward = (distance: number) => point(stair.to.x + (stair.to.x - stair.from.x) / length * distance,
        stair.to.z + (stair.to.z - stair.from.z) / length * distance);
      if (blocked(forward(.4)) || !clear(forward(.4), forward(1.05))) problems.add('Der Treppenaustritt ist blockiert.');
    }
    const from = point(-323.1, -762.35), hall = point(-323.1, -774.07);
    if (!clear(from, hall) || !clear(from, point(-327.1, -762.35)) || !clear(hall, point(-327.1, -774.07))
      || !clear(point(-323.1, -769.47), point(-327.05, -769.47))) problems.add('Ein Durchgang im Hotel ist blockiert.');
    const bed = hotelBedMarks(layout);
    if (bed) {
      const path = [bed.side, bed.corner, bed.foot];
      if (path.some(position => collision.overlapsBody(position))
        || collision.blocksTransition(bed.side, bed.corner) || collision.blocksTransition(bed.corner, bed.foot)) {
        problems.add('Der Zugang zur Hotelszene ist blockiert.');
      }
    }
    for (const action of building.actions) {
      if (action.floorId !== draft.floorId || !action.interactionPosition) continue;
      const previous = original.actions.find(item => item.id === action.id);
      const changedAction = !same(previous?.interactionPosition, action.interactionPosition);
      if (blocked(action.interactionPosition) && (changedAction || fixtures.some(fixture => changed.has(fixture.id) && fixture.collision
        && Math.hypot(fixture.position.x - action.interactionPosition!.x, fixture.position.z - action.interactionPosition!.z) < Math.hypot(fixture.size.x, fixture.size.z) / 2 + .3))) {
        problems.add('Der Bedienpunkt „' + action.label + '“ ist blockiert.');
      }
    }
  } finally {
    collision.remove(room.walls);
    room.dispose();
  }
  return [...problems];
}

