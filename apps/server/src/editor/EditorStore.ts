import { randomUUID } from 'node:crypto';
import type { Database, Db } from '../accounts/AccountStore.js';
import { validateTownSceneAssets } from './SceneAssetValidation.js';
import {
  type EditorRole,
  type EditorAction,
  type EditorPermissionsResponse,
  type EditorTargetAssignment,
  type WorldTargetSummary,
  type WorldTarget,
  type GetTargetsQuery,
  type GetTargetsResponse,
  type GetDraftResponse,
  type UpdateDraftRequest,
  type UpdateDraftResponse,
  type ValidateDraftRequest,
  type ValidateDraftResponse,
  type SubmitDraftResponse,
  type ApproveDraftResponse,
  type PublishDraftRequest,
  type PublishDraftResponse,
  type RevertDraftRequest,
  type RevertDraftResponse,
  type GetApplicationsQuery,
  type GetApplicationsResponse,
  type CreateApplicationRequest,
  type CreateApplicationResponse,
  type ApplicationDecisionRequest,
  type ApplicationDecisionResponse,
  type EditorApplication,
  type DraftRevision,
  type ValidationDiagnostic,
  type EditorCollaborator,
  type DraftHeartbeatResponse,
  type GetDraftCollaboratorsResponse,
  type BranchDraftRequest,
  type BranchDraftResponse,
  type GetTargetPublishedResponse,
  type GetDraftAuditLogResponse,
  type EditorAuditLogEntry,
  type EditorAuditEvent,
  editorActionSchema,
  evaluateEditorPermission,
  draftRevisionSchema,
  VALENTINE_TARGETS,
  VALENTINE_SCENE_DRAFT,
  VALENTINE_SCENE_TARGET,
  VALENTINE_BOUNDARY,
} from '@rdo-rpg/world-contracts';

export class EditorStoreError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = 'EditorStoreError';
  }
}

export { VALENTINE_TARGETS };

const ROLE_RANK: Record<EditorRole, number> = {
  server_admin: 60,
  owner: 50,
  modeler: 40,
  decorator: 30,
  application_admin: 20,
  guest: 10,
};

export function isValentineSceneDraft(draftId: string): boolean {
  return draftId === VALENTINE_SCENE_DRAFT || draftId.startsWith(`${VALENTINE_SCENE_DRAFT}:`);
}

interface SceneAccess {
  canRead: boolean;
  canEdit: boolean;
  canRelease: boolean;
  displayName: string;
  role: string;
}

const sceneFrame = (() => {
  const xs = VALENTINE_BOUNDARY.polygon.map(([x]) => x);
  const zs = VALENTINE_BOUNDARY.polygon.map(([, z]) => z);
  return {
    origin: { x: 0, y: 0, z: 0 },
    yaw: 0,
    bounds: {
      min: { x: Math.min(...xs), y: 0, z: Math.min(...zs) },
      max: { x: Math.max(...xs), y: 0, z: Math.max(...zs) },
    },
  };
})();

interface DraftAuthor {
  id: string;
  name: string;
  role: string;
}

export class EditorStore {
  constructor(private readonly database: Database, public readonly db: Db = database) {}

  public async getSceneAccess(accountId: string): Promise<SceneAccess> {
    const result = await this.db.query(
      `SELECT display_name, role, is_owner, is_banned, EXISTS (
        SELECT 1 FROM public.editor_assignments
        WHERE account_id = $1 AND target_id = $2 AND role IN ('modeler', 'decorator')
      ) AS is_assigned FROM public.player_profiles WHERE account_id = $1`,
      [accountId, VALENTINE_SCENE_TARGET]
    );
    const profile = result.rows[0];
    const canRelease = Boolean(profile?.is_owner && !profile.is_banned);
    const canEdit = canRelease || Boolean(profile?.is_assigned && !profile.is_banned &&
      (profile.role === 'admin' || profile.role === 'gamemaster'));
    return {
      canRead: canEdit,
      canEdit,
      canRelease,
      displayName: profile?.display_name ?? 'Outlaw',
      role: canRelease ? 'owner' : profile?.role ?? 'user',
    };
  }

  private inTransaction<T>(run: (store: EditorStore) => Promise<T>): Promise<T> {
    return this.database.transaction(db => run(new EditorStore(this.database, db)));
  }

  private async requireSceneAccess(accountId: string, release = false): Promise<SceneAccess> {
    const access = await this.getSceneAccess(accountId);
    if (release ? !access.canRelease : !access.canEdit) {
      throw new EditorStoreError('forbidden', 403, 'Für diese Aktion fehlt die Szenenberechtigung.');
    }
    return access;
  }

  private async lockDraft(draftId: string): Promise<void> {
    await this.db.query('SELECT id FROM public.editor_drafts WHERE id = $1 FOR UPDATE', [draftId]);
  }

  private async lockPublication(targetId: string): Promise<{ active_revision_id: string | null; previous_revision_id: string | null }> {
    await this.db.query(
      'INSERT INTO public.editor_target_publications (target_id) VALUES ($1) ON CONFLICT (target_id) DO NOTHING',
      [targetId]
    );
    const result = await this.db.query(
      'SELECT active_revision_id, previous_revision_id FROM public.editor_target_publications WHERE target_id = $1 FOR UPDATE',
      [targetId]
    );
    return result.rows[0];
  }

