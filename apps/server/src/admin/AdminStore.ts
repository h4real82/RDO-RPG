import type { Database, Db } from '../accounts/AccountStore';
import { LiveOpsTelemetry } from './LiveOpsTelemetry.js';
import {
  type AdminAssetRecord,
  DEFAULT_ADMIN_ASSETS,
  type WorldLayoutDiff,
  type GameLogicNode,
  type LogicSnapshot,
  type NpcSpawnConfig,
  type GameObjectLogicDef,
  DEFAULT_GAME_OBJECTS,
  DEFAULT_GAME_LOGIC_NODES,
  DEFAULT_NPC_SPAWNS,
  type LiveOpsServerMetrics,
  type GlobalUserRecord,
  type AdCampaignRecord,
  type AdminAuditLogRecord,
  type UserRole,
  type ConnectedAdService,
  DEFAULT_CONNECTED_AD_SERVICES,
  type AdPlacementLocation,
  DEFAULT_AD_PLACEMENTS,
  type AdMetricsSummary,
  DEFAULT_AD_CAMPAIGNS,
  DEFAULT_GLOBAL_USERS
} from '@rdo-rpg/shared';

export class AdminError extends Error {
  constructor(public code: string, public status = 400) {
    super(code);
  }
}

/**
 * Returns the exact cycle path as an array of node IDs if a cycle exists, or null if acyclic.
 */
export function findCyclePath(nodes: { id: string; connections?: { targetNodeId: string }[] }[]): string[] | null {
  const adj = new Map<string, string[]>();
  for (const n of nodes) {
    adj.set(n.id, (n.connections ?? []).map(c => c.targetNodeId));
  }
  const visited = new Set<string>();
  const inStack = new Map<string, number>();
  const stack: string[] = [];

  function dfs(nodeId: string): string[] | null {
    visited.add(nodeId);
    inStack.set(nodeId, stack.length);
    stack.push(nodeId);
    const neighbors = adj.get(nodeId) ?? [];
    for (const neighbor of neighbors) {
      if (!visited.has(neighbor)) {
        const cycle = dfs(neighbor);
        if (cycle) return cycle;
      } else if (inStack.has(neighbor)) {
        const cycleStartIndex = inStack.get(neighbor)!;
        return [...stack.slice(cycleStartIndex), neighbor];
      }
    }
    inStack.delete(nodeId);
    stack.pop();
    return null;
  }

  for (const node of nodes) {
    if (!visited.has(node.id)) {
      const cycle = dfs(node.id);
      if (cycle) return cycle;
    }
  }
  return null;
}

/**
 * Validates whether a set of logic nodes contains a circular directed dependency.
 */
export function detectCycle(nodes: { id: string; connections?: { targetNodeId: string }[] }[]): boolean {
  return findCyclePath(nodes) !== null;
}

export class AdminStore {
  private inMemoryObjects: Map<string, GameObjectLogicDef> = new Map(
    DEFAULT_GAME_OBJECTS.map(o => [o.id, { ...o }])
  );
  private inMemoryNodes: Map<string, GameLogicNode[]> = new Map([
    ['main_game_loop', [...DEFAULT_GAME_LOGIC_NODES]]
  ]);
  private inMemorySnapshots: Map<string, LogicSnapshot[]> = new Map([
    ['main_game_loop', [
      {
        id: 'snp-default-01',
        graphId: 'main_game_loop',
        versionTag: 'v1.0-release-baseline',
        snapshotData: { nodeCount: DEFAULT_GAME_LOGIC_NODES.length, nodes: DEFAULT_GAME_LOGIC_NODES },
        createdAt: '2026-11-18T12:00:00.000Z'
      }
    ]]
  ]);
  private inMemoryNpcSpawns: Map<string, NpcSpawnConfig> = new Map(
    DEFAULT_NPC_SPAWNS.map(n => [n.npcKey, { ...n }])
  );
  private inMemoryUsers: Map<string, GlobalUserRecord> = new Map(
    DEFAULT_GLOBAL_USERS.map(u => [u.accountId, { ...u }])
  );
  private inMemoryCampaigns: Map<string, AdCampaignRecord> = new Map(
    DEFAULT_AD_CAMPAIGNS.map(c => [c.id, { ...c }])
  );
  private lastCpuUsage: NodeJS.CpuUsage | null = null;
  private lastCpuTimeMs: number = Date.now();

  constructor(
    public db: Database,
    public telemetry: LiveOpsTelemetry = new LiveOpsTelemetry()
  ) {}

  // ==========================================
  // Tool 2: Asset-Manager (H4R-247)
  // ==========================================
  async listAssets(filters: { category?: string; status?: string; tag?: string; search?: string; lodClass?: string } = {}): Promise<AdminAssetRecord[]> {
    let query = `select id, slug, name, category, tags, lod_class, model_path, texture_maps, vertex_count, poly_count, bounding_box, file_size_bytes, status, gameplay_properties, created_at, updated_at from public.admin_assets where 1=1`;
    const params: unknown[] = [];

    if (filters.category && filters.category !== 'all') {
      params.push(filters.category);
      query += ` and category = $${params.length}`;
    }
    if (filters.status && filters.status !== 'all') {
      params.push(filters.status);
      query += ` and status = $${params.length}`;
    }
    if (filters.lodClass && filters.lodClass !== 'all') {
      params.push(filters.lodClass);
      query += ` and lod_class = $${params.length}`;
    }
    if (filters.tag) {
      params.push(filters.tag);
      query += ` and $${params.length} = any(tags)`;
    }
    if (filters.search) {
      params.push(`%${filters.search.toLowerCase()}%`);
      query += ` and (lower(slug) like $${params.length} or lower(name) like $${params.length} or array_to_string(tags, ' ') ilike $${params.length})`;
    }
    query += ` order by updated_at desc`;

    try {
      const res = await this.db.query(query, params);
      if (res.rows.length === 0 && !filters.category && !filters.status && !filters.tag && !filters.search) {
        // Automatically ensure defaults if the table is completely empty
        const countRes = await this.db.query(`select count(*)::int as count from public.admin_assets`);
        if (Number(countRes.rows[0]?.count ?? 0) === 0) {
          await this.ensureDefaultAssets();
          const secondTry = await this.db.query(query, params);
          return secondTry.rows.map(this.mapAssetRow);
        }
      }
      return res.rows.map(this.mapAssetRow);
    } catch {
      // In-memory or offline fallback
      return DEFAULT_ADMIN_ASSETS;
    }
  }

