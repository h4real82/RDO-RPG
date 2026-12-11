import {
  type GameLogicNode,
  type GameObjectLogicDef,
  type NpcSpawnConfig,
  type LogicSnapshot,
  type TownSimulationState,
  DEFAULT_GAME_LOGIC_NODES,
  DEFAULT_GAME_OBJECTS,
  DEFAULT_NPC_SPAWNS,
  DEFAULT_TOWN_SIMULATION_STATE,
  findCyclePath,
} from '@rdo-rpg/shared';
import {
  ADMIN_LOGIC_DRAFT_VERSION,
  decodeAdminLogicDraft,
  isSavedLogicNodeList,
  readCorruptDrafts,
} from './AdminLogicDraftValidation';

export const ADMIN_LOGIC_STORAGE_KEY = 'rdo-admin-logic-draft-v1';
const BACKUP_KEY = ADMIN_LOGIC_STORAGE_KEY + ':last-valid';
const LEGACY_KEY = ADMIN_LOGIC_STORAGE_KEY + ':legacy';
const QUARANTINE_KEY = ADMIN_LOGIC_STORAGE_KEY + ':quarantine';

export interface AdminLogicRecovery {
  raw: string;
  canRestore: boolean;
}

export interface AdminLogicDraftPayload {
  version: number;
  timestamp: string;
  nodes: GameLogicNode[];
  objects: GameObjectLogicDef[];
  npcSpawns: NpcSpawnConfig[];
  snapshots?: LogicSnapshot[];
  townSimulation?: TownSimulationState;
}

export type AdminLogicStoreListener = () => void;

export class AdminLogicStore {
  private static instance?: AdminLogicStore;

  public static getInstance(options?: any): AdminLogicStore {
    if (!AdminLogicStore.instance) {
      AdminLogicStore.instance = new AdminLogicStore(options);
    }
    return AdminLogicStore.instance;
  }

  private nodes: GameLogicNode[] = [];
  private objects: GameObjectLogicDef[] = [];
  private npcSpawns: NpcSpawnConfig[] = [];
  private snapshots: LogicSnapshot[] = [];
  private townSimulation: TownSimulationState;
  private dirty = false;
  private persistedDraft = false;
  private recovery: AdminLogicRecovery | null = null;
  private listeners: AdminLogicStoreListener[] = [];
  private apiBaseUrl: string;

  // History for Undo / Redo
  private history: Array<{
    nodes: GameLogicNode[];
    objects: GameObjectLogicDef[];
    npcSpawns: NpcSpawnConfig[];
    snapshots: LogicSnapshot[];
  }> = [];
  private historyIndex = -1;

  constructor(options: {
    apiBaseUrl?: string;
    initialNodes?: GameLogicNode[];
    initialObjects?: GameObjectLogicDef[];
    initialNpcSpawns?: NpcSpawnConfig[];
    initialSnapshots?: LogicSnapshot[];
    initialTownSimulation?: TownSimulationState;
    autoLoadDraft?: boolean;
  } = {}) {
    this.apiBaseUrl = options.apiBaseUrl ?? '/api/admin/logic';

    // 1. Initial State from options or defaults
    this.nodes = JSON.parse(JSON.stringify(options.initialNodes ?? DEFAULT_GAME_LOGIC_NODES));
    this.objects = JSON.parse(JSON.stringify(options.initialObjects ?? DEFAULT_GAME_OBJECTS));
    this.npcSpawns = JSON.parse(JSON.stringify(options.initialNpcSpawns ?? DEFAULT_NPC_SPAWNS));
    this.townSimulation = JSON.parse(JSON.stringify(options.initialTownSimulation ?? DEFAULT_TOWN_SIMULATION_STATE));
    this.snapshots = options.initialSnapshots ? [...options.initialSnapshots] : [
      {
        id: 'snp-default-01',
        graphId: 'main_game_loop',
        versionTag: 'v1.0-release-baseline',
        snapshotData: { nodeCount: this.nodes.length, nodes: this.nodes },
        createdAt: '2026-11-18T12:00:00.000Z'
      }
    ];

    // 2. Check localStorage draft if enabled
    if (options.autoLoadDraft !== false) {
      this.loadDraft();
    }

    this.pushHistory();
  }

  // --- Getters ---
  public getTownSimulation(): TownSimulationState {
    return this.townSimulation;
  }

  public setTownSimulation(sim: TownSimulationState): void {
    this.townSimulation = structuredClone(sim);
    if (this.dirty || !this.saveDraft()) this.notify();
  }
  public getNodes(): GameLogicNode[] {
    return this.nodes;
  }

  public getNode(id: string): GameLogicNode | undefined {
    return this.nodes.find(n => n.id === id);
  }

  public getObjects(): GameObjectLogicDef[] {
    return this.objects;
  }

