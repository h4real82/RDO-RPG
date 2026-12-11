// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import {
  WESTERN_MATERIALS,
  EditorMaterialPalette,
} from './EditorMaterialPalette';
import { BUILDINGS } from '../buildings/BuildingRegistry';
import { draftFor, applyRoomDraft, type RoomDraft } from './RoomDraft';

describe('RoomEditor Materials & Palette (M2)', () => {
  it('registers all 8 Western materials with texture and preview URLs', () => {
    expect(WESTERN_MATERIALS).toHaveLength(8);

    const tile = WESTERN_MATERIALS.find(m => m.id === 'val_hotel_tiletst2_ab')!;
    expect(tile).toBeDefined();
    expect(tile.category).toBe('floor');
    expect(tile.defaultRepeat).toEqual([2, 2]);

    const wallpaper = WESTERN_MATERIALS.find(m => m.id === 'val_hotel_wallpaper01_ab')!;
    expect(wallpaper).toBeDefined();
    expect(wallpaper.category).toBe('wall');

    const pine = WESTERN_MATERIALS.find(m => m.id === 'val_warm_pine_floor_albedo')!;
    expect(pine).toBeDefined();
    expect(pine.category).toBe('floor');

    const damaskRed = WESTERN_MATERIALS.find(m => m.id === 'val_victorian_damask_wallpaper')!;
    expect(damaskRed).toBeDefined();
    expect(damaskRed.category).toBe('wall');

    const carpet = WESTERN_MATERIALS.find(m => m.id === 'val_ornate_saloon_carpet')!;
    expect(carpet).toBeDefined();
    expect(carpet.category).toBe('decor');

    const boardwalk = WESTERN_MATERIALS.find(m => m.id === 'val_boardwalk_weathered')!;
    expect(boardwalk).toBeDefined();
    expect(boardwalk.category).toBe('exterior');
  });

  it('selects material and updates repeat values in EditorMaterialPalette', () => {
    let selectedMatId = '';
    let selectedRepeat: [number, number] = [1, 1];

    const palette = new EditorMaterialPalette({
      events: {
        onSelect: (mat, repeat) => {
          selectedMatId = mat.id;
          selectedRepeat = repeat;
        },
      },
    });

    palette.setSelectedMaterial('val_hotel_tiletst2_ab', [2.5, 2.5]);
    expect(palette.getSelectedMaterial()?.id).toBe('val_hotel_tiletst2_ab');
    expect(palette.getRepeat()).toEqual([2.5, 2.5]);
    expect(selectedMatId).toBe('val_hotel_tiletst2_ab');
    expect(selectedRepeat).toEqual([2.5, 2.5]);
  });

  it('applies material assignments with custom repeat to room layout appearance', () => {
    const hotel = BUILDINGS.byId.get('hotel')!;
    const draft = draftFor(hotel, 'upper');

    const draftWithMaterials: RoomDraft = {
      ...draft,
      materialAssignments: {
        'hotel-upper-bath-floor': {
          materialId: 'val_hotel_tiletst2_ab',
          repeat: [2.0, 2.0],
        },
        'hotel-upper-bedroom-wall': {
          materialId: 'val_hotel_wallpaper01_ab',
          repeat: [1.0, 1.0],
        },
      },
    };

    const modifiedBuilding = applyRoomDraft(hotel, draftWithMaterials);
    const upperFloor = modifiedBuilding.floors.find(f => f.id === 'upper')!;

    expect(upperFloor.layout.appearance?.textures?.['hotel-upper-bath-floor']).toBeDefined();
    expect(upperFloor.layout.appearance?.textures?.['hotel-upper-bath-floor'].repeat).toEqual([2.0, 2.0]);
    expect(upperFloor.layout.appearance?.textures?.['hotel-upper-bedroom-wall'].repeat).toEqual([1.0, 1.0]);
  });
});
