import type { Position } from '../buildings/BuildingTypes';
import { toWorld } from '../buildings/RoomTransform';
import { planExitRoute } from '../interiors/ExitRoute';
import { onFloor, type SpatialContext } from '../interiors/SpatialContext';
import type { TerrainGround } from '../world/TerrainGround';
import type { VisibleMeshCollision } from '../world/VisibleMeshCollision';
import type { SourceTraversal } from '../world/SourceTraversal';
import type { ResolvedAtlas } from './TacticalMapGeometry';
import { legLength, readRouteGraph, RoutePlanner, type RouteLeg, type SegmentCheck } from './RoutePlanner';
import { RouteState } from './RouteState';

interface WorldProbe {
  ground: TerrainGround;
  collision: VisibleMeshCollision;
  traversal: SourceTraversal;
  context(): SpatialContext;
  ready(x: number, z: number): boolean;
  readyRevision?(): number;
  onFoot(): boolean;
  inside(point: Position): boolean;
  within(point: Position): boolean;
}

async function loadRouteGraph(atlas: ResolvedAtlas | undefined, signal?: AbortSignal) {
  let graph;
  if (atlas?.terrain && atlas.sectors.length) {
    try {
      const response = await fetch('/runtime/valentine/tactical/routes.json', { signal });
      if (response.ok) graph = readRouteGraph(await response.json(), atlas);
    } catch {
      // The map stays usable when a deployment has no compatible routing data.
    }
  }

  return graph;
}

export function checkRouteSegment(world: Pick<WorldProbe, 'ground' | 'collision' | 'traversal' | 'ready' | 'inside' | 'within'>,
  from: Position, to: Position, allowInterior = false): SegmentCheck {
  if (!world.within(from) || !world.within(to)) return { reason: 'blocked' };
  const start = world.ground.heightAt(from.x, from.z, from.y);
  if (!world.ready(from.x, from.z) || !world.ready(to.x, to.z) || start === undefined) return { reason: 'missing' };
  if (Math.abs(start - from.y) > .09 || (!allowInterior && world.inside(from))
    || world.collision.overlapsBody(from)) return { reason: 'blocked' };

  const points = [from];
  const end = { ...to };
  const found = world.traversal.resolve(from, end, sample => world.ready(sample.x, sample.z), sample => {
    if (!allowInterior && world.inside(sample)) return false;
    points.push(sample);
    return true;
  });
  if (!found) return { reason: world.traversal.blockedReason === 'terrain' ? 'missing' : 'blocked' };
  if (Math.abs(end.y - to.y) > .09 || world.collision.overlapsBody(end)) return { reason: 'blocked' };
  // Preserve the graph endpoints so length and the A* heuristic agree at joins.
  points[points.length - 1] = to;
  return { points };
}

export async function makeTacticalRouteNavigation(atlas: ResolvedAtlas | undefined, geometry: string,
  world: WorldProbe, signal?: AbortSignal) {
  const graph = await loadRouteGraph(atlas, signal);
  const check = (from: Position, to: Position, allowInterior = false) => checkRouteSegment(world, from, to, allowInterior);
  const planner = graph ? new RoutePlanner(graph, check) : undefined;
  const height = (x: number, z: number, y: number) => world.ready(x, z) ? world.ground.heightAt(x, z, y) : undefined;
  const accessCheck = (from: Position, to: Position) => world.traversal.resolve(from, to,
    p => world.ready(p.x, p.z));
  const access = (start: Position, points: readonly Position[], allowInterior: boolean) => {
    const legs: RouteLeg[] = [];
    let last = start;
    for (const point of points) {
      const result = check(last, point, allowInterior);
      if (!('points' in result)) return;
      legs.push(result.points);
      last = point;
    }
    return legs;
  };

  const state = new RouteState((position, target) => {
    if (!planner) return { reason: 'incompatible' };
    if (!world.onFoot()) return { reason: 'foot' };
    const context = world.context();
    let start = { point: position, access: undefined as RouteLeg[] | undefined };
    if (context.mode === 'indoor') {
      if (!context.floor || !onFloor(context.floor, position)) return { reason: 'floor' };
      const exit = planExitRoute(context.floor.layout, position, height, accessCheck);
      const legs = exit && access(position, exit, true);
      if (!exit || !legs) return { reason: 'floor' };
      start = { point: exit.at(-1)!, access: legs };
    }
    if (target.kind === 'unavailable') return { reason: 'unreachable' };
    if (target.kind === 'terrain') {
      if (!world.within(target.point)) return { reason: 'unreachable' };
      if (!world.ready(target.point.x, target.point.z)) return { reason: 'missing' };
      const y = world.ground.heightAt(target.point.x, target.point.z);
      if (y === undefined) return { reason: 'missing' };
      return planner.plan(start, { point: { ...target.point, y } });
    }

    const reference = atlas!.references.find(ref => ref.referenceId === target.referenceId);
    if (reference?.availability !== 'available' || !reference.building) return { reason: 'unreachable' };
    let best: ReturnType<RoutePlanner['plan']> = { reason: 'unreachable' };
    let length = Infinity;
    let missing = false;
    for (const entrance of reference.entrances) {
      const layout = reference.building.floors.find(floor => floor.id === entrance.floorId)?.layout;
      if (!layout) continue;
      const door = toWorld(layout, { x: layout.doorX, y: layout.floorY, z: layout.front + layout.frontDirection * .85 });
      if (!world.ready(door.x, door.z)) { missing = true; continue; }
      const layouts = layout.porch ? layout.porch.stairs.filter(stair => !stair.role).map(stair => ({
        ...layout, porch: { ...layout.porch!, stairs: [stair] },
      })) : [layout];
      for (const candidate of layouts) {
        const exit = planExitRoute(candidate, door, height, accessCheck);
        if (!exit?.length) continue;
        const reversed = [door, ...exit].reverse();
        const legs = access(reversed[0], reversed.slice(1), false);
        if (!legs) continue;
        const plan = planner.plan(start, { point: reversed[0], access: legs });
        if ('reason' in plan) { missing ||= plan.reason === 'missing'; continue; }
        const cost = plan.legs.reduce((total, leg) => total + legLength(leg), 0);
        if (cost < length) { best = plan; length = cost; }
      }
    }
    return missing && 'reason' in best ? { reason: 'missing' } : best;
  });
  return { state, geometry: JSON.stringify([geometry, graph?.revision]),
    readyRevision: () => world.readyRevision?.() ?? 0,
    recheck: (leg: RouteLeg) => world.onFoot() && 'points' in check(leg[0], leg.at(-1)!, world.inside(leg[0])) };
}

export type TacticalRouteNavigation = Awaited<ReturnType<typeof makeTacticalRouteNavigation>>;
