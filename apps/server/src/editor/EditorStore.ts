import { randomUUID } from 'node:crypto';
import type { Database } from '../accounts/AccountStore.js';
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

export class EditorStore {
  constructor(public readonly db: Database) {}

  public async getPermissions(accountId: string): Promise<EditorPermissionsResponse> {
    const profileRes = await this.db.query(
      'SELECT display_name FROM public.player_profiles WHERE account_id = $1',
      [accountId]
    );
    const displayName = profileRes.rows[0]?.display_name ?? 'Outlaw';

    const assignmentsRes = await this.db.query(
      'SELECT role, target_id FROM public.editor_assignments WHERE account_id = $1',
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

  public async saveDraft(
    draftId: string,
    author: { id: string; name: string; role: EditorRole },
    req: UpdateDraftRequest
  ): Promise<UpdateDraftResponse> {
    const existingDraft = await this.db.query(
      'SELECT * FROM public.editor_drafts WHERE id = $1',
      [draftId]
    );

    let targetId = 'valentine:hotel:upper';
    if (existingDraft.rows.length > 0) {
      targetId = existingDraft.rows[0].target_id;
      const currentRevisionId = existingDraft.rows[0].current_revision_id;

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

    const validationResult = {
      valid: true,
      errors: [],
      warnings: [],
      checkedAt: nowIso,
    };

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
    let changes: any;
    if (req.draftOverride?.changes) {
      changes = req.draftOverride.changes;
    } else {
      const draftRes = await this.getDraft(draftId).catch(() => null);
      changes = draftRes?.draft.changes ?? { placements: { added: [], updated: [], removed: [] } };
    }

    const errors: ValidationDiagnostic[] = [];
    const warnings: ValidationDiagnostic[] = [];

    const placements = [
      ...(changes.placements?.added ?? []),
      ...(changes.placements?.updated ?? []),
    ];

    const uniqueModels = new Set(placements.map((p: any) => p.modelId)).size;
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

  public async submitDraft(draftId: string, authorId: string, comment?: string): Promise<SubmitDraftResponse> {
    const draftRes = await this.getDraft(draftId);
    const revisionId = draftRes.draft.id;
    const targetId = draftRes.draft.targetId;
    const nowIso = new Date().toISOString();

    await this.db.query(
      `UPDATE public.editor_draft_revisions
       SET status = 'submitted', submitted_at = now()
       WHERE id = $1`,
      [revisionId]
    );

    await this.db.query(
      `UPDATE public.editor_drafts
       SET status = 'submitted', updated_at = now()
       WHERE id = $1`,
      [draftId]
    );

    const perms = await this.getPermissions(authorId);
    await this.db.query(
      `INSERT INTO public.editor_draft_audit_log (
         draft_id, revision_id, target_id, event, user_id, user_role, comment, created_at
       ) VALUES ($1, $2, $3, 'submitted', $4, $5, $6, now())`,
      [draftId, revisionId, targetId, authorId, perms.highestRole, comment ?? null]
    );

    const updated: DraftRevision = {
      ...draftRes.draft,
      status: 'submitted',
      submittedAt: nowIso,
    };

    return {
      success: true,
      draft: updated,
      status: 'submitted',
    };
  }

  public async approveDraft(draftId: string, approverId: string, comment?: string): Promise<ApproveDraftResponse> {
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
    const perms = await this.getPermissions(approverId);

    await this.db.query(
      `INSERT INTO public.editor_draft_audit_log (
         draft_id, revision_id, target_id, event, user_id, user_role, comment, created_at
       ) VALUES ($1, $2, $3, 'approved', $4, $5, $6, now())`,
      [draftId, revisionId, targetId, approverId, perms.highestRole, comment ?? null]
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
    req: PublishDraftRequest
  ): Promise<PublishDraftResponse> {
    const draftRes = await this.getDraft(draftId);

    if (draftRes.draft.status !== 'approved' && !req.force) {
      throw new EditorStoreError(
        'invalid_status',
        409,
        `Nur genehmigte Entwürfe dürfen veröffentlicht werden (Aktueller Status: '${draftRes.draft.status}').`,
        { currentStatus: draftRes.draft.status }
      );
    }

    const revisionId = draftRes.draft.id;
    const targetId = draftRes.draft.targetId;
    const perms = await this.getPermissions(publisherId);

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
      [draftId, revisionId, targetId, publisherId, perms.highestRole, req.comment ?? null]
    );

    const summary = VALENTINE_TARGETS.find(t => t.id === targetId) ?? VALENTINE_TARGETS[0];
    const target: WorldTarget = {
      id: summary.id,
      buildingId: summary.buildingId,
      floorId: summary.floorId,
      scope: summary.scope,
      coordinateFrame: {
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
    req: RevertDraftRequest
  ): Promise<RevertDraftResponse> {
    const draftRes = await this.getDraft(draftId);
    const revisionId = draftRes.draft.id;
    const targetId = draftRes.draft.targetId;
    const nowIso = new Date().toISOString();
    const perms = await this.getPermissions(reverterId);

    await this.db.query(
      `UPDATE public.editor_draft_revisions
       SET status = 'reverted', reverted_at = now(), reverted_by = $2, revert_reason = $3
       WHERE id = $1`,
      [revisionId, reverterId, req.reason]
    );

    await this.db.query(
      `UPDATE public.editor_drafts
       SET status = 'reverted', updated_at = now()
       WHERE id = $1`,
      [draftId]
    );

    // Rollback active revision in editor_target_publications
    const pubRes = await this.db.query(
      'SELECT active_revision_id, previous_revision_id FROM public.editor_target_publications WHERE target_id = $1',
      [targetId]
    );
    const pubRow = pubRes.rows[0];
    const rollbackTo = req.rollbackToRevision ?? pubRow?.previous_revision_id ?? null;

    if (pubRow) {
      await this.db.query(
        `UPDATE public.editor_target_publications
         SET active_revision_id = $1, previous_revision_id = null, updated_at = now()
         WHERE target_id = $2`,
        [rollbackTo, targetId]
      );
    }

    // Insert into editor_draft_audit_log
    await this.db.query(
      `INSERT INTO public.editor_draft_audit_log (
         draft_id, revision_id, target_id, event, user_id, user_role, comment, created_at
       ) VALUES ($1, $2, $3, 'reverted', $4, $5, $6, now())`,
      [draftId, revisionId, targetId, reverterId, perms.highestRole, req.reason]
    );

    const updated: DraftRevision = {
      ...draftRes.draft,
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
    const pubRes = await this.db.query(
      'SELECT * FROM public.editor_target_publications WHERE target_id = $1',
      [targetId]
    );

    if (pubRes.rows.length === 0 || !pubRes.rows[0].active_revision_id) {
      return {
        targetId,
        published: false,
        activeRevisionId: null,
        publishedAt: null,
        publishedBy: null,
        revision: null,
      };
    }

    const pub = pubRes.rows[0];
    const revRes = await this.db.query(
      'SELECT * FROM public.editor_draft_revisions WHERE id = $1',
      [pub.active_revision_id]
    );

    if (revRes.rows.length === 0) {
      return {
        targetId,
        published: false,
        activeRevisionId: null,
        publishedAt: null,
        publishedBy: null,
        revision: null,
      };
    }

    const revision = this.mapRevision(revRes.rows[0]);
    return {
      targetId,
      published: true,
      activeRevisionId: pub.active_revision_id,
      publishedAt: pub.published_at ? new Date(pub.published_at).toISOString() : null,
      publishedBy: pub.published_by ?? null,
      revision,
    };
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

  public async branchDraft(
    originalDraftId: string,
    user: { id: string; name: string; role: EditorRole },
    req: BranchDraftRequest
  ): Promise<BranchDraftResponse> {
    const origRes = await this.db.query('SELECT * FROM public.editor_drafts WHERE id = $1', [originalDraftId]);
    if (origRes.rows.length === 0) {
      throw new EditorStoreError('not_found', 404, `Entwurf '${originalDraftId}' nicht gefunden.`);
    }
    const targetId = origRes.rows[0].target_id;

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
    const validationResult = { valid: true, errors: [], warnings: [], checkedAt: nowIso };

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