  async getAsset(idOrSlug: string): Promise<AdminAssetRecord | null> {
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);
    const query = `select id, slug, name, category, tags, lod_class, model_path, texture_maps, vertex_count, poly_count, bounding_box, file_size_bytes, status, gameplay_properties, created_at, updated_at
                   from public.admin_assets where ${isUuid ? 'id = $1 or slug = $1' : 'slug = $1'} limit 1`;
    try {
      const res = await this.db.query(query, [idOrSlug]);
      if (!res.rows.length) {
        const found = DEFAULT_ADMIN_ASSETS.find(a => a.id === idOrSlug || a.slug === idOrSlug);
        return found ?? null;
      }
      return this.mapAssetRow(res.rows[0]);
    } catch {
      const found = DEFAULT_ADMIN_ASSETS.find(a => a.id === idOrSlug || a.slug === idOrSlug);
      return found ?? null;
    }
  }

  async upsertAsset(asset: Partial<AdminAssetRecord> & { slug: string; name: string; category: string }): Promise<AdminAssetRecord> {
    const res = await this.db.query(
      `insert into public.admin_assets (slug, name, category, tags, lod_class, model_path, texture_maps, vertex_count, poly_count, bounding_box, file_size_bytes, status, gameplay_properties, updated_at)
       values ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10::jsonb, $11, $12, $13::jsonb, now())
       on conflict (slug) do update set
         name = excluded.name,
         category = excluded.category,
         tags = excluded.tags,
         lod_class = excluded.lod_class,
         model_path = excluded.model_path,
         texture_maps = excluded.texture_maps,
         vertex_count = excluded.vertex_count,
         poly_count = excluded.poly_count,
         bounding_box = excluded.bounding_box,
         file_size_bytes = excluded.file_size_bytes,
         status = excluded.status,
         gameplay_properties = excluded.gameplay_properties,
         updated_at = now()
       returning *`,
      [
        asset.slug,
        asset.name,
        asset.category,
        asset.tags ?? [],
        asset.lodClass ?? 'high',
        asset.modelPath ?? null,
        JSON.stringify(asset.textureMaps ?? {}),
        asset.vertexCount ?? 0,
        asset.polyCount ?? 0,
        JSON.stringify(asset.boundingBox ?? {}),
        asset.fileSizeBytes ?? 0,
        asset.status ?? 'draft',
        JSON.stringify(asset.gameplayProperties ?? {})
      ]
    );
    const row = res.rows[0];
    return this.mapAssetRow(row);
  }

  async patchAsset(idOrSlug: string, updates: Partial<AdminAssetRecord>): Promise<AdminAssetRecord> {
    const current = await this.getAsset(idOrSlug);
    if (!current) throw new AdminError('asset_not_found', 404);

    const merged = {
      ...current,
      ...updates,
      tags: updates.tags !== undefined ? updates.tags : current.tags,
      textureMaps: updates.textureMaps !== undefined ? { ...current.textureMaps, ...updates.textureMaps } : current.textureMaps,
      boundingBox: updates.boundingBox !== undefined ? updates.boundingBox : current.boundingBox,
      gameplayProperties: updates.gameplayProperties !== undefined ? { ...current.gameplayProperties, ...updates.gameplayProperties } : current.gameplayProperties
    };

    const res = await this.db.query(
      `update public.admin_assets set
         name = coalesce($2, name),
         category = coalesce($3, category),
         tags = coalesce($4, tags),
         lod_class = coalesce($5, lod_class),
         model_path = coalesce($6, model_path),
         texture_maps = coalesce($7::jsonb, texture_maps),
         vertex_count = coalesce($8, vertex_count),
         poly_count = coalesce($9, poly_count),
         bounding_box = coalesce($10::jsonb, bounding_box),
         file_size_bytes = coalesce($11, file_size_bytes),
         status = coalesce($12, status),
         gameplay_properties = coalesce($13::jsonb, gameplay_properties),
         updated_at = now()
       where id = $1 or slug = $1
       returning *`,
      [
        current.id,
        updates.name ?? null,
        updates.category ?? null,
        updates.tags ?? null,
        updates.lodClass ?? null,
        updates.modelPath ?? null,
        updates.textureMaps ? JSON.stringify(updates.textureMaps) : null,
        updates.vertexCount !== undefined ? updates.vertexCount : null,
        updates.polyCount !== undefined ? updates.polyCount : null,
        updates.boundingBox ? JSON.stringify(updates.boundingBox) : null,
        updates.fileSizeBytes !== undefined ? updates.fileSizeBytes : null,
        updates.status ?? null,
        updates.gameplayProperties ? JSON.stringify(updates.gameplayProperties) : null
      ]
    );

    if (!res.rows.length) {
      // In-memory or fallback update
      return merged;
    }
    return this.mapAssetRow(res.rows[0]);
  }

  async deprecateAsset(id: string): Promise<void> {
    await this.db.query(`update public.admin_assets set status = 'deprecated', updated_at = now() where id = $1 or slug = $1`, [id]);
  }

  async deleteAsset(id: string, hard = false): Promise<void> {
    if (hard) {
      await this.db.query(`delete from public.admin_assets where id = $1 or slug = $1`, [id]);
    } else {
      await this.deprecateAsset(id);
    }
  }

  async ensureDefaultAssets(): Promise<void> {
    for (const asset of DEFAULT_ADMIN_ASSETS) {
      await this.upsertAsset(asset);
    }
  }

  private mapAssetRow(row: any): AdminAssetRecord {
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      category: row.category,
      tags: row.tags ?? [],
      lodClass: row.lod_class ?? 'high',
      modelPath: row.model_path,
      textureMaps: row.texture_maps ?? {},
      vertexCount: Number(row.vertex_count ?? 0),
      polyCount: Number(row.poly_count ?? 0),
      boundingBox: row.bounding_box ?? { min: [0,0,0], max: [0,0,0], size: [0,0,0] },
      fileSizeBytes: Number(row.file_size_bytes ?? 0),
      status: row.status ?? 'draft',
      gameplayProperties: row.gameplay_properties ?? {},
      createdAt: row.created_at ?? new Date().toISOString(),
      updatedAt: row.updated_at ?? new Date().toISOString()
    };
  }

  // ==========================================
  // Tool 1: Worldeditor Layout Diffs (H4R-246)
  // ==========================================
  async getLayoutDiffs(environment: string): Promise<WorldLayoutDiff[]> {
    const res = await this.db.query(
      `select id, environment, version, author_id, diff_payload, is_active, created_at
       from public.world_layout_diffs
       where environment = $1
       order by version desc`,
      [environment]
    );
    return res.rows.map(row => ({
      id: row.id,
      environment: row.environment,
      version: Number(row.version),
      authorId: row.author_id,
      diffPayload: row.diff_payload ?? {},
      isActive: Boolean(row.is_active),
      createdAt: row.created_at
    }));
  }

  async saveLayoutDiff(diff: { environment: string; authorId?: string; diffPayload: Record<string, unknown>; isActive?: boolean }): Promise<WorldLayoutDiff> {
    return this.db.transaction(async tx => {
      const vRes = await tx.query(
        `select coalesce(max(version), 0) + 1 as next_v from public.world_layout_diffs where environment = $1`,
        [diff.environment]
      );
      const nextVersion = Number(vRes.rows[0]?.next_v ?? 1);

      if (diff.isActive) {
        await tx.query(`update public.world_layout_diffs set is_active = false where environment = $1`, [diff.environment]);
      }

      const res = await tx.query(
        `insert into public.world_layout_diffs (environment, version, author_id, diff_payload, is_active)
         values ($1, $2, $3, $4::jsonb, $5)
         returning *`,
        [diff.environment, nextVersion, diff.authorId ?? null, JSON.stringify(diff.diffPayload), diff.isActive ?? false]
      );
      const row = res.rows[0];
      return {
        id: row.id,
        environment: row.environment,
        version: Number(row.version),
        authorId: row.author_id,
        diffPayload: row.diff_payload ?? {},
        isActive: Boolean(row.is_active),
        createdAt: row.created_at
      };
    });
  }

  // ==========================================
  // Tool 3: Logic-Management Console (H4R-248)
  // ==========================================
  async getGameObjects(filters: { category?: string; status?: string; search?: string } = {}): Promise<GameObjectLogicDef[]> {
    let list = Array.from(this.inMemoryObjects.values());

    if (filters.category && filters.category !== 'all') {
      list = list.filter(o => o.category.toLowerCase() === filters.category?.toLowerCase());
    }
    if (filters.status && filters.status !== 'all') {
      list = list.filter(o => o.implementationStatus.toLowerCase() === filters.status?.toLowerCase());
    }
    if (filters.search) {
      const q = filters.search.toLowerCase();
      list = list.filter(o =>
        o.name.toLowerCase().includes(q) ||
        o.id.toLowerCase().includes(q) ||
        (o.assetId && o.assetId.toLowerCase().includes(q)) ||
        o.description.toLowerCase().includes(q) ||
        o.properties.some(p => p.key.toLowerCase().includes(q) || p.label.toLowerCase().includes(q))
      );
    }
    return list;
  }

  async getGameObject(idOrAssetId: string): Promise<GameObjectLogicDef | null> {
    const direct = this.inMemoryObjects.get(idOrAssetId);
    if (direct) return direct;
    for (const obj of this.inMemoryObjects.values()) {
      if (obj.assetId === idOrAssetId || obj.id === idOrAssetId) return obj;
    }
    return null;
  }

  async upsertGameObject(obj: GameObjectLogicDef): Promise<GameObjectLogicDef> {
    const existing = await this.getGameObject(obj.id);
    const updated: GameObjectLogicDef = {
      ...existing,
      ...obj,
      updatedAt: new Date().toISOString()
    };
    this.inMemoryObjects.set(updated.id, updated);
    return updated;
  }

  async patchGameObject(id: string, updates: Partial<GameObjectLogicDef>): Promise<GameObjectLogicDef> {
    const current = await this.getGameObject(id);
    if (!current) throw new AdminError('game_object_not_found', 404);

    const merged: GameObjectLogicDef = {
      ...current,
      ...updates,
      properties: updates.properties !== undefined ? updates.properties : current.properties,
      updatedAt: new Date().toISOString()
    };
    this.inMemoryObjects.set(merged.id, merged);
    return merged;
  }

  async getLogicNodes(graphId: string = 'main_game_loop'): Promise<GameLogicNode[]> {
    try {
      const res = await this.db.query(
        `select id, graph_id, node_type, title, implementation_status, config, connections, created_at, updated_at
         from public.game_logic_nodes
         where graph_id = $1
         order by created_at asc`,
        [graphId]
      );
      if (res.rows.length === 0) {
        return this.inMemoryNodes.get(graphId) ?? [...DEFAULT_GAME_LOGIC_NODES];
      }
      return res.rows.map(row => ({
        id: row.id,
        graphId: row.graph_id,
        nodeType: row.node_type,
        title: row.title,
        implementationStatus: row.implementation_status,
        config: row.config ?? {},
        connections: row.connections ?? [],
        createdAt: row.created_at,
        updatedAt: row.updated_at
      }));
    } catch {
      return this.inMemoryNodes.get(graphId) ?? [...DEFAULT_GAME_LOGIC_NODES];
    }
  }

  async saveLogicNodes(graphId: string, nodes: GameLogicNode[]): Promise<GameLogicNode[]> {
    // 1. Enforce automated circular-dependency check
    const cycle = findCyclePath(nodes);
    if (cycle) {
      const err = new AdminError('circular_dependency_detected', 400);
      (err as any).cycle = cycle;
      err.message = `circular_dependency_detected: [${cycle.join(' -> ')}]`;
      throw err;
    }

    this.inMemoryNodes.set(graphId, [...nodes]);

    try {
      return await this.db.transaction(async tx => {
        await tx.query(`delete from public.game_logic_nodes where graph_id = $1`, [graphId]);
        for (const node of nodes) {
          await tx.query(
            `insert into public.game_logic_nodes (id, graph_id, node_type, title, implementation_status, config, connections, updated_at)
             values ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, now())`,
            [
              node.id,
              graphId,
              node.nodeType,
              node.title,
              node.implementationStatus,
              JSON.stringify(node.config ?? {}),
              JSON.stringify(node.connections ?? [])
            ]
          );
        }
        const res = await tx.query(`select * from public.game_logic_nodes where graph_id = $1 order by created_at asc`, [graphId]);
        if (!res.rows || res.rows.length === 0) {
          return nodes;
        }
        return res.rows.map(row => ({
          id: row.id,
          graphId: row.graph_id,
          nodeType: row.node_type,
          title: row.title,
          implementationStatus: row.implementation_status,
          config: row.config ?? {},
          connections: row.connections ?? [],
          createdAt: row.created_at,
          updatedAt: row.updated_at
        }));
      });
    } catch (err: any) {
      if (err instanceof AdminError) throw err;
      // Fallback in-memory persistence
      return nodes;
    }
  }

  async getSnapshots(graphId: string = 'main_game_loop'): Promise<LogicSnapshot[]> {
    try {
      const res = await this.db.query(
        `select id, graph_id, version_tag, snapshot_data, created_by, created_at
         from public.logic_snapshots
         where graph_id = $1
         order by created_at desc`,
        [graphId]
      );
      if (res.rows.length === 0) {
        return this.inMemorySnapshots.get(graphId) ?? [];
      }
      return res.rows.map(row => ({
        id: row.id,
        graphId: row.graph_id,
        versionTag: row.version_tag,
        snapshotData: row.snapshot_data,
        createdBy: row.created_by,
        createdAt: row.created_at
      }));
    } catch {
      return this.inMemorySnapshots.get(graphId) ?? [];
    }
  }

  async createSnapshot(graphId: string, versionTag: string, snapshotData: unknown, createdBy?: string): Promise<LogicSnapshot> {
    const newSnapshot: LogicSnapshot = {
      id: `snp-${Date.now()}`,
      graphId,
      versionTag,
      snapshotData,
      createdBy,
      createdAt: new Date().toISOString()
    };

    const currentList = this.inMemorySnapshots.get(graphId) ?? [];
    this.inMemorySnapshots.set(graphId, [newSnapshot, ...currentList]);

    try {
      const res = await this.db.query(
        `insert into public.logic_snapshots (graph_id, version_tag, snapshot_data, created_by)
         values ($1, $2, $3::jsonb, $4)
         on conflict (graph_id, version_tag) do update set snapshot_data = excluded.snapshot_data
         returning *`,
        [graphId, versionTag, JSON.stringify(snapshotData), createdBy ?? null]
      );
      const row = res.rows[0];
      return {
        id: row.id,
        graphId: row.graph_id,
        versionTag: row.version_tag,
        snapshotData: row.snapshot_data,
        createdBy: row.created_by,
        createdAt: row.created_at
      };
    } catch {
      return newSnapshot;
    }
  }

  async restoreSnapshot(graphId: string, versionTag: string): Promise<GameLogicNode[]> {
    const snapshots = await this.getSnapshots(graphId);
    const target = snapshots.find(s => s.versionTag === versionTag);
    if (!target) throw new AdminError('snapshot_not_found', 404);

    const data = target.snapshotData as any;
    const nodes: GameLogicNode[] = Array.isArray(data?.nodes) ? data.nodes : (Array.isArray(data) ? data : []);
    if (!nodes.length) throw new AdminError('empty_snapshot_data', 400);

    return this.saveLogicNodes(graphId, nodes);
  }

  async resetLogicToDefaults(graphId: string = 'main_game_loop'): Promise<GameLogicNode[]> {
    this.inMemoryObjects = new Map(DEFAULT_GAME_OBJECTS.map(o => [o.id, { ...o }]));
    this.inMemoryNpcSpawns = new Map(DEFAULT_NPC_SPAWNS.map(n => [n.npcKey, { ...n }]));
    return this.saveLogicNodes(graphId, [...DEFAULT_GAME_LOGIC_NODES]);
  }

  async getNpcSpawns(): Promise<NpcSpawnConfig[]> {
    try {
      const res = await this.db.query(`select * from public.npc_spawn_configs order by npc_key asc`);
      if (res.rows.length === 0) {
        return Array.from(this.inMemoryNpcSpawns.values());
      }
      return res.rows.map(row => this.mapNpcSpawnRow(row));
    } catch {
      return Array.from(this.inMemoryNpcSpawns.values());
    }
  }

  async getNpcSpawn(npcKey: string): Promise<NpcSpawnConfig | null> {
    const spawns = await this.getNpcSpawns();
    return spawns.find(s => s.npcKey === npcKey || s.id === npcKey) ?? null;
  }

  async upsertNpcSpawn(config: Partial<NpcSpawnConfig> & { npcKey: string; name: string; role: string; spawnType: NpcSpawnConfig['spawnType'] }): Promise<NpcSpawnConfig> {
    const existing = this.inMemoryNpcSpawns.get(config.npcKey);
    const merged: NpcSpawnConfig = {
      id: existing?.id ?? `spw-${Date.now()}`,
      npcKey: config.npcKey,
      name: config.name,
      role: config.role,
      spawnType: config.spawnType,
      conditions: config.conditions ?? existing?.conditions ?? {},
      preferences: config.preferences ?? existing?.preferences ?? {
        preferredLocations: [],
        combatStyle: 'defensive',
        dialogueDisposition: 'neutral'
      },
      specialFunctions: config.specialFunctions ?? existing?.specialFunctions ?? [],
      scenes: config.scenes ?? existing?.scenes ?? [],
      specialScenes: config.specialScenes ?? existing?.specialScenes ?? [],
      behaviorTree: config.behaviorTree ?? existing?.behaviorTree ?? {},
      cinematicSequence: config.cinematicSequence ?? existing?.cinematicSequence,
      implementationStatus: config.implementationStatus ?? existing?.implementationStatus ?? 'planned',
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    this.inMemoryNpcSpawns.set(merged.npcKey, merged);

    try {
      const res = await this.db.query(
        `insert into public.npc_spawn_configs (npc_key, name, role, spawn_type, conditions, behavior_tree, preferences, cinematic_sequence, implementation_status, updated_at)
         values ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7::jsonb, $8::jsonb, $9, now())
         on conflict (npc_key) do update set
           name = excluded.name,
           role = excluded.role,
           spawn_type = excluded.spawn_type,
           conditions = excluded.conditions,
           behavior_tree = excluded.behavior_tree,
           preferences = excluded.preferences,
           cinematic_sequence = excluded.cinematic_sequence,
           implementation_status = excluded.implementation_status,
           updated_at = now()
         returning *`,
        [
          merged.npcKey,
          merged.name,
          merged.role,
          merged.spawnType,
          JSON.stringify({
            ...merged.conditions,
            specialFunctions: merged.specialFunctions,
            scenes: merged.scenes,
            specialScenes: merged.specialScenes
          }),
          JSON.stringify(merged.behaviorTree ?? {}),
          JSON.stringify(merged.preferences ?? {}),
          merged.cinematicSequence ? JSON.stringify(merged.cinematicSequence) : null,
          merged.implementationStatus
        ]
      );
      if (res.rows.length) {
        return this.mapNpcSpawnRow(res.rows[0]);
      }
      return merged;
    } catch {
      return merged;
    }
  }

  private mapNpcSpawnRow(row: any): NpcSpawnConfig {
    const rawCond = row.conditions ?? {};
    return {
      id: row.id,
      npcKey: row.npc_key,
      name: row.name,
      role: row.role,
      spawnType: row.spawn_type,
      conditions: rawCond,
      behaviorTree: row.behavior_tree ?? {},
      preferences: row.preferences ?? {
        preferredLocations: [],
        combatStyle: 'defensive',
        dialogueDisposition: 'neutral'
      },
      specialFunctions: row.special_functions ?? rawCond.specialFunctions ?? [],
      scenes: row.scenes ?? rawCond.scenes ?? [],
      specialScenes: row.special_scenes ?? rawCond.specialScenes ?? [],
      cinematicSequence: row.cinematic_sequence,
      implementationStatus: row.implementation_status,
      createdAt: row.created_at ?? new Date().toISOString(),
      updatedAt: row.updated_at ?? new Date().toISOString()
    };
  }

  // ==========================================
  // Tool 4: Live Ops & Telemetry Dashboard (H4R-249 Part A) [OWNER ONLY]
  // ==========================================
  async getGlobalUsersPage(options: {
    search?: string;
    role?: string;
    limit?: number;
    offset?: number;
    liveOnly?: boolean;
  } = {}): Promise<{ users: GlobalUserRecord[]; total: number; limit: number; offset: number }> {
    const search = (options.search ?? '').trim();
    const role = (options.role ?? 'all').trim().toLowerCase();
    const limit = Math.min(Math.max(Number(options.limit) || 50, 1), 100);
    const offset = Math.max(Number(options.offset) || 0, 0);

    const conditions: string[] = ['1=1'];
    const params: unknown[] = [];

    if (search) {
      params.push(`%${search}%`);
      conditions.push(`(p.display_name ilike $${params.length} or u.email ilike $${params.length} or p.account_id::text ilike $${params.length})`);
    }
    if (role === 'owner') {
      conditions.push('p.is_owner = true');
    } else if (role === 'banned') {
      conditions.push('p.is_banned = true');
    } else if (role === 'muted') {
      conditions.push('p.is_muted = true');
    } else if (role === 'admin' || role === 'gamemaster' || role === 'user') {
      params.push(role);
      conditions.push(`p.role = $${params.length}`);
    }

    const whereClause = conditions.join(' and ');

    try {
      const countRes = await this.db.query(
        `select count(*)::int as total
         from public.player_profiles p
         left join public.user_credentials u on u.account_id = p.account_id
         where ${whereClause}`,
        params
      );

      const queryParams = [...params, limit, offset];
      const res = await this.db.query(
        `select p.account_id, p.display_name, p.role, p.is_owner, p.is_banned, p.is_muted, p.created_at,
                coalesce(w.balance, 0)::text as coins, u.email,
                s.last_seen_at, coalesce(s.active_session_count, 0)::int as active_session_count
         from public.player_profiles p
         left join public.coin_accounts w on w.account_id = p.account_id
         left join public.user_credentials u on u.account_id = p.account_id
         left join (
           select account_id, max(last_seen_at) as last_seen_at, count(*)::int as active_session_count
           from public.app_sessions
           where expires_at > now() and absolute_expires_at > now()
           group by account_id
         ) s on s.account_id = p.account_id
         where ${whereClause}
         order by p.is_owner desc, p.created_at desc
         limit $${queryParams.length - 1} offset $${queryParams.length}`,
        queryParams
      );

      if (res.rows.length === 0 && !options.liveOnly) {
        const preview = this.filterInMemoryUsers(search, role);
        return { users: preview.slice(offset, offset + limit), total: preview.length, limit, offset };
      }

      const users: GlobalUserRecord[] = res.rows.map(row => {
        const activeSessionCount = Number(row.active_session_count ?? 0);
        return {
          accountId: row.account_id,
          displayName: row.display_name,
          email: row.email ?? undefined,
          role: row.role ?? 'user',
          isOwner: Boolean(row.is_owner),
          isBanned: Boolean(row.is_banned),
          isMuted: Boolean(row.is_muted),
          coins: row.coins ?? '0',
          createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
          activeSessionCount: row.is_banned ? 0 : activeSessionCount,
          activeSession: !row.is_banned && activeSessionCount > 0 ? {
            tokenHash: 'active',
            lastSeenAt: row.last_seen_at ? new Date(row.last_seen_at).toISOString() : new Date().toISOString(),
            socketConnected: true
          } : undefined
        };
      });

      const total = Number(countRes.rows[0]?.total ?? users.length);
      return { users, total, limit, offset };
    } catch {
      if (options.liveOnly) {
        throw new AdminError('liveops_db_unavailable', 503);
      }
      const preview = this.filterInMemoryUsers(search, role);
      return { users: preview.slice(offset, offset + limit), total: preview.length, limit, offset };
    }
  }

  private filterInMemoryUsers(search: string, role: string): GlobalUserRecord[] {
    let list = Array.from(this.inMemoryUsers.values());
    if (role === 'owner') list = list.filter(u => u.isOwner);
    else if (role === 'banned') list = list.filter(u => u.isBanned);
    else if (role === 'muted') list = list.filter(u => u.isMuted);
    else if (role !== 'all') list = list.filter(u => u.role.toLowerCase() === role);

    if (search) {
      const q = search.toLowerCase();
      list = list.filter(u =>
        u.displayName.toLowerCase().includes(q) ||
        (u.email && u.email.toLowerCase().includes(q)) ||
        u.accountId.toLowerCase().includes(q)
      );
    }
    return list;
  }

  async getGlobalUsers(search = '', limit = 50, offset = 0): Promise<GlobalUserRecord[]> {
    const page = await this.getGlobalUsersPage({ search, limit, offset, liveOnly: false });
    return page.users;
  }

  async getUserModerationSnapshot(accountId: string): Promise<{
    accountId: string;
    displayName: string;
    role: UserRole;
    isOwner: boolean;
    isBanned: boolean;
    isMuted: boolean;
  } | null> {
    const res = await this.db.query(
      `select account_id, display_name, role, is_owner, is_banned, is_muted
       from public.player_profiles where account_id = $1 limit 1`,
      [accountId]
    );
    const row = res.rows[0];
    if (!row) return null;
    return {
      accountId: row.account_id,
      displayName: row.display_name,
      role: row.role ?? 'user',
      isOwner: Boolean(row.is_owner),
      isBanned: Boolean(row.is_banned),
      isMuted: Boolean(row.is_muted),
    };
  }

  async updateUserRoleAndStatus(
    accountId: string,
    updates: { role?: UserRole; isOwner?: boolean; isBanned?: boolean; isMuted?: boolean },
    actorAccountId?: string
  ): Promise<void> {
    if (updates.isBanned === true && actorAccountId && accountId === actorAccountId) {
      throw new AdminError('cannot_ban_self', 400);
    }

    await this.db.transaction(async tx => {
      if (updates.isOwner === false) {
        const remainingOwners = await tx.query(
          `select count(*)::int as owners from public.player_profiles where is_owner = true and account_id <> $1`,
          [accountId]
        );
        if (Number(remainingOwners.rows[0]?.owners ?? 0) === 0) {
          throw new AdminError('last_owner_required', 409);
        }
      }

      const account = await tx.query(
        `update public.player_profiles
         set role = coalesce($2, role), is_owner = coalesce($3, is_owner),
             is_banned = coalesce($4, is_banned), is_muted = coalesce($5, is_muted), updated_at = now()
         where account_id = $1 returning account_id`,
        [accountId, updates.role ?? null, updates.isOwner ?? null, updates.isBanned ?? null, updates.isMuted ?? null]
      );
      if (!account.rows.length) throw new AdminError('account_not_found', 404);
    });
  }

  async forceLogoutUser(accountId: string): Promise<{ revokedSessions: number }> {
    const profileCheck = await this.db.query(
      'select account_id from public.player_profiles where account_id = $1 limit 1',
      [accountId]
    );
    if (!profileCheck.rows.length) throw new AdminError('account_not_found', 404);
    const deleted = await this.db.query(
      'delete from public.app_sessions where account_id = $1 returning token_hash',
      [accountId]
    );
    return { revokedSessions: deleted.rows.length };
  }

  async getAuditLogs(options: {
    toolSource?: AdminAuditLogRecord['toolSource'] | 'all';
    limit?: number;
    offset?: number;
  } = {}): Promise<{ logs: AdminAuditLogRecord[]; total: number; limit: number; offset: number }> {
    const toolSource = options.toolSource && options.toolSource !== 'all' ? options.toolSource : undefined;
    const limit = Math.min(Math.max(Number(options.limit) || 50, 1), 100);
    const offset = Math.max(Number(options.offset) || 0, 0);

    const params: unknown[] = [];
    let where = '1=1';
    if (toolSource) {
      params.push(toolSource);
      where = `l.tool_source = $${params.length}`;
    }

    const countRes = await this.db.query(
      `select count(*)::int as total from public.admin_audit_logs l where ${where}`,
      params
    );
    const queryParams = [...params, limit, offset];
    const res = await this.db.query(
      `select l.id, l.actor_id, p.display_name as actor_display_name, l.tool_source, l.action, l.target_id,
              l.before_state, l.after_state, l.created_at
       from public.admin_audit_logs l
       left join public.player_profiles p on p.account_id = l.actor_id
       where ${where}
       order by l.created_at desc
       limit $${queryParams.length - 1} offset $${queryParams.length}`,
      queryParams
    );

    return {
      logs: res.rows.map(row => ({
        id: row.id,
        actorId: row.actor_id,
        actorDisplayName: row.actor_display_name ?? undefined,
        toolSource: row.tool_source,
        action: row.action,
        targetId: row.target_id ?? undefined,
        beforeState: row.before_state ?? undefined,
        afterState: row.after_state ?? undefined,
        createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString()
      })),
      total: Number(countRes.rows[0]?.total ?? res.rows.length),
      limit,
      offset
    };
  }

  async pruneExpiredAuthState(): Promise<{ prunedSessions: number; prunedTokens: number; prunedFlows: number }> {
    return this.db.transaction(async tx => {
      const sessions = await tx.query(
        'delete from public.app_sessions where expires_at <= now() or absolute_expires_at <= now() returning token_hash'
      );
      const tokens = await tx.query(
        'delete from public.auth_tokens where expires_at <= now() returning token_hash'
      );
      let prunedFlows = 0;
      try {
        const flows = await tx.query(
          'delete from public.discord_link_flows where expires_at <= now() returning state_hash'
        );
        prunedFlows = flows.rows.length;
      } catch {
        // Older test DB schemas without discord_link_flows can still prune sessions and tokens.
      }
      return {
        prunedSessions: sessions.rows.length,
        prunedTokens: tokens.rows.length,
        prunedFlows
      };
    });
  }

  private sampleCpuPercent(): number {
    const now = Date.now();
    let cpuPercent = 0;
    if (this.lastCpuUsage) {
      const currentUsage = process.cpuUsage(this.lastCpuUsage);
      const elapsedMs = Math.max(1, now - this.lastCpuTimeMs);
      const totalCpuMs = (currentUsage.user + currentUsage.system) / 1000;
      const rawPct = (totalCpuMs / elapsedMs) * 100;
      cpuPercent = Math.min(100, Math.max(0, Math.round(rawPct * 10) / 10));
    }
    this.lastCpuUsage = process.cpuUsage();
    this.lastCpuTimeMs = now;
    return cpuPercent;
  }

  getServerMetrics(): LiveOpsServerMetrics {
    const mem = process.memoryUsage();
    const tick = this.telemetry.getTickStats();

    return {
      serverTime: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      targetTickRateHz: tick.targetTickRateHz,
      actualTickRateHz: tick.actualTickRateHz,
      tickDriftMs: tick.tickDriftMs,
      telemetrySource: tick.telemetrySource,
      ...(tick.eventLoopLagMs ? { eventLoopLagMs: tick.eventLoopLagMs } : {}),
      cpuPercent: this.sampleCpuPercent(),
      memory: {
        heapUsedMb: Math.round(mem.heapUsed / (1024 * 1024) * 10) / 10,
        heapTotalMb: Math.round(mem.heapTotal / (1024 * 1024) * 10) / 10,
        rssMb: Math.round(mem.rss / (1024 * 1024) * 10) / 10,
        externalMb: Math.round(mem.external / (1024 * 1024) * 10) / 10
      },
      activeRooms: this.telemetry.getRegisteredRoomBaselines(),
      totalConnections: 0
    };
  }

  async getLiveServerMetrics(): Promise<LiveOpsServerMetrics> {
    const base = this.getServerMetrics();
    const { activeRooms, totalConnections } = await this.telemetry.collectRoomMetrics();

    let dbStatus = {
      connected: false,
      engine: 'unavailable',
      activeSessions: 0,
      registeredAccounts: 0,
      auditLogCount: 0
    };

    try {
      const res = await this.db.query(`
        select
          (select count(*)::int from public.player_profiles) as registered_accounts,
          (select count(*)::int from public.app_sessions where expires_at > now() and absolute_expires_at > now()) as active_sessions,
          (select count(*)::int from public.admin_audit_logs) as audit_log_count
      `);
      const row = res.rows[0] ?? {};
      const dbUrl = process.env.DATABASE_URL?.trim() ?? '';
      dbStatus = {
        connected: true,
        engine: dbUrl.startsWith('postgres://') || dbUrl.startsWith('postgresql://') ? 'PostgreSQL' : 'PGlite',
        activeSessions: Number(row.active_sessions ?? 0),
        registeredAccounts: Number(row.registered_accounts ?? 0),
        auditLogCount: Number(row.audit_log_count ?? 0)
      };
    } catch {
      // Leave dbStatus.connected as false when DB metrics query fails.
    }

    return {
      ...base,
      dbStatus,
      activeRooms,
      totalConnections
    };
  }

  // ==========================================
  // Tool 5: Ads-Management (H4R-249 Part B) [OWNER ONLY]
  // ==========================================
  getAdServices(): ConnectedAdService[] {
    return [...DEFAULT_CONNECTED_AD_SERVICES];
  }

  getAdPlacements(): AdPlacementLocation[] {
    return [...DEFAULT_AD_PLACEMENTS];
  }

  async getCampaigns(placement?: string, status?: string): Promise<AdCampaignRecord[]> {
    try {
      let query = `select * from public.ad_campaigns where 1=1`;
      const params: unknown[] = [];
      if (placement && placement !== 'all') {
        params.push(placement);
        query += ` and placement = $${params.length}`;
      }
      if (status && status !== 'all') {
        params.push(status);
        query += ` and status = $${params.length}`;
      }
      query += ` order by updated_at desc`;
      const res = await this.db.query(query, params);
      if (res.rows.length === 0 && !placement && !status) {
        return Array.from(this.inMemoryCampaigns.values());
      }
      return res.rows.map(row => this.mapCampaignRow(row));
    } catch {
      let list = Array.from(this.inMemoryCampaigns.values());
      if (placement && placement !== 'all') {
        list = list.filter(c => c.placement === placement);
      }
      if (status && status !== 'all') {
        list = list.filter(c => c.status === status);
      }
      return list;
    }
  }

  async getCampaign(id: string): Promise<AdCampaignRecord | null> {
    try {
      const res = await this.db.query(`select * from public.ad_campaigns where id = $1 limit 1`, [id]);
      if (res.rows.length) return this.mapCampaignRow(res.rows[0]);
    } catch {}
    return this.inMemoryCampaigns.get(id) ?? null;
  }

  async upsertCampaign(campaign: Partial<AdCampaignRecord> & { name: string; placement: AdCampaignRecord['placement']; adMediaUrl: string }): Promise<AdCampaignRecord> {
    const id = campaign.id ?? `camp-${Date.now()}`;
    const newCamp: AdCampaignRecord = {
      id,
      name: campaign.name,
      placement: campaign.placement,
      targetLocation: campaign.targetLocation ?? 'valentine_all',
      adMediaUrl: campaign.adMediaUrl,
      status: campaign.status ?? 'review',
      rotationWeight: campaign.rotationWeight ?? 1,
      impressionsCount: campaign.impressionsCount ?? 0,
      clicksCount: campaign.clicksCount ?? 0,
      budgetTotal: Number(campaign.budgetTotal ?? 0),
      budgetSpent: Number(campaign.budgetSpent ?? 0),
      createdAt: campaign.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    this.inMemoryCampaigns.set(id, newCamp);

    try {
      const res = await this.db.query(
        `insert into public.ad_campaigns (name, placement, target_location, ad_media_url, status, rotation_weight, budget_total, budget_spent, updated_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8, now())
         returning *`,
        [
          newCamp.name,
          newCamp.placement,
          newCamp.targetLocation,
          newCamp.adMediaUrl,
          newCamp.status,
          newCamp.rotationWeight,
          newCamp.budgetTotal,
          newCamp.budgetSpent
        ]
      );
      if (res.rows.length) {
        const row = res.rows[0];
        const mapped = this.mapCampaignRow(row);
        this.inMemoryCampaigns.set(mapped.id, mapped);
        return mapped;
      }
      return newCamp;
    } catch {
      return newCamp;
    }
  }

  async patchCampaign(id: string, updates: Partial<AdCampaignRecord>): Promise<AdCampaignRecord> {
    const current = await this.getCampaign(id);
    if (!current) throw new AdminError('campaign_not_found', 404);

    const merged: AdCampaignRecord = {
      ...current,
      ...updates,
      updatedAt: new Date().toISOString()
    };
    this.inMemoryCampaigns.set(id, merged);

    try {
      const res = await this.db.query(
        `update public.ad_campaigns set
           name = coalesce($2, name),
           placement = coalesce($3, placement),
           target_location = coalesce($4, target_location),
           ad_media_url = coalesce($5, ad_media_url),
           status = coalesce($6, status),
           rotation_weight = coalesce($7, rotation_weight),
           budget_total = coalesce($8, budget_total),
           budget_spent = coalesce($9, budget_spent),
           updated_at = now()
         where id = $1
         returning *`,
        [
          id,
          updates.name ?? null,
          updates.placement ?? null,
          updates.targetLocation ?? null,
          updates.adMediaUrl ?? null,
          updates.status ?? null,
          updates.rotationWeight ?? null,
          updates.budgetTotal !== undefined ? updates.budgetTotal : null,
          updates.budgetSpent !== undefined ? updates.budgetSpent : null
        ]
      );
      if (res.rows.length) {
        const mapped = this.mapCampaignRow(res.rows[0]);
        this.inMemoryCampaigns.set(id, mapped);
        return mapped;
      }
    } catch {}
    return merged;
  }

  async deleteCampaign(id: string): Promise<void> {
    this.inMemoryCampaigns.delete(id);
    try {
      await this.db.query(`delete from public.ad_campaigns where id = $1`, [id]);
    } catch {}
  }

  async getAdMetricsSummary(): Promise<AdMetricsSummary> {
    try {
      const res = await this.db.query(`
        select
          count(*)::int as total_campaigns,
          coalesce(sum(case when status = 'active' then 1 else 0 end), 0)::int as active_campaigns,
          coalesce(sum(impressions_count), 0)::bigint as total_impressions,
          coalesce(sum(clicks_count), 0)::bigint as total_clicks,
          coalesce(sum(budget_total), 0)::numeric as total_budget,
          coalesce(sum(budget_spent), 0)::numeric as total_spent
        from public.ad_campaigns
      `);
      const r = res.rows[0] ?? {};
      const totalBudget = Number(r.total_budget ?? 0);
      const totalSpent = Number(r.total_spent ?? 0);
      const totalImpressions = Number(r.total_impressions ?? 0);
      const totalClicks = Number(r.total_clicks ?? 0);

      if (totalBudget > 0 || totalImpressions > 0) {
        const remainingBudget = Math.max(0, totalBudget - totalSpent);
        const burnRatePct = totalBudget > 0 ? (totalSpent / totalBudget * 100).toFixed(1) + '%' : '0.0%';
        const overallCtr = totalImpressions > 0 ? (totalClicks / totalImpressions * 100).toFixed(2) + '%' : '0.00%';
        return {
          totalCampaigns: Number(r.total_campaigns ?? 0),
          activeCampaigns: Number(r.active_campaigns ?? 0),
          totalImpressions,
          totalClicks,
          totalBudget,
          totalSpent,
          remainingBudget,
          overallCtr,
          burnRatePct
        };
      }
    } catch {}

    const all = Array.from(this.inMemoryCampaigns.values());
    const totalCampaigns = all.length;
    const activeCampaigns = all.filter(c => c.status === 'active').length;
    let totalImpressions = 0;
    let totalClicks = 0;
    let totalBudget = 0;
    let totalSpent = 0;

    for (const c of all) {
      totalImpressions += c.impressionsCount;
      totalClicks += c.clicksCount;
      totalBudget += c.budgetTotal;
      totalSpent += c.budgetSpent;
    }

    const remainingBudget = Math.max(0, totalBudget - totalSpent);
    const burnRatePct = totalBudget > 0 ? (totalSpent / totalBudget * 100).toFixed(1) + '%' : '0.0%';
    const overallCtr = totalImpressions > 0 ? (totalClicks / totalImpressions * 100).toFixed(2) + '%' : '0.00%';

    return {
      totalCampaigns,
      activeCampaigns,
      totalImpressions,
      totalClicks,
      totalBudget,
      totalSpent,
      remainingBudget,
      overallCtr,
      burnRatePct
    };
  }

  private mapCampaignRow(row: any): AdCampaignRecord {
    return {
      id: row.id,
      name: row.name,
      placement: row.placement,
      targetLocation: row.target_location,
      adMediaUrl: row.ad_media_url,
      status: row.status,
      rotationWeight: Number(row.rotation_weight),
      impressionsCount: Number(row.impressions_count),
      clicksCount: Number(row.clicks_count),
      budgetTotal: Number(row.budget_total),
      budgetSpent: Number(row.budget_spent),
      createdAt: row.created_at ?? new Date().toISOString(),
      updatedAt: row.updated_at ?? new Date().toISOString()
    };
  }

  // ==========================================
  // Audit Trail
  // ==========================================
  async recordAuditLog(log: {
    actorId: string;
    toolSource: AdminAuditLogRecord['toolSource'];
    action: string;
    targetId?: string;
    beforeState?: unknown;
    afterState?: unknown;
  }): Promise<void> {
    await this.db.query(
      `insert into public.admin_audit_logs (actor_id, tool_source, action, target_id, before_state, after_state)
       values ($1, $2, $3, $4, $5::jsonb, $6::jsonb)`,
      [
        log.actorId,
        log.toolSource,
        log.action,
        log.targetId ?? null,
        log.beforeState ? JSON.stringify(log.beforeState) : null,
        log.afterState ? JSON.stringify(log.afterState) : null
      ]
    );
  }
}
