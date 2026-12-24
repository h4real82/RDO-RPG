import { Router, Request, Response, NextFunction } from 'express';
import { EditorStore, EditorStoreError, isValentineSceneDraft } from './EditorStore.js';
import { AccountError } from '../accounts/AccountStore.js';
import {
  evaluateEditorPermission,
  VALENTINE_SCENE_TARGET,
  getTargetsQuerySchema,
  updateDraftRequestSchema,
  validateDraftRequestSchema,
  submitDraftRequestSchema,
  approveDraftRequestSchema,
  publishDraftRequestSchema,
  revertDraftRequestSchema,
  getApplicationsQuerySchema,
  createApplicationRequestSchema,
  applicationDecisionRequestSchema,
  branchDraftRequestSchema,
} from '@rdo-rpg/world-contracts';

export interface EditorHttpConfig {
  store: EditorStore;
  requireSession: (req: Request) => Promise<any>;
  origin?: string;
  allowedOrigins?: string[];
  config?: {
    origin?: string;
    allowedOrigins?: string[];
    [key: string]: any;
  };
}

function buildAllowedOrigins(options: EditorHttpConfig): Set<string> {
  const origins = new Set<string>();
  const add = (value: string | undefined) => {
    if (!value) return;
    for (const part of value.split(',')) {
      const trimmed = part.trim().replace(/\/+$/, '');
      if (trimmed) origins.add(trimmed);
    }
  };
  add(options.origin ?? options.config?.origin ?? process.env.PUBLIC_ORIGIN ?? 'http://127.0.0.1:4180');
  add(process.env.WORLD_EDITOR_ORIGIN);
  add(process.env.ALLOWED_EDITOR_ORIGINS);
  for (const entry of options.allowedOrigins ?? options.config?.allowedOrigins ?? []) {
    add(entry);
  }
  return origins;
}

