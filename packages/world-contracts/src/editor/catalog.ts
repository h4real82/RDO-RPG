import { z } from 'zod';
import { vector3Schema } from './coordinates.js';

export const assetCategorySchema = z.enum([
  'furniture',
  'decor',
  'structure',
  'lighting',
  'prop',
  'interactive',
]);

export type AssetCategory = z.infer<typeof assetCategorySchema>;

export const assetCatalogItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: assetCategorySchema,
  channels: z.object({
    glbUrl: z.string().optional(),
    albedoUrl: z.string().optional(),
    normalUrl: z.string().optional(),
    roughnessUrl: z.string().optional(),
  }).strict(),
  preview: z.object({
    thumbnailUrl: z.string().min(1),
    iconUrl: z.string().optional(),
  }).strict(),
  dimensions: vector3Schema,
  license: z.string().min(1),
  origin: z.enum(['original-rockstar', 'authored', 'cc0']),
  sourceReference: z.string().optional(),
  runtimeApproved: z.boolean().default(false),
  collision: z.object({
    kind: z.enum(['box', 'capsule', 'mesh', 'none']),
    size: vector3Schema.optional(),
    walkable: z.boolean().default(false),
  }).strict(),
  supportedActions: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
}).strict();

export type AssetCatalogItem = z.infer<typeof assetCatalogItemSchema>;
