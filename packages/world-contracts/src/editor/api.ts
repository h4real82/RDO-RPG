import { z } from 'zod';
import { worldTargetSchema, worldTargetSummarySchema } from './target.js';
import {
  draftChangeSetSchema,
  draftRevisionSchema,
  draftRevisionSummarySchema,
  validationDiagnosticSchema,
} from './drafts.js';
import { editorActionSchema, editorRoleSchema } from './roles.js';

// --- Shared Models ---

export const editorTargetAssignmentSchema = z.object({
  role: editorRoleSchema,
  targetId: z.string().nullable(), // null = alle Bereiche (z.B. server_admin)
}).strict();
export type EditorTargetAssignment = z.infer<typeof editorTargetAssignmentSchema>;

export const editorPermissionsResponseSchema = z.object({
  accountId: z.string().uuid(),
  displayName: z.string(),
  roles: z.array(editorRoleSchema),
  highestRole: editorRoleSchema,
  assignments: z.array(editorTargetAssignmentSchema),
  userOwnedTargets: z.array(z.string()),
  canAccessEditor: z.boolean(), // true wenn mindestens decorator, modeler, owner, app_admin, server_admin
  allowedActions: z.array(editorActionSchema),
}).strict();
export type EditorPermissionsResponse = z.infer<typeof editorPermissionsResponseSchema>;

export const editorApplicationStatusSchema = z.enum(['pending', 'accepted', 'declined']);
export type EditorApplicationStatus = z.infer<typeof editorApplicationStatusSchema>;

export const editorApplicationSchema = z.object({
  id: z.string().uuid(),
  userId: z.string().min(1),
  displayName: z.string().min(1),
  requestedRole: z.enum(['modeler', 'decorator']),
  motivation: z.string().min(1),
  portfolioUrls: z.array(z.string().url()).default([]),
  targetId: z.string().optional(),
  status: editorApplicationStatusSchema,
  createdAt: z.string().datetime(),
  reviewedAt: z.string().datetime().optional(),
  reviewedBy: z.string().optional(),
  reviewComment: z.string().optional(),
  assignedRole: editorRoleSchema.optional(),
}).strict();

export type EditorApplication = z.infer<typeof editorApplicationSchema>;

export const draftMetricsSchema = z.object({
  objectCount: z.number().int().nonnegative(),
  uniqueModels: z.number().int().nonnegative(),
  wallSegmentsCount: z.number().int().nonnegative(),
  interactionCount: z.number().int().nonnegative(),
}).strict();

export type DraftMetrics = z.infer<typeof draftMetricsSchema>;

export const editorErrorCodeSchema = z.enum([
  'unauthorized',
  'forbidden',
  'not_found',
  'bad_request',
  'revision_conflict',
  'already_decided',
  'invalid_status',
  'validation_failed',
  'untrusted_request',
  'internal_error',
]);
export type EditorErrorCode = z.infer<typeof editorErrorCodeSchema>;

export const apiErrorResponseSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string().min(1),
    details: z.unknown().optional(),
  }).strict(),
}).strict();

export type ApiErrorResponse = z.infer<typeof apiErrorResponseSchema>;

// --- Collaborator & Lease Schemas ---
export const editorCollaboratorSchema = z.object({
  accountId: z.string().uuid(),
  displayName: z.string().min(1),
  role: z.string().min(1),
  lastHeartbeat: z.string().datetime(),
  expiresAt: z.string().datetime(),
}).strict();
export type EditorCollaborator = z.infer<typeof editorCollaboratorSchema>;

export const draftHeartbeatResponseSchema = z.object({
  success: z.literal(true),
  activeCollaborators: z.array(editorCollaboratorSchema),
}).strict();
export type DraftHeartbeatResponse = z.infer<typeof draftHeartbeatResponseSchema>;

export const getDraftCollaboratorsResponseSchema = z.object({
  draftId: z.string().min(1),
  activeCollaborators: z.array(editorCollaboratorSchema),
}).strict();
export type GetDraftCollaboratorsResponse = z.infer<typeof getDraftCollaboratorsResponseSchema>;

// --- Revision Conflict Details Schema (HTTP 409) ---
export const revisionConflictDetailsSchema = z.object({
  currentRevisionId: z.string().min(1),
  clientBaseRevision: z.string().min(1),
  serverRevision: draftRevisionSchema,
}).strict();
export type RevisionConflictDetails = z.infer<typeof revisionConflictDetailsSchema>;

// --- Branch Draft Request / Response Schemas ---
export const branchDraftRequestSchema = z.object({
  newDraftId: z.string().min(3).regex(/^[a-z0-9-_:]+$/i),
  baseRevision: z.string().min(1),
  changes: draftChangeSetSchema,
  branchComment: z.string().optional(),
}).strict();
export type BranchDraftRequest = z.infer<typeof branchDraftRequestSchema>;

