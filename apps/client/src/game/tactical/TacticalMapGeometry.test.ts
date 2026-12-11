import { InstancedBufferGeometry, LineSegments, Raycaster, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { makeProxies, makeTerrainGrid, type ResolvedAtlas } from './TacticalMapGeometry';

it('renders building edges in one instanced draw while keeping individual picks', () => {
  const proxies = [0, 10].map((x, index) => ({
    placementId: String(index),
    footprint: [[x, 0], [x + 2, 0], [x + 2, 2], [x, 2]],
    minY: 0,
    maxY: 2,
  }));
  const atlas = { references: proxies.map((proxy, index) => ({
    availability: 'available', referenceId: String(index), proxies: [proxy],
  })) } as ResolvedAtlas;
  const buildings = makeProxies(atlas);
  const outlines = buildings.group.children.filter(object => object instanceof LineSegments);
  expect(outlines).toHaveLength(1);
  expect(outlines[0].geometry).toBeInstanceOf(InstancedBufferGeometry);
  expect((outlines[0].geometry as InstancedBufferGeometry).instanceCount).toBe(24);
  buildings.group.updateMatrixWorld(true);
  const ray = new Raycaster(new Vector3(11, 5, 1), new Vector3(0, -1, 0));
  expect(ray.intersectObjects(buildings.meshes, false)[0]?.object.userData.referenceId).toBe('1');
  buildings.select('1');
  expect(buildings.meshes.map(mesh => mesh.children[0].visible)).toEqual([false, true]);
});

it('draws one terrain-grid instance for each cell in the atlas mask', () => {
  const terrain: NonNullable<ResolvedAtlas['terrain']> = { placements: {}, columns: 3, rows: 2, origin: [100, 200], step: 10,
    heights: [1, 2, 3, 4, 5, 6], cellMask: '01' };
  const grid = makeTerrainGrid(terrain);
  expect(grid.geometry.instanceCount).toBe(1);
  expect(Array.from(grid.geometry.getAttribute('cellOrigin').array)).toEqual([110, 200]);
  expect(Array.from(grid.geometry.getAttribute('cellHeights').array)).toEqual([2, 3, 5, 6]);
});
