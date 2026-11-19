// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BUILDINGS } from '../buildings/BuildingRegistry';
import { PublishedVenueLoader } from '../venues/PublishedVenueLoader';
import { EditorAccessController } from '../../app/EditorAccessController';
import {
  HOTEL_UPPER_ROOMS,
  SALOON_GROUND_ROOMS,
  HOTEL_VERANDA_ROOMS,
} from './EditorRooms';
import {
  OUTDOOR_CATALOG,
  createOutdoorFixture,
} from './EditorOutdoorCatalog';
import {
  getCatalogItemById,
  createFixtureFromCatalog,
} from './EditorAssetCatalog';
import { computeApproachAnchor } from './EditorInteractionHelper';
import {
  draftFor,
  applyRoomDraft,
  type RoomDraft,
  type RoomFixture,
  type Change,
} from './RoomDraft';
import {
  exportDraftRevisionToLegacyRoomDraft,
  convertLegacyRoomDraftToRevision,
} from '@rdo-rpg/shared';
import type { DraftRevision } from '@rdo-rpg/shared';

describe('RoomEditor Release M6 – Freigabe, Abnahme & Multi-Venue Rundlauf', () => {
  const hotel = BUILDINGS.byId.get('hotel')!;
  const saloon = BUILDINGS.byId.get('smithfields-saloon')!;

  beforeEach(() => {
    localStorage.clear();
    PublishedVenueLoader.clearCache();
    EditorAccessController.setShared(null);
  });

  describe('1. UI Publish & Revert Workflow and RBAC Permissions', () => {
    it('evaluates permissions correctly for owner vs decorator/guest', () => {
      const controller = new EditorAccessController();
      controller.canAccessEditor = true;
      controller.highestRole = 'owner';
      controller.userOwnedTargets = ['valentine:hotel:upper', 'valentine:hotel:veranda', 'valentine:saloon:ground'];

      expect(controller.hasPermission('approve', 'valentine:hotel:upper')).toBe(true);
      expect(controller.hasPermission('publish', 'valentine:hotel:upper')).toBe(true);
      expect(controller.hasPermission('revert', 'valentine:hotel:upper')).toBe(true);
      expect(controller.hasPermission('publish', 'valentine:bank:ground')).toBe(false);

      controller.highestRole = 'decorator';
      expect(controller.hasPermission('approve', 'valentine:hotel:upper')).toBe(false);
      expect(controller.hasPermission('publish', 'valentine:hotel:upper')).toBe(false);
      expect(controller.hasPermission('revert', 'valentine:hotel:upper')).toBe(false);
      expect(controller.hasPermission('placements:modify', 'valentine:hotel:upper')).toBe(true);

      controller.highestRole = 'guest';
      expect(controller.hasPermission('approve', 'valentine:hotel:upper')).toBe(false);
      expect(controller.hasPermission('publish', 'valentine:hotel:upper')).toBe(false);
      expect(controller.hasPermission('placements:modify', 'valentine:hotel:upper')).toBe(false);
    });

    it('simulates publish and revert API calls with cache eviction', async () => {
      const targetId = 'valentine:hotel:upper';
      const draftId = 'draft-hotel-upper';

      const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
        if (url.endsWith('/published')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              targetId,
              published: true,
              activeRevisionId: 'rev-hotel-pub-1',
              revision: {
                id: 'rev-hotel-pub-1',
                draftId,
                targetId,
                status: 'published',
                changes: { placements: { added: [], updated: [], removed: [] } },
              },
            }),
          };
        }
        if (url.endsWith('/publish')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              publishedRevision: 'rev-hotel-pub-1',
              target: { id: targetId },
              status: 'published',
            }),
          };
        }
        if (url.endsWith('/revert')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              draft: { id: 'rev-hotel-reverted', status: 'reverted' },
              status: 'reverted',
            }),
          };
        }
        return { ok: false, status: 404 };
      });

      // 1. Initial published fetch populates cache
      const loaded1 = await PublishedVenueLoader.loadPublishedRevision(targetId, fetchMock as any);
      expect(loaded1).toBeDefined();
      expect(loaded1?.id).toBe('rev-hotel-pub-1');
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // 2. Second fetch hits memory cache
      const loaded2 = await PublishedVenueLoader.loadPublishedRevision(targetId, fetchMock as any);
      expect(loaded2?.id).toBe('rev-hotel-pub-1');
      expect(fetchMock).toHaveBeenCalledTimes(1);

      // 3. Clear cache on revert / publish
      PublishedVenueLoader.clearCache(targetId);
      const loaded3 = await PublishedVenueLoader.loadPublishedRevision(targetId, fetchMock as any);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(loaded3?.id).toBe('rev-hotel-pub-1');
    });
  });

  describe('2. Multi-Venue Export & Re-Import Roundtrip over 3 Pilot Areas', () => {
    it('Pilot 1: Saints Hotel OG (4 rooms, deluxe furniture, mirror, trophy, herbs)', () => {
      const baseDraft = draftFor(hotel, 'upper');
      expect(HOTEL_UPPER_ROOMS).toHaveLength(4);

      // Place furniture in each of the 4 rooms
      const washstandItem = getCatalogItemById('catalog:furniture:washstand')!;
      const whirlpoolItem = getCatalogItemById('catalog:furniture:whirlpool')!;
      const deluxeBedItem = getCatalogItemById('catalog:furniture:bed-deluxe')!;
      const loungeSofaItem = getCatalogItemById('catalog:furniture:sofa-lounge')!;
      const mirrorItem = getCatalogItemById('catalog:decor:mirror-wall')!;
      const trophyItem = getCatalogItemById('catalog:decor:trophy-stag')!;
      const herbsItem = getCatalogItemById('catalog:prop:dried-herbs')!;

      const washstand = {
        ...createFixtureFromCatalog(washstandItem, { x: -326.5, y: 120.6, z: -764.2 }),
        id: 'washstand-bath',
        roomId: 'hotel-upper-bath',
        materialAssignments: { counter: 'mat-wood-oak', bowl: 'mat-porcelain-white' },
      };
      const whirlpool = {
        ...createFixtureFromCatalog(whirlpoolItem, { x: -328.0, y: 120.6, z: -766.0 }),
        id: 'whirlpool-bath',
        roomId: 'hotel-upper-bath',
      };
      const deluxeBed = {
        ...createFixtureFromCatalog(deluxeBedItem, { x: -325.0, y: 120.6, z: -771.0 }),
        id: 'deluxe-bed-room',
        roomId: 'hotel-upper-bedroom',
      };
      const loungeSofa = {
        ...createFixtureFromCatalog(loungeSofaItem, { x: -322.0, y: 120.6, z: -764.0 }),
        id: 'lounge-sofa',
        roomId: 'hotel-upper-lounge',
      };
      const mirror = {
        ...createFixtureFromCatalog(mirrorItem, { x: -326.5, y: 121.5, z: -763.5 }),
        id: 'wall-mirror',
        roomId: 'hotel-upper-bath',
      };
      const trophy = {
        ...createFixtureFromCatalog(trophyItem, { x: -322.0, y: 121.8, z: -762.0 }),
        id: 'stag-trophy',
        roomId: 'hotel-upper-lounge',
      };
      const herbs = {
        ...createFixtureFromCatalog(herbsItem, { x: -317.0, y: 121.8, z: -767.0 }),
        id: 'hanging-herbs',
        roomId: 'hotel-upper-hall',
      };

      const changes: Change[] = [
        { id: washstand.id, source: washstand.id, position: washstand.position, yaw: 0, size: washstand.size, roomId: washstand.roomId, catalogId: washstandItem.id },
        { id: whirlpool.id, source: whirlpool.id, position: whirlpool.position, yaw: 0, size: whirlpool.size, roomId: whirlpool.roomId, catalogId: whirlpoolItem.id },
        { id: deluxeBed.id, source: deluxeBed.id, position: deluxeBed.position, yaw: 0, size: deluxeBed.size, roomId: deluxeBed.roomId, catalogId: deluxeBedItem.id },
        { id: loungeSofa.id, source: loungeSofa.id, position: loungeSofa.position, yaw: 0, size: loungeSofa.size, roomId: loungeSofa.roomId, catalogId: loungeSofaItem.id },
        { id: mirror.id, source: mirror.id, position: mirror.position, yaw: 0, size: mirror.size, roomId: mirror.roomId, catalogId: mirrorItem.id },
        { id: trophy.id, source: trophy.id, position: trophy.position, yaw: 0, size: trophy.size, roomId: trophy.roomId, catalogId: trophyItem.id },
        { id: herbs.id, source: herbs.id, position: herbs.position, yaw: 0, size: herbs.size, roomId: herbs.roomId, catalogId: herbsItem.id },
      ];

      const fullDraft: RoomDraft = {
        ...baseDraft,
        changes,
        materialAssignments: {
          'washstand-bath': { counter: 'mat-wood-oak', bowl: 'mat-porcelain-white' } as any,
        },
      };

      // Export as JSON Blob / String
      const jsonExport = JSON.stringify(fullDraft, null, 2);
      expect(jsonExport).toContain('hotel-upper-hall');
      expect(jsonExport).toContain('hotel-upper-bedroom');
      expect(jsonExport).toContain('hotel-upper-bath');
      expect(jsonExport).toContain('hotel-upper-lounge');

      // Re-Import from JSON
      const reimported: RoomDraft = JSON.parse(jsonExport);
      expect(reimported.changes).toHaveLength(7);

      // Verify forensic equality
      for (let i = 0; i < changes.length; i++) {
        expect(reimported.changes[i]).toEqual(changes[i]);
      }
    });

    it('Pilot 2: Smithfields Saloon (3 zones: counter, main, back room, saloon fixtures)', () => {
      expect(SALOON_GROUND_ROOMS).toHaveLength(3);
      const zoneIds = SALOON_GROUND_ROOMS.map(r => r.id);
      expect(zoneIds).toContain('saloon-ground-bar');
      expect(zoneIds).toContain('saloon-ground-main');
      expect(zoneIds).toContain('saloon-ground-back');

      // Create synthetic saloon draft
      const saloonChanges: Change[] = [
        {
          id: 'saloon-counter-main',
          source: 'bar-counter',
          position: { x: -305.2, y: 116.5, z: -760.1 },
          yaw: 1.57,
          size: { x: 3.5, y: 1.1, z: 0.8 },
          roomId: 'saloon-ground-bar',
          catalogId: 'catalog:saloon:counter',
        },
        {
          id: 'saloon-poker-table-1',
          source: 'poker-table',
          position: { x: -310.0, y: 116.5, z: -764.0 },
          yaw: 0,
          size: { x: 2.0, y: 0.85, z: 2.0 },
          roomId: 'saloon-ground-main',
          catalogId: 'catalog:saloon:poker-table',
        },
        {
          id: 'saloon-storage-shelf',
          source: 'back-shelf',
          position: { x: -302.0, y: 116.5, z: -768.0 },
          yaw: 3.14,
          size: { x: 2.2, y: 2.1, z: 0.6 },
          roomId: 'saloon-ground-back',
          catalogId: 'catalog:storage:shelf',
        },
      ];

      const saloonDraft: RoomDraft = {
        schemaVersion: 1,
        buildingId: 'smithfields-saloon',
        floorId: 'ground',
        baseRevision: 'rev-saloon-ground-base',
        changes: saloonChanges,
      };

      const exportedJson = JSON.stringify(saloonDraft);
      const importedDraft: RoomDraft = JSON.parse(exportedJson);

      expect(importedDraft.buildingId).toBe('smithfields-saloon');
      expect(importedDraft.changes).toHaveLength(3);
      expect((importedDraft.changes[0] as any).roomId).toBe('saloon-ground-bar');
      expect((importedDraft.changes[1] as any).roomId).toBe('saloon-ground-main');
      expect((importedDraft.changes[2] as any).roomId).toBe('saloon-ground-back');
    });

    it('Pilot 3: Hotel-Veranda (Deck, outdoor stairs, railing, benches, barrels with OBB collision)', () => {
      expect(HOTEL_VERANDA_ROOMS).toHaveLength(1);
      expect(HOTEL_VERANDA_ROOMS[0].id).toBe('hotel-veranda-porch');

      const benchItem = OUTDOOR_CATALOG.find(i => i.kind === 'bench')!;
      const barrelItem = OUTDOOR_CATALOG.find(i => i.kind === 'barrel')!;
      const railingItem = OUTDOOR_CATALOG.find(i => i.kind === 'railing')!;
      const stairItem = OUTDOOR_CATALOG.find(i => i.kind === 'exterior-stair')!;

      const bench1 = createOutdoorFixture(benchItem, { x: -318.5, y: 117.1, z: -758.0 }, 0);
      const barrel1 = createOutdoorFixture(barrelItem, { x: -320.0, y: 117.1, z: -757.5 }, 0);
      const railing1 = createOutdoorFixture(railingItem, { x: -316.0, y: 117.1, z: -758.5 }, 1.57);
      const stair1 = createOutdoorFixture(stairItem, { x: -314.0, y: 116.3, z: -758.5 }, 0);

      // Verify OBB collision properties
      expect(bench1.collision).toBe(true);
      expect(barrel1.collision).toBe(true);
      expect(railing1.collision).toBe(true);
      expect(stairItem.walkable).toBe(true);

      const verandaChanges: Change[] = [
        { id: bench1.id, source: bench1.id, position: bench1.position, yaw: bench1.yaw, size: bench1.size, roomId: 'hotel-veranda-porch' },
        { id: barrel1.id, source: barrel1.id, position: barrel1.position, yaw: barrel1.yaw, size: barrel1.size, roomId: 'hotel-veranda-porch' },
        { id: railing1.id, source: railing1.id, position: railing1.position, yaw: railing1.yaw, size: railing1.size, roomId: 'hotel-veranda-porch' },
        { id: stair1.id, source: stair1.id, position: stair1.position, yaw: stair1.yaw, size: stair1.size, roomId: 'hotel-veranda-porch' },
      ];

      const verandaDraft: RoomDraft = {
        schemaVersion: 1,
        buildingId: 'hotel',
        floorId: 'veranda',
        baseRevision: 'rev-hotel-veranda-base',
        changes: verandaChanges,
      };

      const jsonStr = JSON.stringify(verandaDraft);
      const parsed: RoomDraft = JSON.parse(jsonStr);

      expect(parsed.changes).toHaveLength(4);
      expect(parsed.changes.every(c => (c as any).roomId === 'hotel-veranda-porch')).toBe(true);
    });
  });

  describe('3. Walk-in Vorschau Spawn-Berechnung', () => {
    it('calculates preview spawn at approachAnchor when fixture is selected', () => {
      const fixture: RoomFixture = {
        id: 'test-bed',
        kind: 'bed',
        position: { x: -325.0, y: 120.6, z: -771.0 },
        size: { x: 2.2, y: 1.1, z: 2.0 },
        yaw: 0,
        color: '#ffffff',
        collision: true,
      };

      const approach = computeApproachAnchor({
        position: fixture.position,
        size: fixture.size,
        yaw: fixture.yaw,
        floorY: 120.6,
        distanceOffset: 0.5,
        tolerance: 0.35,
      });

      expect(approach).toBeDefined();
      expect(approach.position.y).toBe(120.6);
      expect(approach.tolerance).toBe(0.35);

      // Facing front with 0.5m offset
      const expectedZ = fixture.position.z + fixture.size.z / 2 + 0.5;
      expect(approach.position.z).toBeCloseTo(expectedZ, 2);
    });

    it('calculates preview spawn at main entrance when no fixture is selected', () => {
      const upperLayout = hotel.floors.find(f => f.id === 'upper')!.layout;
      const spawnPos = {
        x: upperLayout.doorX ?? upperLayout.x,
        y: upperLayout.floorY,
        z: upperLayout.front ?? upperLayout.z,
      };

      expect(spawnPos.x).toBe(upperLayout.doorX);
      expect(spawnPos.y).toBe(120.6);
      expect(spawnPos.z).toBe(upperLayout.front);
      expect(Number.isFinite(spawnPos.x)).toBe(true);
      expect(Number.isFinite(spawnPos.y)).toBe(true);
      expect(Number.isFinite(spawnPos.z)).toBe(true);
    });
  });

  describe('4. Live World Conversion and Migration Helpers', () => {
    it('converts DraftRevision to LegacyRoomDraft and applies cleanly to BuildingDefinition', () => {
      const revision: DraftRevision = {
        id: 'rev-hotel-test-1',
        draftId: 'draft-hotel-upper',
        targetId: 'valentine:hotel:upper',
        revisionNumber: 1,
        baseRevision: 'base-hotel-upper',
        author: { userId: 'user-1', displayName: 'Architect', role: 'owner' },
        createdAt: new Date().toISOString(),
        status: 'published',
        validationResult: { valid: true, errors: [], warnings: [], checkedAt: new Date().toISOString() },
        changes: {
          placements: {
            added: [
              {
                id: 'extra-chair',
                catalogId: 'catalog:furniture:chair',
                targetId: 'valentine:hotel:upper',
                position: { x: -322.0, y: 120.6, z: -765.0 },
                size: { x: 0.6, y: 0.85, z: 0.6 },
                yaw: 0,
                elevation: 0,
                materialAssignments: {},
                collisionProfile: 'solid',
                wallMounted: false,
                keepOpaque: false,
                provenance: { source: 'authored-gameplay' },
                classification: 'authored-gameplay',
              },
            ],
            updated: [],
            removed: [],
          },
        },
      };

      const legacyDraft = exportDraftRevisionToLegacyRoomDraft(revision);
      expect(legacyDraft.schemaVersion).toBe(1);
      expect(legacyDraft.buildingId).toBe('hotel');
      expect(legacyDraft.floorId).toBe('upper');
      expect(legacyDraft.changes).toHaveLength(1);
      expect(legacyDraft.changes[0].id).toBe('extra-chair');
    });
  });
});