export const branchDraftResponseSchema = z.object({
  success: z.literal(true),
  originalDraftId: z.string().min(1),
  newDraft: draftRevisionSchema,
}).strict();
export type BranchDraftResponse = z.infer<typeof branchDraftResponseSchema>;

// --- 1. GET /api/editor/targets ---
export const getTargetsQuerySchema = z.object({
  buildingId: z.string().optional(),
  floorId: z.string().optional(),
  scopeType: z.enum(['building', 'floor', 'room', 'exteriorArea']).optional(),
}).strict();

export const getTargetsResponseSchema = z.object({
  targets: z.array(worldTargetSummarySchema),
}).strict();

export type GetTargetsQuery = z.infer<typeof getTargetsQuerySchema>;
export type GetTargetsResponse = z.infer<typeof getTargetsResponseSchema>;

// --- 2. GET /api/editor/drafts/:id ---
export const getDraftParamsSchema = z.object({
  id: z.string().min(1),
}).strict();

export const getDraftResponseSchema = z.object({
  draft: draftRevisionSchema,
  history: z.array(draftRevisionSummarySchema),
}).strict();

export type GetDraftParams = z.infer<typeof getDraftParamsSchema>;
export type GetDraftResponse = z.infer<typeof getDraftResponseSchema>;

// --- 3. PUT /api/editor/drafts/:id ---
export const updateDraftParamsSchema = z.object({
  id: z.string().min(1),
}).strict();

export const updateDraftRequestSchema = z.object({
  baseRevision: z.string().min(1),
  changes: draftChangeSetSchema,
}).strict();

export const updateDraftResponseSchema = z.object({
  success: z.literal(true),
  draft: draftRevisionSchema,
}).strict();

export type UpdateDraftParams = z.infer<typeof updateDraftParamsSchema>;
export type UpdateDraftRequest = z.infer<typeof updateDraftRequestSchema>;
export type UpdateDraftResponse = z.infer<typeof updateDraftResponseSchema>;

// --- 4. POST /api/editor/drafts/:id/validate ---
export const validateDraftParamsSchema = z.object({
  id: z.string().min(1),
}).strict();

export const validateDraftRequestSchema = z.object({
  draftOverride: draftRevisionSchema.partial().optional(),
}).strict().default({});

export const validateDraftResponseSchema = z.object({
  valid: z.boolean(),
  errors: z.array(validationDiagnosticSchema).default([]),
  warnings: z.array(validationDiagnosticSchema).default([]),
  metrics: draftMetricsSchema.optional(),
}).strict();

export type ValidateDraftParams = z.infer<typeof validateDraftParamsSchema>;
export type ValidateDraftRequest = z.infer<typeof validateDraftRequestSchema>;
export type ValidateDraftResponse = z.infer<typeof validateDraftResponseSchema>;

// --- 5. POST /api/editor/drafts/:id/submit ---
export const submitDraftParamsSchema = z.object({
  id: z.string().min(1),
}).strict();

export const submitDraftRequestSchema = z.object({
  comment: z.string().optional(),
}).strict().default({});

export const submitDraftResponseSchema = z.object({
  success: z.literal(true),
  draft: draftRevisionSchema,
  status: z.literal('submitted'),
}).strict();

export type SubmitDraftParams = z.infer<typeof submitDraftParamsSchema>;
export type SubmitDraftRequest = z.infer<typeof submitDraftRequestSchema>;
export type SubmitDraftResponse = z.infer<typeof submitDraftResponseSchema>;

// --- 6. POST /api/editor/drafts/:id/approve ---
export const approveDraftParamsSchema = z.object({
  id: z.string().min(1),
}).strict();

export const approveDraftRequestSchema = z.object({
  comment: z.string().optional(),
}).strict().default({});

export const approveDraftResponseSchema = z.object({
  success: z.literal(true),
  draft: draftRevisionSchema,
  status: z.literal('approved'),
}).strict();

export type ApproveDraftParams = z.infer<typeof approveDraftParamsSchema>;
export type ApproveDraftRequest = z.infer<typeof approveDraftRequestSchema>;
export type ApproveDraftResponse = z.infer<typeof approveDraftResponseSchema>;

// --- 7. POST /api/editor/drafts/:id/publish ---
export const publishDraftParamsSchema = z.object({
  id: z.string().min(1),
}).strict();

export const publishDraftRequestSchema = z.object({
  comment: z.string().optional(),
  force: z.boolean().default(false),
}).strict().default({});

export const publishDraftResponseSchema = z.object({
  success: z.literal(true),
  publishedRevision: z.string().min(1),
  target: worldTargetSchema,
  status: z.literal('published'),
}).strict();

export type PublishDraftParams = z.infer<typeof publishDraftParamsSchema>;
export type PublishDraftRequest = z.infer<typeof publishDraftRequestSchema>;
export type PublishDraftResponse = z.infer<typeof publishDraftResponseSchema>;

