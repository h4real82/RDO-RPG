import { z } from 'zod';

export const materialCategorySchema = z.enum([
  'floor',
  'wall',
  'furniture',
  'decor',
  'counter',
  'exterior',
]);

export type MaterialCategory = z.infer<typeof materialCategorySchema>;

export const editorMaterialSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  category: materialCategorySchema,
  textureUrl: z.string().min(1),
  previewUrl: z.string().optional(),
  defaultRepeat: z.tuple([z.number().finite(), z.number().finite()]).default([1, 1]),
  defaultOffset: z.tuple([z.number().finite(), z.number().finite()]).default([0, 0]),
  defaultGain: z.number().finite().default(1.0),
  description: z.string().optional(),
}).strict();

export type EditorMaterial = z.infer<typeof editorMaterialSchema>;

export const materialAssignmentSchema = z.object({
  materialId: z.string().min(1),
  repeat: z.tuple([z.number().finite(), z.number().finite()]).optional(),
  offset: z.tuple([z.number().finite(), z.number().finite()]).optional(),
  gain: z.number().finite().optional(),
}).strict();

export type MaterialAssignment = z.infer<typeof materialAssignmentSchema>;
