import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createPlayableBoundary, VALENTINE_BOUNDARY } from '../packages/world-contracts/dist/index.js';
import { bakeRoutes, buildRoutes } from './build-valentine-tactical-routes.mjs';

const line = (from, to, kind = 'road') => [{ id: 'existing-axis', kind, points: [from, to] }];
const bake = (traces, overrides) => bakeRoutes(traces, {
  boundary: createPlayableBoundary([[0, 0], [20, 0], [20, 20], [0, 20]], .25),
  height: () => 10, roadWidth: 6.2, ...overrides,
});
const road = line({ x: 2, z: 2 }, { x: 6, z: 2 });

test('only authored road axes, height samples and directed edges are exported', () => {
  const valid = bake(road);
  assert.deepEqual(valid.nodes, [{ x: 2, z: 2, y: 10 }, { x: 6, z: 2, y: 10 }]);
  assert.deepEqual(valid.edges.map(edge => [edge.from, edge.to]), [[0, 1], [1, 0]]);
  assert.equal(bake(line({ x: 2, z: 2 }, { x: 6, z: 2 }, 'rail')).edges.length, 0);
});

test('rejects clearance at the confirmed boundary and routes into decorative forest outside it', () => {
  assert.equal(bake(line({ x: .1, z: 2 }, { x: .2, z: 4 })).edges.length, 0);
  const boundary = createPlayableBoundary(VALENTINE_BOUNDARY.polygon, VALENTINE_BOUNDARY.playerRadiusMetres);
  const decorativeNorth = line({ x: -250, z: -1110 }, { x: -250, z: -1106 });
  assert.equal(bake(decorativeNorth, { boundary }).edges.length, 0);
});

test('samples the full edge for missing terrain, abrupt elevation, blocked gates and walls', () => {
  assert.equal(bake(road, { height: x => (x > 3 && x < 3.4 ? undefined : 10) }).edges.length, 0);
  assert.equal(bake(road, { height: x => x > 3 ? 11 : 10 }).edges.length, 0);
  for (const obstacle of [3, 5]) {
    const blocked = bake(road, { blocks: (from, to) => from.x < obstacle && to.x >= obstacle });
    assert.equal(blocked.edges.length, 0);
  }
  assert.equal(bake(road, { height: x => 10 + x * .2 }).edges.length, 2);
});

test('baked input is reproducible and bound to the committed atlas and manifest revisions', async () => {
  const graph = await buildRoutes();
  const asset = name => readFile(new URL('../apps/client/public/runtime/valentine/tactical/' + name + '.json', import.meta.url), 'utf8');
  const [baked, atlas] = (await Promise.all([asset('routes'), asset('atlas')])).map(value => JSON.parse(value));
  assert.deepEqual(baked, graph);
  assert.equal(graph.atlas, atlas.contentSha256);
  assert.equal(graph.manifest, atlas.manifestSha256);
  assert.match(graph.revision, /^[a-f0-9]{64}$/);
});
