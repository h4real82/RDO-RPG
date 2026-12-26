import { describe, expect, it } from 'vitest';
import {
  computePlacementYawFromNormal,
  createPlacementRecord,
  filterPlacementsForContext,
  fromContractPlacement,
  toContractPlacement,
} from './WorldEditorPlacementLayer';
import {
  buildDraftChangeSet,
  contractDefinitionsToRooms,
  roomsToContractDefinitions,
} from './WorldEditorPersistence';
import { createInitialSaloonRooms, createNextRoom } from './WorldEditorRoomTool';

describe('WorldEditorPlacementLayer helpers', () => {
  it('computes floor yaw as 0 and wall yaw from outward normal', () => {
    expect(computePlacementYawFromNormal({ x: 0, y: 1, z: 0 })).toBe(0);
    expect(computePlacementYawFromNormal(null)).toBe(0);
    expect(computePlacementYawFromNormal({ x: 1, y: 0, z: 0 })).toBeCloseTo(Math.PI / 2);
    expect(computePlacementYawFromNormal({ x: 0, y: 0, z: -1 })).toBeCloseTo(Math.PI);
  });

  it('creates stable placement records and round-trips through ObjectPlacement contract', () => {
    const rec = createPlacementRecord({
      asset: {
        id: 'asset-barrel-1',
        slug: 'exterior_prop_prop_cargo_barrel_whiskey',
        name: 'Whiskey-Fass',
        modelPath: '/runtime/valentine/ag/exterior_prop_prop_cargo_barrel_whiskey/model.glb',
      },
      area: 'outdoor',
      targetKey: 'outdoor',
      surface: 'ground',
      position: { x: -310.1234, y: 116.5678, z: -788.9012 },
      normal: { x: 0, y: 1, z: 0 },
    });

    expect(rec.id.length).toBeGreaterThan(6);
    expect(rec.position).toEqual({ x: -310.123, y: 116.568, z: -788.901 });
    expect(rec.rotationYaw).toBe(0);

    const contract = toContractPlacement(rec);
    const restored = fromContractPlacement(contract);
    expect(restored).not.toBeNull();
    expect(restored?.id).toBe(rec.id);
    expect(restored?.assetSlug).toBe(rec.assetSlug);
    expect(restored?.modelUrl).toBe(rec.modelUrl);
    expect(restored?.surface).toBe('ground');
  });

  it('filters placements strictly by area and targetKey', () => {
    const outdoor = createPlacementRecord({
      asset: { id: 'a1', slug: 's1', name: 'Outdoor', modelPath: '/a.glb' },
      area: 'outdoor',
      targetKey: 'outdoor',
      surface: 'ground',
      position: { x: 0, y: 0, z: 0 },
    });
    const indoor = createPlacementRecord({
      asset: { id: 'a2', slug: 's2', name: 'Indoor', modelPath: '/b.glb' },
      area: 'interior',
      targetKey: 'saloon:ground',
      surface: 'floor',
      position: { x: 1, y: 0, z: 1 },
    });
    expect(filterPlacementsForContext([outdoor, indoor], 'outdoor', 'outdoor')).toHaveLength(1);
    expect(filterPlacementsForContext([outdoor, indoor], 'interior', 'saloon:ground')).toEqual([indoor]);
    expect(filterPlacementsForContext([outdoor, indoor], 'interior', 'bank:ground')).toHaveLength(0);
  });

  it('round-trips rooms with doorways and dual-sided wallTextures through DraftChangeSet', () => {
    const rooms = createInitialSaloonRooms();
    const r2 = createNextRoom(rooms);
    r2.wallTextures = {
      '1:inside': { assetId: 'tex-in', url: '/in.png', name: 'Innen', tileSize: 128 },
      '1:outside': { assetId: 'tex-out', url: '/out.png', name: 'Außen', tileSize: 96 },
    };
    const all = [...rooms, r2];
    const defs = roomsToContractDefinitions(all, 'ground', 'saloon');
    expect(defs[1].doorways?.length).toBeGreaterThan(0);
    expect(defs[1].wallTextures?.['1:inside']?.assetId).toBe('tex-in');
    expect(defs[1].wallTextures?.['1:outside']?.tileSize).toBe(96);

    const restored = contractDefinitionsToRooms(defs);
    expect(restored[1].doorways).toEqual(r2.doorways);
    expect(restored[1].wallTextures?.['1:outside']?.name).toBe('Außen');

    const plc = createPlacementRecord({
      asset: { id: 'a3', slug: 's3', name: 'Stuhl', modelPath: '/chair.glb' },
      area: 'interior',
      targetKey: 'saloon:ground',
      surface: 'floor',
      position: { x: 0, y: 0.02, z: 0 },
    });
    const changes = buildDraftChangeSet(all, [plc], 'ground', 'saloon');
    expect(changes.rooms?.definitions).toHaveLength(2);
    expect(changes.placements.added).toHaveLength(1);
  });
});
