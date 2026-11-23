import { z } from 'zod';
import { coordinateFrameSchema } from './coordinates.js';
import { VALENTINE_SCENE_TARGET } from './town-scene.js';

export const targetScopeSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('building'),
    buildingId: z.string().min(1),
  }).strict(),
  z.object({
    type: z.literal('floor'),
    buildingId: z.string().min(1),
    floorId: z.string().min(1),
  }).strict(),
  z.object({
    type: z.literal('room'),
    buildingId: z.string().min(1),
    floorId: z.string().min(1),
    roomId: z.string().min(1),
  }).strict(),
  z.object({
    type: z.literal('exteriorArea'),
    exteriorAreaId: z.string().min(1),
  }).strict(),
]);

export type TargetScope = z.infer<typeof targetScopeSchema>;

export const editablePolygonAreaSchema = z.object({
  id: z.string().min(1),
  points: z.array(z.tuple([z.number().finite(), z.number().finite()])).min(3),
  minY: z.number().finite(),
  maxY: z.number().finite(),
}).strict();

export type EditablePolygonArea = z.infer<typeof editablePolygonAreaSchema>;

export const worldTargetSchema = z.object({
  id: z.string().min(1), // e.g. "valentine:hotel:upper"
  buildingId: z.string().min(1),
  floorId: z.string().min(1).optional(),
  scope: targetScopeSchema,
  coordinateFrame: coordinateFrameSchema,
  activeRevision: z.string().min(1),
  editableAreas: z.array(editablePolygonAreaSchema).default([]),
  metadata: z.object({
    name: z.string().min(1),
    description: z.string().optional(),
    tags: z.array(z.string()).default([]),
  }).strict(),
}).strict();

export type WorldTarget = z.infer<typeof worldTargetSchema>;

export const worldTargetSummarySchema = z.object({
  id: z.string().min(1),
  buildingId: z.string().min(1),
  floorId: z.string().min(1).optional(),
  scope: targetScopeSchema,
  activeRevision: z.string().min(1),
  metadata: z.object({
    name: z.string().min(1),
    description: z.string().optional(),
    tags: z.array(z.string()).default([]),
  }).strict(),
}).strict();

export type WorldTargetSummary = z.infer<typeof worldTargetSummarySchema>;

export const VALENTINE_TARGETS: WorldTargetSummary[] = [
  {
    id: VALENTINE_SCENE_TARGET,
    buildingId: 'valentine',
    scope: { type: 'exteriorArea', exteriorAreaId: 'valentine' },
    activeRevision: 'rev-valentine-scene-base',
    metadata: { name: 'Valentine · Stadt-Szene', tags: ['outdoor', 'simulation'] },
  },
  {
    id: 'valentine:hotel:upper',
    buildingId: 'hotel',
    floorId: 'upper',
    scope: { type: 'floor', buildingId: 'hotel', floorId: 'upper' },
    activeRevision: 'rev-hotel-upper-base',
    metadata: {
      name: 'Valentine Hotel - Obergeschoss',
      description: 'Zimmer und Flure im Obergeschoss des Valentine Hotels',
      tags: ['hotel', 'interior', 'rooms'],
    },
  },
  {
    id: 'valentine:saloon:ground',
    buildingId: 'saloon',
    floorId: 'ground',
    scope: { type: 'floor', buildingId: 'saloon', floorId: 'ground' },
    activeRevision: 'rev-saloon-ground-base',
    metadata: {
      name: 'Smithfields Saloon - Erdgeschoss',
      description: 'Gastraum, Tresen und Hinterzimmer',
      tags: ['saloon', 'interior', 'commercial'],
    },
  },
  {
    id: 'valentine:hotel:veranda',
    buildingId: 'hotel',
    floorId: 'veranda',
    scope: { type: 'exteriorArea', exteriorAreaId: 'hotel-veranda' },
    activeRevision: 'rev-hotel-veranda-base',
    metadata: {
      name: 'Valentine Hotel - Veranda & Außenbereich',
      description: 'Veranda-Deck, Bänke, Fässer, Geländer und Freitreppe',
      tags: ['hotel', 'outdoor', 'veranda', 'porch'],
    },
  },
  {
    id: 'valentine:bank:ground',
    buildingId: 'bank',
    floorId: 'ground',
    scope: { type: 'floor', buildingId: 'bank', floorId: 'ground' },
    activeRevision: 'rev-bank-ground-base',
    metadata: {
      name: 'Valentine Bank - Schalterraum',
      description: 'Kundenbereich und Tresorraum',
      tags: ['bank', 'interior', 'financial'],
    },
  },
];
