import { describe, expect, it } from 'vitest';
import { collectEditorBuildings, createBuildingPickLayer } from './WorldEditorBuildings';

describe('WorldEditorBuildings (WED-03 · Tactical-Map Single Source of Truth)', () => {
  it('loads all playable Valentine buildings from BuildingRegistry with valid bounds and names', () => {
    const records = collectEditorBuildings();
    expect(records.length).toBeGreaterThanOrEqual(30);
    const saloon = records.find(r => r.id === 'smithfields-saloon');
    expect(saloon).toBeDefined();
    expect(saloon?.name).toContain('Saloon');
    expect(saloon?.size.x).toBeGreaterThan(1);
    expect(saloon?.size.z).toBeGreaterThan(1);

    const multiFloor = records.find(r => r.floorCount > 1);
    expect(multiFloor).toBeDefined();
  });

  it('aligns pick mesh and wireframes with each building true yaw (OBB)', () => {
    const records = collectEditorBuildings();
    const rotated = records.find(r => Math.abs(r.yaw) > 0.05);
    expect(rotated).toBeDefined();
    const layer = createBuildingPickLayer([rotated!]);
    expect(layer.pickMeshes[0].rotation.y).toBeCloseTo(rotated!.yaw, 5);
    expect(layer.pickMeshes[0].position.x).toBeCloseTo(rotated!.center.x, 5);
    expect(layer.pickMeshes[0].position.z).toBeCloseTo(rotated!.center.z, 5);
    layer.dispose();
  });

  it('creates pick meshes and toggles hover/selection wireframes cleanly', () => {
    const records = collectEditorBuildings().slice(0, 3);
    const layer = createBuildingPickLayer(records);
    expect(layer.pickMeshes.length).toBe(3);

    layer.setHover(records[0].id);
    layer.setSelected(records[1].id);
    layer.setHover(records[1].id); // selected suppresses hover wireframe
    layer.dispose();
  });
});
