import { describe, expect, it } from 'vitest';
import { BUILDINGS } from '../buildings/BuildingRegistry';
import {
  HOTEL_UPPER_ROOMS,
  HOTEL_UPPER_FIXTURE_ROOM_MAPPING,
  getRoomsForLocation,
  getDefaultFloorClassification,
  getDefaultRoomIdForFixture,
  EditorRoomManager,
} from './EditorRooms';
import { draftFor, applyRoomDraft, type RoomDraft } from './RoomDraft';

describe('RoomEditor Rooms & Organization (M2)', () => {
  it('defines stable rooms 1 to 4 for Saints Hotel upper floor', () => {
    const hotelRooms = getRoomsForLocation('hotel', 'upper');
    expect(hotelRooms).toHaveLength(4);

    const ids = hotelRooms.map(r => r.numericId);
    expect(ids).toEqual([1, 2, 3, 4]);

    const hall = hotelRooms.find(r => r.numericId === 1)!;
    expect(hall.id).toBe('hotel-upper-hall');
    expect(hall.category).toBe('hallway');

    const bedroom = hotelRooms.find(r => r.numericId === 2)!;
    expect(bedroom.id).toBe('hotel-upper-bedroom');
    expect(bedroom.category).toBe('bedroom');

    const bath = hotelRooms.find(r => r.numericId === 3)!;
    expect(bath.id).toBe('hotel-upper-bath');
    expect(bath.category).toBe('bathroom');

    const lounge = hotelRooms.find(r => r.numericId === 4)!;
    expect(lounge.id).toBe('hotel-upper-lounge');
    expect(lounge.category).toBe('lounge');
  });

  it('maps existing hotel upper floor fixtures to rooms 1 to 4', () => {
    // Raum 1: Flur
    expect(HOTEL_UPPER_FIXTURE_ROOM_MAPPING['upper-room-divide-north']).toBe('hotel-upper-hall');
    expect(HOTEL_UPPER_FIXTURE_ROOM_MAPPING['upper-hall-rug']).toBe('hotel-upper-hall');

    // Raum 2: Schlafzimmer
    expect(HOTEL_UPPER_FIXTURE_ROOM_MAPPING['deluxe-bed']).toBe('hotel-upper-bedroom');
    expect(HOTEL_UPPER_FIXTURE_ROOM_MAPPING['deluxe-wardrobe']).toBe('hotel-upper-bedroom');

    // Raum 3: Bad
    expect(HOTEL_UPPER_FIXTURE_ROOM_MAPPING['hotel-toilet']).toBe('hotel-upper-bath');
    expect(HOTEL_UPPER_FIXTURE_ROOM_MAPPING['hotel-whirlpool']).toBe('hotel-upper-bath');

    // Raum 4: Lounge
    expect(HOTEL_UPPER_FIXTURE_ROOM_MAPPING['room-armchair']).toBe('hotel-upper-lounge');
    expect(HOTEL_UPPER_FIXTURE_ROOM_MAPPING['hotel-upper-sofa']).toBe('hotel-upper-lounge');
  });

  it('assigns roomId via draft change and applies cleanly to building', () => {
    const hotel = BUILDINGS.byId.get('hotel')!;
    const draft = draftFor(hotel, 'upper');

    // Ändere Raumzuweisung für Fernsehsessel von Lounge zu Schlafzimmer
    const updatedDraft: RoomDraft = {
      ...draft,
      changes: [
        { id: 'room-armchair', roomId: 'hotel-upper-bedroom' }
      ]
    };

    const modifiedBuilding = applyRoomDraft(hotel, updatedDraft);
    const upperFloor = modifiedBuilding.floors.find(f => f.id === 'upper')!;
    const armchair = upperFloor.layout.fixtures?.find(f => f.id === 'room-armchair');

    expect(armchair?.roomId).toBe('hotel-upper-bedroom');
  });

  it('manages floor classification via EditorRoomManager', () => {
    const manager = new EditorRoomManager('hotel', 'upper');
    expect(manager.getFloorClassification()).toBe('hotel-guest-rooms');

    manager.setFloorClassification('residential');
    expect(manager.getFloorClassification()).toBe('residential');

    manager.setLocation('saloon', 'ground');
    expect(manager.getFloorClassification()).toBe('saloon-public');
    expect(manager.getRooms().length).toBeGreaterThan(0);

    manager.setLocation('hotel', 'ground');
    expect(manager.getFloorClassification()).toBe('hotel-lobby');
    expect(manager.getRooms()).toHaveLength(4);
  });

  it('defines stable rooms 1 to 4 for Saints Hotel ground floor (lobby/hearth)', () => {
    const groundRooms = getRoomsForLocation('hotel', 'ground');
    expect(groundRooms).toHaveLength(4);

    expect(getDefaultRoomIdForFixture('hotel-lobby-picture', 'hotel', 'ground')).toBe('hotel-ground-hearth');
    expect(getDefaultRoomIdForFixture('lobby-hearth-rug', 'hotel', 'ground')).toBe('hotel-ground-hearth');
    expect(getDefaultRoomIdForFixture('reception-desk', 'hotel', 'ground')).toBe('hotel-ground-reception');
    expect(getDefaultRoomIdForFixture('hotel-atm', 'hotel', 'ground')).toBe('hotel-ground-alcove');
    expect(getDefaultRoomIdForFixture('main-stair', 'hotel', 'ground')).toBe('hotel-ground-hall');
  });
});
