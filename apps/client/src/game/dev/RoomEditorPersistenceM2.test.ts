// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { BUILDINGS } from '../buildings/BuildingRegistry';
import { EditorNavigation, getEditorStorageKey } from './EditorNavigation';
import { draftFor, applyRoomDraft, type RoomDraft } from './RoomDraft';

describe('RoomEditor Persistence & M2 Migration', () => {
  const hotel = BUILDINGS.byId.get('hotel')!;

  beforeEach(() => {
    localStorage.clear();
  });

  it('migrates legacy rdo-room-editor-hotel-upper-v4 draft seamlessly', () => {
    const base = draftFor(hotel, 'upper');
    const legacyDraft = {
      ...base,
      changes: [
        {
          id: 'room-armchair',
          source: 'room-armchair',
          position: { x: -322.5, y: 118.4, z: -765.0 },
          yaw: 0.5,
          size: { x: 0.9, y: 0.9, z: 0.9 },
        },
      ],
    };

    // Speichere unter altem V4-Schlüssel
    localStorage.setItem('rdo-room-editor-hotel-upper-v4', JSON.stringify(legacyDraft));

    const navigation = new EditorNavigation({ buildingId: 'hotel', floorId: 'upper' });
    const loaded = navigation.loadDraft(hotel, 'upper');

    expect(loaded).toBeDefined();
    expect(loaded.changes).toHaveLength(1);
    expect(loaded.changes[0].id).toBe('room-armchair');

    // Automatische Anreicherung mit floorClassification
    expect(loaded.floorClassification).toBe('hotel-guest-rooms');

    // Neuer primärer Speicher-Schlüssel muss nun existieren
    const primaryKey = getEditorStorageKey('hotel', 'upper');
    const reloadedString = localStorage.getItem(primaryKey);
    expect(reloadedString).not.toBeNull();

    const parsedPrimary = JSON.parse(reloadedString!);
    expect(parsedPrimary.floorClassification).toBe('hotel-guest-rooms');
  });

  it('preserves room assignments and material assignments across save and reload', () => {
    const navigation = new EditorNavigation({ buildingId: 'hotel', floorId: 'upper' });
    const base = draftFor(hotel, 'upper');

    const modifiedDraft: RoomDraft = {
      ...base,
      floorClassification: 'hotel-guest-rooms',
      changes: [
        {
          id: 'room-armchair',
          roomId: 'hotel-upper-lounge',
        },
        {
          id: 'deluxe-bed',
          roomId: 'hotel-upper-bedroom',
        },
      ],
      materialAssignments: {
        'hotel-upper-bath-floor': {
          materialId: 'val_hotel_tiletst2_ab',
          repeat: [2, 2],
        },
      },
    };

    navigation.saveDraft(modifiedDraft);

    const reloaded = navigation.loadDraft(hotel, 'upper');
    expect(reloaded.floorClassification).toBe('hotel-guest-rooms');
    expect(reloaded.changes).toHaveLength(2);
    expect(reloaded.materialAssignments?.['hotel-upper-bath-floor'].materialId).toBe('val_hotel_tiletst2_ab');
    expect(reloaded.materialAssignments?.['hotel-upper-bath-floor'].repeat).toEqual([2, 2]);

    // Anwenden auf Building darf keine Fehler werfen
    const applied = applyRoomDraft(hotel, reloaded);
    expect(applied).toBeDefined();
  });
});
