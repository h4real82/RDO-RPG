import { z } from 'zod';
import { vector3Schema } from './coordinates.js';

export const approachAnchorSchema = z.object({
  position: vector3Schema,
  yaw: z.number().finite().optional(),
  tolerance: z.number().finite().positive().default(0.35),
}).strict();

export type ApproachAnchor = z.infer<typeof approachAnchorSchema>;

export const triggerGeometrySchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('radius'),
    position: vector3Schema,
    radius: z.number().finite().positive(),
    height: z.number().finite().positive().default(2.0),
  }).strict(),
  z.object({
    type: z.literal('box'),
    position: vector3Schema,
    size: vector3Schema,
  }).strict(),
  z.object({
    type: z.literal('polygon'),
    points: z.array(z.tuple([z.number().finite(), z.number().finite()])).min(3),
    minY: z.number().finite(),
    maxY: z.number().finite(),
  }).strict(),
]);

export type TriggerGeometry = z.infer<typeof triggerGeometrySchema>;

export const entryAreaSchema = z.object({
  footprint: z.array(z.tuple([z.number().finite(), z.number().finite()])).min(3),
  floorY: z.number().finite(),
  maxRadius: z.number().finite().positive().optional(),
}).strict();

export type EntryArea = z.infer<typeof entryAreaSchema>;

export const interactionDefinitionSchema = z.object({
  id: z.string().min(1),
  actionId: z.string().min(1), // e.g. 'hotel-wardrobe-open'
  playbookId: z.string().optional(), // e.g. 'poker-session-v1'
  label: z.string().min(1),
  triggerGeometry: triggerGeometrySchema,
  entryArea: entryAreaSchema,
  approachAnchor: approachAnchorSchema, // EXPLICITLY SEPARATE from trigger!
  parameters: z.record(z.unknown()).default({}),
  targetObjectId: z.string().optional(),
}).strict();

export type InteractionDefinition = z.infer<typeof interactionDefinitionSchema>;
