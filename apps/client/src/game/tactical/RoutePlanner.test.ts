import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { SourceTraversal } from '../world/SourceTraversal';
import { TerrainGround } from '../world/TerrainGround';
import { VisibleMeshCollision } from '../world/VisibleMeshCollision';
import { checkRouteSegment } from './TacticalRouteNavigation';
import { legLength, readRouteGraph, RoutePlanner, type CheckSegment } from './RoutePlanner';

const p = (x: number, y = 0, z = 0) => ({ x, y, z });
const nodes = [p(0), p(30), p(55, 60), p(55, 0, 10), p(80), p(110)];
const edges = [[0, 1], [1, 2], [2, 4], [1, 3], [3, 4], [4, 5]]
  .map(([from, to]) => ({ from, to }));
const graph = { nodes, edges, revision: 'a'.repeat(64) };
const allow: CheckSegment = (a, b) => ({ points: [a, b] });
const start = { point: p(0) }, goal = { point: p(110) };

describe('RoutePlanner', () => {
  it('uses the shortest allowable 3D route and includes the validated access segments', () => {
    const plan = new RoutePlanner(graph, allow).plan(start, { ...goal, access: [[goal.point, p(113, 4)]] });
    expect(plan).toHaveProperty('legs');
    if ('reason' in plan) return;
    expect(plan.legs.flat()).toContainEqual(nodes[3]);
    expect(plan.legs.flat()).not.toContainEqual(nodes[2]);
    expect(plan.legs.map(legLength).reduce((a, b) => a + b)).toBeCloseTo(65 + 2 * Math.hypot(25, 10));
  });

  it('skips a blocked edge and rejects a blocked start, wrong floor or remote snap', () => {
    const check: CheckSegment = (a, b) => a === nodes[1] && b === nodes[3] || a.y === 9 || b === goal.point
      ? { reason: 'blocked' } : allow(a, b);
    const detour = new RoutePlanner(graph, (a, b) => a === nodes[1] && b === nodes[3]
      ? { reason: 'blocked' } : allow(a, b)).plan(start, goal);
    expect('legs' in detour && detour.legs.flat()).toContainEqual(nodes[2]);
    expect(new RoutePlanner(graph, check).plan(start, goal)).toEqual({ reason: 'unreachable' });
    expect(new RoutePlanner(graph, check).plan({ point: p(0, 9) }, { point: p(111) })).toEqual({ reason: 'unreachable' });
    expect(new RoutePlanner(graph, allow).plan(start, { point: p(150) })).toEqual({ reason: 'unreachable' });
  });

  it('uses the walking physics for walls, a closed gate, missing chunks and the wrong support height', () => {
    const ground = new TerrainGround();
    const tile = new Group();
    tile.add(new Mesh(new PlaneGeometry(30, 30).rotateX(-Math.PI / 2), new MeshBasicMaterial()));
    ground.add(tile);
    const collision = new VisibleMeshCollision();
    const gate = new Group();
    const panel = new Mesh(new BoxGeometry(.1, 2, 4), new MeshBasicMaterial());
    panel.position.y = 1;
    gate.add(panel);
    const traversal = new SourceTraversal(ground, collision);
    const world = { ground, collision, traversal, ready: () => true, inside: () => false, within: () => true };
    const from = p(-2), to = p(2);
    expect(checkRouteSegment(world, from, to)).toHaveProperty('points');
    collision.add(gate);
    expect(checkRouteSegment(world, from, to)).toEqual({ reason: 'blocked' });
    expect(checkRouteSegment(world, to, from)).toEqual({ reason: 'blocked' });
    collision.remove(gate);
    expect(checkRouteSegment(world, p(-2, .5), to)).toEqual({ reason: 'blocked' });
    expect(checkRouteSegment({ ...world, ready: x => Math.abs(x) > .3 }, from, to)).toEqual({ reason: 'missing' });
    expect(checkRouteSegment({ ...world, inside: point => Math.abs(point.x) < .3 }, from, to)).toEqual({ reason: 'blocked' });
  });

  it('reports unloaded segments and rejects incompatible graph inputs', () => {
    expect(new RoutePlanner(graph, () => ({ reason: 'missing' })).plan(start, goal)).toEqual({ reason: 'missing' });
    const parsed = { ...graph, schemaVersion: 1, atlas: 'a', manifest: 'm' };
    const revision = { contentSha256: 'a', manifestSha256: 'm' };
    expect(readRouteGraph(parsed, revision)).toBeDefined();
    expect(readRouteGraph(parsed, { ...revision, manifestSha256: 'other' })).toBeUndefined();
    expect(readRouteGraph({ ...parsed, edges: [{ from: 0, to: 999 }] }, revision)).toBeUndefined();
  });
});
