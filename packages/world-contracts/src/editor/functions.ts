import { z } from 'zod';

export const functionTypeSchema = z.enum([
  'sittable',
  'storage',
  'light',
  'media',
  'minigame',
  'door',
  'custom',
]);

export type FunctionType = z.infer<typeof functionTypeSchema>;

export const functionStateSchema = z.object({
  label: z.string().min(1),
  isDefault: z.boolean().default(false),
  properties: z.record(z.unknown()).default({}),
}).strict();

export type FunctionState = z.infer<typeof functionStateSchema>;

export const functionDefinitionSchema = z.object({
  id: z.string().min(1),
  type: functionTypeSchema,
  properties: z.record(z.unknown()).default({}),
  states: z.record(functionStateSchema).default({}),
  quirks: z.array(z.string()).default([]), // e.g. ['creaking_hinge', 'flickering_light', 'locked_at_night']
}).strict();

export type FunctionDefinition = z.infer<typeof functionDefinitionSchema>;
