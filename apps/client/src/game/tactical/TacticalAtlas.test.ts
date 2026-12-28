import { describe, expect, it } from 'vitest';
import { tacticalAtlasSchema, worldManifestSchema } from '@rdo-rpg/world-contracts';
import rawAtlas from '../../../public/runtime/valentine/tactical/atlas.json';
import rawManifest from '../../../../../data/runtime/valentine/verified-scene/rdo_world_manifest.json';
import { BUILDINGS, createBuildingRegistry } from '../buildings/BuildingRegistry';
import { isBasePlacement } from '../world/BaseWorld';
import { loadTacticalAtlas, resolveTacticalAtlas, tacticalTerrainHeight } from './TacticalAtlas';
import { disposeTacticalScene, makeProxies, makeShadeTrees } from './TacticalMapGeometry';

const atlas = tacticalAtlasSchema.parse(rawAtlas);
const manifest = worldManifestSchema.parse(rawManifest);
const station = BUILDINGS.byId.get('station')!;
const scene = { manifest, buildings: BUILDINGS, pois: [] };

describe('Valentine tactical atlas', () => {
  it('only resolves shade trees for compatible dressing in the effective profile', () => {
    const result = resolveTacticalAtlas(atlas, scene);
    expect(result.shadeTrees).toHaveLength(6);
    const wireframe = makeShadeTrees(result.shadeTrees)!;
    expect(wireframe.visible).toBe(false);
    const positions = wireframe.geometry.getAttribute('position');
    expect(positions.count).toBe(6 * 62);
    expect(positions.getY(0)).toBeCloseTo(result.shadeTrees[0].trunkBase[1], 3);
    wireframe.geometry.dispose();
    wireframe.material.dispose();
    const id = atlas.dressing!.placementId;
    const withoutDressing = manifest.placements.filter(placement => placement.id !== id);
    const movedDressing = manifest.placements.map(placement => placement.id === id
      ? { ...placement, position: { ...placement.position, x: placement.position.x + 5 } } : placement);
    for (const placements of [withoutDressing, movedDressing]) {
      expect(resolveTacticalAtlas(atlas, { ...scene, manifest: { ...manifest, placements } }).shadeTrees).toEqual([]);
    }
    expect(resolveTacticalAtlas(atlas, { ...scene, manifestSha256: '0'.repeat(64) }).shadeTrees).toEqual([]);
  });
  it('resolves negative XZ and joins the effective floor and actions through the registry', () => {
    const result = resolveTacticalAtlas(atlas, scene);
    const ref = result.references.find(ref => ref.referenceId === '1')!;
    expect(ref.building?.floors[0].id).toBe('ground');
    expect(ref.building?.actions.map(action => action.id)).toContain('station-master');
    expect(ref.floorVolumes?.[0].minY).toBe(station.floors[0].layout.floorY);
    expect(ref.entrances[0]?.position.z).toBeLessThan(0);
    expect(result.references.find(ref => ref.referenceId === '13')?.building?.id).toBe('val-03-jail-ext');
    expect(result.references.find(ref => ref.referenceId === '4')?.building?.id).toBe('sheriff-house');
    expect(result.references.find(ref => ref.referenceId === '23')?.availability).toBe('unresolved');
    expect(tacticalTerrainHeight(result.terrain!, -196, -652)).toBeCloseTo(111.807, 3);
    expect(tacticalTerrainHeight(result.terrain!, 198, 654)).toBeUndefined();
  });

  it('applies base restrictions and published effective registry changes', () => {
    const base = resolveTacticalAtlas(atlas, {
      manifest: { ...manifest, placements: manifest.placements.filter(isBasePlacement) },
      sourceManifest: manifest,
      buildings: createBuildingRegistry(BUILDINGS.all.map(building => ({ ...building, actions: [] }))), pois: [],
    });
    expect(base.terrain).toBeDefined();
    expect(base.sectors).toHaveLength(4);
    expect(base.references.find(ref => ref.referenceId === '1')?.building?.actions).toEqual([]);
    const revisedStation = { ...station, actions: station.actions.slice(1) };
    const configured = resolveTacticalAtlas(atlas, { ...scene, buildings: createBuildingRegistry([revisedStation]) });
    expect(configured.references.find(ref => ref.referenceId === '1')?.building?.actions).toEqual(revisedStation.actions);
    expect(configured.references.find(ref => ref.referenceId === '12')?.availability).toBe('unavailable');
  });

  it('lights only the selected reference and removes a stale station silhouette on profile rebuild', () => {
    const base = makeProxies(resolveTacticalAtlas(atlas, scene));
    const stationMesh = base.meshes.find(mesh => mesh.userData.referenceId === '1')!;
    const churchMesh = base.meshes.find(mesh => mesh.userData.referenceId === '8')!;
    const highlights = () => base.meshes.filter(mesh => mesh.children[0].visible);
    const marker = base.selectionMarkerLayer.children[0];
    expect(marker.visible).toBe(false);
    expect(base.selectionMarkerLayer.visible).toBe(false);
    const expectMarkerAbove = (mesh: typeof stationMesh) => {
      mesh.geometry.computeBoundingBox();
      const { min, max } = mesh.geometry.boundingBox!;
      expect(marker.visible).toBe(true);
      expect(marker.position.toArray()).toEqual([(min.x + max.x) / 2, max.y, (min.z + max.z) / 2]);
    };
    expect(stationMesh.geometry.index!.count / 3).toBe(47);
    base.select('1');
    expect(highlights()).toEqual([stationMesh]);
    expectMarkerAbove(stationMesh);
    base.select('8');
    expect(highlights()).toEqual([churchMesh]);
    expectMarkerAbove(churchMesh);
    base.select();
    expect(highlights()).toEqual([]);
    expect(marker.visible).toBe(false);
    disposeTacticalScene(base.group);

    const moved = { ...manifest, placements: manifest.placements.map(placement => placement.id === station.sourcePlacementIds[0]
      ? { ...placement, position: { ...placement.position, x: placement.position.x + 5 } } : placement) };
    const revisedAtlas = resolveTacticalAtlas(atlas, { ...scene, manifest: moved, sourceManifest: manifest });
    expect(revisedAtlas.references.find(ref => ref.referenceId === '1')?.syncState).toBe('transformed');
    const revised = makeProxies(revisedAtlas);
    revised.select('1');
    const movedStation = revised.meshes.find(mesh => mesh.userData.referenceId === '1')!;
    expect(movedStation.userData.syncState).toBe('transformed');
    expect(movedStation.children[0].visible).toBe(true);
    expect(revised.selectionMarkerLayer.children[0].visible).toBe(true);
    disposeTacticalScene(revised.group);
  });

  it('resolves a POI against the effective active POI list', () => {
    const withPoi = tacticalAtlasSchema.parse({ ...atlas, references: atlas.references.map(ref => ref.referenceId === '20'
      ? { ...ref, kind: 'poi', entityRef: 'gallows' } : ref) });
    const placement = manifest.placements.find(p => p.id === 'valentine:c9f61db168ff21c3')!;
    const poi = { id: 'gallows', position: placement.position, manifestRef: placement.id };
    expect(resolveTacticalAtlas(withPoi, { ...scene, pois: [poi] }).references.find(ref => ref.referenceId === '20')?.poi).toEqual(poi);
    expect(resolveTacticalAtlas(withPoi, scene).references.find(ref => ref.referenceId === '20')?.availability).toBe('unavailable');
  });

  it('masks missing or changed scene geometry and its derived entrances', () => {
    const changed = { ...manifest, placements: manifest.placements.map(p => p.id === station.sourcePlacementIds[0]
      ? { ...p, position: { ...p.position, x: p.position.x + 5 } } : p).filter(p => p.layer !== 'terrain') };
    const result = resolveTacticalAtlas(atlas, { ...scene, manifest: changed });
    expect(result.terrain).toBeUndefined();
    const ref = result.references.find(ref => ref.referenceId === '1')!;
    expect(ref.availability).toBe('unavailable');
    expect(ref.entrances).toEqual([]);
    expect(result.sectors).toEqual([]);
  });

  it('handles a missing or invalid runtime product and a differently pinned profile', async () => {
    expect(await loadTacticalAtlas(scene, undefined, async () => new Response(null, { status: 404 }))).toBeUndefined();
    expect(await loadTacticalAtlas(scene, undefined, async () => new Response('{}'))).toBeUndefined();
    const pinned = resolveTacticalAtlas(atlas, { ...scene, manifestSha256: '0'.repeat(64) });
    expect(pinned.sectors).toEqual([]);
    expect(pinned.terrain).toBeUndefined();
  });
});
