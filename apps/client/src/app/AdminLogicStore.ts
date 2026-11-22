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

export const ADMIN_LOGIC_STORAGE_KEY = 'rdo-admin-logic-draft-v1';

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
  private listeners: AdminLogicStoreListener[] = [];
  private apiBaseUrl: string;

  // History for Undo / Redo
  private history: Array<{
    nodes: GameLogicNode[];
    objects: GameObjectLogicDef[];
    npcSpawns: NpcSpawnConfig[];
    townSimulation: TownSimulationState;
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
    this.townSimulation = JSON.parse(JSON.stringify(sim));
    this.dirty = true;
    this.saveDraft();
    this.notify();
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

  public getDraftData(): Partial<AdminLogicDraftPayload> {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(ADMIN_LOGIC_STORAGE_KEY);
        if (raw) return JSON.parse(raw);
      }
    } catch {
      // ignore
    }
    return {
      nodes: this.nodes,
      objects: this.objects,
      npcSpawns: this.npcSpawns,
      snapshots: this.snapshots,
      townSimulation: this.townSimulation
    };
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

  // --- LocalStorage Draft Management ---
  public loadDraft(): boolean {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return false;
      const raw = window.localStorage.getItem(ADMIN_LOGIC_STORAGE_KEY);
      if (!raw) return false;

      const payload = JSON.parse(raw) as AdminLogicDraftPayload;
      if (payload && Array.isArray(payload.nodes) && Array.isArray(payload.objects) && Array.isArray(payload.npcSpawns)) {
        this.nodes = payload.nodes;
        this.objects = payload.objects;
        this.npcSpawns = payload.npcSpawns;
        if (Array.isArray(payload.snapshots) && payload.snapshots.length > 0) {
          this.snapshots = payload.snapshots;
        }
        if (payload.townSimulation) {
          this.townSimulation = JSON.parse(JSON.stringify(payload.townSimulation));
        }
        this.dirty = false;
        this.notify();
        return true;
      }
    } catch (err) {
      console.warn('[AdminLogicStore] Failed to read draft from localStorage:', err);
    }
    return false;
  }

  public saveDraft(data?: Partial<AdminLogicDraftPayload>): boolean {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return false;
      if (data) {
        if (data.nodes) this.nodes = data.nodes;
        if (data.objects) this.objects = data.objects;
        if (data.npcSpawns) this.npcSpawns = data.npcSpawns;
        if (data.snapshots) this.snapshots = data.snapshots;
        if (data.townSimulation) this.townSimulation = data.townSimulation;
      }
      const payload: AdminLogicDraftPayload = {
        version: 1,
        timestamp: new Date().toISOString(),
        nodes: this.nodes,
        objects: this.objects,
        npcSpawns: this.npcSpawns,
        snapshots: this.snapshots,
        townSimulation: this.townSimulation,
      };
      window.localStorage.setItem(ADMIN_LOGIC_STORAGE_KEY, JSON.stringify(payload));
      this.dirty = false;
      this.notify();
      return true;
    } catch (err) {
      console.error('[AdminLogicStore] Failed to save draft to localStorage:', err);
      return false;
    }
  }

  public clearDraft(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(ADMIN_LOGIC_STORAGE_KEY);
      }
    } catch (err) {
      console.warn('[AdminLogicStore] Failed to clear draft from localStorage:', err);
    }
    this.dirty = false;
    this.notify();
  }

  // --- State Mutators ---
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

  public resetToDefaults(): void {
    this.nodes = JSON.parse(JSON.stringify(DEFAULT_GAME_LOGIC_NODES));
    this.objects = JSON.parse(JSON.stringify(DEFAULT_GAME_OBJECTS));
    this.npcSpawns = JSON.parse(JSON.stringify(DEFAULT_NPC_SPAWNS));
    this.townSimulation = JSON.parse(JSON.stringify(DEFAULT_TOWN_SIMULATION_STATE));
    this.clearDraft();
    this.markDirty();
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
    const data = target.snapshotData as any;
    if (Array.isArray(data?.nodes)) {
      this.nodes = JSON.parse(JSON.stringify(data.nodes));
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
      townSimulation: JSON.parse(JSON.stringify(this.townSimulation))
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
    if (state.townSimulation) {
      this.townSimulation = JSON.parse(JSON.stringify(state.townSimulation));
    }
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
    if (state.townSimulation) {
      this.townSimulation = JSON.parse(JSON.stringify(state.townSimulation));
    }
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
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ graphId: 'main_game_loop', nodes: this.nodes }),
        }).catch(() => null),
        fetch(`${this.apiBaseUrl}/objects`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ objects: this.objects }),
        }).catch(() => null),
        fetch(`${this.apiBaseUrl}/npc-spawns`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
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
