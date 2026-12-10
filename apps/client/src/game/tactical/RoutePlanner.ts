import type { Position } from '../buildings/BuildingTypes';

export type RouteLeg = readonly Position[];
export type RouteFailure = 'unreachable' | 'missing' | 'floor' | 'foot' | 'incompatible';
export type SegmentCheck = { points: RouteLeg } | { reason: 'blocked' | 'missing' };
export type CheckSegment = (from: Position, to: Position) => SegmentCheck;
export interface RouteGraph {
  nodes: Position[];
  edges: { from: number; to: number }[];
  revision: string;
}
export interface RouteEndpoint {
  point: Position;
  /** Validated exterior access. For a start it ends at point, for a goal it starts there. */
  access?: readonly RouteLeg[];
}
export type RoutePlan = { legs: readonly RouteLeg[] } | { reason: RouteFailure };
export const metres = (a: Position, b: Position) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
export const legLength = (leg: RouteLeg) => leg.reduce((sum, point, i) => sum + (i ? metres(leg[i - 1], point) : 0), 0);

const SNAP_METRES = 24;
const MAX_CONNECTIONS = 12;

export class RoutePlanner {
  private readonly outgoing: number[][];

  constructor(private readonly graph: RouteGraph, private readonly check: CheckSegment) {
    this.outgoing = graph.nodes.map(() => []);
    for (const { from, to } of graph.edges) this.outgoing[from].push(to);
  }

  plan(start: RouteEndpoint, goal: RouteEndpoint): RoutePlan {
    const { nodes } = this.graph;
    let missing = false;
    const valid = (from: Position, to: Position) => {
      const result = this.check(from, to);
      if ('points' in result) return result.points;
      if (result.reason === 'missing') missing = true;
    };
    const nearby = (point: Position) => nodes.map((node, id) => ({ id, distance: metres(node, point) }))
      .filter(({ distance }) => distance <= SNAP_METRES)
      .sort((a, b) => a.distance - b.distance).slice(0, MAX_CONNECTIONS);
    const ends = new Map<number, RouteLeg>();
    for (const { id } of nearby(goal.point)) {
      const edge = valid(nodes[id], goal.point);
      if (edge) ends.set(id, edge);
    }
    const fail = (): RoutePlan => ({ reason: missing ? 'missing' : 'unreachable' });
    if (!ends.size) return fail();

    const scores = new Map<number, number>();
    const parents = new Map<number, { previous?: number; leg: RouteLeg }>();
    const open = new Set<number>();
    for (const { id } of nearby(start.point)) {
      const leg = valid(start.point, nodes[id]);
      if (!leg) continue;
      scores.set(id, legLength(leg));
      parents.set(id, { leg });
      open.add(id);
    }
    let best = Infinity;
    let end: number | undefined;
    while (open.size) {
      let current: number | undefined;
      let priority = best;
      for (const id of open) {
        const estimate = scores.get(id)! + metres(nodes[id], goal.point);
        if (estimate < priority) { current = id; priority = estimate; }
      }
      if (current === undefined) break;
      open.delete(current);
      const cost = scores.get(current)!;
      const finish = ends.get(current);
      if (finish && cost + legLength(finish) < best) {
        best = cost + legLength(finish);
        end = current;
      }
      for (const next of this.outgoing[current]) {
        if (cost + metres(nodes[current], nodes[next]) >= (scores.get(next) ?? Infinity)) continue;
        const leg = valid(nodes[current], nodes[next]);
        if (!leg) continue;
        const candidate = cost + legLength(leg);
        if (candidate >= (scores.get(next) ?? Infinity)) continue;
        scores.set(next, candidate);
        parents.set(next, { previous: current, leg });
        open.add(next);
      }
    }
    if (end === undefined) return fail();
    const legs = [ends.get(end)!];
    for (let cursor: number | undefined = end; cursor !== undefined;) {
      const entry: { previous?: number; leg: RouteLeg } = parents.get(cursor)!;
      legs.push(entry.leg);
      cursor = entry.previous;
    }
    return { legs: [...(start.access ?? []), ...legs.reverse(), ...(goal.access ?? [])] };
  }
}

export function readRouteGraph(raw: unknown, atlas: { contentSha256: string; manifestSha256: string }): RouteGraph | undefined {
  if (!raw || typeof raw !== 'object') return;
  const graph = raw as RouteGraph & { schemaVersion: number; atlas: string; manifest: string };
  if (graph.schemaVersion !== 1 || graph.atlas !== atlas.contentSha256 || graph.manifest !== atlas.manifestSha256
    || !/^[a-f0-9]{64}$/.test(graph.revision) || !Array.isArray(graph.nodes) || !Array.isArray(graph.edges)
    || graph.nodes.length > 10_000 || graph.edges.length > 40_000
    || !graph.nodes.every(point => point && [point.x, point.y, point.z].every(Number.isFinite))
    || !graph.edges.every(edge => edge && [edge.from, edge.to].every(id => Number.isInteger(id) && id >= 0 && id < graph.nodes.length))) return;
  return graph;
}
