import { z } from 'zod';
import { floorPolygonSchema, wallSegmentSchema, connectorStairSchema } from './geometry.js';
import { objectPlacementSchema } from './objects.js';
import { functionDefinitionSchema } from './functions.js';
import { interactionDefinitionSchema } from './interactions.js';
import { floorClassificationSchema, roomDefinitionSchema } from './rooms.js';
import { materialAssignmentSchema } from './materials.js';
import { townSceneChangesSchema } from './town-scene.js';

export const draftStatusSchema = z.enum([
  'draft',
  'submitted',
  'approved',
  'published',
  'reverted',
]);

export type DraftStatus = z.infer<typeof draftStatusSchema>;

export const draftChangeSetSchema = z.object({
  scene: townSceneChangesSchema.optional(),
  placements: z.object({
    added: z.array(objectPlacementSchema).default([]),
    updated: z.array(objectPlacementSchema).default([]),
    removed: z.array(z.string()).default([]), // IDs der entfernten Objekte
  }).default({ added: [], updated: [], removed: [] }),
  geometry: z.object({
    floors: z.array(floorPolygonSchema).optional(),
    walls: z.array(wallSegmentSchema).optional(),
    stairs: z.array(connectorStairSchema).optional(),
  }).optional(),
  rooms: z.object({
    floorClassification: floorClassificationSchema.optional(),
    definitions: z.array(roomDefinitionSchema).optional(),
  }).optional(),
  materialAssignments: z.record(materialAssignmentSchema).optional(),
  interactions: z.object({
    added: z.array(interactionDefinitionSchema).default([]),
    updated: z.array(interactionDefinitionSchema).default([]),
    removed: z.array(z.string()).default([]),
  }).optional(),
  functions: z.object({
    added: z.array(functionDefinitionSchema).default([]),
    updated: z.array(functionDefinitionSchema).default([]),
    removed: z.array(z.string()).default([]),
  }).optional(),
}).strict();

export type DraftChangeSet = z.infer<typeof draftChangeSetSchema>;

export const validationDiagnosticSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  severity: z.enum(['error', 'warning', 'info']),
  targetId: z.string().optional(),
  objectId: z.string().optional(),
  path: z.string().optional(),
}).strict();

export type ValidationDiagnostic = z.infer<typeof validationDiagnosticSchema>;

export const draftRevisionSchema = z.object({
  id: z.string().uuid(),
  draftId: z.string().min(1),
  targetId: z.string().min(1),
  revisionNumber: z.number().int().positive(),
  baseRevision: z.string().min(1),
  author: z.object({
    userId: z.string().min(1),
    displayName: z.string().min(1),
    role: z.string().min(1),
  }).strict(),
  createdAt: z.string().datetime(),
  status: draftStatusSchema,
  changes: draftChangeSetSchema,
  validationResult: z.object({
    valid: z.boolean(),
    errors: z.array(validationDiagnosticSchema).default([]),
    warnings: z.array(validationDiagnosticSchema).default([]),
    checkedAt: z.string().datetime(),
  }).strict(),
  submittedAt: z.string().datetime().optional(),
  approvedAt: z.string().datetime().optional(),
  approvedBy: z.string().optional(),
  publishedAt: z.string().datetime().optional(),
  publishedBy: z.string().optional(),
  revertedAt: z.string().datetime().optional(),
  revertedBy: z.string().optional(),
  revertReason: z.string().optional(),
}).strict();

export type DraftRevision = z.infer<typeof draftRevisionSchema>;

export const draftRevisionSummarySchema = z.object({
  id: z.string().uuid(),
  draftId: z.string().min(1),
  targetId: z.string().min(1),
  revisionNumber: z.number().int().positive(),
  baseRevision: z.string().min(1),
  author: z.object({
    userId: z.string().min(1),
    displayName: z.string().min(1),
    role: z.string().min(1),
  }).strict(),
  status: draftStatusSchema,
  createdAt: z.string().datetime(),
  publishedAt: z.string().datetime().optional(),
  revertedAt: z.string().datetime().optional(),
}).strict();

export type DraftRevisionSummary = z.infer<typeof draftRevisionSummarySchema>;