// --- 8. POST /api/editor/drafts/:id/revert ---
export const revertDraftParamsSchema = z.object({
  id: z.string().min(1),
}).strict();

export const revertDraftRequestSchema = z.object({
  reason: z.string().min(1),
  rollbackToRevision: z.string().optional(),
}).strict();

export const revertDraftResponseSchema = z.object({
  success: z.literal(true),
  draft: draftRevisionSchema,
  status: z.literal('reverted'),
}).strict();

export type RevertDraftParams = z.infer<typeof revertDraftParamsSchema>;
export type RevertDraftRequest = z.infer<typeof revertDraftRequestSchema>;
export type RevertDraftResponse = z.infer<typeof revertDraftResponseSchema>;

// --- 9. GET /api/editor/applications ---
export const getApplicationsQuerySchema = z.object({
  status: editorApplicationStatusSchema.optional(),
  limit: z.coerce.number().int().positive().max(100).default(20),
  offset: z.coerce.number().int().nonnegative().default(0),
}).strict();

export const getApplicationsResponseSchema = z.object({
  applications: z.array(editorApplicationSchema),
  total: z.number().int().nonnegative(),
}).strict();

export type GetApplicationsQuery = z.infer<typeof getApplicationsQuerySchema>;
export type GetApplicationsResponse = z.infer<typeof getApplicationsResponseSchema>;

// --- 10. POST /api/editor/applications ---
export const createApplicationRequestSchema = z.object({
  requestedRole: z.enum(['modeler', 'decorator']),
  motivation: z.string().min(10),
  portfolioUrls: z.array(z.string().url()).default([]),
  targetId: z.string().optional(),
}).strict();

export const createApplicationResponseSchema = z.object({
  success: z.literal(true),
  application: editorApplicationSchema,
}).strict();

export type CreateApplicationRequest = z.infer<typeof createApplicationRequestSchema>;
export type CreateApplicationResponse = z.infer<typeof createApplicationResponseSchema>;

// --- 11. POST /api/editor/applications/:id/decision ---
export const applicationDecisionParamsSchema = z.object({
  id: z.string().min(1),
}).strict();

export const applicationDecisionRequestSchema = z.object({
  decision: z.enum(['accepted', 'declined']),
  reviewComment: z.string().optional(),
  assignedRole: editorRoleSchema.optional(),
}).strict();

export const applicationDecisionResponseSchema = z.object({
  success: z.literal(true),
  application: editorApplicationSchema,
  assignedRole: editorRoleSchema.optional(),
}).strict();

export type ApplicationDecisionParams = z.infer<typeof applicationDecisionParamsSchema>;
export type ApplicationDecisionRequest = z.infer<typeof applicationDecisionRequestSchema>;
export type ApplicationDecisionResponse = z.infer<typeof applicationDecisionResponseSchema>;

// --- 12. GET /api/editor/targets/:id/published ---
export const getTargetPublishedParamsSchema = z.object({
  id: z.string().min(1),
}).strict();
export type GetTargetPublishedParams = z.infer<typeof getTargetPublishedParamsSchema>;

export const getTargetPublishedResponseSchema = z.object({
  targetId: z.string().min(1),
  published: z.boolean(),
  activeRevisionId: z.string().nullable(),
  publishedAt: z.string().datetime().nullable(),
  publishedBy: z.string().nullable(),
  revision: draftRevisionSchema.nullable(),
}).strict();
export type GetTargetPublishedResponse = z.infer<typeof getTargetPublishedResponseSchema>;

// --- 13. Forensisches Revisions-Audit-Log & GET /api/editor/drafts/:id/audit-log ---
export const editorAuditEventSchema = z.enum([
  'submitted',
  'approved',
  'published',
  'reverted',
]);
export type EditorAuditEvent = z.infer<typeof editorAuditEventSchema>;

export const editorAuditLogEntrySchema = z.object({
  id: z.string().uuid(),
  draftId: z.string().min(1),
  revisionId: z.string().min(1),
  targetId: z.string().min(1),
  event: editorAuditEventSchema,
  userId: z.string().min(1),
  userRole: z.string().min(1),
  comment: z.string().optional(),
  createdAt: z.string().datetime(),
}).strict();
export type EditorAuditLogEntry = z.infer<typeof editorAuditLogEntrySchema>;

export const getDraftAuditLogParamsSchema = z.object({
  id: z.string().min(1),
}).strict();
export type GetDraftAuditLogParams = z.infer<typeof getDraftAuditLogParamsSchema>;

export const getDraftAuditLogResponseSchema = z.object({
  draftId: z.string().min(1),
  entries: z.array(editorAuditLogEntrySchema),
}).strict();
export type GetDraftAuditLogResponse = z.infer<typeof getDraftAuditLogResponseSchema>;
