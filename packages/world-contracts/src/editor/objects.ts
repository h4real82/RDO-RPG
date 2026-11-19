import { z } from 'zod';
import { vector3Schema } from './coordinates.js';

export const assetProvenanceSchema = z.object({
  source: z.enum(['original-rockstar', 'authored-gameplay', 'licensed-external']),
  originalAssetPath: z.string().optional(),
  license: z.string().optional(),
  author: z.string().optional(),
  verifiedAt: z.string().datetime().optional(),
}).strict();

export type AssetProvenance = z.infer<typeof assetProvenanceSchema>;

export const objectPlacementSchema = z.object({
  id: z.string().min(1), // e.g. UUID or 'entwurf-...'
  catalogId: z.string().min(1), // reference in AssetCatalog
  position: vector3Schema,
  rotation: vector3Schema.optional(), // Euler (Pitch, Yaw, Roll)
  yaw: z.number().finite().default(0), // Primary rotation around Y axis
  size: vector3Schema,
  elevation: z.number().finite().default(0),
  targetId: z.string().min(1),
  roomId: z.string().optional(),
  materialAssignments: z.record(z.string()).default({}),
  collisionProfile: z.enum(['solid', 'walkable', 'trigger', 'none']).default('solid'),
  wallMounted: z.boolean().default(false),
  keepOpaque: z.boolean().default(false),
  provenance: assetProvenanceSchema.default({ source: 'authored-gameplay' }),
  classification: z.literal('authored-gameplay').default('authored-gameplay'),
}).strict();

export type ObjectPlacement = z.infer<typeof objectPlacementSchema>;

export const objectDefinitionSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  catalogId: z.string().min(1),
  defaultSize: vector3Schema,
  defaultCollisionProfile: z.enum(['solid', 'walkable', 'trigger', 'none']).default('solid'),
  allowedFunctions: z.array(z.string()).default([]),
  classification: z.literal('authored-gameplay').default('authored-gameplay'),
}).strict();

export type ObjectDefinition = z.infer<typeof objectDefinitionSchema>;
