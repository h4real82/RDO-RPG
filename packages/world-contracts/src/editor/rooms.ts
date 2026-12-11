import { z } from 'zod';

export const roomCategorySchema = z.enum([
  'hallway',
  'bedroom',
  'bathroom',
  'lounge',
  'bar',
  'dining',
  'service',
  'porch',
  'outdoor',
  'generic',
]);

export type RoomCategory = z.infer<typeof roomCategorySchema>;

export const floorClassificationSchema = z.enum([
  'hotel-guest-rooms',
  'hotel-lobby',
  'saloon-public',
  'saloon-private',
  'outdoor-veranda',
  'exterior-street',
  'commercial',
  'residential',
  'generic',
]);

export type FloorClassification = z.infer<typeof floorClassificationSchema>;

export const roomDefinitionSchema = z.object({
  id: z.string().min(1),
  numericId: z.number().int().positive(),
  name: z.string().min(1),
  category: roomCategorySchema,
  floorId: z.string().min(1),
  buildingId: z.string().optional(),
  exteriorAreaId: z.string().optional(),
  polygon: z.array(z.tuple([z.number().finite(), z.number().finite()])).optional(),
  colorHint: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
}).strict();

export type RoomDefinition = z.infer<typeof roomDefinitionSchema>;
