import { describe, expect, it } from 'vitest';
import {
  roomCategorySchema,
  floorClassificationSchema,
  roomDefinitionSchema,
  editorMaterialSchema,
  materialAssignmentSchema,
  draftChangeSetSchema,
} from '../src/editor/index.js';

describe('Editor Rooms & Materials Schemas', () => {
  it('validates roomCategorySchema and floorClassificationSchema', () => {
    expect(roomCategorySchema.parse('hallway')).toBe('hallway');
    expect(roomCategorySchema.parse('bedroom')).toBe('bedroom');
    expect(roomCategorySchema.parse('bathroom')).toBe('bathroom');
    expect(roomCategorySchema.parse('lounge')).toBe('lounge');
    expect(() => roomCategorySchema.parse('unknown-cat')).toThrow();

    expect(floorClassificationSchema.parse('hotel-guest-rooms')).toBe('hotel-guest-rooms');
    expect(floorClassificationSchema.parse('saloon-public')).toBe('saloon-public');
    expect(floorClassificationSchema.parse('outdoor-veranda')).toBe('outdoor-veranda');
    expect(() => floorClassificationSchema.parse('invalid-classification')).toThrow();
  });

  it('validates roomDefinitionSchema with strict typing', () => {
    const validRoom = {
      id: 'hotel-upper-hall',
      numericId: 1,
      name: 'Flur & Treppenpodest',
      category: 'hallway' as const,
      floorId: 'upper',
      buildingId: 'hotel',
      polygon: [
        [-320.0, -775.0] as [number, number],
        [-314.0, -775.0] as [number, number],
        [-314.0, -760.0] as [number, number],
        [-320.0, -760.0] as [number, number],
      ],
      colorHint: '#3b82f6',
    };

    const parsed = roomDefinitionSchema.parse(validRoom);
    expect(parsed.numericId).toBe(1);
    expect(parsed.category).toBe('hallway');

    // strict check: unknown property rejected
    expect(() =>
      roomDefinitionSchema.parse({
        ...validRoom,
        extraProp: 'invalid',
      }),
    ).toThrow();
  });

  it('validates editorMaterialSchema and materialAssignmentSchema', () => {
    const material = {
      id: 'val_hotel_tiletst2_ab',
      label: 'Hotel Badkacheln Weiß/Grau',
      category: 'floor' as const,
      textureUrl: '/textures/interiors/hotel/val_hotel_tiletst2_ab.png',
      defaultRepeat: [2, 2] as [number, number],
      defaultOffset: [0, 0] as [number, number],
      defaultGain: 1.0,
    };
    const parsedMat = editorMaterialSchema.parse(material);
    expect(parsedMat.id).toBe('val_hotel_tiletst2_ab');
    expect(parsedMat.defaultRepeat).toEqual([2, 2]);

    const assignment = {
      materialId: 'val_hotel_tiletst2_ab',
      repeat: [2.5, 2.5] as [number, number],
    };
    const parsedAssign = materialAssignmentSchema.parse(assignment);
    expect(parsedAssign.repeat).toEqual([2.5, 2.5]);
  });

  it('validates draftChangeSetSchema with rooms and materialAssignments', () => {
    const changeSet = {
      placements: {
        added: [],
        updated: [],
        removed: [],
      },
      rooms: {
        floorClassification: 'hotel-guest-rooms' as const,
        definitions: [
          {
            id: 'hotel-upper-hall',
            numericId: 1,
            name: 'Flur & Treppenpodest',
            category: 'hallway' as const,
            floorId: 'upper',
          },
          {
            id: 'hotel-upper-bedroom',
            numericId: 2,
            name: 'Schlafzimmer',
            category: 'bedroom' as const,
            floorId: 'upper',
          },
        ],
      },
      materialAssignments: {
        'hotel-upper-bath-floor': {
          materialId: 'val_hotel_tiletst2_ab',
          repeat: [2, 2] as [number, number],
        },
      },
    };

    const parsed = draftChangeSetSchema.parse(changeSet);
    expect(parsed.rooms?.definitions).toHaveLength(2);
    expect(parsed.materialAssignments?.['hotel-upper-bath-floor'].materialId).toBe('val_hotel_tiletst2_ab');
  });
});