export function createEditorRouter(options: EditorHttpConfig): Router {
  const router = Router();
  const store = options.store;
  const allowedOrigins = buildAllowedOrigins(options);

  const route = (fn: (req: Request, res: Response) => Promise<unknown>) => {
    return (req: Request, res: Response, next: NextFunction) => {
      void fn(req, res).catch(next);
    };
  };

  router.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');

    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const origin = req.get('origin')?.replace(/\/+$/, '');
      const rdoHeader = req.get('x-rdo-request');
      if (!origin || !allowedOrigins.has(origin) || rdoHeader !== '1') {
        return res.status(403).json({
          error: {
            code: 'untrusted_request',
            message: 'Cross-origin or untrusted mutation blocked',
          },
        });
      }
    }
    next();
  });

  // --- 1. GET /api/editor/permissions ---
  router.get('/permissions', route(async (req: Request, res: Response) => {
    const session = await options.requireSession(req);
    const permissions = await store.getPermissions(session.account_id);
    return res.json(permissions);
  }));

  // --- 2. GET /api/editor/targets ---
  router.get('/targets', route(async (req: Request, res: Response) => {
    const session = await options.requireSession(req);
    const parsed = getTargetsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        error: { code: 'bad_request', message: 'Invalid query parameters', details: parsed.error.issues },
      });
    }
    const result = await store.getTargets(parsed.data);
    return res.json(result);
  }));

  router.get('/targets/:id/permissions', route(async (req, res) => {
    if (req.params.id !== VALENTINE_SCENE_TARGET) {
      throw new EditorStoreError('not_found', 404, 'Unbekanntes Szenenziel.');
    }
    const session = await options.requireSession(req);
    const { canRead, canEdit, canRelease } = await store.getSceneAccess(session.account_id);
    return res.json({ canRead, canEdit, canRelease });
  }));

  router.use('/drafts/:id', (req, res, next) => {
    if (!isValentineSceneDraft(req.params.id)) return next();
    void (async () => {
      const session = await options.requireSession(req);
      const access = await store.getSceneAccess(session.account_id);
      const ownerAction = req.method === 'POST' && /^\/(approve|publish|revert)\/?$/i.test(req.path);
      const allowed = ownerAction ? access.canRelease : req.method === 'GET' || req.method === 'HEAD' ? access.canRead : access.canEdit;
      if (!allowed) throw new EditorStoreError('forbidden', 403, 'Für diese Aktion fehlt die Szenenberechtigung.');
      res.locals.sceneAccess = access;
      next();
    })().catch(next);
  });

  // --- GET /api/editor/targets/:id/published ---
  router.get('/targets/:id/published', route(async (req: Request, res: Response) => {
    try {
      await options.requireSession(req);
    } catch {
      // Live client scenes can query published layouts
    }
    const result = await store.getTargetPublished(req.params.id);
    return res.json(result);
  }));

  // --- 3. GET /api/editor/drafts/:id ---
  router.get('/drafts/:id', route(async (req: Request, res: Response) => {
    const session = await options.requireSession(req);
    const result = await store.getDraft(req.params.id);
    return res.json(result);
  }));

  // --- 4. PUT /api/editor/drafts/:id ---
  router.put('/drafts/:id', route(async (req: Request, res: Response) => {
    const session = await options.requireSession(req);
    const parsed = updateDraftRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: { code: 'bad_request', message: 'Invalid draft payload', details: parsed.error.issues },
      });
    }

    if (res.locals.sceneAccess) {
      const { displayName, role } = res.locals.sceneAccess;
      return res.json(await store.saveDraft(req.params.id, { id: session.account_id, name: displayName, role }, parsed.data));
    }
    const perms = await store.getPermissions(session.account_id);

    // Determine targetId from existing draft or draft ID pattern
    let targetId = 'valentine:hotel:upper';
    try {
      const existing = await store.getDraft(req.params.id);
      targetId = existing.draft.targetId;
    } catch {
      if (req.params.id.includes('veranda')) targetId = 'valentine:hotel:veranda';
      else if (req.params.id.includes('hotel')) targetId = 'valentine:hotel:upper';
      else if (req.params.id.includes('saloon')) targetId = 'valentine:saloon:ground';
      else if (req.params.id.includes('bank')) targetId = 'valentine:bank:ground';
    }

    // Role check for draft:edit
    const canEdit = evaluateEditorPermission({
      role: perms.highestRole,
      action: 'draft:edit',
      currentTargetId: targetId,
      userOwnedTargets: perms.userOwnedTargets,
    });
    if (!canEdit) {
      return res.status(403).json({
        error: { code: 'forbidden', message: `Role '${perms.highestRole}' is not allowed to edit draft for '${targetId}'` },
      });
    }

    // Geometry check
    const changes = parsed.data.changes;
    const hasGeometry = Boolean(
      changes.geometry &&
      ((changes.geometry.walls && changes.geometry.walls.length > 0) ||
       (changes.geometry.floors && changes.geometry.floors.length > 0) ||
       (changes.geometry.stairs && changes.geometry.stairs.length > 0))
    );
    if (hasGeometry) {
      const canGeom = evaluateEditorPermission({
        role: perms.highestRole,
        action: 'geometry:modify',
        currentTargetId: targetId,
        userOwnedTargets: perms.userOwnedTargets,
      });
      if (!canGeom) {
        return res.status(403).json({
          error: { code: 'forbidden', message: `Role '${perms.highestRole}' is not allowed to modify geometry` },
        });
      }
    }

    // Placements check
    const hasPlacements = Boolean(
      changes.placements &&
      ((changes.placements.added && changes.placements.added.length > 0) ||
       (changes.placements.updated && changes.placements.updated.length > 0) ||
       (changes.placements.removed && changes.placements.removed.length > 0))
    );
    if (hasPlacements) {
      const canPlacements = evaluateEditorPermission({
        role: perms.highestRole,
        action: 'placements:modify',
        currentTargetId: targetId,
        userOwnedTargets: perms.userOwnedTargets,
      });
      if (!canPlacements) {
        return res.status(403).json({
          error: { code: 'forbidden', message: `Role '${perms.highestRole}' is not allowed to modify placements` },
        });
      }
    }

    const result = await store.saveDraft(
      req.params.id,
      { id: session.account_id, name: perms.displayName, role: perms.highestRole },
      parsed.data
    );
    return res.json(result);
  }));

  // --- POST /api/editor/drafts/:id/heartbeat ---
  router.post('/drafts/:id/heartbeat', route(async (req: Request, res: Response) => {
    const session = await options.requireSession(req);
    const perms = await store.getPermissions(session.account_id);
    const result = await store.sendDraftHeartbeat(
      req.params.id,
      { id: session.account_id, name: perms.displayName, role: perms.highestRole }
    );
    return res.json(result);
  }));

  // --- GET /api/editor/drafts/:id/collaborators ---
  router.get('/drafts/:id/collaborators', route(async (req: Request, res: Response) => {
    await options.requireSession(req);
    const result = await store.getDraftCollaborators(req.params.id);
    return res.json(result);
  }));

  // --- GET /api/editor/drafts/:id/audit-log ---
  router.get('/drafts/:id/audit-log', route(async (req: Request, res: Response) => {
    await options.requireSession(req);
    const result = await store.getDraftAuditLog(req.params.id);
    return res.json(result);
  }));

  // --- DELETE /api/editor/drafts/:id/lease ---
  router.delete('/drafts/:id/lease', route(async (req: Request, res: Response) => {
    const session = await options.requireSession(req);
    await store.releaseDraftLease(req.params.id, session.account_id);
    return res.json({ success: true });
  }));

  // --- POST /api/editor/drafts/:id/branch ---
  router.post('/drafts/:id/branch', route(async (req: Request, res: Response) => {
    const session = await options.requireSession(req);
    const parsed = branchDraftRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: { code: 'bad_request', message: 'Invalid branch payload', details: parsed.error.issues },
      });
    }

    if (res.locals.sceneAccess) {
      const { displayName, role } = res.locals.sceneAccess;
      return res.json(await store.branchDraft(req.params.id, { id: session.account_id, name: displayName, role }, parsed.data));
    }
    const perms = await store.getPermissions(session.account_id);
    let targetId = 'valentine:hotel:upper';
    try {
      const existing = await store.getDraft(req.params.id);
      targetId = existing.draft.targetId;
    } catch {
      // Fallback
    }

    const canEdit = evaluateEditorPermission({
      role: perms.highestRole,
      action: 'draft:edit',
      currentTargetId: targetId,
      userOwnedTargets: perms.userOwnedTargets,
    });
    if (!canEdit) {
      return res.status(403).json({
        error: { code: 'forbidden', message: `Role '${perms.highestRole}' is not allowed to branch draft for '${targetId}'` },
      });
    }

    const result = await store.branchDraft(
      req.params.id,
      { id: session.account_id, name: perms.displayName, role: perms.highestRole },
      parsed.data
    );
    return res.json(result);
  }));

  // --- 5. POST /api/editor/drafts/:id/validate ---
  router.post('/drafts/:id/validate', route(async (req: Request, res: Response) => {
    await options.requireSession(req);
    const parsed = validateDraftRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: { code: 'bad_request', message: 'Invalid validation request', details: parsed.error.issues },
      });
    }
    const result = await store.validateDraft(req.params.id, parsed.data);
    return res.json(result);
  }));

  // --- 6. POST /api/editor/drafts/:id/submit ---
  router.post('/drafts/:id/submit', route(async (req: Request, res: Response) => {
    const session = await options.requireSession(req);
    const parsed = submitDraftRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: { code: 'bad_request', message: 'Invalid submit payload', details: parsed.error.issues },
      });
    }

    if (res.locals.sceneAccess) {
      return res.json(await store.submitDraft(req.params.id, session.account_id, parsed.data.comment, req.get('x-rdo-revision')));
    }
    const draft = await store.getDraft(req.params.id);
    const perms = await store.getPermissions(session.account_id);
    const canSubmit = evaluateEditorPermission({
      role: perms.highestRole,
      action: 'submit',
      currentTargetId: draft.draft.targetId,
      userOwnedTargets: perms.userOwnedTargets,
    });
    if (!canSubmit) {
      return res.status(403).json({
        error: { code: 'forbidden', message: `Role '${perms.highestRole}' is not allowed to submit drafts` },
      });
    }

    const result = await store.submitDraft(req.params.id, session.account_id, parsed.data.comment);
    return res.json(result);
  }));

  // --- 7. POST /api/editor/drafts/:id/approve ---
  router.post('/drafts/:id/approve', route(async (req: Request, res: Response) => {
    const session = await options.requireSession(req);
    const parsed = approveDraftRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: { code: 'bad_request', message: 'Invalid approve payload', details: parsed.error.issues },
      });
    }

    if (res.locals.sceneAccess) {
      return res.json(await store.approveDraft(req.params.id, session.account_id, parsed.data.comment, req.get('x-rdo-revision')));
    }
    const draft = await store.getDraft(req.params.id);
    const perms = await store.getPermissions(session.account_id);
    const canApprove = evaluateEditorPermission({
      role: perms.highestRole,
      action: 'approve',
      currentTargetId: draft.draft.targetId,
      userOwnedTargets: perms.userOwnedTargets,
    });
    if (!canApprove) {
      return res.status(403).json({
        error: { code: 'forbidden', message: `Role '${perms.highestRole}' is not allowed to approve drafts for '${draft.draft.targetId}'` },
      });
    }

    const result = await store.approveDraft(req.params.id, session.account_id, parsed.data.comment);
    return res.json(result);
  }));

  // --- 8. POST /api/editor/drafts/:id/publish ---
  router.post('/drafts/:id/publish', route(async (req: Request, res: Response) => {
    const session = await options.requireSession(req);
    const parsed = publishDraftRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: { code: 'bad_request', message: 'Invalid publish payload', details: parsed.error.issues },
      });
    }

    if (res.locals.sceneAccess) {
      return res.json(await store.publishDraft(req.params.id, session.account_id, parsed.data, req.get('x-rdo-revision')));
    }
    const draft = await store.getDraft(req.params.id);
    const perms = await store.getPermissions(session.account_id);
    const canPublish = evaluateEditorPermission({
      role: perms.highestRole,
      action: 'publish',
      currentTargetId: draft.draft.targetId,
      userOwnedTargets: perms.userOwnedTargets,
    });
    if (!canPublish) {
      return res.status(403).json({
        error: { code: 'forbidden', message: `Role '${perms.highestRole}' is not allowed to publish drafts for '${draft.draft.targetId}'` },
      });
    }

    const result = await store.publishDraft(req.params.id, session.account_id, parsed.data);
    return res.json(result);
  }));

  // --- 9. POST /api/editor/drafts/:id/revert ---
  router.post('/drafts/:id/revert', route(async (req: Request, res: Response) => {
    const session = await options.requireSession(req);
    const parsed = revertDraftRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: { code: 'bad_request', message: 'Invalid revert payload', details: parsed.error.issues },
      });
    }

    if (res.locals.sceneAccess) {
      return res.json(await store.revertDraft(req.params.id, session.account_id, parsed.data, req.get('x-rdo-revision')));
    }
    const draft = await store.getDraft(req.params.id);
    const perms = await store.getPermissions(session.account_id);
    const canRevert = evaluateEditorPermission({
      role: perms.highestRole,
      action: 'revert',
      currentTargetId: draft.draft.targetId,
      userOwnedTargets: perms.userOwnedTargets,
    });
    if (!canRevert) {
      return res.status(403).json({
        error: { code: 'forbidden', message: `Role '${perms.highestRole}' is not allowed to revert drafts for '${draft.draft.targetId}'` },
      });
    }

    const result = await store.revertDraft(req.params.id, session.account_id, parsed.data);
    return res.json(result);
  }));

  // --- 10. GET /api/editor/applications ---
  router.get('/applications', route(async (req: Request, res: Response) => {
    const session = await options.requireSession(req);
    const perms = await store.getPermissions(session.account_id);
    const canManage = evaluateEditorPermission({
      role: perms.highestRole,
      action: 'applications:manage',
    });
    if (!canManage) {
      return res.status(403).json({
        error: { code: 'forbidden', message: `Role '${perms.highestRole}' is not allowed to manage applications` },
      });
    }

    const parsed = getApplicationsQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        error: { code: 'bad_request', message: 'Invalid query parameters', details: parsed.error.issues },
      });
    }

    const result = await store.getApplications(parsed.data);
    return res.json(result);
  }));

  // --- 11. POST /api/editor/applications ---
  router.post('/applications', route(async (req: Request, res: Response) => {
    const session = await options.requireSession(req);
    const parsed = createApplicationRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: { code: 'bad_request', message: 'Invalid application payload', details: parsed.error.issues },
      });
    }

    const perms = await store.getPermissions(session.account_id);
    const result = await store.createApplication(session.account_id, perms.displayName, parsed.data);
    return res.json(result);
  }));

  // --- 12. POST /api/editor/applications/:id/decision ---
  router.post('/applications/:id/decision', route(async (req: Request, res: Response) => {
    const session = await options.requireSession(req);
    const perms = await store.getPermissions(session.account_id);
    const canManage = evaluateEditorPermission({
      role: perms.highestRole,
      action: 'applications:manage',
    });
    if (!canManage) {
      return res.status(403).json({
        error: { code: 'forbidden', message: `Role '${perms.highestRole}' is not allowed to decide applications` },
      });
    }

    const parsed = applicationDecisionRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: { code: 'bad_request', message: 'Invalid decision payload', details: parsed.error.issues },
      });
    }

    const result = await store.decideApplication(req.params.id, session.account_id, parsed.data);
    return res.json(result);
  }));

  // --- Error Handling ---
  router.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AccountError) {
      return res.status(err.status).json({
        error: {
          code: err.code === 'sign_in_required' ? 'unauthorized' : err.code,
          message: err.message,
        },
      });
    }
    if (err instanceof EditorStoreError) {
      return res.status(err.status).json({
        error: {
          code: err.code,
          message: err.message,
          details: err.details,
        },
      });
    }
    const message = err instanceof Error ? err.message : 'Internal Server Error';
    return res.status(500).json({
      error: {
        code: 'internal_error',
        message,
      },
    });
  });

  return router;
}
