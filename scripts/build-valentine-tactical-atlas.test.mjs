import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { buildAtlas, atlasOutput, fitProjection } from './build-valentine-tactical-atlas.mjs';
import { projectTacticalPixel, tacticalAtlasSchema } from '../packages/world-contracts/dist/index.js';

test('baked atlas reproduces the published asset with isolated control points', async () => {
  const atlas = await buildAtlas();
  assert.equal(JSON.stringify(atlas), (await readFile(atlasOutput, 'utf8')).trimEnd());
  const { contentSha256, ...content } = atlas;
  assert.equal(createHash('sha256').update(JSON.stringify(content)).digest('hex'), contentSha256);
  assert.ok(atlas.registration.checks.some(point => point.role === 'control'));
  assert.ok(atlas.registration.checks.every(point => point.error <= 3));
  assert.deepEqual(atlas.sectors.map(sector => sector.id), ['A', 'B', 'C', 'D']);
  assert.equal(atlas.references.length, 35);
  assert.ok(atlas.references.some(ref => ref.status === 'unresolved'));
  assert.ok(atlas.terrain.heights.some(height => height === null));
  assert.ok(atlas.terrain.heights.some(Number.isFinite));
  assert.ok(atlas.terrain.cellMask.includes('0') && atlas.terrain.cellMask.includes('1'));
  assert.ok(atlas.proxies.every(proxy => proxy.minY < proxy.maxY));
  const [first, ...others] = atlas.references;
  assert.equal(tacticalAtlasSchema.safeParse({ ...atlas, references: [others[0], ...others] }).success, false);
  assert.equal(tacticalAtlasSchema.safeParse({ ...atlas, references: [{ ...first, entityRef: undefined }, ...others] }).success, false);
});

test('projection preserves affine anchors, negative Z and rejects collinear pixel inputs', () => {
  const points = [
    { pixel: [0, 0], world: [-400, -900] },
    { pixel: [100, 0], world: [-350, -901] },
    { pixel: [0, 100], world: [-401, -850] },
  ];
  const matrix = fitProjection(points);
  for (const point of points) assert.deepEqual(projectTacticalPixel(matrix, point.pixel).map(Math.round), point.world);
  assert.throws(() => fitProjection(points.map(point => ({ ...point, pixel: [point.pixel[0], 0] }))), /Collinear/);
});