  public async getPermissions(accountId: string): Promise<EditorPermissionsResponse> {
    const profileRes = await this.db.query(
      'SELECT display_name FROM public.player_profiles WHERE account_id = $1',
      [accountId]
    );
    const displayName = profileRes.rows[0]?.display_name ?? 'Outlaw';

    const assignmentsRes = await this.db.query(
      `select a.role, a.target_id from public.editor_assignments a
       join public.player_profiles p using (account_id)
       where a.account_id = $1 and not p.is_banned
         and (a.role <> 'server_admin' or p.role = 'admin' or p.is_owner)
         and (a.role <> 'owner' or a.target_id is not null or p.is_owner)`,
      [accountId]
    );

    const assignments: EditorTargetAssignment[] = assignmentsRes.rows.map((r: any) => ({
      role: r.role as EditorRole,
      targetId: r.target_id ?? null,
    }));

    const roles: EditorRole[] = Array.from(new Set(assignments.map(a => a.role)));
    if (roles.length === 0) {
      roles.push('guest');
    }

    let highestRole: EditorRole = 'guest';
    let highestRank = -1;
    for (const r of roles) {
      const rank = ROLE_RANK[r] ?? 0;
      if (rank > highestRank) {
        highestRank = rank;
        highestRole = r;
      }
    }

    const userOwnedTargets = Array.from(
      new Set(
        assignments
          .map(a => a.targetId)
          .filter((t): t is string => Boolean(t))
      )
    );

    const canAccessEditor = highestRole !== 'guest';

    const allowedActions: EditorAction[] = (editorActionSchema.options as EditorAction[]).filter(action =>
      evaluateEditorPermission({
        role: highestRole,
        action,
        userOwnedTargets,
      })
    );

    return {
      accountId,
      displayName,
      roles,
      highestRole,
      assignments,
      userOwnedTargets,
      canAccessEditor,
      allowedActions,
    };
  }

  public async getTargets(query: GetTargetsQuery): Promise<GetTargetsResponse> {
    let targets = VALENTINE_TARGETS;
    if (query.buildingId) {
      targets = targets.filter(t => t.buildingId === query.buildingId);
    }
    if (query.floorId) {
      targets = targets.filter(t => t.floorId === query.floorId);
    }
    if (query.scopeType) {
      targets = targets.filter(t => t.scope.type === query.scopeType);
    }
    return { targets };
  }

  public async getDraft(draftId: string): Promise<GetDraftResponse> {
    const draftRes = await this.db.query(
      'SELECT * FROM public.editor_drafts WHERE id = $1',
      [draftId]
    );

    if (draftRes.rows.length === 0) {
      throw new EditorStoreError('not_found', 404, `Draft '${draftId}' not found`);
    }

    const revsRes = await this.db.query(
      'SELECT * FROM public.editor_draft_revisions WHERE draft_id = $1 ORDER BY revision_number DESC',
      [draftId]
    );

    if (revsRes.rows.length === 0) {
      throw new EditorStoreError('not_found', 404, `No revisions found for draft '${draftId}'`);
    }

    const history = revsRes.rows.map((row: any) => this.mapRevisionSummary(row));
    const draft = this.mapRevision(revsRes.rows[0]);

    return {
      draft,
      history,
    };
  }

  public async saveDraft(draftId: string, author: DraftAuthor, req: UpdateDraftRequest): Promise<UpdateDraftResponse> {
    return this.inTransaction(store => store.saveDraftRevision(draftId, author, req));
  }

  private async saveDraftRevision(
    draftId: string,
    author: DraftAuthor,
    req: UpdateDraftRequest
  ): Promise<UpdateDraftResponse> {
    const scene = isValentineSceneDraft(draftId);
    if (req.changes.scene && !scene) {
      throw new EditorStoreError('invalid_scope', 400, 'Szenenänderungen gehören zum Valentine-Szenenziel.');
    }
    if (scene) {
      const access = await this.requireSceneAccess(author.id);
      author = { id: author.id, name: access.displayName, role: access.role };
      await this.db.query(
        `INSERT INTO public.editor_drafts (id, target_id, status, created_by)
         VALUES ($1, $2, 'draft', $3) ON CONFLICT (id) DO NOTHING`,
        [draftId, VALENTINE_SCENE_TARGET, author.id]
      );
    }
    const existingDraft = await this.db.query(
      'SELECT * FROM public.editor_drafts WHERE id = $1 FOR UPDATE',
      [draftId]
    );

    let targetId = 'valentine:hotel:upper';
    if (existingDraft.rows.length > 0) {
      targetId = existingDraft.rows[0].target_id;
      const currentRevisionId = existingDraft.rows[0].current_revision_id;
      if (scene && targetId !== VALENTINE_SCENE_TARGET) {
        throw new EditorStoreError('invalid_scope', 409, 'Die Entwurfs-ID ist bereits einem anderen Ziel zugeordnet.');
      }
      if (scene && !currentRevisionId) {
        const publication = await this.lockPublication(targetId);
        const expected = publication.active_revision_id ?? 'initial';
        if (req.baseRevision !== expected) {
          throw new EditorStoreError('revision_conflict', 409, 'Der Szenenstand wurde zwischenzeitlich veröffentlicht.',
            {
              currentRevisionId: expected, clientBaseRevision: req.baseRevision,
              serverRevision: await this.sceneRevision(publication.active_revision_id),
            });
        }
      }

      // OCC Guard: Strikte Verhinderung stiller Überschreibungen!
      if (currentRevisionId && req.baseRevision !== currentRevisionId) {
        const serverDraft = await this.getDraft(draftId);
        throw new EditorStoreError(
          'revision_conflict',
          409,
          `Revisionskonflikt: Der Entwurf wurde zwischenzeitlich auf Revision '${currentRevisionId}' aktualisiert. Deine Basis ist '${req.baseRevision}'.`,
          {
            currentRevisionId,
            clientBaseRevision: req.baseRevision,
            serverRevision: serverDraft.draft,
          }
        );
      }
    } else {
      if (draftId.includes('veranda')) targetId = 'valentine:hotel:veranda';
      else if (draftId.includes('hotel')) targetId = 'valentine:hotel:upper';
      else if (draftId.includes('saloon')) targetId = 'valentine:saloon:ground';
      else if (draftId.includes('bank')) targetId = 'valentine:bank:ground';

      await this.db.query(
        `INSERT INTO public.editor_drafts (id, target_id, status, created_by)
         VALUES ($1, $2, 'draft', $3)`,
        [draftId, targetId, author.id]
      );
    }

    const countRes = await this.db.query(
      'SELECT count(*) as count FROM public.editor_draft_revisions WHERE draft_id = $1',
      [draftId]
    );
    const revisionNumber = parseInt(countRes.rows[0]?.count ?? '0', 10) + 1;
    const revisionId = randomUUID();
    const nowIso = new Date().toISOString();

    const validationResult = scene
      ? await this.validateSceneRevision(req.changes, nowIso)
      : { valid: true, errors: [], warnings: [], checkedAt: nowIso };

    await this.db.query(
      `INSERT INTO public.editor_draft_revisions (
         id, draft_id, target_id, revision_number, base_revision,
         author_id, author_name, author_role, status, changes, validation_result, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'draft', $9, $10, now())`,
      [
        revisionId,
        draftId,
        targetId,
        revisionNumber,
        req.baseRevision,
        author.id,
        author.name,
        author.role,
        JSON.stringify(req.changes),
        JSON.stringify(validationResult),
      ]
    );

    await this.db.query(
      `UPDATE public.editor_drafts
       SET current_revision_id = $1, status = 'draft', updated_at = now()
       WHERE id = $2`,
      [revisionId, draftId]
    );

    const revision: DraftRevision = {
      id: revisionId,
      draftId,
      targetId,
      revisionNumber,
      baseRevision: req.baseRevision,
      author: {
        userId: author.id,
        displayName: author.name,
        role: author.role,
      },
      createdAt: nowIso,
      status: 'draft',
      changes: req.changes,
      validationResult,
    };

    return {
      success: true,
      draft: revision,
    };
  }

