import { describe, expect, it } from 'vitest';
import {
  worldTargetSchema,
  floorPolygonSchema,
  wallSegmentSchema,
  connectorStairSchema,
  objectPlacementSchema,
  functionDefinitionSchema,
  interactionDefinitionSchema,
  draftRevisionSchema,
  assetCatalogItemSchema,
  getTargetsResponseSchema,
  createDraftResponseSchema,
} from '../src/editor/index.js';

describe('Editor Contract Schemas Validation', () => {
  it('validates a complete WorldTarget with editableAreas and coordinateFrame', () => {
    const target = {
      id: 'valentine:hotel:upper',
      buildingId: 'hotel',
      floorId: 'upper',
      scope: {
        type: 'floor' as const,
        buildingId: 'hotel',
        floorId: 'upper',
      },
      coordinateFrame: {
        origin: { x: -284.5, y: 118.4, z: -692.1 },
        yaw: 0.12,
        bounds: {
          min: { x: -300, y: 110, z: -710 },
          max: { x: -270, y: 130, z: -670 },
        },
      },
      activeRevision: 'rev-001',
      editableAreas: [
        {
          id: 'area-hotel-lounge',
          points: [
            [-288, -695],
            [-280, -695],
            [-280, -688],
            [-288, -688],
          ],
          minY: 118.0,
          maxY: 122.0,
        },
      ],
      metadata: {
        name: 'Saints Hotel Obergeschoss',
        description: 'Pilot-Gebäude für den 2.5D Welteditor',
        tags: ['hotel', 'interior', 'pilot'],
      },
    };

    const parsed = worldTargetSchema.parse(target);
    expect(parsed.id).toBe('valentine:hotel:upper');
    expect(parsed.editableAreas).toHaveLength(1);
  });

  it('validates floor and wall geometry with classification authored-gameplay', () => {
    const floor = floorPolygonSchema.parse({
      id: 'floor-bedroom-1',
      footprint: [
        [0, 0],
        [6, 0],
        [6, 5],
        [0, 5],
      ],
      floorHoles: [],
      floorY: 118.4,
      materialId: 'wood-planks-pine',
      classification: 'authored-gameplay',
    });
    expect(floor.classification).toBe('authored-gameplay');

    const wall = wallSegmentSchema.parse({
      id: 'wall-north',
      start: [0, 5],
      end: [6, 5],
      thickness: 0.15,
      height: 2.7,
      openings: [
        {
          id: 'door-entry',
          type: 'door',
          offset: 2.0,
          width: 0.9,
          sill: 0.0,
          height: 2.1,
        },
      ],
      wallFade: true,
      classification: 'authored-gameplay',
    });
    expect(wall.openings).toHaveLength(1);
    expect(wall.openings[0].type).toBe('door');
  });

  it('validates connector stairs linking floors', () => {
    const stair = connectorStairSchema.parse({
      id: 'stair-hotel-main',
      type: 'stair',
      from: { x: 2, y: 114.5, z: 3 },
      to: { x: 2, y: 118.4, z: 8 },
      width: 1.2,
      targetFloorId: 'ground',
      targetTargetId: 'valentine:hotel:ground',
      classification: 'authored-gameplay',
    });
    expect(stair.targetFloorId).toBe('ground');
  });

  it('validates ObjectPlacement with classification and provenance', () => {
    const placement = objectPlacementSchema.parse({
      id: 'entwurf-bed-deluxe-1',
      catalogId: 'catalog:furniture:deluxe-bed',
      position: { x: 3.5, y: 118.4, z: 2.2 },
      yaw: 1.57,
      size: { x: 2.1, y: 1.2, z: 2.4 },
      elevation: 118.4,
      targetId: 'valentine:hotel:upper',
      roomId: 'room-bedroom-1',
      materialAssignments: { sheets: 'silk-crimson' },
      collisionProfile: 'solid',
      wallMounted: false,
      provenance: {
        source: 'authored-gameplay',
        author: 'designer-1',
      },
      classification: 'authored-gameplay',
    });
    expect(placement.catalogId).toBe('catalog:furniture:deluxe-bed');
    expect(placement.provenance.source).toBe('authored-gameplay');
  });

  it('validates InteractionDefinition with explicitly separated approachAnchor', () => {
    const interaction = interactionDefinitionSchema.parse({
      id: 'interact-wardrobe-open',
      actionId: 'hotel-wardrobe-open',
      playbookId: 'hotel-storage-v1',
      label: 'Schrank öffnen',
      triggerGeometry: {
        type: 'radius',
        position: { x: 1.0, y: 118.4, z: 4.0 },
        radius: 1.8,
        height: 2.2,
      },
      entryArea: {
        footprint: [
          [0.5, 3.5],
          [1.5, 3.5],
          [1.5, 4.5],
          [0.5, 4.5],
        ],
        floorY: 118.4,
      },
      approachAnchor: {
        position: { x: 1.0, y: 118.4, z: 3.2 },
        yaw: 0.0,
        tolerance: 0.25,
      },
      parameters: { inventoryCapacity: 20 },
      targetObjectId: 'entwurf-wardrobe-1',
    });

    expect(interaction.approachAnchor.position.z).toBe(3.2);
    expect(interaction.triggerGeometry.type).toBe('radius');
    expect(interaction.approachAnchor.tolerance).toBe(0.25);
  });

  it('validates AssetCatalogItem with channels, dimensions and licensing', () => {
    const asset = assetCatalogItemSchema.parse({
      id: 'catalog:furniture:whirlpool',
      name: 'Whirlpool Badewanne',
      category: 'furniture',
      channels: {
        glbUrl: 'models/hotel/whirlpool.glb',
        albedoUrl: 'textures/hotel/whirlpool_albedo.png',
      },
      preview: {
        thumbnailUrl: 'previews/hotel/whirlpool.png',
      },
      dimensions: { x: 1.8, y: 0.9, z: 1.8 },
      license: 'Rockstar Proprietary / Authored Gameplay adapt',
      origin: 'authored',
      runtimeApproved: true,
      collision: {
        kind: 'box',
        size: { x: 1.8, y: 0.9, z: 1.8 },
        walkable: false,
      },
      supportedActions: ['hotel-bath-relax'],
      tags: ['bath', 'luxury', 'hotel'],
    });

    expect(asset.runtimeApproved).toBe(true);
    expect(asset.category).toBe('furniture');
  });

  it('validates API response schemas', () => {
    const targetsResponse = getTargetsResponseSchema.parse({
      targets: [
        {
          id: 'valentine:hotel:upper',
          buildingId: 'hotel',
          floorId: 'upper',
          scope: { type: 'floor', buildingId: 'hotel', floorId: 'upper' },
          activeRevision: 'rev-1',
          metadata: { name: 'Hotel Upper', tags: [] },
        },
      ],
    });
    expect(targetsResponse.targets).toHaveLength(1);
  });
});
