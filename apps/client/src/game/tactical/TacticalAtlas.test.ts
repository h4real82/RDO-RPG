import { describe, expect, it } from 'vitest';
import { tacticalAtlasSchema, worldManifestSchema } from '@rdo-rpg/world-contracts';
import rawAtlas from '../../../public/runtime/valentine/tactical/atlas.json';
import rawManifest from '../../../../../data/runtime/valentine/verified-scene/rdo_world_manifest.json';
import { BUILDINGS, createBuildingRegistry } from '../buildings/BuildingRegistry';
import { isBasePlacement } from '../world/BaseWorld';
import { loadTacticalAtlas, resolveTacticalAtlas, tacticalTerrainHeight } from './TacticalAtlas';

const atlas = tacticalAtlasSchema.parse(rawAtlas);
const manifest = worldManifestSchema.parse(rawManifest);
const station = BUILDINGS.byId.get('station')!;
const scene = { manifest, buildings: BUILDINGS, pois: [] };

describe('Valentine tactical atlas', () => {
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