  public async validateDraft(draftId: string, req: ValidateDraftRequest): Promise<ValidateDraftResponse> {
    const draftRes = req.draftOverride?.changes ? undefined : await this.getDraft(draftId).catch(error => {
      if (error instanceof EditorStoreError && error.status === 404) return undefined;
      throw error;
    });
    const changes = req.draftOverride?.changes ?? draftRes?.draft.changes ?? { placements: { added: [], updated: [], removed: [] } };
    if (isValentineSceneDraft(draftId)) {
      const { valid, errors, warnings } = await this.validateSceneRevision(changes);
      return { valid, errors, warnings };
    }

    const errors: ValidationDiagnostic[] = [];
    const warnings: ValidationDiagnostic[] = [];

    const placements = [
      ...(changes.placements?.added ?? []),
      ...(changes.placements?.updated ?? []),
    ];

    const uniqueModels = new Set(placements.map(placement => placement.catalogId)).size;
    const wallSegmentsCount = changes.geometry?.walls?.length ?? 0;
    const interactionCount = changes.interactions?.added?.length ?? 0;

    for (const p of placements) {
      if (!p.id) {
        errors.push({ code: 'missing_id', severity: 'error', message: 'Placement object missing ID' });
      }
      if (p.position && (isNaN(p.position.x) || isNaN(p.position.y) || isNaN(p.position.z))) {
        errors.push({ code: 'invalid_coordinates', severity: 'error', objectId: p.id, message: 'Position contains NaN' });
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      metrics: {
        objectCount: placements.length,
        uniqueModels,
        wallSegmentsCount,
        interactionCount,
      },
    };
  }

  public async submitDraft(draftId: string, authorId: string, comment?: string, expectedRevisionId?: string): Promise<SubmitDraftResponse> {
    return this.inTransaction(store => store.submitDraftLocked(draftId, authorId, comment, expectedRevisionId));
  }

  private async submitDraftLocked(draftId: string, authorId: string, comment?: string, expectedRevisionId?: string): Promise<SubmitDraftResponse> {
    await this.lockDraft(draftId);
    const draftRes = await this.getDraft(draftId);
    const revisionId = draftRes.draft.id;
    const targetId = draftRes.draft.targetId;
    const nowIso = new Date().toISOString();
    let validationResult = draftRes.draft.validationResult;
    if (targetId === VALENTINE_SCENE_TARGET) {
      await this.requireSceneAccess(authorId);
      this.checkSceneRevision(draftRes.draft, expectedRevisionId);
      if (draftRes.draft.status !== 'draft') {
        throw new EditorStoreError('invalid_status', 409, 'Nur ein offener Entwurf kann eingereicht werden.');
      }
      validationResult = await this.requireValidScene(draftRes.draft);
    }

    await this.db.query(
      `UPDATE public.editor_draft_revisions
       SET status = 'submitted', submitted_at = now(), validation_result = $2
       WHERE id = $1`,
      [revisionId, JSON.stringify(validationResult)]
    );

    await this.db.query(
      `UPDATE public.editor_drafts
       SET status = 'submitted', updated_at = now()
       WHERE id = $1`,
      [draftId]
    );

    const role = await this.getAuditRole(targetId, authorId);
    await this.db.query(
      `INSERT INTO public.editor_draft_audit_log (
         draft_id, revision_id, target_id, event, user_id, user_role, comment, created_at
       ) VALUES ($1, $2, $3, 'submitted', $4, $5, $6, now())`,
      [draftId, revisionId, targetId, authorId, role, comment ?? null]
    );

    const updated: DraftRevision = {
      ...draftRes.draft,
      status: 'submitted',
      validationResult,
      submittedAt: nowIso,
    };

    return {
      success: true,
      draft: updated,
      status: 'submitted',
    };
  }

  public async approveDraft(draftId: string, approverId: string, comment?: string, expectedRevisionId?: string): Promise<ApproveDraftResponse> {
    return this.inTransaction(store => store.approveDraftLocked(draftId, approverId, comment, expectedRevisionId));
  }

  private async approveDraftLocked(draftId: string, approverId: string, comment?: string, expectedRevisionId?: string): Promise<ApproveDraftResponse> {
    await this.lockDraft(draftId);
    if (isValentineSceneDraft(draftId)) {
      await this.requireSceneAccess(approverId, true);
      const { draft } = await this.getDraft(draftId);
      this.checkSceneRevision(draft, expectedRevisionId);
      await this.requireValidScene(draft);
    }
    const updateRes = await this.db.query(
      `UPDATE public.editor_drafts
       SET status = 'approved', updated_at = now()
       WHERE id = $1 AND status = 'submitted'
       RETURNING current_revision_id`,
      [draftId]
    );

    if (updateRes.rows.length === 0) {
      const checkRes = await this.db.query('SELECT status FROM public.editor_drafts WHERE id = $1', [draftId]);
      if (checkRes.rows.length === 0) {
        throw new EditorStoreError('not_found', 404, `Entwurf '${draftId}' existiert nicht.`);
      }
      const current = checkRes.rows[0];
      throw new EditorStoreError(
        'already_decided',
        409,
        `Der Entwurf befindet sich nicht im Status 'submitted' (Aktueller Status: ${current.status}).`,
        { currentStatus: current.status }
      );
    }

    const revisionId = updateRes.rows[0].current_revision_id;
    await this.db.query(
      `UPDATE public.editor_draft_revisions
       SET status = 'approved', approved_at = now(), approved_by = $2
       WHERE id = $1`,
      [revisionId, approverId]
    );

    const draftRes = await this.getDraft(draftId);
    const targetId = draftRes.draft.targetId;
    const role = await this.getAuditRole(targetId, approverId);

    await this.db.query(
      `INSERT INTO public.editor_draft_audit_log (
         draft_id, revision_id, target_id, event, user_id, user_role, comment, created_at
       ) VALUES ($1, $2, $3, 'approved', $4, $5, $6, now())`,
      [draftId, revisionId, targetId, approverId, role, comment ?? null]
    );

    return {
      success: true,
      draft: draftRes.draft,
      status: 'approved',
    };
  }

  public async publishDraft(
    draftId: string,
    publisherId: string,
    req: PublishDraftRequest,
    expectedRevisionId?: string
  ): Promise<PublishDraftResponse> {
    return this.inTransaction(store => store.publishDraftLocked(draftId, publisherId, req, expectedRevisionId));
  }

  private async publishDraftLocked(
    draftId: string,
    publisherId: string,
    req: PublishDraftRequest,
    expectedRevisionId?: string
  ): Promise<PublishDraftResponse> {
    await this.lockDraft(draftId);
    const draftRes = await this.getDraft(draftId);
    const targetId = draftRes.draft.targetId;
    const scene = targetId === VALENTINE_SCENE_TARGET;
    if (scene) {
      await this.requireSceneAccess(publisherId, true);
      this.checkSceneRevision(draftRes.draft, expectedRevisionId);
    }

    if (draftRes.draft.status !== 'approved' && (scene || !req.force)) {
      throw new EditorStoreError(
        'invalid_status',
        409,
        `Nur genehmigte Entwürfe dürfen veröffentlicht werden (Aktueller Status: '${draftRes.draft.status}').`,
        { currentStatus: draftRes.draft.status }
      );
    }

    const revisionId = draftRes.draft.id;
    const role = await this.getAuditRole(targetId, publisherId);
    if (scene) {
      if (!req.comment?.trim()) throw new EditorStoreError('missing_reason', 400, 'Veröffentlichungsgrund fehlt.');
      await this.requireValidScene(draftRes.draft);
      const publication = await this.lockPublication(targetId);
      await this.requireCurrentSceneBasis(draftRes.draft, publication.active_revision_id);
    }

    await this.db.query(
      `UPDATE public.editor_draft_revisions
       SET status = 'published', published_at = now(), published_by = $2
       WHERE id = $1`,
      [revisionId, publisherId]
    );

    await this.db.query(
      `UPDATE public.editor_drafts
       SET status = 'published', updated_at = now()
       WHERE id = $1`,
      [draftId]
    );

    // Upsert into editor_target_publications
    await this.db.query(
      `INSERT INTO public.editor_target_publications (
         target_id, active_revision_id, previous_revision_id, published_at, published_by, updated_at
       ) VALUES ($1, $2, null, now(), $3, now())
       ON CONFLICT (target_id) DO UPDATE SET
         previous_revision_id = editor_target_publications.active_revision_id,
         active_revision_id = EXCLUDED.active_revision_id,
         published_at = EXCLUDED.published_at,
         published_by = EXCLUDED.published_by,
         updated_at = now()`,
      [targetId, revisionId, publisherId]
    );

    // Insert into editor_draft_audit_log
    await this.db.query(
      `INSERT INTO public.editor_draft_audit_log (
         draft_id, revision_id, target_id, event, user_id, user_role, comment, created_at
       ) VALUES ($1, $2, $3, 'published', $4, $5, $6, now())`,
      [draftId, revisionId, targetId, publisherId, role, req.comment ?? null]
    );

    const summary = VALENTINE_TARGETS.find(t => t.id === targetId) ?? VALENTINE_TARGETS[0];
    const target: WorldTarget = {
      id: summary.id,
      buildingId: summary.buildingId,
      floorId: summary.floorId,
      scope: summary.scope,
      coordinateFrame: scene ? sceneFrame : {
        origin: { x: 0, y: 0, z: 0 },
        yaw: 0,
        bounds: {
          min: { x: -50, y: -10, z: -50 },
          max: { x: 50, y: 50, z: 50 },
        },
      },
      activeRevision: revisionId,
      editableAreas: [],
      metadata: summary.metadata,
    };

    return {
      success: true,
      publishedRevision: revisionId,
      target,
      status: 'published',
    };
  }

  public async revertDraft(
    draftId: string,
    reverterId: string,
    req: RevertDraftRequest,
    expectedRevisionId?: string
  ): Promise<RevertDraftResponse> {
    return this.inTransaction(store => store.revertDraftLocked(draftId, reverterId, req, expectedRevisionId));
  }

  private async revertDraftLocked(draftId: string, reverterId: string, req: RevertDraftRequest, expectedRevisionId?: string): Promise<RevertDraftResponse> {
    await this.lockDraft(draftId);
    const { draft } = await this.getDraft(draftId);
    const targetId = draft.targetId;
    const scene = targetId === VALENTINE_SCENE_TARGET;
    let revision = draft;
    let rollbackTo: string | null;
    if (scene) {
      await this.requireSceneAccess(reverterId, true);
      if (!req.reason.trim()) throw new EditorStoreError('missing_reason', 400, 'Grund für Rücknahme fehlt.');
      const pubRow = await this.lockPublication(targetId);
      const active = await this.sceneRevision(pubRow.active_revision_id);
      if (!active || active.draftId !== draftId) {
        throw new EditorStoreError('invalid_status', 409, 'Dieser Entwurf enthält keine aktive Veröffentlichung.');
      }
      this.checkSceneRevision(active, expectedRevisionId);
      revision = active;
      rollbackTo = req.rollbackToRevision ?? pubRow.previous_revision_id;
      if (rollbackTo) {
        const previous = await this.sceneRevision(rollbackTo);
        if (!previous || previous.status !== 'published' || previous.id === active.id) {
          throw new EditorStoreError('invalid_rollback_revision', 409, 'Die Revision ist kein gültiges veröffentlichtes Szenenziel.');
        }
        await this.requireValidScene(previous);
      }
    } else {
      const pubRes = await this.db.query(
        'SELECT active_revision_id, previous_revision_id FROM public.editor_target_publications WHERE target_id = $1',
        [targetId]
      );
      rollbackTo = req.rollbackToRevision ?? pubRes.rows[0]?.previous_revision_id ?? null;
    }
    const revisionId = revision.id;
    const nowIso = new Date().toISOString();
    const role = await this.getAuditRole(targetId, reverterId);

    await this.db.query(
      `UPDATE public.editor_draft_revisions
       SET status = 'reverted', reverted_at = now(), reverted_by = $2, revert_reason = $3
       WHERE id = $1`,
      [revisionId, reverterId, req.reason]
    );

    await this.db.query(
      `UPDATE public.editor_drafts
       SET status = 'reverted', updated_at = now()
       WHERE id = $1 AND current_revision_id = $2`,
      [draftId, revisionId]
    );

    await this.db.query(
      `UPDATE public.editor_target_publications
       SET active_revision_id = $1, previous_revision_id = null,
           published_at = CASE WHEN $1::text IS NULL THEN null ELSE now() END,
           published_by = CASE WHEN $1::text IS NULL THEN null ELSE $3::uuid END,
           updated_at = now()
       WHERE target_id = $2`,
      [rollbackTo, targetId, reverterId]
    );

    // Insert into editor_draft_audit_log
    await this.db.query(
      `INSERT INTO public.editor_draft_audit_log (
         draft_id, revision_id, target_id, event, user_id, user_role, comment, created_at
       ) VALUES ($1, $2, $3, 'reverted', $4, $5, $6, now())`,
      [draftId, revisionId, targetId, reverterId, role, req.reason]
    );

    const updated: DraftRevision = {
      ...revision,
      status: 'reverted',
      revertedAt: nowIso,
      revertedBy: reverterId,
      revertReason: req.reason,
    };

    return {
      success: true,
      draft: updated,
      status: 'reverted',
    };
  }

  public async getTargetPublished(targetId: string): Promise<GetTargetPublishedResponse> {
    const result = await this.db.query(
      `SELECT revision.*, publication.published_at AS activated_at, publication.published_by AS activated_by
       FROM public.editor_target_publications AS publication
       JOIN public.editor_draft_revisions AS revision
         ON revision.id = publication.active_revision_id AND revision.target_id = publication.target_id
       WHERE publication.target_id = $1 AND revision.status = 'published'`,
      [targetId]
    );
    const row = result.rows[0];
    if (!row) {
      return {
        targetId,
        published: false,
        activeRevisionId: null,
        publishedAt: null,
        publishedBy: null,
        revision: null,
      };
    }

    const revision = this.mapRevision(row);
    return {
      targetId,
      published: true,
      activeRevisionId: revision.id,
      publishedAt: row.activated_at ? new Date(row.activated_at).toISOString() : null,
      publishedBy: row.activated_by ?? null,
      revision,
    };
  }

  private async getAuditRole(targetId: string, actorId: string): Promise<string> {
    if (targetId === VALENTINE_SCENE_TARGET) return (await this.getSceneAccess(actorId)).role;
    return (await this.getPermissions(actorId)).highestRole;
  }

  private async sceneRevision(id: string | null): Promise<DraftRevision | null> {
    if (!id) return null;
    const result = await this.db.query('SELECT * FROM public.editor_draft_revisions WHERE id = $1 AND target_id = $2',
      [id, VALENTINE_SCENE_TARGET]);
    return result.rows[0] ? this.mapRevision(result.rows[0]) : null;
  }

  private async requireCurrentSceneBasis(revision: DraftRevision, activeRevisionId: string | null): Promise<void> {
    if (!activeRevisionId) return;
    const ancestors = await this.db.query(
      `WITH RECURSIVE basis(id, base_revision) AS (
         SELECT id, base_revision FROM public.editor_draft_revisions WHERE id = $1 AND target_id = $2
         UNION
         SELECT parent.id, parent.base_revision FROM public.editor_draft_revisions AS parent
         JOIN basis ON parent.id = basis.base_revision WHERE parent.target_id = $2
       ) SELECT id FROM basis WHERE id = $3`,
      [revision.id, VALENTINE_SCENE_TARGET, activeRevisionId]
    );
    if (!ancestors.rows.length) {
      throw new EditorStoreError('revision_conflict', 409, 'Veröffentlichung basiert auf einem früheren Szenenstand.', {
        currentRevisionId: activeRevisionId,
        clientBaseRevision: revision.baseRevision,
        serverRevision: await this.sceneRevision(activeRevisionId),
      });
    }
  }

  private async validateSceneRevision(changes: DraftRevision['changes'], checkedAt = new Date().toISOString()): Promise<DraftRevision['validationResult']> {
    const errors: ValidationDiagnostic[] = [];
    const scene = draftRevisionSchema.shape.changes.shape.scene.safeParse(changes.scene);
    if (!scene.success) {
      errors.push(...scene.error.issues.map(issue => ({
        code: 'invalid_scene', severity: 'error' as const, message: issue.message, path: ['scene', ...issue.path].join('.'),
      })));
    } else if (scene.data) {
      errors.push(...await validateTownSceneAssets(scene.data));
    }
    if (changes.geometry || changes.rooms || changes.materialAssignments ||
        [changes.placements, changes.interactions, changes.functions].some(group =>
          Object.values(group ?? {}).some(entries => entries.length > 0))) {
      errors.push({ code: 'invalid_scope', severity: 'error', message: 'Raumänderungen benötigen das jeweilige Editorziel.' });
    }
    return { valid: errors.length === 0, errors, warnings: [], checkedAt };
  }

  private async requireValidScene(draft: DraftRevision): Promise<DraftRevision['validationResult']> {
    const result = await this.validateSceneRevision(draft.changes);
    if (!result.valid) throw new EditorStoreError('invalid_scene', 400, 'Die Szenenreferenzen sind ungültig.', result);
    return result;
  }

  private checkSceneRevision(draft: DraftRevision, expectedRevisionId?: string): void {
    if (expectedRevisionId !== undefined && draft.id !== expectedRevisionId) {
      throw new EditorStoreError('revision_conflict', 409, 'Die Szenenrevision wurde zwischenzeitlich geändert.', {
        currentRevisionId: draft.id, clientBaseRevision: expectedRevisionId, serverRevision: draft,
      });
    }
  }

  public async getDraftAuditLog(draftId: string): Promise<GetDraftAuditLogResponse> {
    const res = await this.db.query(
      `SELECT id, draft_id, revision_id, target_id, event, user_id, user_role, comment, created_at
       FROM public.editor_draft_audit_log
       WHERE draft_id = $1
       ORDER BY created_at DESC`,
      [draftId]
    );

    const entries: EditorAuditLogEntry[] = res.rows.map((r: any) => ({
      id: r.id,
      draftId: r.draft_id,
      revisionId: r.revision_id,
      targetId: r.target_id,
      event: r.event as EditorAuditEvent,
      userId: r.user_id,
      userRole: r.user_role,
      comment: r.comment ?? undefined,
      createdAt: new Date(r.created_at).toISOString(),
    }));

    return {
      draftId,
      entries,
    };
  }

  public async getApplications(query: GetApplicationsQuery): Promise<GetApplicationsResponse> {
    let sql = 'SELECT * FROM public.editor_applications';
    const params: any[] = [];
    if (query.status) {
      sql += ' WHERE status = $1';
      params.push(query.status);
    }
    sql += ' ORDER BY created_at DESC';
    const limitParam = params.length + 1;
    const offsetParam = params.length + 2;
    sql += ` LIMIT $${limitParam} OFFSET $${offsetParam}`;
    params.push(query.limit ?? 20, query.offset ?? 0);

    const rowsRes = await this.db.query(sql, params);
    const countSql = query.status
      ? 'SELECT count(*) as total FROM public.editor_applications WHERE status = $1'
      : 'SELECT count(*) as total FROM public.editor_applications';
    const countParams = query.status ? [query.status] : [];
    const countRes = await this.db.query(countSql, countParams);

    const applications: EditorApplication[] = rowsRes.rows.map((r: any) => ({
      id: r.id,
      userId: r.user_id,
      displayName: r.display_name,
      requestedRole: r.requested_role,
      motivation: r.motivation,
      portfolioUrls: typeof r.portfolio_urls === 'string' ? JSON.parse(r.portfolio_urls) : (r.portfolio_urls ?? []),
      targetId: r.target_id ?? undefined,
      status: r.status,
      createdAt: new Date(r.created_at).toISOString(),
      reviewedAt: r.reviewed_at ? new Date(r.reviewed_at).toISOString() : undefined,
      reviewedBy: r.reviewed_by ?? undefined,
      reviewComment: r.review_comment ?? undefined,
      assignedRole: r.assigned_role ?? undefined,
    }));

    return {
      applications,
      total: parseInt(countRes.rows[0]?.total ?? '0', 10),
    };
  }

  public async createApplication(
    userId: string,
    displayName: string,
    req: CreateApplicationRequest
  ): Promise<CreateApplicationResponse> {
    const res = await this.db.query(
      `INSERT INTO public.editor_applications (
         user_id, display_name, requested_role, motivation, portfolio_urls, target_id, status
       ) VALUES ($1, $2, $3, $4, $5, $6, 'pending')
       RETURNING *`,
      [
        userId,
        displayName,
        req.requestedRole,
        req.motivation,
        JSON.stringify(req.portfolioUrls ?? []),
        req.targetId ?? null,
      ]
    );

    const r = res.rows[0];
    const application: EditorApplication = {
      id: r.id,
      userId: r.user_id,
      displayName: r.display_name,
      requestedRole: r.requested_role,
      motivation: r.motivation,
      portfolioUrls: typeof r.portfolio_urls === 'string' ? JSON.parse(r.portfolio_urls) : (r.portfolio_urls ?? []),
      targetId: r.target_id ?? undefined,
      status: r.status,
      createdAt: new Date(r.created_at).toISOString(),
    };

    return {
      success: true,
      application,
    };
  }

  public async decideApplication(
    appId: string,
    reviewerId: string,
    req: ApplicationDecisionRequest
  ): Promise<ApplicationDecisionResponse> {
    const appRes = await this.db.query(
      'SELECT * FROM public.editor_applications WHERE id = $1',
      [appId]
    );
    if (appRes.rows.length === 0) {
      throw new EditorStoreError('not_found', 404, `Bewerbung '${appId}' existiert nicht.`);
    }

    const app = appRes.rows[0];
    const assignedRole = req.assignedRole ?? (req.decision === 'accepted' ? app.requested_role : undefined);

    const updateRes = await this.db.query(
      `UPDATE public.editor_applications
       SET status = $1, reviewed_at = now(), reviewed_by = $2, review_comment = $3, assigned_role = $4
       WHERE id = $5 AND status = 'pending'
       RETURNING *`,
      [
        req.decision,
        reviewerId,
        req.reviewComment ?? null,
        assignedRole ?? null,
        appId,
      ]
    );

    if (updateRes.rows.length === 0) {
      const checkRes = await this.db.query(
        'SELECT id, status, reviewed_by, reviewed_at FROM public.editor_applications WHERE id = $1',
        [appId]
      );
      const current = checkRes.rows[0];
      throw new EditorStoreError(
        'already_decided',
        409,
        `Diese Bewerbung wurde bereits entschieden (Status: ${current?.status ?? 'unknown'}).`,
        { currentStatus: current?.status, reviewedAt: current?.reviewed_at }
      );
    }

    // If accepted, insert into editor_assignments automatically!
    if (req.decision === 'accepted' && assignedRole) {
      await this.db.query(
        `INSERT INTO public.editor_assignments (account_id, role, target_id)
         VALUES ($1, $2, $3)
         ON CONFLICT (account_id, role, target_id) DO NOTHING`,
        [app.user_id, assignedRole, app.target_id ?? null]
      );
    }

    const r = updateRes.rows[0];
    const application: EditorApplication = {
      id: r.id,
      userId: r.user_id,
      displayName: r.display_name,
      requestedRole: r.requested_role,
      motivation: r.motivation,
      portfolioUrls: typeof r.portfolio_urls === 'string' ? JSON.parse(r.portfolio_urls) : (r.portfolio_urls ?? []),
      targetId: r.target_id ?? undefined,
      status: r.status,
      createdAt: new Date(r.created_at).toISOString(),
      reviewedAt: r.reviewed_at ? new Date(r.reviewed_at).toISOString() : undefined,
      reviewedBy: r.reviewed_by ?? undefined,
      reviewComment: r.review_comment ?? undefined,
      assignedRole: r.assigned_role ?? undefined,
    };

    return {
      success: true,
      application,
      assignedRole,
    };
  }

  public async sendDraftHeartbeat(
    draftId: string,
    user: { id: string; name: string; role: string }
  ): Promise<DraftHeartbeatResponse> {
    const draftCheck = await this.db.query('SELECT id FROM public.editor_drafts WHERE id = $1', [draftId]);
    if (draftCheck.rows.length === 0) {
      let targetId = 'valentine:hotel:upper';
      if (draftId.includes('veranda')) targetId = 'valentine:hotel:veranda';
      else if (draftId.includes('hotel')) targetId = 'valentine:hotel:upper';
      else if (draftId.includes('saloon')) targetId = 'valentine:saloon:ground';
      else if (draftId.includes('bank')) targetId = 'valentine:bank:ground';

      await this.db.query(
        `INSERT INTO public.editor_drafts (id, target_id, status, created_by)
         VALUES ($1, $2, 'draft', $3)
         ON CONFLICT (id) DO NOTHING`,
        [draftId, targetId, user.id]
      );
    }

    await this.db.query(
      `INSERT INTO public.editor_draft_leases (draft_id, account_id, display_name, role, last_heartbeat, expires_at)
       VALUES ($1, $2, $3, $4, now(), now() + interval '30 seconds')
       ON CONFLICT (draft_id, account_id) DO UPDATE
       SET last_heartbeat = now(), expires_at = now() + interval '30 seconds', display_name = $3, role = $4`,
      [draftId, user.id, user.name, user.role]
    );

    const res = await this.db.query(
      `SELECT account_id, display_name, role, last_heartbeat, expires_at
       FROM public.editor_draft_leases
       WHERE draft_id = $1 AND expires_at > now() AND account_id != $2`,
      [draftId, user.id]
    );

    const activeCollaborators: EditorCollaborator[] = res.rows.map((r: any) => ({
      accountId: r.account_id,
      displayName: r.display_name,
      role: r.role,
      lastHeartbeat: new Date(r.last_heartbeat).toISOString(),
      expiresAt: new Date(r.expires_at).toISOString(),
    }));

    return { success: true, activeCollaborators };
  }

  public async getDraftCollaborators(draftId: string): Promise<GetDraftCollaboratorsResponse> {
    const res = await this.db.query(
      `SELECT account_id, display_name, role, last_heartbeat, expires_at
       FROM public.editor_draft_leases
       WHERE draft_id = $1 AND expires_at > now()`,
      [draftId]
    );

    const activeCollaborators: EditorCollaborator[] = res.rows.map((r: any) => ({
      accountId: r.account_id,
      displayName: r.display_name,
      role: r.role,
      lastHeartbeat: new Date(r.last_heartbeat).toISOString(),
      expiresAt: new Date(r.expires_at).toISOString(),
    }));

    return { draftId, activeCollaborators };
  }

  public async releaseDraftLease(draftId: string, accountId: string): Promise<void> {
    await this.db.query(
      'DELETE FROM public.editor_draft_leases WHERE draft_id = $1 AND account_id = $2',
      [draftId, accountId]
    );
  }

  public async branchDraft(originalDraftId: string, user: DraftAuthor, req: BranchDraftRequest): Promise<BranchDraftResponse> {
    return this.inTransaction(store => store.branchDraftLocked(originalDraftId, user, req));
  }

  private async branchDraftLocked(
    originalDraftId: string,
    user: DraftAuthor,
    req: BranchDraftRequest
  ): Promise<BranchDraftResponse> {
    await this.lockDraft(originalDraftId);
    const origRes = await this.db.query('SELECT * FROM public.editor_drafts WHERE id = $1', [originalDraftId]);
    if (origRes.rows.length === 0) {
      throw new EditorStoreError('not_found', 404, `Entwurf '${originalDraftId}' nicht gefunden.`);
    }
    const targetId = origRes.rows[0].target_id;
    const scene = targetId === VALENTINE_SCENE_TARGET;
    if (scene !== isValentineSceneDraft(req.newDraftId) || (!scene && req.changes.scene)) {
      throw new EditorStoreError('invalid_scope', 400, 'Der Entwurfszweig passt nicht zum Ziel.');
    }
    if (scene) {
      const access = await this.requireSceneAccess(user.id);
      user = { id: user.id, name: access.displayName, role: access.role };
      if (!await this.sceneRevision(req.baseRevision)) {
        throw new EditorStoreError('invalid_base_revision', 400, 'Szenenzweig benötigt eine bekannte Szenenrevision.');
      }
    }

    const checkExists = await this.db.query('SELECT id FROM public.editor_drafts WHERE id = $1', [req.newDraftId]);
    if (checkExists.rows.length > 0) {
      throw new EditorStoreError('bad_request', 400, `Ein Entwurf mit der ID '${req.newDraftId}' existiert bereits.`);
    }

    await this.db.query(
      `INSERT INTO public.editor_drafts (id, target_id, status, created_by)
       VALUES ($1, $2, 'draft', $3)`,
      [req.newDraftId, targetId, user.id]
    );

    const revisionId = randomUUID();
    const nowIso = new Date().toISOString();
    const validationResult = scene ? await this.validateSceneRevision(req.changes, nowIso)
      : { valid: true, errors: [], warnings: [], checkedAt: nowIso };

    await this.db.query(
      `INSERT INTO public.editor_draft_revisions (
         id, draft_id, target_id, revision_number, base_revision,
         author_id, author_name, author_role, status, changes, validation_result, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'draft', $9, $10, now())`,
      [
        revisionId,
        req.newDraftId,
        targetId,
        1,
        req.baseRevision,
        user.id,
        user.name,
        user.role,
        JSON.stringify(req.changes),
        JSON.stringify(validationResult),
      ]
    );

    await this.db.query(
      `UPDATE public.editor_drafts
       SET current_revision_id = $1, status = 'draft', updated_at = now()
       WHERE id = $2`,
      [revisionId, req.newDraftId]
    );

    const newDraft: DraftRevision = {
      id: revisionId,
      draftId: req.newDraftId,
      targetId,
      revisionNumber: 1,
      baseRevision: req.baseRevision,
      author: {
        userId: user.id,
        displayName: user.name,
        role: user.role,
      },
      createdAt: nowIso,
      status: 'draft',
      changes: req.changes,
      validationResult,
    };

    return {
      success: true,
      originalDraftId,
      newDraft,
    };
  }

  private mapRevision(row: any): DraftRevision {
    return {
      id: row.id,
      draftId: row.draft_id,
      targetId: row.target_id,
      revisionNumber: row.revision_number,
      baseRevision: row.base_revision,
      author: {
        userId: row.author_id,
        displayName: row.author_name,
        role: row.author_role,
      },
      createdAt: new Date(row.created_at).toISOString(),
      status: row.status,
      changes: typeof row.changes === 'string' ? JSON.parse(row.changes) : row.changes,
      validationResult: typeof row.validation_result === 'string' ? JSON.parse(row.validation_result) : row.validation_result,
      submittedAt: row.submitted_at ? new Date(row.submitted_at).toISOString() : undefined,
      approvedAt: row.approved_at ? new Date(row.approved_at).toISOString() : undefined,
      approvedBy: row.approved_by ?? undefined,
      publishedAt: row.published_at ? new Date(row.published_at).toISOString() : undefined,
      publishedBy: row.published_by ?? undefined,
      revertedAt: row.reverted_at ? new Date(row.reverted_at).toISOString() : undefined,
      revertedBy: row.reverted_by ?? undefined,
      revertReason: row.revert_reason ?? undefined,
    };
  }

  private mapRevisionSummary(row: any) {
    return {
      id: row.id,
      draftId: row.draft_id,
      targetId: row.target_id,
      revisionNumber: row.revision_number,
      baseRevision: row.base_revision,
      author: {
        userId: row.author_id,
        displayName: row.author_name,
        role: row.author_role,
      },
      createdAt: new Date(row.created_at).toISOString(),
      status: row.status,
    };
  }
}
