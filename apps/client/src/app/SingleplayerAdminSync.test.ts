import { describe, it, expect } from 'vitest';
import {
  getRoomsForLocation,
  getDefaultRoomIdForFixture,
  getDefaultFloorClassification,
  HOTEL_GROUND_ROOMS,
  HOTEL_UPPER_ROOMS,
  SALOON_GROUND_ROOMS
} from '../game/dev/EditorRooms';
import {
  DEFAULT_GAME_OBJECTS,
  DEFAULT_NPC_SPAWNS
} from '@rdo-rpg/shared';
import hotelGroundJson from '../../../../data/reference/valentine/buildings/hotel/floors/ground.json';
import hotelUpperJson from '../../../../data/reference/valentine/buildings/hotel/floors/upper.json';
import saloonGroundJson from '../../../../data/reference/valentine/buildings/smithfields-saloon/floors/ground.json';

describe('Singleplayer SSOT -> Admin Tools Synchronization (Befund 4 Gate)', () => {
  describe('1. Active Hubs: Fixture Room Assignment (Zero "[Kein Raum]" Drift)', () => {
    it('maps every fixture in Hotel Ground Floor to a valid room', () => {
      const fixtures = hotelGroundJson.layout.fixtures;
      expect(fixtures.length).toBeGreaterThanOrEqual(15);

      const unmapped = [];
      for (const fixture of fixtures) {
        const roomId = getDefaultRoomIdForFixture(fixture.id, 'hotel', 'ground');
        if (!roomId) {
          unmapped.push(fixture.id);
        }
      }

      expect(unmapped, `Unmapped fixtures in hotel:ground: ${unmapped.join(', ')}`).toEqual([]);
      expect(getDefaultRoomIdForFixture('hotel-lobby-picture', 'hotel', 'ground')).toBe('hotel-ground-hearth');
      expect(getDefaultRoomIdForFixture('lobby-hearth-rug', 'hotel', 'ground')).toBe('hotel-ground-hearth');
    });

    it('maps every fixture in Hotel Upper Floor to a valid room', () => {
      const fixtures = hotelUpperJson.layout.fixtures;
      expect(fixtures.length).toBeGreaterThanOrEqual(20);

      const unmapped = [];
      for (const fixture of fixtures) {
        const roomId = getDefaultRoomIdForFixture(fixture.id, 'hotel', 'upper');
        if (!roomId) {
          unmapped.push(fixture.id);
        }
      }

      expect(unmapped, `Unmapped fixtures in hotel:upper: ${unmapped.join(', ')}`).toEqual([]);
    });

    it('maps every fixture in Smithfield Saloon Ground Floor to a valid room', () => {
      const fixtures = saloonGroundJson.layout.fixtures;
      expect(fixtures.length).toBeGreaterThanOrEqual(10);

      const unmapped = [];
      for (const fixture of fixtures) {
        const roomId = getDefaultRoomIdForFixture(fixture.id, 'smithfields-saloon', 'ground');
        if (!roomId) {
          unmapped.push(fixture.id);
        }
      }

      expect(unmapped, `Unmapped fixtures in smithfields-saloon:ground: ${unmapped.join(', ')}`).toEqual([]);
      expect(getDefaultRoomIdForFixture('bar-counter', 'smithfields-saloon', 'ground')).toBe('saloon-ground-bar');
      expect(getDefaultRoomIdForFixture('saloon-piano', 'smithfields-saloon', 'ground')).toBe('saloon-ground-main');
    });
  });

  describe('2. Active Hubs: Defined Room Polygons & Classifications', () => {
    it('provides discrete room polygons for all 4 zones in Hotel Ground Floor', () => {
      const rooms = getRoomsForLocation('hotel', 'ground');
      expect(rooms).toHaveLength(4);

      const roomIds = rooms.map(r => r.id);
      expect(roomIds).toContain('hotel-ground-reception');
      expect(roomIds).toContain('hotel-ground-hearth');
      expect(roomIds).toContain('hotel-ground-alcove');
      expect(roomIds).toContain('hotel-ground-hall');

      for (const room of rooms) {
        expect(room.polygon).toBeDefined();
        expect(room.polygon!.length).toBeGreaterThanOrEqual(4);
      }
    });

    it('provides discrete room polygons for all 4 zones in Hotel Upper Floor', () => {
      const rooms = getRoomsForLocation('hotel', 'upper');
      expect(rooms).toHaveLength(4);

      const roomIds = rooms.map(r => r.id);
      expect(roomIds).toContain('hotel-upper-hall');
      expect(roomIds).toContain('hotel-upper-bedroom');
      expect(roomIds).toContain('hotel-upper-bath');
      expect(roomIds).toContain('hotel-upper-lounge');
    });

    it('provides room definitions for Smithfield Saloon Ground Floor', () => {
      const rooms = getRoomsForLocation('smithfields-saloon', 'ground');
      expect(rooms).toHaveLength(3);

      const roomIds = rooms.map(r => r.id);
      expect(roomIds).toContain('saloon-ground-bar');
      expect(roomIds).toContain('saloon-ground-main');
      expect(roomIds).toContain('saloon-ground-back');
    });

    it('resolves correct floor classifications', () => {
      expect(getDefaultFloorClassification('hotel', 'ground')).toBe('hotel-lobby');
      expect(getDefaultFloorClassification('hotel', 'upper')).toBe('hotel-guest-rooms');
      expect(getDefaultFloorClassification('smithfields-saloon', 'ground')).toBe('saloon-public');
    });
  });

  describe('3. Character & NPC Spawn Alignment', () => {
    it('synchronizes singleplayer lawmen and patrons in DEFAULT_NPC_SPAWNS', () => {
      expect(DEFAULT_NPC_SPAWNS.length).toBeGreaterThanOrEqual(3);

      const sheriff = DEFAULT_NPC_SPAWNS.find(n => n.npcKey === 'npc_sheriff_malloy');
      expect(sheriff).toBeDefined();
      expect(sheriff?.role).toContain('Valentine');
      expect(sheriff?.conditions.prerequisites?.length).toBeGreaterThan(0);
    });
  });

  describe('4. Game Object Register Alignment', () => {
    it('synchronizes core interactive furniture in DEFAULT_GAME_OBJECTS', () => {
      const bed = DEFAULT_GAME_OBJECTS.find(o => o.assetId === 'prop_hotel_bed_double' || o.id === 'obj_hotel_bed_deluxe');
      expect(bed).toBeDefined();

      const table = DEFAULT_GAME_OBJECTS.find(o => o.assetId === 'prop_saloon_table_round' || o.id === 'obj_saloon_poker_table');
      expect(table).toBeDefined();
    });
  });
});
