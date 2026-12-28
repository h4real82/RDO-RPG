import { describe, expect, it } from 'vitest';
import type { WorldManifest } from '@rdo-rpg/world-contracts';
import type { SessionPublication } from '@rdo-rpg/shared';
import { buildDynamicWorldSnapshot } from './TacticalDynamicWorldSync';

function makeManifest(xOffset = 0): WorldManifest {
  return {
    version: '1.0',
    placements: [{
      id: 'b-1',
      asset: 'models/valentine/test.glb',
      layer: 'buildings',
      lod: 'high',
      position: { x: 10 + xOffset, y: 120, z: -20 },
      rotation: { x: 0, y: 0, z: 0 },
      scale: { x: 1, y: 1, z: 1 },
    }],
  } as unknown as WorldManifest;
}

describe('TacticalDynamicWorldSync', () => {
  it('detects moved base placements and keeps delta transforms instead of dropping objects', () => {
    const base = makeManifest(0);
    const moved = makeManifest(12.5);
    const snapshot = buildDynamicWorldSnapshot({ sourceManifest: base, effectiveManifest: moved });
    expect(snapshot.transformedPlacements.get('b-1')).toMatchObject({
      placementId: 'b-1',
      offsetX: 12.5,
      offsetY: 0,
      offsetZ: 0,
    });
    expect(snapshot.removedPlacementIds.size).toBe(0);
  });

  it('applies added, updated and removed World-Editor placements and rooms from publications', () => {
    const manifest = makeManifest(0);
    const publication: SessionPublication = {
      id: 'pub-1',
      targetId: 'valentine-outdoor',
      changes: {
        placements: {
          added: [{
            id: 'ed-prop-1',
            catalogId: 'saloon_sign',
            position: { x: -240, y: 121, z: -640 },
            yaw: 0.5,
            size: { x: 2, y: 3, z: 1 },
            elevation: 121,
            targetId: 'outdoor',
            materialAssignments: {},
            collisionProfile: 'solid',
            wallMounted: false,
            keepOpaque: false,
            provenance: { source: 'authored-gameplay' },
            classification: 'authored-gameplay',
          }],
          updated: [],
          removed: ['b-1'],
        },
        rooms: {
          definitions: [{
            id: 'room-lobby',
            name: 'Lobby',
            category: 'generic',
            floorId: 'ground',
            buildingId: 'hotel',
            polygon: [[-250, -640], [-240, -640], [-240, -630], [-250, -630]],
          }],
        },
      },
    } as unknown as SessionPublication;

    const snapshot = buildDynamicWorldSnapshot({
      sourceManifest: manifest,
      effectiveManifest: manifest,
      publications: new Map([[publication.targetId, publication]]),
    });

    expect(snapshot.removedPlacementIds.has('b-1')).toBe(true);
    expect(snapshot.editorObjects).toHaveLength(1);
    expect(snapshot.editorObjects[0]).toMatchObject({ id: 'ed-prop-1', syncState: 'added', source: 'world-editor' });
    expect(snapshot.rooms).toHaveLength(1);
    expect(snapshot.rooms[0]).toMatchObject({ id: 'room-lobby', name: 'Lobby' });
  });
});
