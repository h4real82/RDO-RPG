import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { buildAtlas, atlasOutput, fitProjection } from './build-valentine-tactical-atlas.mjs';
import { projectTacticalPixel, tacticalAtlasSchema } from '../packages/world-contracts/dist/index.js';

test('baked atlas reproduces the published asset with isolated control points', async () => {
  const atlas = await buildAtlas();
  assert.deepEqual(atlas.dressing?.trees.map(tree => tree.id), [0, 1, 3, 4, 6, 7].map(index => `native-shade-${index}`));
  const firstTree = atlas.dressing.trees[0];
  assert.deepEqual(firstTree.trunkBase, [-248.594, 121.259, -820.002]);
  assert.ok(firstTree.crownMax[1] > firstTree.trunkBase[1] + 6);
  assert.ok(atlas.dressing.trees.every(tree => tree.crownMin[1] > tree.trunkBase[1] + 2.5));
  const keanes = atlas.references.find(ref => ref.referenceId === '6');
  assert.equal(keanes.entityRef, 'second-saloon');
  const keanesProxy = atlas.proxies.find(proxy => proxy.placementId === 'valentine:f02adf080eceead6');
  assert.ok(keanesProxy.silhouette, 'Keanes Saloon has a roof and a raised front above its deck');
  assert.ok(keanesProxy.silhouette.triangles.length <= 40);
  const keanesHeights = keanesProxy.silhouette.vertices.map(([, y]) => y - 120.8063);
  assert.equal(keanesHeights.filter(y => Math.abs(y - 3.64) < 0.01).length, 2, 'gable ridge endpoints');
  assert.equal(keanesHeights.filter(y => Math.abs(y - 4.42) < 0.01).length, 4, 'raised front cap');
  assert.ok(keanesHeights.filter(y => Math.abs(y + 0.79) < 0.01).length >= 4, 'front deck');
  const hotelRef = atlas.references.find(ref => ref.referenceId === '12');
  assert.equal(hotelRef.entityRef, 'hotel');
  const hotel = atlas.proxies.find(proxy => proxy.placementId === 'valentine:cb03cea32867a99b');
  const porch = atlas.proxies.find(proxy => proxy.placementId === 'valentine:6ebd826b625bcb3b');
  assert.ok(hotel.silhouette, 'Saints Hotel has a pitched roof');
  assert.ok(porch.silhouette, 'Saints Hotel has a separate veranda proxy');
  assert.ok(hotel.silhouette.triangles.length + porch.silhouette.triangles.length <= 64);
  assert.ok(hotel.silhouette.vertices.filter(([, y]) => y >= 127.4 && y <= 127.6).length >= 2, 'main ridge');
  assert.ok(porch.silhouette.vertices.every(([, y]) => y > 114.8 && y < 117.8), 'veranda stays below the roof');
  const bankRef = atlas.references.find(ref => ref.referenceId === '11');
  assert.equal(bankRef.entityRef, 'bank');
  const bank = atlas.proxies.find(proxy => proxy.placementId === 'valentine:6d4672cf966268e0');
  assert.ok(bank.silhouette, 'the bank has a flat roof and raised front crest');
  assert.ok(bank.silhouette.triangles.length <= 40);
  const bankHeights = bank.silhouette.vertices.map(([, y]) => y - 120.6122);
  assert.ok(bankHeights.filter(y => Math.abs(y - 1.99) < 0.01).length >= 4, 'flat roof deck');
  assert.ok(bankHeights.filter(y => Math.abs(y - 3.60) < 0.01).length >= 4, 'raised front crest');
  const freightRef = atlas.references.find(ref => ref.referenceId === '5');
  assert.equal(freightRef.entityRef, 'val-freightstn');
  const freight = atlas.proxies.find(proxy => proxy.placementId === 'valentine:707dfd297328323e');
  assert.ok(freight.silhouette, 'the freight depot has a pitched roof and platform canopies');
  assert.ok(freight.silhouette.triangles.length <= 60);
  const freightHeights = freight.silhouette.vertices.map(([, y]) => y - 119.9693);
  assert.equal(freightHeights.filter(y => Math.abs(y - 2.85) < 0.01).length, 2, 'gable ridge endpoints');
  assert.ok(freightHeights.filter(y => Math.abs(y - 0.3) < 0.12).length >= 6, 'lower canopy surfaces');
  const saloonRef = atlas.references.find(ref => ref.referenceId === '16');
  assert.equal(saloonRef.entityRef, 'smithfields-saloon');
  const saloon = atlas.proxies.find(proxy => proxy.placementId === 'valentine:7cbd24eb143b9ee6');
  assert.ok(saloon.silhouette, 'Smithfields Saloon has a roof and veranda silhouette');
  assert.ok(saloon.silhouette.triangles.length <= 60);
  const saloonHeights = saloon.silhouette.vertices.map(([, y]) => y - 122.6945);
  assert.equal(saloonHeights.filter(y => Math.abs(y - 4.7) < 0.1).length, 4, 'ridge and gable tips');
  assert.equal(saloonHeights.filter(y => Math.abs(y + 1.5) < 0.01).length, 2, 'door-side veranda eave');
  assert.equal(JSON.stringify(atlas), (await readFile(atlasOutput, 'utf8')).trimEnd());
  const { contentSha256, ...content } = atlas;
  assert.equal(createHash('sha256').update(JSON.stringify(content)).digest('hex'), contentSha256);
  assert.ok(atlas.registration.checks.some(point => point.role === 'control'));
  assert.ok(atlas.registration.checks.every(point => point.error <= 3));
  assert.deepEqual(atlas.sectors.map(sector => sector.id), ['A', 'B', 'C', 'D']);
  assert.deepEqual(new Set(atlas.references.map(ref => ref.referenceId)),
    new Set([...Array.from({ length: 30 }, (_, index) => String(index + 1)), '3a', '3b', '3c', '3d', '3e']));
  const cinema = atlas.references.find(ref => ref.referenceId === '22');
  assert.equal(cinema.label, 'Kinozelt');
  assert.equal(cinema.entityRef, 'val-07-magiclantern-ext');
  assert.ok(atlas.references.some(ref => ref.status === 'unresolved'));
  assert.ok(atlas.terrain.heights.some(height => height === null));
  assert.ok(atlas.terrain.heights.some(Number.isFinite));
  assert.ok(atlas.terrain.cellMask.includes('0') && atlas.terrain.cellMask.includes('1'));
  assert.ok(atlas.proxies.every(proxy => proxy.minY < proxy.maxY));
  const stationId = atlas.registration.checks.find(point => point.referenceId === '1').placementId;
  const station = atlas.proxies.find(proxy => proxy.placementId === stationId);
  assert.ok(station.silhouette.triangles.length > 12 && station.silhouette.triangles.length <= 100);
  assert.ok(new Set(station.silhouette.vertices.map(([, y]) => y)).size >= 7);
  const churchId = atlas.registration.checks.find(point => point.referenceId === '8').placementId;
  const church = atlas.proxies.find(proxy => proxy.placementId === churchId);
  assert.ok(church.silhouette.triangles.length > 30 && church.silhouette.triangles.length <= 64);
  const churchPlacementY = 133.6269;
  const churchHeights = church.silhouette.vertices.map(([, y]) => y - churchPlacementY);
  assert.ok(churchHeights.filter(y => Math.abs(y - 1) < 0.3).length >= 3, 'main and cross gable ridges');
  assert.ok(churchHeights.filter(y => Math.abs(y - 5.2) < 0.1).length >= 4, 'belfry cap');
  assert.ok(Math.abs(Math.max(...churchHeights) - 11.55) < 0.1, 'spire');
  const invalid = { ...station, silhouette: { ...station.silhouette, triangles: [[0, 1, station.silhouette.vertices.length]] } };
  assert.equal(tacticalAtlasSchema.safeParse({ ...atlas,
    proxies: atlas.proxies.map(proxy => proxy === station ? invalid : proxy),
  }).success, false);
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