  public getObject(idOrAssetId: string): GameObjectLogicDef | undefined {
    return this.objects.find(o => o.id === idOrAssetId || o.assetId === idOrAssetId);
  }

  public getNpcSpawns(): NpcSpawnConfig[] {
    return this.npcSpawns;
  }

  public getNpcSpawn(npcKey: string): NpcSpawnConfig | undefined {
    return this.npcSpawns.find(n => n.npcKey === npcKey || n.id === npcKey);
  }

  public getSnapshots(): LogicSnapshot[] {
    return this.snapshots;
  }

  public isDirty(): boolean {
    return this.dirty;
  }

  public getIsDirty(): boolean {
    return this.dirty;
  }

  public getDraftData(): AdminLogicDraftPayload {
    return this.draftPayload();
  }

  public hasLocalDraft(): boolean {
    return this.persistedDraft;
  }

  public getRecovery(): Readonly<AdminLogicRecovery> | null {
    return this.recovery;
  }

  public getRecoveryArchive(): string[] {
    const pending = this.recovery ? [this.recovery.raw] : [];
    try {
      return [...new Set([...pending, ...readCorruptDrafts(window.localStorage, QUARANTINE_KEY)])];
    } catch {
      return pending;
    }
  }

  // --- Subscriptions ---
  public subscribe(listener: AdminLogicStoreListener): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch (err) {
        console.error('[AdminLogicStore] Listener error:', err);
      }
    }
  }

  private draftPayload(data?: Partial<AdminLogicDraftPayload>): AdminLogicDraftPayload {
    return {
      version: ADMIN_LOGIC_DRAFT_VERSION,
      timestamp: new Date().toISOString(),
      nodes: data?.nodes ?? this.nodes,
      objects: data?.objects ?? this.objects,
      npcSpawns: data?.npcSpawns ?? this.npcSpawns,
      snapshots: data?.snapshots ?? this.snapshots,
      townSimulation: data?.townSimulation ?? this.townSimulation,
    };
  }

  private installDraft(payload: AdminLogicDraftPayload): void {
    this.nodes = payload.nodes;
    this.objects = payload.objects;
    this.npcSpawns = payload.npcSpawns;
    if (payload.snapshots) this.snapshots = payload.snapshots;
    if (payload.townSimulation) this.townSimulation = payload.townSimulation;
    this.persistedDraft = true;
    this.recovery = null;
    this.dirty = false;
  }

  private flagRecovery(storage: Storage, raw: string): void {
    const backup = storage.getItem(BACKUP_KEY);
    this.recovery = { raw, canRestore: backup !== null && decodeAdminLogicDraft(backup) !== null };
  }

  private quarantine(storage: Storage, ...rawDrafts: string[]): void {
    const archive = readCorruptDrafts(storage, QUARANTINE_KEY);
    if (rawDrafts.every(raw => archive.includes(raw))) return;
    storage.setItem(QUARANTINE_KEY, JSON.stringify([...new Set([...archive, ...rawDrafts])]));
  }

  public loadDraft(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      const storage = window.localStorage;
      const raw = storage.getItem(ADMIN_LOGIC_STORAGE_KEY);
      if (raw === null) {
        this.recovery = null;
        this.persistedDraft = false;
        return false;
      }
      const payload = decodeAdminLogicDraft(raw);
      if (!payload) {
        this.flagRecovery(storage, raw);
        return false;
      }
      this.installDraft(payload);
      if (payload.version === 1) {
        // The pre-simulation draft and the first town draft were both version 1.
        if (storage.getItem(LEGACY_KEY) === null) storage.setItem(LEGACY_KEY, raw);
        this.backUpDraft(storage, raw);
        storage.setItem(ADMIN_LOGIC_STORAGE_KEY, JSON.stringify({ ...payload, version: ADMIN_LOGIC_DRAFT_VERSION }));
      }
      this.notify();
      return true;
    } catch (error) {
      console.warn('[AdminLogicStore] Failed to load or migrate draft:', error);
      return this.persistedDraft;
    }
  }

  public saveDraft(data?: Partial<AdminLogicDraftPayload>): boolean {
    if (typeof window === 'undefined' || this.recovery) return false;
    try {
      const storage = window.localStorage;
      const current = storage.getItem(ADMIN_LOGIC_STORAGE_KEY);
      if (current !== null && !decodeAdminLogicDraft(current)) {
        this.flagRecovery(storage, current);
        this.notify();
        return false;
      }
      const raw = JSON.stringify(this.draftPayload(data));
      const payload = decodeAdminLogicDraft(raw);
      if (!payload) return false;
      if (current !== null) this.backUpDraft(storage, current);
      storage.setItem(ADMIN_LOGIC_STORAGE_KEY, raw);
      this.installDraft(payload);
      this.notify();
      return true;
    } catch (error) {
      console.error('[AdminLogicStore] Failed to save draft:', error);
      return false;
    }
  }

  public recoverDraft(action: 'restore' | 'restart'): boolean {
    const pending = this.recovery;
    if (typeof window === 'undefined' || !pending) return false;
    try {
      const storage = window.localStorage;
      if (storage.getItem(ADMIN_LOGIC_STORAGE_KEY) !== pending.raw) {
        this.loadDraft();
        return false;
      }
      const rawBackup = storage.getItem(BACKUP_KEY);
      const backup = rawBackup === null ? null : decodeAdminLogicDraft(rawBackup);
      if (action === 'restore' && !backup) return false;
      const fresh = this.draftPayload({
        nodes: DEFAULT_GAME_LOGIC_NODES,
        objects: DEFAULT_GAME_OBJECTS,
        npcSpawns: DEFAULT_NPC_SPAWNS,
        snapshots: [],
        townSimulation: DEFAULT_TOWN_SIMULATION_STATE,
      });
      const raw = JSON.stringify({ ...(action === 'restore' ? backup : fresh), version: ADMIN_LOGIC_DRAFT_VERSION });
      const payload = decodeAdminLogicDraft(raw);
      if (!payload) return false;

      this.quarantine(storage, pending.raw, ...(rawBackup !== null && !backup ? [rawBackup] : []));
      storage.setItem(ADMIN_LOGIC_STORAGE_KEY, raw);
      this.installDraft(payload);
      this.history = [];
      this.historyIndex = -1;
      this.pushHistory();
      this.notify();
      return true;
    } catch (error) {
      console.warn('[AdminLogicStore] Failed to recover draft:', error);
      return false;
    }
  }

  private backUpDraft(storage: Storage, raw: string): void {
    const backup = storage.getItem(BACKUP_KEY);
    if (backup !== null && !decodeAdminLogicDraft(backup)) this.quarantine(storage, backup);
    storage.setItem(BACKUP_KEY, raw);
  }

  public clearDraft(): boolean {
    if (typeof window === 'undefined' || this.recovery) return false;
    try {
      const storage = window.localStorage;
      const raw = storage.getItem(ADMIN_LOGIC_STORAGE_KEY);
      if (raw !== null && !decodeAdminLogicDraft(raw)) {
        this.flagRecovery(storage, raw);
        this.notify();
        return false;
      }
      if (raw !== null) this.backUpDraft(storage, raw);
      storage.removeItem(ADMIN_LOGIC_STORAGE_KEY);
      this.persistedDraft = false;
    } catch (error) {
      console.warn('[AdminLogicStore] Failed to clear draft:', error);
      return false;
    }
    this.dirty = false;
    this.notify();
    return true;
  }

  // --- State Mutators ---
  public stageDraft(data: Partial<Pick<AdminLogicDraftPayload, 'nodes' | 'objects' | 'npcSpawns' | 'snapshots'>>): void {
    if (data.nodes) this.nodes = structuredClone(data.nodes);
    if (data.objects) this.objects = structuredClone(data.objects);
    if (data.npcSpawns) this.npcSpawns = structuredClone(data.npcSpawns);
    if (data.snapshots) this.snapshots = structuredClone(data.snapshots);
    this.markDirty();
  }

  public markDirty(): void {
    this.dirty = true;
    this.pushHistory();
    this.notify();
  }

  public saveNode(node: GameLogicNode): void {
    const idx = this.nodes.findIndex(n => n.id === node.id);
    if (idx >= 0) {
      this.nodes[idx] = { ...node };
    } else {
      this.nodes.push({ ...node });
    }
    this.markDirty();
  }

  public deleteNode(nodeId: string): void {
    this.nodes = this.nodes.filter(n => n.id !== nodeId);
    // Also remove connections to this node
    for (const n of this.nodes) {
      if (n.connections) {
        n.connections = n.connections.filter(c => c.targetNodeId !== nodeId);
      }
    }
    this.markDirty();
  }

  public saveObject(obj: GameObjectLogicDef): void {
    const idx = this.objects.findIndex(o => o.id === obj.id);
    if (idx >= 0) {
      this.objects[idx] = { ...obj };
    } else {
      this.objects.push({ ...obj });
    }
    this.markDirty();
  }

  public saveNpcSpawn(npc: NpcSpawnConfig): void {
    const idx = this.npcSpawns.findIndex(n => n.npcKey === npc.npcKey);
    if (idx >= 0) {
      this.npcSpawns[idx] = { ...npc };
    } else {
      this.npcSpawns.push({ ...npc });
    }
    this.markDirty();
  }

  public resetToDefaults(): boolean {
    if (!this.clearDraft()) return false;
    this.nodes = JSON.parse(JSON.stringify(DEFAULT_GAME_LOGIC_NODES));
    this.objects = JSON.parse(JSON.stringify(DEFAULT_GAME_OBJECTS));
    this.npcSpawns = JSON.parse(JSON.stringify(DEFAULT_NPC_SPAWNS));
    this.townSimulation = JSON.parse(JSON.stringify(DEFAULT_TOWN_SIMULATION_STATE));
    this.markDirty();
    return true;
  }

  // --- Cycle Detection & Validation ---
  public validateCycles(): { hasCycle: boolean; cycle: string[] | null } {
    const cycle = findCyclePath(this.nodes);
    return { hasCycle: cycle !== null, cycle };
  }

  // --- Snapshots ---
  public addSnapshot(versionTag: string, notes?: string): LogicSnapshot {
    const newSnapshot: LogicSnapshot = {
      id: `snp-${Date.now()}`,
      graphId: 'main_game_loop',
      versionTag,
      snapshotData: {
        nodeCount: this.nodes.length,
        nodes: JSON.parse(JSON.stringify(this.nodes)),
        notes: notes ?? 'Manuell erstellter Stand'
      },
      createdAt: new Date().toISOString()
    };
    this.snapshots.unshift(newSnapshot);
    this.markDirty();
    return newSnapshot;
  }

  public restoreSnapshot(versionTag: string): boolean {
    const target = this.snapshots.find(s => s.versionTag === versionTag);
    if (!target) return false;
    const data = target.snapshotData as { nodes?: unknown } | null;
    if (isSavedLogicNodeList(data?.nodes)) {
      this.nodes = structuredClone(data.nodes);
      this.markDirty();
      return true;
    }
    return false;
  }

  // --- Undo / Redo ---
  private pushHistory(): void {
    if (this.historyIndex < this.history.length - 1) {
      this.history = this.history.slice(0, this.historyIndex + 1);
    }
    this.history.push({
      nodes: JSON.parse(JSON.stringify(this.nodes)),
      objects: JSON.parse(JSON.stringify(this.objects)),
      npcSpawns: JSON.parse(JSON.stringify(this.npcSpawns)),
      snapshots: structuredClone(this.snapshots)
    });
    // Cap history length at 25
    if (this.history.length > 25) {
      this.history.shift();
    }
    this.historyIndex = this.history.length - 1;
  }

  public canUndo(): boolean {
    return this.historyIndex > 0;
  }

  public canRedo(): boolean {
    return this.historyIndex < this.history.length - 1;
  }

  public undo(): boolean {
    if (!this.canUndo()) return false;
    this.historyIndex--;
    const state = this.history[this.historyIndex];
    this.nodes = JSON.parse(JSON.stringify(state.nodes));
    this.objects = JSON.parse(JSON.stringify(state.objects));
    this.npcSpawns = JSON.parse(JSON.stringify(state.npcSpawns));
    this.snapshots = structuredClone(state.snapshots);
    this.dirty = true;
    this.notify();
    return true;
  }

  public redo(): boolean {
    if (!this.canRedo()) return false;
    this.historyIndex++;
    const state = this.history[this.historyIndex];
    this.nodes = JSON.parse(JSON.stringify(state.nodes));
    this.objects = JSON.parse(JSON.stringify(state.objects));
    this.npcSpawns = JSON.parse(JSON.stringify(state.npcSpawns));
    this.snapshots = structuredClone(state.snapshots);
    this.dirty = true;
    this.notify();
    return true;
  }

  // --- Backend Persistence Sync ---
  public async syncWithBackend(): Promise<{ success: boolean; error?: string }> {
    try {
      const payload = {
        nodes: this.nodes,
        objects: this.objects,
        spawns: this.npcSpawns,
      };

      const [nodesRes, objRes, npcRes] = await Promise.all([
        fetch(`${this.apiBaseUrl}/nodes`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'X-RDO-Request': '1' },
          body: JSON.stringify({ graphId: 'main_game_loop', nodes: this.nodes }),
        }).catch(() => null),
        fetch(`${this.apiBaseUrl}/objects`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'X-RDO-Request': '1' },
          body: JSON.stringify({ objects: this.objects }),
        }).catch(() => null),
        fetch(`${this.apiBaseUrl}/npc-spawns`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'X-RDO-Request': '1' },
          body: JSON.stringify({ spawns: this.npcSpawns }),
        }).catch(() => null),
      ]);

      const anyOk = Boolean((nodesRes && nodesRes.ok) || (objRes && objRes.ok) || (npcRes && npcRes.ok));
      if (anyOk) {
        this.saveDraft();
        this.dirty = false;
        this.notify();
        return { success: true };
      }
      return { success: false, error: 'Backend-Endpunkte nicht erreichbar oder Fehler gemeldet.' };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
  }
}
