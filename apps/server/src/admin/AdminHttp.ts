import { Router, Request, Response, NextFunction } from 'express';
import type { RequireSession } from '../accounts/AccountHttp';
import { AccountStore, AccountError } from '../accounts/AccountStore.js';
import { AdminStore, AdminError, findCyclePath } from './AdminStore.js';
import type { UserRole, AdminAuditLogRecord } from '@rdo-rpg/shared';
import { listValentineAppearanceRooms, readValentineVariants } from '../rooms/ValentineAppearanceRuntime';
import { localVariantGenerationAvailable, startVariantGeneration, variantGenerationStatus } from './VariantGeneration';

import { editorAssetCatalog } from './EditorAssetCatalog.js';
import { variantRepositoryRoot } from '../rooms/ValentineAppearanceRuntime';

export interface AdminHttpConfig {
  accountStore: AccountStore;
  requireSession: RequireSession;
  adminStore?: AdminStore;
}

export function createAdminRouter(config: AdminHttpConfig): Router {
  const router = Router();
  const accountStore = config.accountStore;
  const adminStore = config.adminStore ?? new AdminStore(accountStore.db);

  // General Security Headers
  router.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    next();
  });

  const route = (fn: (req: Request, res: Response) => Promise<unknown>) =>
    (req: Request, res: Response, next: NextFunction) => {
      void fn(req, res).catch(next);
    };

  // RBAC Middleware: Requires active session with role 'admin', 'gamemaster', or isOwner === true
  const requireAdmin = async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const { profile } = await config.requireSession(req);

      const isPrivileged = profile.role === 'admin' || profile.role === 'gamemaster' || profile.isOwner === true;
      if (!isPrivileged) {
        throw new AdminError('admin_required', 403);
      }

      (req as any).adminUser = {
        accountId: profile.id,
        displayName: profile.displayName,
        role: profile.role ?? 'user',
        isOwner: Boolean(profile.isOwner)
      };
      next();
    } catch (err) {
      next(err);
    }
  };

  // Owner-Tag Isolation Middleware: Strictly requires isOwner === true
  const requireOwner = (req: Request, _res: Response, next: NextFunction) => {
    const adminUser = (req as any).adminUser;
    if (!adminUser || !adminUser.isOwner) {
      return next(new AdminError('owner_required', 403));
    }
    next();
  };

  router.use(requireAdmin);

  // Status check & capabilities for admin user
  router.get('/status', route(async (req, res) => {
    const user = (req as any).adminUser;
    res.json({
      ok: true,
      user,
      capabilities: {
        worldeditor: true,
        assetManager: true,
        logicConsole: true,
        liveOps: Boolean(user.isOwner),
        adsManager: Boolean(user.isOwner)
      }
    });
  }));

  // ==========================================
  // Tool 1: Worldeditor Layout Diffs (H4R-246)
  // ==========================================
  router.get('/worldeditor/layouts', route(async (req, res) => {
    const env = typeof req.query.environment === 'string' ? req.query.environment : 'saints_hotel_f1';
    const diffs = await adminStore.getLayoutDiffs(env);
    res.json({ environment: env, diffs });
  }));

  router.post('/worldeditor/layouts', route(async (req, res) => {
    const user = (req as any).adminUser;
    const { environment, diffPayload, isActive } = req.body ?? {};
    if (!environment || typeof environment !== 'string') {
      throw new AdminError('invalid_environment', 400);
    }
    const diff = await adminStore.saveLayoutDiff({
      environment,
      authorId: user.accountId,
      diffPayload: diffPayload ?? {},
      isActive: Boolean(isActive)
    });
    await adminStore.recordAuditLog({
      actorId: user.accountId,
      toolSource: 'worldeditor',
      action: 'save_layout_diff',
      targetId: diff.id,
      afterState: { environment, version: diff.version, isActive: diff.isActive }
    });
    res.status(201).json({ diff });
  }));

  // ==========================================
  // Tool 2: Asset-Manager (H4R-247)
  // ==========================================
  router.get('/editor-assets', route(async (_req, res) => {
    res.json({ assets: await editorAssetCatalog(variantRepositoryRoot) });
  }));

  router.post('/editor-assets/refresh', route(async (req, res) => {
    if (!localVariantGenerationAvailable(req, true)) throw new AdminError('local_windows_required', 403);
    res.json({ assets: await editorAssetCatalog(variantRepositoryRoot, 'refresh') });
  }));

  router.patch('/editor-assets/:id', route(async (req, res) => {
    if (!localVariantGenerationAvailable(req, true)) throw new AdminError('local_windows_required', 403);
    const environment = req.body?.environment;
    const status = req.body?.status;
    const confirmsEnvironment = environment === 'outdoor' || environment === 'indoor';
    if (confirmsEnvironment ? status !== undefined : environment !== undefined || (status !== 'draft' && status !== 'approved')) {
      throw new AdminError('invalid_status', 400);
    }
    const revision = req.body?.assetRevision;
    if (typeof revision !== 'string' || !/^[a-f0-9]{64}$/.test(revision)) throw new AdminError('asset_revision_required', 400);
    const [asset] = await editorAssetCatalog(variantRepositoryRoot, environment === 'outdoor' || environment === 'indoor'
      ? { id: req.params.id, environment, revision }
      : { id: req.params.id, status, revision });
    res.json({ asset });
  }));

  router.get('/assets', route(async (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const tag = typeof req.query.tag === 'string' ? req.query.tag : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const lodClass = typeof req.query.lodClass === 'string' ? req.query.lodClass : undefined;
    const assets = await adminStore.listAssets({ category, status, tag, search, lodClass });
    res.json({ assets });
  }));

  router.get('/assets/character-variants', route(async (req, res) => {
    res.json({ variants: readValentineVariants(), instances: listValentineAppearanceRooms(),
      canGenerate: localVariantGenerationAvailable(req), job: variantGenerationStatus() });
  }));

  router.post('/assets/character-variants/generate', route(async (req, res) => {
    if (!localVariantGenerationAvailable(req, true)) throw new AdminError('local_windows_required', 403);
    if (variantGenerationStatus()?.state === 'running') throw new AdminError('generation_already_running', 409);
    const modelId = req.body?.modelId;
    const count = req.body?.count ?? 1;
    if (typeof modelId !== 'string' || !/^glb-[a-f0-9]{24}$/.test(modelId) || !Number.isInteger(count) || count < 1 || count > 6) {
      throw new AdminError('invalid_character_variant_request', 400);
    }
    const variants = readValentineVariants().filter(variant => variant.baseModelId === modelId);
    if (!variants.length) throw new AdminError('character_variant_base_not_found', 404);
    if (variants.length + count > 6) throw new AdminError('character_variant_palette_exhausted', 409);
    const job = startVariantGeneration(modelId, count);
    res.status(202).json({ job });
  }));

  router.get('/assets/:id', route(async (req, res) => {
    const { id } = req.params;
    const asset = await adminStore.getAsset(id);
    if (!asset) {
      throw new AdminError('asset_not_found', 404);
    }
    res.json({ asset });
  }));

  router.post('/assets', route(async (req, res) => {
    const user = (req as any).adminUser;
    const body = req.body ?? {};
    if (!body.slug || !body.name || !body.category) {
      throw new AdminError('invalid_asset_payload', 400);
    }
    const asset = await adminStore.upsertAsset(body);
    await adminStore.recordAuditLog({
      actorId: user.accountId,
      toolSource: 'asset_manager',
      action: 'upsert_asset',
      targetId: asset.id,
      afterState: asset
    });
    res.status(201).json({ asset });
  }));

  router.patch('/assets/:id', route(async (req, res) => {
    const user = (req as any).adminUser;
    const { id } = req.params;
    const updates = req.body ?? {};
    const asset = await adminStore.patchAsset(id, updates);
    await adminStore.recordAuditLog({
      actorId: user.accountId,
      toolSource: 'asset_manager',
      action: 'patch_asset',
      targetId: asset.id,
      afterState: asset
    });
    res.json({ asset });
  }));

  router.delete('/assets/:id', route(async (req, res) => {
    const user = (req as any).adminUser;
    const { id } = req.params;
    const hard = req.query.hard === 'true';
    await adminStore.deleteAsset(id, hard);
    await adminStore.recordAuditLog({
      actorId: user.accountId,
      toolSource: 'asset_manager',
      action: hard ? 'delete_asset' : 'deprecate_asset',
      targetId: id
    });
    res.json({ ok: true, action: hard ? 'deleted' : 'deprecated' });
  }));

  // ==========================================
  // Tool 3: Logic-Management Console (H4R-248)
  // ==========================================
  router.get('/logic/objects', route(async (req, res) => {
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const objects = await adminStore.getGameObjects({ category, status, search });
    res.json({ objects });
  }));

  router.get('/logic/objects/:id', route(async (req, res) => {
    const { id } = req.params;
    const object = await adminStore.getGameObject(id);
    if (!object) {
      throw new AdminError('game_object_not_found', 404);
    }
    res.json({ object });
  }));

  router.post('/logic/objects', route(async (req, res) => {
    const user = (req as any).adminUser;
    const body = req.body ?? {};
    if (!body.id || !body.name) {
      throw new AdminError('invalid_game_object_payload', 400);
    }
    const object = await adminStore.upsertGameObject(body);
    await adminStore.recordAuditLog({
      actorId: user.accountId,
      toolSource: 'logic_console',
      action: 'upsert_game_object',
      targetId: object.id,
      afterState: object
    });
    res.status(201).json({ object });
  }));

  router.patch('/logic/objects/:id', route(async (req, res) => {
    const user = (req as any).adminUser;
    const { id } = req.params;
    const updates = req.body ?? {};
    const object = await adminStore.patchGameObject(id, updates);
    await adminStore.recordAuditLog({
      actorId: user.accountId,
      toolSource: 'logic_console',
      action: 'patch_game_object',
      targetId: object.id,
      afterState: object
    });
    res.json({ object });
  }));

  router.post('/logic/validate-cycle', route(async (req, res) => {
    const { nodes } = req.body ?? {};
    if (!Array.isArray(nodes)) {
      throw new AdminError('invalid_nodes_array', 400);
    }
    const cycle = findCyclePath(nodes);
    res.json({ hasCycle: cycle !== null, cycle });
  }));

  router.post('/logic/reset', route(async (req, res) => {
    const user = (req as any).adminUser;
    const graphId = typeof req.body?.graphId === 'string' ? req.body.graphId : 'main_game_loop';
    const nodes = await adminStore.resetLogicToDefaults(graphId);
    await adminStore.recordAuditLog({
      actorId: user.accountId,
      toolSource: 'logic_console',
      action: 'reset_logic_defaults',
      targetId: graphId
    });
    res.json({ ok: true, graphId, nodes });
  }));

  router.post('/logic/snapshots/:versionTag/restore', route(async (req, res) => {
    const user = (req as any).adminUser;
    const { versionTag } = req.params;
    const graphId = typeof req.body?.graphId === 'string' ? req.body.graphId : 'main_game_loop';
    const nodes = await adminStore.restoreSnapshot(graphId, versionTag);
    await adminStore.recordAuditLog({
      actorId: user.accountId,
      toolSource: 'logic_console',
      action: 'restore_logic_snapshot',
      targetId: versionTag,
      afterState: { graphId, nodeCount: nodes.length }
    });
    res.json({ ok: true, graphId, versionTag, nodes });
  }));

  router.get('/logic/nodes', route(async (req, res) => {
    const graphId = typeof req.query.graphId === 'string' ? req.query.graphId : 'main_game_loop';
    const nodes = await adminStore.getLogicNodes(graphId);
    res.json({ graphId, nodes });
  }));

  router.post('/logic/nodes', route(async (req, res) => {
    const user = (req as any).adminUser;
    const { graphId, nodes } = req.body ?? {};
    if (!graphId || !Array.isArray(nodes)) {
      throw new AdminError('invalid_logic_payload', 400);
    }
    const savedNodes = await adminStore.saveLogicNodes(graphId, nodes);
    await adminStore.recordAuditLog({
      actorId: user.accountId,
      toolSource: 'logic_console',
      action: 'save_logic_nodes',
      targetId: graphId,
      afterState: { nodeCount: savedNodes.length }
    });
    res.json({ graphId, nodes: savedNodes });
  }));

  router.get('/logic/snapshots', route(async (req, res) => {
    const graphId = typeof req.query.graphId === 'string' ? req.query.graphId : 'main_game_loop';
    const snapshots = await adminStore.getSnapshots(graphId);
    res.json({ graphId, snapshots });
  }));

  router.post('/logic/snapshots', route(async (req, res) => {
    const user = (req as any).adminUser;
    const { graphId, versionTag, snapshotData } = req.body ?? {};
    if (!graphId || !versionTag || !snapshotData) {
      throw new AdminError('invalid_snapshot_payload', 400);
    }
    const snapshot = await adminStore.createSnapshot(graphId, versionTag, snapshotData, user.accountId);
    await adminStore.recordAuditLog({
      actorId: user.accountId,
      toolSource: 'logic_console',
      action: 'create_logic_snapshot',
      targetId: snapshot.id,
      afterState: { graphId, versionTag }
    });
    res.status(201).json({ snapshot });
  }));

  router.get('/logic/npc-spawns', route(async (_req, res) => {
    const spawns = await adminStore.getNpcSpawns();
    res.json({ spawns });
  }));

  router.post('/logic/npc-spawns', route(async (req, res) => {
    const user = (req as any).adminUser;
    const body = req.body ?? {};
    if (!body.npcKey || !body.name || !body.role || !body.spawnType) {
      throw new AdminError('invalid_npc_spawn_payload', 400);
    }
    const spawn = await adminStore.upsertNpcSpawn(body);
    await adminStore.recordAuditLog({
      actorId: user.accountId,
      toolSource: 'logic_console',
      action: 'upsert_npc_spawn',
      targetId: spawn.id,
      afterState: spawn
    });
    res.status(201).json({ spawn });
  }));

  // ==========================================
  // Tool 4: Live Ops & Telemetry Dashboard (H4R-249 Part A) [OWNER ONLY]
  // ==========================================
  router.get('/live-ops/metrics', requireOwner, route(async (_req, res) => {
    const metrics = await adminStore.getLiveServerMetrics();
    res.json({ metrics });
  }));

  router.get('/live-ops/users', requireOwner, route(async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const role = typeof req.query.role === 'string' ? req.query.role : 'all';
    const limit = Math.min(Number(req.query.limit) || 50, 100);
    const offset = Math.max(Number(req.query.offset) || 0, 0);
    const result = await adminStore.getGlobalUsersPage({ search, role, limit, offset, liveOnly: true });
    res.json(result);
  }));

  router.get('/live-ops/audit-logs', requireOwner, route(async (req, res) => {
    const rawSource = typeof req.query.toolSource === 'string' ? req.query.toolSource : 'all';
    const validSources = new Set(['all', 'worldeditor', 'asset_manager', 'logic_console', 'live_ops', 'ads_manager']);
    if (!validSources.has(rawSource)) {
      throw new AdminError('invalid_tool_source', 400);
    }
    const limit = Math.min(Number(req.query.limit) || 50, 100);
    const offset = Math.max(Number(req.query.offset) || 0, 0);
    const result = await adminStore.getAuditLogs({
      toolSource: rawSource as AdminAuditLogRecord['toolSource'] | 'all',
      limit,
      offset
    });
    res.json(result);
  }));

  router.post('/live-ops/maintenance/prune-sessions', requireOwner, route(async (req, res) => {
    const owner = (req as any).adminUser;
    const result = await adminStore.pruneExpiredAuthState();
    await adminStore.recordAuditLog({
      actorId: owner.accountId,
      toolSource: 'live_ops',
      action: 'prune_expired_auth_state',
      targetId: 'auth_state',
      afterState: result
    });
    res.json({ ok: true, ...result });
  }));

  router.post('/live-ops/users/:id/action', requireOwner, route(async (req, res) => {
    const owner = (req as any).adminUser;
    const { id } = req.params;
    const { action, role, isOwner, isBanned, isMuted } = req.body ?? {};

    if (!/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(id)) {
      throw new AdminError('invalid_account_id', 400);
    }

    const beforeState = await adminStore.getUserModerationSnapshot(id);
    let extraResult: Record<string, unknown> = {};

    if (action === 'update_role') {
      if ((role !== undefined && role !== 'user' && role !== 'admin' && role !== 'gamemaster') ||
          (isOwner !== undefined && typeof isOwner !== 'boolean') ||
          (role === undefined && isOwner === undefined)) {
        throw new AdminError('invalid_role_update', 400);
      }
      await adminStore.updateUserRoleAndStatus(id, { role, isOwner }, owner.accountId);
    } else if (action === 'set_ban') {
      if (typeof isBanned !== 'boolean') throw new AdminError('invalid_ban_status', 400);
      await adminStore.updateUserRoleAndStatus(id, { isBanned }, owner.accountId);
    } else if (action === 'set_mute') {
      if (typeof isMuted !== 'boolean') throw new AdminError('invalid_mute_status', 400);
      await adminStore.updateUserRoleAndStatus(id, { isMuted }, owner.accountId);
    } else if (action === 'force_logout') {
      extraResult = await adminStore.forceLogoutUser(id);
    } else if (action === 'reset_password') {
      throw new AdminError('password_reset_unavailable', 503);
    } else {
      throw new AdminError('invalid_action', 400);
    }

    await adminStore.recordAuditLog({
      actorId: owner.accountId,
      toolSource: 'live_ops',
      action: `user_moderation:${action}`,
      targetId: id,
      beforeState: beforeState ?? undefined,
      afterState: { action, role, isOwner, isBanned, isMuted, ...extraResult }
    });

    res.json({ ok: true, action, targetId: id, ...extraResult });
  }));

  // ==========================================
  // Tool 5: Ads-Management (H4R-249 Part B) [OWNER ONLY]
  // ==========================================
  router.get('/ads/services', requireOwner, route(async (_req, res) => {
    const services = adminStore.getAdServices();
    const placements = adminStore.getAdPlacements();
    res.json({ services, placements });
  }));

  router.get('/ads/campaigns', requireOwner, route(async (req, res) => {
    const placement = typeof req.query.placement === 'string' ? req.query.placement : undefined;
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const campaigns = await adminStore.getCampaigns(placement, status);
    res.json({ campaigns });
  }));

  router.get('/ads/campaigns/:id', requireOwner, route(async (req, res) => {
    const { id } = req.params;
    const campaign = await adminStore.getCampaign(id);
    if (!campaign) throw new AdminError('campaign_not_found', 404);
    res.json({ campaign });
  }));

  router.post('/ads/campaigns', requireOwner, route(async (req, res) => {
    const owner = (req as any).adminUser;
    const body = req.body ?? {};
    if (!body.name || !body.placement || !body.adMediaUrl) {
      throw new AdminError('invalid_campaign_payload', 400);
    }
    const campaign = await adminStore.upsertCampaign(body);
    await adminStore.recordAuditLog({
      actorId: owner.accountId,
      toolSource: 'ads_manager',
      action: 'upsert_campaign',
      targetId: campaign.id,
      afterState: campaign
    });
    res.status(201).json({ campaign });
  }));

  router.patch('/ads/campaigns/:id', requireOwner, route(async (req, res) => {
    const owner = (req as any).adminUser;
    const { id } = req.params;
    const updates = req.body ?? {};
    const campaign = await adminStore.patchCampaign(id, updates);
    await adminStore.recordAuditLog({
      actorId: owner.accountId,
      toolSource: 'ads_manager',
      action: 'patch_campaign',
      targetId: campaign.id,
      afterState: campaign
    });
    res.json({ campaign });
  }));

  router.delete('/ads/campaigns/:id', requireOwner, route(async (req, res) => {
    const owner = (req as any).adminUser;
    const { id } = req.params;
    await adminStore.deleteCampaign(id);
    await adminStore.recordAuditLog({
      actorId: owner.accountId,
      toolSource: 'ads_manager',
      action: 'delete_campaign',
      targetId: id
    });
    res.json({ ok: true, action: 'deleted', id });
  }));

  router.get('/ads/metrics', requireOwner, route(async (_req, res) => {
    const summary = await adminStore.getAdMetricsSummary();
    res.json({ summary });
  }));

  // Error Handler
  router.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof AdminError) {
      return res.status(error.status).json({ error: error.code });
    }
    if (error instanceof AccountError) {
      return res.status(error.status).json({ error: error.code });
    }
    console.error('[Admin API Error]', error);
    res.status(500).json({ error: 'internal_admin_error' });
  });

  return router;
}
