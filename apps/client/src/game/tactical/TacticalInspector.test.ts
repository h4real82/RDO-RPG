import { describe, expect, it } from 'vitest';
import { tacticalAtlasSchema, worldManifestSchema } from '@rdo-rpg/world-contracts';
import rawAtlas from '../../../public/runtime/valentine/tactical/atlas.json';
import rawManifest from '../../../../../data/runtime/valentine/verified-scene/rdo_world_manifest.json';
import { BUILDINGS } from '../buildings/BuildingRegistry';
import { resolveTacticalAtlas } from './TacticalAtlas';
import { reconcileSelection } from './TacticalSelection';
import { activityDetail, buildInspectorObjects } from './TacticalInspector';
import type { TacticalActivityMarker } from './TacticalActivityLayer';

const atlas = tacticalAtlasSchema.parse(rawAtlas);
const manifest = worldManifestSchema.parse(rawManifest);
const scene = { manifest, buildings: BUILDINGS, pois: [] };
const station = new Set(['1']);
const offer: TacticalActivityMarker = {
  offer: { id: 'action:station/ground/game', label: '<Spiel>', catalogAvailable: true,
    gameId: 'game', variantId: 'variant', position: { x: 0, y: 0, z: 0 },
    anchorRef: { kind: 'action', buildingId: 'station', floorId: 'ground', actionId: 'game' } },
  status: 'unknown', personal: false, events: [],
};

describe('tactical inspector', () => {
  it('joins real floors and entrances and includes only available runtime activities', () => {
    const resolved = resolveTacticalAtlas(atlas, scene);
    const entries = buildInspectorObjects(resolved, station, [], [], [offer], true);
    expect(entries.get('building:1')?.detail).toMatch(/Bahnhof.*Geschosse: .*Eingänge: .*<Spiel>.*Raumstatus unbekannt/);
    expect(entries.get('building:1')?.route?.referenceId).toBe('1');
    expect(entries.get('sector:A')?.label).toBe(atlas.sectors.find(sector => sector.id === 'A')?.name);
    const selection = { kind: 'minigame', entityId: offer.offer.id } as const;
    expect(reconcileSelection(selection, entries, () => true)?.label).toBe('<Spiel>');
    const removed = buildInspectorObjects(resolved, station, [], [], [], true);
    expect(reconcileSelection(selection, removed, () => true)).toBeUndefined();
    expect(reconcileSelection(selection, entries, () => false)).toBeUndefined();
  });

  it('omits entities outside an incompatible profile', () => {
    const resolved = resolveTacticalAtlas(atlas, { ...scene, manifestSha256: '0'.repeat(64) });
    expect(buildInspectorObjects(resolved, new Set(), [], [], [], true).size).toBe(0);
  });

  it('distinguishes confirmed activity, local play and unknown room status', () => {
    expect(activityDetail(offer, true)).toContain('Raumstatus unbekannt');
    expect(activityDetail({ ...offer, status: 'inProgress', personal: true }, true))
      .toContain('Runde läuft im Raum · Dein Spiel ist geöffnet');
  });
});
