import {
  type GameLogicNode,
  type GameObjectLogicDef,
  type LogicPropertyDef,
  type LogicPropertyTriggerDef,
  type LogicSnapshot,
  type NpcSpawnConfig,
  type NpcSpecialFunctionDef,
  type NpcPreferencesDef,
  type NpcSceneDef,
  type NpcSpecialSceneDef,
  type TownSimulationState,
  findCyclePath
} from '@rdo-rpg/shared';
import { AdminLogicStore } from './AdminLogicStore';
import { isSavedLogicNodeList } from './AdminLogicDraftValidation';
import { TownSimulationManager } from '../game/simulation/TownSimulationManager';

export function escapeHtml(str: unknown): string {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export type LogicConsoleTab = 'graph' | 'objects' | 'npc-spawns' | 'snapshots' | 'town-sim';

export interface AdminLogicConsoleOptions {
  initialAssetId?: string | null;
  initialNodeId?: string | null;
  initialTab?: LogicConsoleTab;
  onNavigate?: (screen: string, params?: Record<string, string>) => void;
  apiBaseUrl?: string;
  store?: AdminLogicStore;
  initialObjects?: GameObjectLogicDef[];
  initialNodes?: GameLogicNode[];
  initialNpcSpawns?: NpcSpawnConfig[];
  initialSnapshots?: LogicSnapshot[];
}

export class AdminLogicConsole {
  private container: HTMLElement;
  private activeTab: LogicConsoleTab = 'graph';
  private nodes: GameLogicNode[] = [];
  private objects: GameObjectLogicDef[] = [];
  private npcSpawns: NpcSpawnConfig[] = [];
  private snapshots: LogicSnapshot[] = [];

  private selectedNodeId: string | null = null;
  private selectedObjectId: string | null = null;
  private selectedNpcKey: string | null = null;

  private nodeTypeFilter: string = 'all';
  private nodeStatusFilter: string = 'all';
  private objectCategoryFilter: string = 'all';
  private objectStatusFilter: string = 'all';
  private searchQuery: string = '';

  private isSituationalContextActive: boolean = false;
  private simulatedActiveNodeIds: Set<string> = new Set();
  private cycleWarning: string | null = null;

  private feedbackMessage: string | null = null;
  private errorMessage: string | null = null;

  private onNavigate?: (screen: string, params?: Record<string, string>) => void;
  private apiBaseUrl: string;
  private disposed: boolean = false;
  private cleanupFns: (() => void)[] = [];

  private store: AdminLogicStore;
  private simManager: TownSimulationManager;
  private restoringSimulation = false;
  private activeModal: {
    type: 'node' | 'object' | 'npc';
    id: string;
    validationError?: string;
    validationSuccess?: string;
    draftValues?: Record<string, any>;
  } | null = null;

  constructor(container: HTMLElement, options: AdminLogicConsoleOptions = {}) {
    this.container = container;
    this.onNavigate = options.onNavigate;
    this.apiBaseUrl = options.apiBaseUrl ?? '/api/admin/logic';

    this.store = options.store ?? AdminLogicStore.getInstance();
    this.simManager = new TownSimulationManager(this.store.getTownSimulation(), { isolated: true });
    const draft = this.store.getDraftData();
    this.nodes = JSON.parse(JSON.stringify(options.initialNodes ?? draft.nodes));
    this.objects = JSON.parse(JSON.stringify(options.initialObjects ?? draft.objects));
    this.npcSpawns = JSON.parse(JSON.stringify(options.initialNpcSpawns ?? draft.npcSpawns));
    this.snapshots = structuredClone(options.initialSnapshots ?? draft.snapshots ?? []);

    if (options.initialTab) {
      this.activeTab = options.initialTab;
    }

    if (options.initialNodeId) {
      this.selectedNodeId = options.initialNodeId;
      this.activeTab = 'graph';
    } else if (this.nodes.length > 0) {
      this.selectedNodeId = this.nodes[0].id;
    }

    if (options.initialAssetId) {
      const match = this.objects.find(o => o.assetId === options.initialAssetId || o.id === options.initialAssetId);
      if (match) {
        this.selectedObjectId = match.id;
        if (!options.initialTab && !options.initialNodeId) {
          this.activeTab = 'objects';
        }
      }
    }
    if (!this.selectedObjectId && this.objects.length > 0) {
      this.selectedObjectId = this.objects[0].id;
    }

    if (this.npcSpawns.length > 0) {
      this.selectedNpcKey = this.npcSpawns[0].npcKey;
    }

    this.validateCycleState();

    const unsubSim = this.simManager.subscribe(state => {
      if (!this.restoringSimulation && !this.store.getRecovery()) this.store.setTownSimulation(state);
      if (!this.disposed && this.activeTab === 'town-sim') {
        this.render();
      }
    });
    this.cleanupFns.push(unsubSim);

    this.render();
    this.attachEventListeners();
    void this.loadBackendData(options.initialAssetId, options.initialNodeId);
  }

  public async loadBackendData(preserveAssetId?: string | null, preserveNodeId?: string | null): Promise<void> {
    if (this.store.hasLocalDraft() || this.store.getRecovery()) return;
    try {
      const [nodesRes, objectsRes, npcsRes, snapsRes] = await Promise.all([
        fetch(`${this.apiBaseUrl}/nodes?graphId=main_game_loop`, { credentials: 'same-origin' }).catch(() => null),
        fetch(`${this.apiBaseUrl}/objects`, { credentials: 'same-origin' }).catch(() => null),
        fetch(`${this.apiBaseUrl}/npc-spawns`, { credentials: 'same-origin' }).catch(() => null),
        fetch(`${this.apiBaseUrl}/snapshots?graphId=main_game_loop`, { credentials: 'same-origin' }).catch(() => null)
      ]);

      if (this.disposed || this.store.getIsDirty() || this.store.hasLocalDraft() || this.store.getRecovery()) return;
      if (nodesRes && nodesRes.ok) {
        const data = await nodesRes.json().catch(() => null);
        if (data && Array.isArray(data.nodes) && data.nodes.length > 0) {
          this.nodes = data.nodes;
        }
      }

      if (objectsRes && objectsRes.ok) {
        const data = await objectsRes.json().catch(() => null);
        if (data && Array.isArray(data.objects) && data.objects.length > 0) {
          this.objects = data.objects;
        }
      }

      if (npcsRes && npcsRes.ok) {
        const data = await npcsRes.json().catch(() => null);
        if (data && Array.isArray(data.spawns) && data.spawns.length > 0) {
          this.npcSpawns = data.spawns;
        }
      }

      if (snapsRes && snapsRes.ok) {
        const data = await snapsRes.json().catch(() => null);
        if (data && Array.isArray(data.snapshots) && data.snapshots.length > 0) {
          this.snapshots = data.snapshots;
        }
      }
    } catch {
      // Fallback already pre-seeded
    }

    if (preserveNodeId) {
      this.selectedNodeId = preserveNodeId;
    }
    if (preserveAssetId) {
      const match = this.objects.find(o => o.assetId === preserveAssetId || o.id === preserveAssetId);
      if (match) this.selectedObjectId = match.id;
    }

    this.validateCycleState();
    if (!this.disposed) {
      this.render();
    }
  }

  // ==========================================
  // Public State Queries & Setters (Test API)
  // ==========================================
  public getNodes(): GameLogicNode[] {
    return [...this.nodes];
  }

  public getObjects(): GameObjectLogicDef[] {
    return [...this.objects];
  }

  public getNpcSpawns(): NpcSpawnConfig[] {
    return [...this.npcSpawns];
  }

  public getSnapshots(): LogicSnapshot[] {
    return [...this.snapshots];
  }

  public getTownSimulationState(): TownSimulationState {
    return this.simManager.getState();
  }

  public getTownSimulationManager(): TownSimulationManager {
    return this.simManager;
  }

  public getActiveTab(): LogicConsoleTab {
    return this.activeTab;
  }

  public setActiveTab(tab: LogicConsoleTab): void {
    this.activeTab = tab;
    if (!this.disposed) this.render();
  }

  public selectNode(id: string): void {
    const node = this.nodes.find(n => n.id === id);
    if (node) {
      this.selectedNodeId = node.id;
      if (!this.disposed) this.render();
    }
  }

  public getSelectedNode(): GameLogicNode | null {
    return this.nodes.find(n => n.id === this.selectedNodeId) ?? null;
  }

  public selectObject(idOrAssetId: string): void {
    const obj = this.objects.find(o => o.id === idOrAssetId || o.assetId === idOrAssetId);
    if (obj) {
      this.selectedObjectId = obj.id;
      if (!this.disposed) this.render();
    }
  }

  public getSelectedObject(): GameObjectLogicDef | null {
    return this.objects.find(o => o.id === this.selectedObjectId) ?? null;
  }

  public selectNpc(npcKey: string): void {
    const npc = this.npcSpawns.find(n => n.npcKey === npcKey || n.id === npcKey);
    if (npc) {
      this.selectedNpcKey = npc.npcKey;
      if (!this.disposed) this.render();
    }
  }

  public getSelectedNpc(): NpcSpawnConfig | null {
    return this.npcSpawns.find(n => n.npcKey === this.selectedNpcKey) ?? null;
  }

  public toggleSituationalContext(): void {
    this.isSituationalContextActive = !this.isSituationalContextActive;
    if (!this.disposed) this.render();
  }

  public isSituationalContextActiveState(): boolean {
    return this.isSituationalContextActive;
  }

  public updatePropertyBounds(objectId: string, propertyKey: string, min: number, max: number): boolean {
    const obj = this.objects.find(o => o.id === objectId);
    if (!obj) return false;
    const prop = obj.properties.find(p => p.key === propertyKey);
    if (!prop) return false;

    if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) {
      this.errorMessage = `Ungültige Grenzwerte: Min (${min}) darf nicht größer sein als Max (${max})!`;
      if (!this.disposed) this.render();
      return false;
    }

    prop.min = min;
    prop.max = max;
    if (typeof prop.currentValue === 'number') {
      if (prop.currentValue < min) prop.currentValue = min;
      if (prop.currentValue > max) prop.currentValue = max;
    }

    this.store.stageDraft({ nodes: this.nodes, objects: this.objects, npcSpawns: this.npcSpawns });
    this.store.saveDraft();

    this.feedbackMessage = `Grenzwerte für "${prop.label}" erfolgreich aktualisiert: [${min} .. ${max}].`;
    this.errorMessage = null;

    // Send async backend patch
    void fetch(`${this.apiBaseUrl}/objects/${objectId}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-RDO-Request': '1' },
      body: JSON.stringify({ properties: obj.properties })
    }).catch(() => null);

    if (!this.disposed) this.render();
    return true;
  }

  public checkCycle(): { hasCycle: boolean; cycle: string[] | null } {
    const cycle = findCyclePath(this.nodes);
    return { hasCycle: cycle !== null, cycle };
  }

  public simulateTriggerFlow(startNodeId: string): string[] {
    const activated: string[] = [];
    const queue = [startNodeId];
    const visited = new Set<string>();

    while (queue.length > 0) {
      const curId = queue.shift()!;
      if (visited.has(curId)) continue;
      visited.add(curId);
      activated.push(curId);

      const node = this.nodes.find(n => n.id === curId);
      if (node && node.connections) {
        for (const conn of node.connections) {
          if (!visited.has(conn.targetNodeId)) {
            queue.push(conn.targetNodeId);
          }
        }
      }
    }

    this.simulatedActiveNodeIds = new Set(activated);
    this.feedbackMessage = `Trigger-Simulation ausgeführt: ${activated.length} Knoten aktiviert. Flow-Pfad: [${activated.join(' → ')}].`;
    if (!this.disposed) this.render();
    return activated;
  }

  public addTestCycle(): void {
    // Intentionally introduce a cycle to test DFS cycle detection
    // e.g. state_town_alert -> trig_player_whiskey_drink
    const sourceNode = this.nodes.find(n => n.id === 'state_town_alert');
    if (sourceNode) {
      sourceNode.connections = [
        ...(sourceNode.connections ?? []),
        { targetNodeId: 'trig_player_whiskey_drink', port: 'cycle_test', type: 'test' }
      ];
    }
    this.validateCycleState();
    if (!this.disposed) this.render();
  }

  public resolveCycle(): void {
    // Remove the back-edge causing cycle
    const sourceNode = this.nodes.find(n => n.id === 'state_town_alert');
    if (sourceNode) {
      sourceNode.connections = (sourceNode.connections ?? []).filter(c => c.targetNodeId !== 'trig_player_whiskey_drink');
    }
    this.validateCycleState();
    if (!this.disposed) this.render();
  }

  public async createSnapshot(versionTag: string, notes?: string): Promise<LogicSnapshot> {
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
    this.store.saveDraft({ snapshots: this.snapshots });
    this.feedbackMessage = `Snapshot "${versionTag}" erfolgreich erstellt.`;

    void fetch(`${this.apiBaseUrl}/snapshots`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-RDO-Request': '1' },
      body: JSON.stringify({
        graphId: 'main_game_loop',
        versionTag,
        snapshotData: newSnapshot.snapshotData
      })
    }).catch(() => null);

    if (!this.disposed) this.render();
    return newSnapshot;
  }

  public async restoreSnapshot(versionTag: string): Promise<void> {
    const target = this.snapshots.find(s => s.versionTag === versionTag);
    if (!target) return;

    const data = target.snapshotData as { nodes?: unknown } | null;
    if (isSavedLogicNodeList(data?.nodes)) {
      this.nodes = structuredClone(data.nodes);
      this.store.stageDraft({ nodes: this.nodes });
      this.store.saveDraft();
      this.validateCycleState();
      this.feedbackMessage = `Stand auf Version "${versionTag}" (${this.nodes.length} Knoten) zurückgesetzt.`;

      void fetch(`${this.apiBaseUrl}/snapshots/${versionTag}/restore`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-RDO-Request': '1' },
        body: JSON.stringify({ graphId: 'main_game_loop' })
      }).catch(() => null);

      if (!this.disposed) this.render();
    }
  }

  public async resetToDefaults(): Promise<void> {
    if (!this.store.resetToDefaults()) {
      this.errorMessage = 'Der lokale Entwurf konnte nicht zurückgesetzt werden.';
      this.render();
      return;
    }
    this.restoreDraftView();
    this.restoreTownSimulation();
    this.feedbackMessage = 'Alle Spielregeln, Grenzwerte und NPC-Matrizen auf die Werkseinstellungen zurückgesetzt.';

    void fetch(`${this.apiBaseUrl}/reset`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-RDO-Request': '1' },
      body: JSON.stringify({ graphId: 'main_game_loop' })
    }).catch(() => null);

    if (!this.disposed) this.render();
  }

  public isDraftDirty(): boolean {
    return this.store.getIsDirty();
  }

  public saveDraft(): boolean {
    const success = this.store.saveDraft({
      nodes: this.nodes,
      objects: this.objects,
      npcSpawns: this.npcSpawns,
      snapshots: this.snapshots
    });
    if (success) {
      this.feedbackMessage = 'Entwurf erfolgreich im lokalen Speicher gesichert.';
      this.errorMessage = null;
    } else {
      this.errorMessage = 'Fehler beim Speichern des Entwurfs.';
    }
    if (!this.disposed) this.render();
    return success;
  }

  public openEditModal(type: 'node' | 'object' | 'npc', id: string): void {
    this.activeModal = { type, id };
    if (!this.disposed) this.render();
  }

  public closeEditModal(): void {
    this.activeModal = null;
    if (!this.disposed) this.render();
  }

  public getActiveModal(): {
    type: 'node' | 'object' | 'npc';
    id: string;
    validationError?: string;
    validationSuccess?: string;
  } | null {
    return this.activeModal;
  }

  private validateModalInputs(): { valid: boolean; error?: string } {
    if (!this.activeModal) return { valid: false, error: 'Kein aktiver Modaldialog.' };

    if (this.activeModal.type === 'node') {
      const titleInput = this.container.querySelector<HTMLInputElement>('#modal-node-title');
      const minInput = this.container.querySelector<HTMLInputElement>('#modal-node-min');
      const maxInput = this.container.querySelector<HTMLInputElement>('#modal-node-max');

      if (!titleInput || !titleInput.value.trim()) {
        return { valid: false, error: 'Der Knotentitel darf nicht leer sein.' };
      }
      if (minInput && maxInput) {
        const min = parseFloat(minInput.value);
        const max = parseFloat(maxInput.value);
        if (Number.isFinite(min) && Number.isFinite(max) && min > max) {
          return { valid: false, error: `Ungültiger Wertebereich: Min (${min}) darf nicht größer sein als Max (${max})!` };
        }
      }
      return { valid: true };
    }

    if (this.activeModal.type === 'object') {
      const nameInput = this.container.querySelector<HTMLInputElement>('#modal-obj-name');
      if (!nameInput || !nameInput.value.trim()) {
        return { valid: false, error: 'Der Objektname darf nicht leer sein.' };
      }
      return { valid: true };
    }

    if (this.activeModal.type === 'npc') {
      const nameInput = this.container.querySelector<HTMLInputElement>('#modal-npc-name');
      const radiusInput = this.container.querySelector<HTMLInputElement>('#modal-npc-radius');
      if (!nameInput || !nameInput.value.trim()) {
        return { valid: false, error: 'Der NPC-Name darf nicht leer sein.' };
      }
      if (radiusInput) {
        const radius = parseFloat(radiusInput.value);
        if (Number.isFinite(radius) && radius < 0) {
          return { valid: false, error: 'Der Auslöseradius darf nicht negativ sein.' };
        }
      }
      return { valid: true };
    }

    return { valid: true };
  }

  private handleModalValidate(): void {
    if (!this.activeModal) return;
    const result = this.validateModalInputs();

    // Preserve entered form values across re-renders
    const draftValues: Record<string, any> = {};
    if (this.activeModal.type === 'node') {
      const titleInput = this.container.querySelector<HTMLInputElement>('#modal-node-title');
      const descInput = this.container.querySelector<HTMLTextAreaElement>('#modal-node-desc');
      const statusInput = this.container.querySelector<HTMLSelectElement>('#modal-node-status');
      const minInput = this.container.querySelector<HTMLInputElement>('#modal-node-min');
      const maxInput = this.container.querySelector<HTMLInputElement>('#modal-node-max');
      if (titleInput) draftValues.title = titleInput.value;
      if (descInput) draftValues.desc = descInput.value;
      if (statusInput) draftValues.status = statusInput.value;
      if (minInput) draftValues.min = parseFloat(minInput.value);
      if (maxInput) draftValues.max = parseFloat(maxInput.value);
    } else if (this.activeModal.type === 'object') {
      const nameInput = this.container.querySelector<HTMLInputElement>('#modal-obj-name');
      const descInput = this.container.querySelector<HTMLTextAreaElement>('#modal-obj-desc');
      const catInput = this.container.querySelector<HTMLInputElement>('#modal-obj-category');
      const statusInput = this.container.querySelector<HTMLSelectElement>('#modal-obj-status');
      if (nameInput) draftValues.name = nameInput.value;
      if (descInput) draftValues.desc = descInput.value;
      if (catInput) draftValues.category = catInput.value;
      if (statusInput) draftValues.status = statusInput.value;
    } else if (this.activeModal.type === 'npc') {
      const nameInput = this.container.querySelector<HTMLInputElement>('#modal-npc-name');
      const roleInput = this.container.querySelector<HTMLInputElement>('#modal-npc-role');
      const statusInput = this.container.querySelector<HTMLSelectElement>('#modal-npc-status');
      const combatInput = this.container.querySelector<HTMLInputElement>('#modal-npc-combat');
      const dispInput = this.container.querySelector<HTMLInputElement>('#modal-npc-disposition');
      const radiusInput = this.container.querySelector<HTMLInputElement>('#modal-npc-radius');
      if (nameInput) draftValues.name = nameInput.value;
      if (roleInput) draftValues.role = roleInput.value;
      if (statusInput) draftValues.status = statusInput.value;
      if (combatInput) draftValues.combat = combatInput.value;
      if (dispInput) draftValues.disposition = dispInput.value;
      if (radiusInput) draftValues.radius = parseFloat(radiusInput.value);
    }
    this.activeModal.draftValues = draftValues;

    if (!result.valid) {
      this.activeModal.validationError = result.error;
      this.activeModal.validationSuccess = undefined;
    } else {
      this.activeModal.validationError = undefined;
      this.activeModal.validationSuccess = 'Validierung erfolgreich: Alle Pflichtfelder und Grenzwerte sind korrekt.';
    }
    if (!this.disposed) this.render();
  }

  private handleModalSave(): void {
    if (!this.activeModal) return;
    const result = this.validateModalInputs();
    if (!result.valid) {
      this.activeModal.validationError = result.error;
      this.activeModal.validationSuccess = undefined;
      if (!this.disposed) this.render();
      return;
    }

    if (this.activeModal.type === 'node') {
      const node = this.nodes.find(n => n.id === this.activeModal!.id);
      if (node) {
        const titleInput = this.container.querySelector<HTMLInputElement>('#modal-node-title');
        const descInput = this.container.querySelector<HTMLTextAreaElement>('#modal-node-desc');
        const statusInput = this.container.querySelector<HTMLSelectElement>('#modal-node-status');
        const minInput = this.container.querySelector<HTMLInputElement>('#modal-node-min');
        const maxInput = this.container.querySelector<HTMLInputElement>('#modal-node-max');

        if (titleInput) node.title = titleInput.value.trim();
        if (descInput) node.description = descInput.value.trim();
        if (statusInput) node.implementationStatus = statusInput.value as any;
        if (minInput && maxInput) {
          node.config = node.config || {};
          node.config.minRange = parseFloat(minInput.value);
          node.config.maxRange = parseFloat(maxInput.value);
        }
      }
    } else if (this.activeModal.type === 'object') {
      const obj = this.objects.find(o => o.id === this.activeModal!.id);
      if (obj) {
        const nameInput = this.container.querySelector<HTMLInputElement>('#modal-obj-name');
        const descInput = this.container.querySelector<HTMLTextAreaElement>('#modal-obj-desc');
        const catInput = this.container.querySelector<HTMLInputElement>('#modal-obj-category');
        const statusInput = this.container.querySelector<HTMLSelectElement>('#modal-obj-status');

        if (nameInput) obj.name = nameInput.value.trim();
        if (descInput) obj.description = descInput.value.trim();
        if (catInput) obj.category = catInput.value.trim() as any;
        if (statusInput) obj.implementationStatus = statusInput.value as any;
      }
    } else if (this.activeModal.type === 'npc') {
      const npc = this.npcSpawns.find(n => n.npcKey === this.activeModal!.id || n.id === this.activeModal!.id);
      if (npc) {
        const nameInput = this.container.querySelector<HTMLInputElement>('#modal-npc-name');
        const roleInput = this.container.querySelector<HTMLInputElement>('#modal-npc-role');
        const statusInput = this.container.querySelector<HTMLSelectElement>('#modal-npc-status');
        const combatInput = this.container.querySelector<HTMLInputElement>('#modal-npc-combat');
        const dispInput = this.container.querySelector<HTMLInputElement>('#modal-npc-disposition');
        const radiusInput = this.container.querySelector<HTMLInputElement>('#modal-npc-radius');

        if (nameInput) npc.name = nameInput.value.trim();
        if (roleInput) npc.role = roleInput.value.trim();
        if (statusInput) npc.implementationStatus = statusInput.value as any;
        if (combatInput) npc.preferences.combatStyle = combatInput.value.trim() as any;
        if (dispInput) npc.preferences.dialogueDisposition = dispInput.value.trim() as any;
        if (radiusInput) npc.conditions.proximityRadiusMeters = parseFloat(radiusInput.value);
      }
    }

    this.store.stageDraft({ nodes: this.nodes, objects: this.objects, npcSpawns: this.npcSpawns });

    this.activeModal = null;
    this.feedbackMessage = 'Änderungen erfolgreich gespeichert und im lokalen Entwurf gesichert.';
    this.errorMessage = null;
    if (!this.disposed) this.render();
  }

  public dispose(): void {
    this.disposed = true;
    for (const clean of this.cleanupFns) {
      try {
        clean();
      } catch {
        // Defensive cleanup
      }
    }
    this.cleanupFns = [];
    this.container.innerHTML = '';
  }

  private validateCycleState(): void {
    const res = this.checkCycle();
    if (res.hasCycle && res.cycle) {
      this.cycleWarning = `Zirkuläre Abhängigkeit erkannt: [${res.cycle.join(' → ')}] - Automatisch blockiert!`;
    } else {
      this.cycleWarning = null;
    }
  }

  // ==========================================
  // Render Pipeline
  // ==========================================
  private restoreDraftView(): void {
    const draft = this.store.getDraftData();
    this.nodes = structuredClone(draft.nodes);
    this.objects = structuredClone(draft.objects);
    this.npcSpawns = structuredClone(draft.npcSpawns);
    this.snapshots = structuredClone(draft.snapshots ?? []);
    this.selectedNodeId = this.nodes.find(node => node.id === this.selectedNodeId)?.id ?? this.nodes[0]?.id ?? null;
    this.selectedObjectId = this.objects.find(object => object.id === this.selectedObjectId)?.id ?? this.objects[0]?.id ?? null;
    this.selectedNpcKey = this.npcSpawns.find(spawn => spawn.npcKey === this.selectedNpcKey)?.npcKey ?? this.npcSpawns[0]?.npcKey ?? null;
    this.activeModal = null;
    this.validateCycleState();
  }

  private restoreTownSimulation(): void {
    this.restoringSimulation = true;
    try {
      this.simManager.replaceState(this.store.getTownSimulation());
    } finally {
      this.restoringSimulation = false;
    }
  }

  private recoverDraft(action: 'restore' | 'restart'): void {
    if (this.store.recoverDraft(action)) {
      this.restoreDraftView();
      this.restoreTownSimulation();
      this.feedbackMessage = action === 'restore' ? 'Letzter gültiger Entwurf wiederhergestellt.' : 'Neuer lokaler Entwurf gestartet.';
      this.errorMessage = null;
    } else {
      this.errorMessage = 'Wiederherstellung fehlgeschlagen. Der gespeicherte Entwurf bleibt erhalten.';
    }
    this.render();
  }

  private exportRecoveredDrafts(): void {
    const drafts = this.store.getRecoveryArchive();
    if (!drafts.length) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(drafts, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'valentine-admin-entwuerfe-wiederherstellung.json';
    try {
      document.body.append(link);
      link.click();
    } finally {
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }

  private render(): void {
    if (this.disposed) return;

    const implementedNodesCount = this.nodes.filter(n => n.implementationStatus === 'implemented').length;
    const implementedObjectsCount = this.objects.filter(o => o.implementationStatus === 'implemented').length;
    const isCycle = this.cycleWarning !== null;
    const recovery = this.store.getRecovery();
    const haveRecoveryArchive = this.store.getRecoveryArchive().length > 0;

    this.container.innerHTML = `
      <div class="rdo-logic-console">
        <!-- Top Header & Navigation -->
        <div class="rdo-logic-header">
          <div>
            <div class="app-admin-subview-nav" style="border: none; padding: 0; margin-bottom: 4px;">
              <button type="button" data-action="admin">← Zurück zur Administration</button>
              <button type="button" data-action="admin-tool-assets">Zum Asset-Manager</button>
              <button type="button" data-action="admin-tool-worldeditor">Zum Worldeditor</button>
              <span class="app-admin-badge">TOOL-LOGIC-01</span>
              <span class="app-admin-status-chip implemented">H4R-248</span>
            </div>
            <h1 class="rdo-logic-title">Logic-Management Console</h1>
            <p class="app-lead" style="margin: 0;">
              Visuelle Zustandsmaschinen, Wertebereiche (Min/Max), Trigger, situative Werte und NPC-Spawn- &amp; Szenen-Matrix.
            </p>
          </div>
          <div style="display: flex; gap: 8px; align-items: center;">
            <span class="rdo-logic-dirty-badge ${this.store.getIsDirty() ? 'dirty' : 'clean'}">
              ${recovery ? 'Wiederherstellung ausstehend' : this.store.getIsDirty() ? '● Entwurf ungespeichert' : '✓ Entwurf lokal gespeichert'}
            </span>
            <button type="button" class="small" data-action="logic-undo" ${!recovery && this.store.canUndo() ? '' : 'disabled'}>Rückgängig</button>
            <button type="button" class="small" data-action="logic-redo" ${!recovery && this.store.canRedo() ? '' : 'disabled'}>Wiederholen</button>
            <button type="button" class="small ${this.store.getIsDirty() ? 'primary' : ''}" data-action="logic-save-draft" ${recovery ? 'disabled' : ''}>
              Entwurf speichern
            </button>
            <button type="button" data-action="logic-reset-defaults" class="small" ${recovery ? 'disabled' : ''}>Auf Standard zurücksetzen</button>
          </div>
        </div>

        ${recovery || haveRecoveryArchive ? `
          <section class="app-admin-subview" aria-label="Entwurfswiederherstellung">
            ${recovery ? `
              <p role="alert">Beschädigter oder unbekannter lokaler Entwurf. Wähle einen gültigen Stand.</p>
              ${recovery.canRestore ? '<button type="button" data-action="logic-recover-restore">Letzten gültigen Stand laden</button>' : ''}
              <button type="button" data-action="logic-recover-restart">Neuen Entwurf starten</button>
            ` : ''}
            <button type="button" data-action="logic-export-recovery">Gesicherte Originaldaten exportieren</button>
          </section>
        ` : ''}

        <!-- Metric Badges Row -->
        <div class="app-admin-metrics-row">
          <div class="app-admin-metric-card">
            <div class="app-admin-metric-label">DFS Cycle Detection</div>
            <div class="app-admin-metric-value" style="color: ${isCycle ? '#ef4444' : '#4ade80'}; font-size: 1.15rem;">
              ${isCycle ? 'Zyklus erkannt' : 'OK (Azyklischer DAG)'}
            </div>
          </div>
          <div class="app-admin-metric-card">
            <div class="app-admin-metric-label">Logik-Knoten (Status)</div>
            <div class="app-admin-metric-value">${implementedNodesCount} / ${this.nodes.length} <span style="font-size: 0.75rem; color: #4ade80;">Implemented</span></div>
          </div>
          <div class="app-admin-metric-card">
            <div class="app-admin-metric-label">Objekt-Register</div>
            <div class="app-admin-metric-value">${implementedObjectsCount} / ${this.objects.length} <span style="font-size: 0.75rem; color: #4ade80;">Implemented</span></div>
          </div>
          <div class="app-admin-metric-card">
            <div class="app-admin-metric-label">NPC-Spawn Matrix</div>
            <div class="app-admin-metric-value">${this.npcSpawns.length} <span style="font-size: 0.75rem; color: #ffd700;">Konfiguriert</span></div>
          </div>
        </div>

        <!-- Cycle Alert Banner -->
        ${isCycle ? `
          <div class="rdo-logic-cycle-banner cycle" role="alert">
            <div>
              <strong>⚠ ZIRKULÄRE ABHÄNGIGKEIT GEFUNDEN:</strong> ${escapeHtml(this.cycleWarning)}
            </div>
            <button type="button" class="small" data-action="logic-resolve-cycle">Zyklus auflösen</button>
          </div>
        ` : `
          <div class="rdo-logic-cycle-banner clean">
            <div>✓ Directed Acyclic Graph (DAG) Prüfung bestanden. Keine Endlosschleifen oder Ringschluss-Zyklen.</div>
            <button type="button" class="small" data-action="logic-test-cycle" title="Fügt eine temporäre Schleife zur Verifikation ein">Test-Zyklus einfügen</button>
          </div>
        `}

        <!-- Feedback Messages -->
        ${this.feedbackMessage ? `
          <div class="rdo-asset-feedback">
            <span>${escapeHtml(this.feedbackMessage)}</span>
            <button type="button" class="rdo-feedback-close" data-action="dismiss-feedback">&times;</button>
          </div>
        ` : ''}
        ${this.errorMessage ? `
          <div class="rdo-asset-error">
            <span>${escapeHtml(this.errorMessage)}</span>
            <button type="button" class="rdo-feedback-close" data-action="dismiss-feedback">&times;</button>
          </div>
        ` : ''}

        <!-- Tab Selector -->
        <nav class="rdo-logic-tabs" aria-label="Logic Console Bereiche">
          <button type="button" class="rdo-logic-tab-btn ${this.activeTab === 'graph' ? 'active' : ''}" data-tab="graph">
            🎮 1. Visual Logic Graph (${this.nodes.length})
          </button>
          <button type="button" class="rdo-logic-tab-btn ${this.activeTab === 'objects' ? 'active' : ''}" data-tab="objects">
            📦 2. Objekte &amp; Wertebereiche (${this.objects.length})
          </button>
          <button type="button" class="rdo-logic-tab-btn ${this.activeTab === 'npc-spawns' ? 'active' : ''}" data-tab="npc-spawns">
            👥 3. NPC-Spawn &amp; Szenen-Matrix (${this.npcSpawns.length})
          </button>
          <button type="button" class="rdo-logic-tab-btn ${this.activeTab === 'snapshots' ? 'active' : ''}" data-tab="snapshots">
            💾 4. Snapshots &amp; Versionen (${this.snapshots.length})
          </button>
          <button type="button" class="rdo-logic-tab-btn ${this.activeTab === 'town-sim' ? 'active' : ''}" data-tab="town-sim">
            🏛️ 5. Stadt-Simulation &amp; New Game (SSOT)
          </button>
        </nav>

        <!-- Active Tab Content -->
        <div class="rdo-logic-tab-body">
          ${this.renderActiveTabContent()}
        </div>
      </div>
      ${this.renderEditModal()}
    `;
  }

  private renderActiveTabContent(): string {
    switch (this.activeTab) {
      case 'graph':
        return this.renderGraphTab();
      case 'objects':
        return this.renderObjectsTab();
      case 'npc-spawns':
        return this.renderNpcSpawnsTab();
      case 'snapshots':
        return this.renderSnapshotsTab();
      case 'town-sim':
        return this.renderTownSimTab();
      default:
        return this.renderGraphTab();
    }
  }

  // ==========================================
  // Tab 1: Visual Logic Graph
  // ==========================================
  private renderGraphTab(): string {
    const selectedNode = this.getSelectedNode();
    const filteredNodes = this.nodes.filter(n => {
      if (this.nodeTypeFilter !== 'all' && n.nodeType !== this.nodeTypeFilter) return false;
      if (this.nodeStatusFilter !== 'all' && n.implementationStatus !== this.nodeStatusFilter) return false;
      if (this.searchQuery) {
        const q = this.searchQuery.toLowerCase();
        return n.title.toLowerCase().includes(q) || n.id.toLowerCase().includes(q) || (n.assetId && n.assetId.toLowerCase().includes(q));
      }
      return true;
    });

    const cycle = findCyclePath(this.nodes);
    const nodeIndexMap = new Map<string, number>();
    filteredNodes.forEach((node, index) => {
      nodeIndexMap.set(node.id, index);
    });

    const isEdgeInCycle = (sourceId: string, targetId: string): boolean => {
      if (!cycle || cycle.length < 2) return false;
      const idx = cycle.indexOf(sourceId);
      if (idx === -1) return false;
      return cycle[(idx + 1) % cycle.length] === targetId;
    };

    const svgPaths = filteredNodes.flatMap((sourceNode, srcIdx) => {
      if (!sourceNode.connections) return [];
      return sourceNode.connections.map(conn => {
        const tgtIdx = nodeIndexMap.get(conn.targetNodeId);
        const y1 = srcIdx * 150 + 65;
        const y2 = tgtIdx !== undefined ? tgtIdx * 150 + 65 : (srcIdx + 1) * 150 + 65;
        const x1 = 380;
        const x2 = tgtIdx !== undefined ? 380 : 420;
        const cx1 = x1 + 50;
        const cy1 = y1;
        const cx2 = x2 - 50;
        const cy2 = y2;
        const inCycle = isEdgeInCycle(sourceNode.id, conn.targetNodeId);
        const isSim = this.simulatedActiveNodeIds.has(sourceNode.id);
        const strokeColor = inCycle ? '#ef4444' : isSim ? '#4ade80' : 'rgba(186, 150, 105, 0.7)';
        const marker = inCycle ? 'url(#arrow-cycle)' : isSim ? 'url(#arrow-sim)' : 'url(#arrow)';
        const strokeWidth = inCycle ? '3' : isSim ? '2.5' : '1.8';
        const dashAttr = inCycle ? 'stroke-dasharray="6,4" class="rdo-svg-cycle-path"' : isSim ? 'stroke-dasharray="4,2"' : '';

        return `<path d="M ${x1} ${y1} C ${cx1} ${cy1}, ${cx2} ${cy2}, ${x2} ${y2}" fill="none" stroke="${strokeColor}" stroke-width="${strokeWidth}" ${dashAttr} marker-end="${marker}" data-source-id="${escapeHtml(sourceNode.id)}" data-target-id="${escapeHtml(conn.targetNodeId)}" />`;
      });
    }).join('');

    return `
      <div class="rdo-logic-workspace">
        <!-- Left: Graph Controls & Nodes Flow -->
        <div class="rdo-logic-graph-container">
          <div class="rdo-logic-graph-toolbar">
            <div style="display: flex; gap: 8px; flex-wrap: wrap;">
              <select data-filter="node-type" class="small">
                <option value="all" ${this.nodeTypeFilter === 'all' ? 'selected' : ''}>Alle Knotentypen</option>
                <option value="trigger" ${this.nodeTypeFilter === 'trigger' ? 'selected' : ''}>Trigger (Ereignisse)</option>
                <option value="condition" ${this.nodeTypeFilter === 'condition' ? 'selected' : ''}>Condition (Bedingungen)</option>
                <option value="action" ${this.nodeTypeFilter === 'action' ? 'selected' : ''}>Action (Aktionen)</option>
                <option value="state" ${this.nodeTypeFilter === 'state' ? 'selected' : ''}>State (Zustände)</option>
                <option value="npc_spawn" ${this.nodeTypeFilter === 'npc_spawn' ? 'selected' : ''}>NPC Spawn</option>
              </select>

              <select data-filter="node-status" class="small">
                <option value="all" ${this.nodeStatusFilter === 'all' ? 'selected' : ''}>Alle Status</option>
                <option value="implemented" ${this.nodeStatusFilter === 'implemented' ? 'selected' : ''}>Implemented (Grün)</option>
                <option value="planned" ${this.nodeStatusFilter === 'planned' ? 'selected' : ''}>Planned (Gelb)</option>
              </select>
            </div>

            <div style="display: flex; gap: 6px;">
              <button type="button" class="primary small" data-action="logic-sim-trigger" title="Simuliert Auslösung des selektierten Knotens">
                ▶ Trigger testen
              </button>
            </div>
          </div>

          <div class="rdo-logic-graph-nodes-grid" role="list">
            <svg class="rdo-logic-graph-connections-svg" aria-hidden="true">
              <defs>
                <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#ba9669" />
                </marker>
                <marker id="arrow-cycle" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#ef4444" />
                </marker>
                <marker id="arrow-sim" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#4ade80" />
                </marker>
              </defs>
              ${svgPaths}
            </svg>
            ${filteredNodes.map(node => {
              const isSel = node.id === this.selectedNodeId;
              const isSimActive = this.simulatedActiveNodeIds.has(node.id);
              return `
                <div class="rdo-logic-node-card ${isSel ? 'selected' : ''} ${isSimActive ? 'sim-active' : ''}"
                     data-node-id="${escapeHtml(node.id)}" role="listitem">
                  <div class="rdo-logic-node-top">
                    <span class="rdo-logic-node-type ${escapeHtml(node.nodeType)}">${escapeHtml(node.nodeType)}</span>
                    <span class="rdo-logic-status-badge ${escapeHtml(node.implementationStatus)}">
                      ${node.implementationStatus === 'implemented' ? '● Implemented' : '○ Planned'}
                    </span>
                  </div>
                  <h3 class="rdo-logic-node-title">${escapeHtml(node.title)}</h3>
                  <div class="rdo-logic-node-desc">${escapeHtml(node.description ?? '')}</div>

                  ${node.assetId ? `
                    <div style="font-size: 0.72rem; color: #ffd700; margin-bottom: 6px;">
                      Asset-Bindung: <code>${escapeHtml(node.assetId)}</code>
                    </div>
                  ` : ''}

                  <div class="rdo-logic-node-connections">
                    <span>Verbindungen:</span>
                    ${node.connections && node.connections.length > 0 ? node.connections.map(c => `
                      <span style="color: #ffd700;">→ <code>${escapeHtml(c.targetNodeId)}</code> (${escapeHtml(c.port)})</span>
                    `).join('') : '<span style="color: #888;">Keine (Endknoten)</span>'}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>

        <!-- Right: Node Detail Inspector -->
        <div class="rdo-logic-inspector">
          ${selectedNode ? `
            <div class="rdo-logic-inspector-header">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                <span class="rdo-logic-node-type ${escapeHtml(selectedNode.nodeType)}">${escapeHtml(selectedNode.nodeType)}</span>
                <div style="display: flex; gap: 6px; align-items: center;">
                  <span class="rdo-logic-status-badge ${escapeHtml(selectedNode.implementationStatus)}">
                    ${selectedNode.implementationStatus === 'implemented' ? '● Implemented' : '○ In Planning'}
                  </span>
                  <button type="button" class="small primary" data-action="edit-node" data-node-id="${escapeHtml(selectedNode.id)}">
                    ✏️ Bearbeiten
                  </button>
                </div>
              </div>
              <h3>${escapeHtml(selectedNode.title)}</h3>
              <div style="font-size: 0.75rem; color: #ba9669; font-family: monospace;">ID: ${escapeHtml(selectedNode.id)}</div>
            </div>

            <div>
              <label style="font-size: 0.75rem; text-transform: uppercase; color: #ba9669;">Beschreibung</label>
              <p style="margin: 4px 0 12px 0; font-size: 0.85rem; color: #e5dec9;">${escapeHtml(selectedNode.description ?? 'Keine Beschreibung vorhanden.')}</p>
            </div>

            ${selectedNode.assetId ? `
              <div class="app-admin-context-filter" style="margin-bottom: 12px; padding: 8px 12px;">
                <div style="font-size: 0.75rem; text-transform: uppercase; color: #ba9669;">Verknüpftes Spielobjekt / Asset</div>
                <div style="display: flex; justify-content: space-between; align-items: center; margin-top: 4px;">
                  <code>${escapeHtml(selectedNode.assetId)}</code>
                  <button type="button" class="small" data-action="navigate-asset" data-asset-id="${escapeHtml(selectedNode.assetId)}">
                    Im Asset-Manager ansehen &rarr;
                  </button>
                </div>
              </div>
            ` : ''}

            <div class="rdo-logic-inspector-section">
              <h4 style="margin: 0 0 8px 0; font-size: 0.9rem; color: #ffd700;">Konfiguration &amp; Wertebereiche</h4>
              <div style="background: rgba(0,0,0,0.3); padding: 10px; border-radius: 4px; border: 1px solid rgba(186,150,105,0.2);">
                ${selectedNode.config.minRange !== undefined || selectedNode.config.maxRange !== undefined ? `
                  <div style="display: flex; justify-content: space-between; font-size: 0.85rem; margin-bottom: 6px;">
                    <span>Min/Max Schwellen:</span>
                    <strong style="color: #ffd700;">[${selectedNode.config.minRange ?? 0} .. ${selectedNode.config.maxRange ?? 100}]</strong>
                  </div>
                ` : ''}

                ${selectedNode.config.eventTriggers && selectedNode.config.eventTriggers.length > 0 ? `
                  <div style="font-size: 0.8rem; color: #c4b59d; margin-top: 4px;">
                    <span>Aktivierungs-Trigger:</span>
                    <div style="display: flex; gap: 4px; flex-wrap: wrap; margin-top: 4px;">
                      ${selectedNode.config.eventTriggers.map(t => `<code style="color: #ffd700; background: rgba(0,0,0,0.4); padding: 1px 5px;">${escapeHtml(t)}</code>`).join('')}
                    </div>
                  </div>
                ` : ''}

                ${selectedNode.config.params ? `
                  <div style="font-size: 0.8rem; color: #c4b59d; margin-top: 8px;">
                    <span>Spezifische Parameter:</span>
                    <pre style="margin: 4px 0 0 0; background: rgba(0,0,0,0.5); padding: 6px; font-size: 0.75rem; border-radius: 3px; color: #86efac; overflow-x: auto;">${escapeHtml(JSON.stringify(selectedNode.config.params, null, 2))}</pre>
                  </div>
                ` : ''}
              </div>
            </div>

            <div class="rdo-logic-inspector-section">
              <h4 style="margin: 0 0 8px 0; font-size: 0.9rem; color: #ffd700;">Ausgehende Kanten (Connections)</h4>
              <div style="display: flex; flex-direction: column; gap: 6px;">
                ${selectedNode.connections && selectedNode.connections.length > 0 ? selectedNode.connections.map(c => `
                  <div style="display: flex; justify-content: space-between; align-items: center; background: rgba(0,0,0,0.25); padding: 6px 8px; border-radius: 3px; border-left: 3px solid #60a5fa; font-size: 0.8rem;">
                    <span>Port: <code>${escapeHtml(c.port)}</code> &rarr; <strong>${escapeHtml(c.targetNodeId)}</strong></span>
                    <button type="button" class="small" data-action="focus-node" data-target-id="${escapeHtml(c.targetNodeId)}">Fokus</button>
                  </div>
                `).join('') : '<p style="font-size: 0.8rem; color: #888;">Keine ausgehenden Kanten definiert.</p>'}
              </div>
            </div>
          ` : `
            <div style="text-align: center; color: #888; padding: 40px 20px;">
              Wähle einen Logik-Knoten in der linken Ansicht aus, um Details und Verbindungen zu inspizieren.
            </div>
          `}
        </div>
      </div>
    `;
  }

  // ==========================================
  // Tab 2: Game Objects & Property Bounds Inspector
  // ==========================================
  private renderObjectsTab(): string {
    const selectedObj = this.getSelectedObject();
    const filteredObjects = this.objects.filter(obj => {
      if (this.objectCategoryFilter !== 'all' && obj.category.toLowerCase() !== this.objectCategoryFilter.toLowerCase()) return false;
      if (this.objectStatusFilter !== 'all' && obj.implementationStatus !== this.objectStatusFilter) return false;
      if (this.searchQuery) {
        const q = this.searchQuery.toLowerCase();
        return obj.name.toLowerCase().includes(q) || obj.id.toLowerCase().includes(q) || (obj.assetId && obj.assetId.toLowerCase().includes(q));
      }
      return true;
    });

    return `
      <div class="rdo-logic-workspace">
        <!-- Left: Objects Master List -->
        <div class="rdo-logic-objects-panel">
          <div class="rdo-logic-graph-toolbar">
            <div style="display: flex; gap: 8px; flex-wrap: wrap;">
              <select data-filter="object-category" class="small">
                <option value="all" ${this.objectCategoryFilter === 'all' ? 'selected' : ''}>Alle Kategorien</option>
                <option value="furniture" ${this.objectCategoryFilter === 'furniture' ? 'selected' : ''}>Möbel / Furniture</option>
                <option value="props" ${this.objectCategoryFilter === 'props' ? 'selected' : ''}>Requisiten / Props</option>
                <option value="character" ${this.objectCategoryFilter === 'character' ? 'selected' : ''}>Charaktere / KI</option>
                <option value="environmental" ${this.objectCategoryFilter === 'environmental' ? 'selected' : ''}>Umgebung / Welt</option>
                <option value="system" ${this.objectCategoryFilter === 'system' ? 'selected' : ''}>Systemregeln</option>
              </select>

              <select data-filter="object-status" class="small">
                <option value="all" ${this.objectStatusFilter === 'all' ? 'selected' : ''}>Alle Status</option>
                <option value="implemented" ${this.objectStatusFilter === 'implemented' ? 'selected' : ''}>Implemented (Grün)</option>
                <option value="planned" ${this.objectStatusFilter === 'planned' ? 'selected' : ''}>Planned (Gelb)</option>
              </select>
            </div>
          </div>

          <!-- Situational Context Toggle Banner -->
          <div class="rdo-logic-situational-toggle-wrap">
            <div>
              <div style="font-weight: bold; font-size: 0.85rem; color: #ffd700;">Situations-Kontext Simulator</div>
              <div style="font-size: 0.75rem; color: #c4b59d;">
                Status: <strong>${this.isSituationalContextActive ? 'AKTIV (Brawl / Nacht / Unwetter aktiv)' : 'INAKTIV (Standard-Tagbetrieb)'}</strong>
              </div>
            </div>
            <button type="button" class="small ${this.isSituationalContextActive ? 'primary' : ''}" data-action="toggle-situational-context">
              ${this.isSituationalContextActive ? 'Kontext deaktivieren' : 'Kontext aktivieren'}
            </button>
          </div>

          <!-- Objects Table -->
          <div class="rdo-logic-objects-table-wrap">
            <table class="app-admin-table" style="margin: 0;">
              <thead>
                <tr>
                  <th>Spielobjekt</th>
                  <th>Kategorie</th>
                  <th>Eigenschaften</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                ${filteredObjects.map(obj => {
                  const isSel = obj.id === this.selectedObjectId;
                  return `
                    <tr class="rdo-logic-object-row ${isSel ? 'selected' : ''}" data-object-id="${escapeHtml(obj.id)}"
                        style="cursor: pointer; ${isSel ? 'background: rgba(212, 175, 55, 0.2);' : ''}">
                      <td>
                        <strong>${escapeHtml(obj.name)}</strong>
                        <div style="font-size: 0.72rem; color: #ba9669; font-family: monospace;">${escapeHtml(obj.id)}</div>
                      </td>
                      <td><span style="font-size: 0.75rem; color: #c4b59d;">${escapeHtml(obj.category)}</span></td>
                      <td><span style="color: #ffd700; font-weight: bold;">${obj.properties.length}</span></td>
                      <td>
                        <span class="rdo-logic-status-badge ${escapeHtml(obj.implementationStatus)}">
                          ${obj.implementationStatus === 'implemented' ? '● Implemented' : '○ Planned'}
                        </span>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <!-- Right: Synchronized Object & Properties Inspector -->
        <div class="rdo-logic-inspector">
          ${selectedObj ? `
            <div class="rdo-logic-inspector-header">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                <span class="rdo-logic-node-type state">${escapeHtml(selectedObj.category)}</span>
                <div style="display: flex; gap: 6px; align-items: center;">
                  <span class="rdo-logic-status-badge ${escapeHtml(selectedObj.implementationStatus)}">
                    ${selectedObj.implementationStatus === 'implemented' ? '● Implemented' : '○ Planned'}
                  </span>
                  <button type="button" class="small primary" data-action="edit-object" data-object-id="${escapeHtml(selectedObj.id)}">
                    ✏️ Bearbeiten
                  </button>
                </div>
              </div>
              <h3>${escapeHtml(selectedObj.name)}</h3>
              <div style="font-size: 0.8rem; color: #c4b59d; margin-top: 4px;">${escapeHtml(selectedObj.description)}</div>

              ${selectedObj.assetId ? `
                <div style="display: flex; gap: 8px; margin-top: 10px;">
                  <button type="button" class="small" data-action="navigate-asset" data-asset-id="${escapeHtml(selectedObj.assetId)}">
                    Im 3D-Asset-Manager ansehen &rarr;
                  </button>
                  <button type="button" class="small" data-action="navigate-worldeditor">
                    Im Worldeditor lokalisieren &rarr;
                  </button>
                </div>
              ` : ''}
            </div>

            <!-- Properties List with Min/Max Bounds, Triggers & Situational States -->
            <div>
              <h4 style="margin: 0 0 10px 0; font-size: 1rem; color: #ffd700;">
                Eigenschaften, Wertebereiche &amp; Ereignis-Trigger
              </h4>

              <div class="rdo-logic-props-list">
                ${selectedObj.properties.map(prop => {
                  const isSituational = Boolean(prop.isSituational);
                  const isCurrentlyInactive = isSituational && (!this.isSituationalContextActive && prop.isInactive);

                  return `
                    <div class="rdo-logic-prop-card ${isCurrentlyInactive ? 'inactive-prop' : ''}" data-prop-key="${escapeHtml(prop.key)}">
                      <div class="rdo-logic-prop-header">
                        <div>
                          <span class="rdo-logic-prop-label">${escapeHtml(prop.label)}</span>
                          <span class="rdo-logic-prop-key">(${escapeHtml(prop.key)})</span>
                        </div>
                        <div style="display: flex; gap: 6px; align-items: center;">
                          ${isSituational ? `
                            <span class="rdo-logic-status-badge ${isCurrentlyInactive ? 'inactive' : 'active'}" title="${isCurrentlyInactive ? 'Inaktiv im aktuellen Kontext' : 'Aktiv'}">
                              ${isCurrentlyInactive ? '◌ Inactive (Situativ)' : '● Active (Situativ)'}
                            </span>
                          ` : ''}
                          <span class="rdo-logic-status-badge ${escapeHtml(prop.implementationStatus)}">
                            ${prop.implementationStatus === 'implemented' ? 'Implemented' : 'Planned'}
                          </span>
                        </div>
                      </div>

                      ${isSituational ? `
                        <div class="rdo-logic-situational-box">
                          <span>Kontext: <em>${escapeHtml(prop.contextRequirement ?? 'Situative Bedingung')}</em></span>
                          <strong>${isCurrentlyInactive ? '[Status: Inaktiv]' : '[Status: Aktiviert]'}</strong>
                        </div>
                      ` : ''}

                      <!-- Min / Max Range Controls -->
                      ${prop.type === 'number' && prop.min !== undefined && prop.max !== undefined ? `
                        <div class="rdo-logic-prop-bounds-row">
                          <label>
                            Min-Grenze
                            <input type="number" data-bound="min" data-prop="${escapeHtml(prop.key)}" value="${prop.min}" step="${prop.step ?? 1}">
                          </label>
                          <label>
                            Aktueller Wert
                            <div style="text-align: center; font-weight: bold; font-size: 1rem; color: #ffd700; padding: 4px;">
                              ${prop.currentValue} ${escapeHtml(prop.unit ?? '')}
                            </div>
                          </label>
                          <label>
                            Max-Grenze
                            <input type="number" data-bound="max" data-prop="${escapeHtml(prop.key)}" value="${prop.max}" step="${prop.step ?? 1}">
                          </label>
                        </div>
                        <div style="display: flex; justify-content: flex-end;">
                          <button type="button" class="small" data-action="save-prop-bounds" data-object-id="${escapeHtml(selectedObj.id)}" data-prop-key="${escapeHtml(prop.key)}">
                            Grenzen speichern
                          </button>
                        </div>
                      ` : `
                        <div style="font-size: 0.85rem; color: #e5dec9; background: rgba(0,0,0,0.25); padding: 6px 10px; border-radius: 3px;">
                          Wert: <strong>${escapeHtml(String(prop.currentValue))}</strong> (Standard: ${escapeHtml(String(prop.defaultValue))})
                        </div>
                      `}

                      <!-- Triggers -->
                      <div class="rdo-logic-triggers-section">
                        <div style="font-size: 0.72rem; text-transform: uppercase; color: #ba9669;">Ereignis-Trigger (Triggers)</div>
                        ${prop.triggers && prop.triggers.length > 0 ? prop.triggers.map(trig => `
                          <div class="rdo-logic-trigger-item">
                            <div>
                              <code style="color: #ffd700; font-weight: bold;">${escapeHtml(trig.event)}</code>
                              <span style="color: #c4b59d;"> &rarr; ${escapeHtml(trig.action)}</span>
                              ${trig.description ? `<div style="font-size: 0.72rem; color: #888;">${escapeHtml(trig.description)}</div>` : ''}
                            </div>
                            <span class="rdo-logic-status-badge ${escapeHtml(trig.implementationStatus)}">
                              ${trig.implementationStatus === 'implemented' ? 'Implemented' : 'Planned'}
                            </span>
                          </div>
                        `).join('') : '<span style="font-size: 0.75rem; color: #888;">Keine Trigger hinterlegt.</span>'}
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          ` : `
            <div style="text-align: center; color: #888; padding: 40px 20px;">
              Wähle ein Spielobjekt aus der Liste, um Eigenschaften, Min/Max-Grenzen und situative Werte zu konfigurieren.
            </div>
          `}
        </div>
      </div>
    `;
  }

  // ==========================================
  // Tab 3: NPC Spawn Conditions, Modes & Dedicated Lists
  // ==========================================
  private renderNpcSpawnsTab(): string {
    const selectedNpc = this.getSelectedNpc();

    return `
      <div class="rdo-logic-workspace">
        <!-- Left: NPC Roster List -->
        <div class="rdo-logic-objects-panel">
          <div class="rdo-logic-objects-table-wrap">
            <table class="app-admin-table" style="margin: 0;">
              <thead>
                <tr>
                  <th>NPC / Charakter</th>
                  <th>Spawn-Modus</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                ${this.npcSpawns.map(npc => {
                  const isSel = npc.npcKey === this.selectedNpcKey;
                  return `
                    <tr class="rdo-npc-row ${isSel ? 'selected' : ''}" data-npc-key="${escapeHtml(npc.npcKey)}"
                        style="cursor: pointer; ${isSel ? 'background: rgba(212, 175, 55, 0.2);' : ''}">
                      <td>
                        <strong>${escapeHtml(npc.name)}</strong>
                        <div style="font-size: 0.72rem; color: #ba9669;">${escapeHtml(npc.role)}</div>
                      </td>
                      <td>
                        <span class="rdo-logic-node-type ${escapeHtml(npc.spawnType)}">
                          ${escapeHtml(npc.spawnType)}
                        </span>
                      </td>
                      <td>
                        <span class="rdo-logic-status-badge ${escapeHtml(npc.implementationStatus)}">
                          ${npc.implementationStatus === 'implemented' ? '● Implemented' : '○ Planned'}
                        </span>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <!-- Right: NPC Synchronized Inspector with Dedicated Sections -->
        <div class="rdo-logic-inspector">
          ${selectedNpc ? `
            <div class="rdo-logic-inspector-header">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                <span class="rdo-logic-node-type npc_spawn">${escapeHtml(selectedNpc.spawnType)} Spawn</span>
                <div style="display: flex; gap: 6px; align-items: center;">
                  <span class="rdo-logic-status-badge ${escapeHtml(selectedNpc.implementationStatus)}">
                    ${selectedNpc.implementationStatus === 'implemented' ? '● Implemented' : '○ Planned'}
                  </span>
                  <button type="button" class="small primary" data-action="edit-npc" data-npc-key="${escapeHtml(selectedNpc.npcKey)}">
                    ✏️ Bearbeiten
                  </button>
                </div>
              </div>
              <h3>${escapeHtml(selectedNpc.name)}</h3>
              <div style="font-size: 0.85rem; color: #ffd700;">${escapeHtml(selectedNpc.role)}</div>
            </div>

            <!-- Dedicated Section 1: Spawn Conditions & Prerequisites -->
            <div class="rdo-npc-dedicated-section">
              <h4 class="rdo-npc-section-title">
                <span>1. Spawn-Bedingungen &amp; Voraussetzungen</span>
              </h4>

              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: 0.8rem;">
                <div>
                  <span style="color: #ba9669;">Tageszeit:</span>
                  <strong>${selectedNpc.conditions.timeOfDay ? `${selectedNpc.conditions.timeOfDay.min} – ${selectedNpc.conditions.timeOfDay.max}` : '24/7 Immer'}</strong>
                </div>
                <div>
                  <span style="color: #ba9669;">Wetter-Filter:</span>
                  <strong>${selectedNpc.conditions.weather ? selectedNpc.conditions.weather.join(', ') : 'Alle Wetter'}</strong>
                </div>
                <div>
                  <span style="color: #ba9669;">Min. Spielerstufe:</span>
                  <strong>Level ${selectedNpc.conditions.minPlayerLevel ?? 1}</strong>
                </div>
                <div>
                  <span style="color: #ba9669;">Auslöse-Radius:</span>
                  <strong>${selectedNpc.conditions.proximityRadiusMeters ?? 25} Meter</strong>
                </div>
              </div>

              ${selectedNpc.conditions.prerequisites && selectedNpc.conditions.prerequisites.length > 0 ? `
                <div style="margin-top: 6px; font-size: 0.8rem;">
                  <span style="color: #ba9669;">Erforderliche Spielwelt-Prüfungen:</span>
                  <ul style="margin: 4px 0 0 16px; padding: 0; color: #e5dec9;">
                    ${selectedNpc.conditions.prerequisites.map(p => `<li>${escapeHtml(p)}</li>`).join('')}
                  </ul>
                </div>
              ` : ''}
            </div>

            <!-- Dedicated Section 2: Special Functions -->
            <div class="rdo-npc-dedicated-section">
              <h4 class="rdo-npc-section-title">
                <span>2. Spezielle Funktionen (Special Functions)</span>
                <span class="app-admin-badge">${selectedNpc.specialFunctions.length} Aktionen</span>
              </h4>

              <table class="rdo-npc-table-small">
                <thead>
                  <tr>
                    <th>Funktion</th>
                    <th>Trigger / Auslöser</th>
                    <th>Effekt</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${selectedNpc.specialFunctions.map(fn => `
                    <tr>
                      <td><strong>${escapeHtml(fn.name)}</strong></td>
                      <td><code style="color: #ffd700;">${escapeHtml(fn.trigger)}</code></td>
                      <td style="color: #c4b59d;">${escapeHtml(fn.effect)}</td>
                      <td>
                        <span class="rdo-logic-status-badge ${escapeHtml(fn.implementationStatus)}">
                          ${fn.implementationStatus === 'implemented' ? 'Implemented' : 'Planned'}
                        </span>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>

            <!-- Dedicated Section 3: Preferences -->
            <div class="rdo-npc-dedicated-section">
              <h4 class="rdo-npc-section-title">
                <span>3. Präferenzen &amp; Verhaltensmuster (Preferences)</span>
              </h4>

              <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; font-size: 0.8rem;">
                <div>
                  <span style="color: #ba9669;">Kampf-Verhalten:</span>
                  <strong style="text-transform: capitalize; color: #ffd700;">${escapeHtml(selectedNpc.preferences.combatStyle)}</strong>
                </div>
                <div>
                  <span style="color: #ba9669;">Gesprächs-Disposition:</span>
                  <strong style="text-transform: capitalize; color: #ffd700;">${escapeHtml(selectedNpc.preferences.dialogueDisposition)}</strong>
                </div>
                ${selectedNpc.preferences.favoriteBeverage ? `
                  <div>
                    <span style="color: #ba9669;">Lieblingsgetränk:</span>
                    <span>${escapeHtml(selectedNpc.preferences.favoriteBeverage)}</span>
                  </div>
                ` : ''}
                ${selectedNpc.preferences.sleepSchedule ? `
                  <div>
                    <span style="color: #ba9669;">Schlafenszeit:</span>
                    <span>${escapeHtml(selectedNpc.preferences.sleepSchedule)}</span>
                  </div>
                ` : ''}
              </div>

              ${selectedNpc.preferences.preferredLocations ? `
                <div style="margin-top: 6px; font-size: 0.8rem;">
                  <span style="color: #ba9669;">Bevorzugte Aufenthaltsorte in Valentine:</span>
                  <div style="display: flex; gap: 6px; flex-wrap: wrap; margin-top: 4px;">
                    ${selectedNpc.preferences.preferredLocations.map(loc => `
                      <span style="background: rgba(0,0,0,0.3); border: 1px solid rgba(186,150,105,0.25); padding: 2px 6px; border-radius: 3px; color: #f4ecd8;">
                        📍 ${escapeHtml(loc)}
                      </span>
                    `).join('')}
                  </div>
                </div>
              ` : ''}

              ${selectedNpc.preferences.routineNotes ? `
                <div style="margin-top: 6px; font-size: 0.8rem; color: #c4b59d;">
                  <span style="color: #ba9669;">Tagesroutine:</span> ${escapeHtml(selectedNpc.preferences.routineNotes)}
                </div>
              ` : ''}
            </div>

            <!-- Dedicated Section 4: Scenes -->
            <div class="rdo-npc-dedicated-section">
              <h4 class="rdo-npc-section-title">
                <span>4. Szenen &amp; Routinen (Scenes)</span>
                <span class="app-admin-badge">${selectedNpc.scenes.length} Szenen</span>
              </h4>

              <table class="rdo-npc-table-small">
                <thead>
                  <tr>
                    <th>Szene</th>
                    <th>Typ</th>
                    <th>Auslöser</th>
                    <th>Dauer</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${selectedNpc.scenes.map(scn => `
                    <tr>
                      <td>
                        <strong>${escapeHtml(scn.name)}</strong>
                        <div style="font-size: 0.7rem; color: #888;">${escapeHtml(scn.description ?? '')}</div>
                      </td>
                      <td><span style="color: #60a5fa; text-transform: uppercase;">${escapeHtml(scn.type)}</span></td>
                      <td><code>${escapeHtml(scn.trigger)}</code></td>
                      <td>${scn.durationSec}s</td>
                      <td>
                        <span class="rdo-logic-status-badge ${escapeHtml(scn.implementationStatus)}">
                          ${scn.implementationStatus === 'implemented' ? 'Implemented' : 'Planned'}
                        </span>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>

            <!-- Dedicated Section 5: Special Scenes -->
            <div class="rdo-npc-dedicated-section">
              <h4 class="rdo-npc-section-title">
                <span>5. Spezial-Szenen &amp; Cutscenes (Special Scenes)</span>
                <span class="app-admin-badge">${selectedNpc.specialScenes.length} Sequenzen</span>
              </h4>

              <table class="rdo-npc-table-small">
                <thead>
                  <tr>
                    <th>Spezial-Szene</th>
                    <th>Cinematic Key</th>
                    <th>Kamera / FOV</th>
                    <th>Interaktiv</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${selectedNpc.specialScenes.map(sscn => `
                    <tr>
                      <td>
                        <strong>${escapeHtml(sscn.name)}</strong>
                        <div style="font-size: 0.7rem; color: #888;">Auslöser: ${escapeHtml(sscn.triggerCondition)}</div>
                      </td>
                      <td><code style="color: #ffd700;">${escapeHtml(sscn.cinematicKey)}</code></td>
                      <td>${escapeHtml(sscn.cameraPath)} (${sscn.fov}°)</td>
                      <td>${sscn.isInteractive ? '<span style="color: #4ade80;">Ja (QTE/DeadEye)</span>' : '<span style="color: #888;">Nein</span>'}</td>
                      <td>
                        <span class="rdo-logic-status-badge ${escapeHtml(sscn.implementationStatus)}">
                          ${sscn.implementationStatus === 'implemented' ? 'Implemented' : 'Planned'}
                        </span>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          ` : `
            <div style="text-align: center; color: #888; padding: 40px 20px;">
              Wähle einen NPC aus dem linken Register aus, um Bedingungen, Spezialfunktionen und Szenen zu konfigurieren.
            </div>
          `}
        </div>
      </div>
    `;
  }

  // ==========================================
  // Tab 4: Snapshots & Version Audit
  // ==========================================
  private renderSnapshotsTab(): string {
    return `
      <div style="display: flex; flex-direction: column; gap: 16px;">
        <div style="display: flex; justify-content: space-between; align-items: center; background: rgba(22, 17, 13, 0.85); padding: 14px; border-radius: 4px; border: 1px solid rgba(186, 150, 105, 0.25);">
          <div>
            <h3 style="margin: 0 0 4px 0; color: #ffd700;">Neuen Logik-Snapshot erstellen</h3>
            <p style="margin: 0; font-size: 0.85rem; color: #c4b59d;">
              Erstellt einen versionierten Snapshot aller aktiven Logik-Knoten für reproduzierbare Stände und Rollbacks.
            </p>
          </div>
          <div style="display: flex; gap: 8px;">
            <input type="text" id="rdo-snapshot-tag-input" placeholder="z.B. v1.2-brawl-update" style="padding: 6px 10px; font-size: 0.85rem; border-radius: 3px; background: rgba(0,0,0,0.5); border: 1px solid rgba(186,150,105,0.4); color: #ffd700;">
            <button type="button" class="primary" data-action="create-snapshot">Snapshot speichern</button>
          </div>
        </div>

        <table class="app-admin-table">
          <thead>
            <tr>
              <th>Version Tag</th>
              <th>Erstellt am</th>
              <th>Knotenanzahl</th>
              <th>Erstellt von</th>
              <th>Aktionen</th>
            </tr>
          </thead>
          <tbody>
            ${this.snapshots.map(snp => {
              const data = snp.snapshotData as any;
              const count = data?.nodeCount ?? (Array.isArray(data?.nodes) ? data.nodes.length : '-');
              return `
                <tr>
                  <td><code style="color: #ffd700; font-weight: bold;">${escapeHtml(snp.versionTag)}</code></td>
                  <td>${escapeHtml(new Date(snp.createdAt).toLocaleString())}</td>
                  <td>${count} Knoten</td>
                  <td>${escapeHtml(snp.createdBy ?? 'System / Admin')}</td>
                  <td>
                    <button type="button" class="small primary" data-action="restore-snapshot" data-tag="${escapeHtml(snp.versionTag)}">
                      Stand wiederherstellen
                    </button>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  // ==========================================
  // Tab 5: Stadt-Simulation & New Game SSOT
  // ==========================================
  private renderTownSimTab(): string {
    const state = this.simManager.getState();
    const police = state.police;
    const chaos = state.chaos;
    const buildings = state.buildings;
    const trade = state.trade;
    const social = state.social;
    const cleanliness = state.cleanliness;

    const bHealthValues = Object.values(buildings.buildingHealth);
    const avgBuildingHealth = bHealthValues.length > 0 ? Math.round(bHealthValues.reduce((a, b) => a + b, 0) / bHealthValues.length) : 100;

    const policeColor = police.protectionLevel >= 75 ? '#4ade80' : police.protectionLevel >= 50 ? '#facc15' : '#f87171';
    const chaosColor = chaos.chaosLevel <= 25 ? '#4ade80' : chaos.chaosLevel <= 60 ? '#facc15' : '#f87171';
    const buildingColor = avgBuildingHealth >= 80 ? '#4ade80' : avgBuildingHealth >= 60 ? '#facc15' : '#f87171';
    const cleanColor = cleanliness.townCleanliness >= 75 ? '#4ade80' : cleanliness.townCleanliness >= 50 ? '#facc15' : '#f87171';
    const isGremlinActive = chaos.activeSpecialFigures.includes('gremlin');
    const isVerminActive = cleanliness.verminCount > 0;

    return `
      <div class="rdo-town-sim-view">
        <!-- Subsystem Top Header & Controls -->
        <div class="rdo-town-sim-header">
          <div>
            <h2 class="rdo-town-sim-title">🏛️ Valentine Spielwelt-Initialisierung &amp; Subsystem-Simulation</h2>
            <p class="rdo-town-sim-desc">
              Lokaler Teststand für Polizeischutz, Chaos, Gebäudezustand, Handel, Besucher und Sauberkeit.
            </p>
          </div>
          <div class="rdo-town-sim-actions">
            <button type="button" class="rdo-town-sim-btn secondary" data-action="town-sim-toggle-gremlin">
              ${isGremlinActive ? '😈 Gremlin deaktivieren (-25%)' : '😈 Gremlin aktivieren (+25%)'}
            </button>
            <button type="button" class="rdo-town-sim-btn danger" data-action="town-sim-simulate-shootout">
              💥 Schusswechsel simulieren
            </button>
            <button type="button" class="rdo-town-sim-btn primary" data-action="town-sim-reset-new-game">
              🔄 Master Reset (New Game 100%)
            </button>
          </div>
        </div>

        <!-- 6 Metrics Gauges Grid -->
        <div class="rdo-town-sim-gauges-grid">
          <!-- 1. Polizei -->
          <div class="rdo-town-sim-gauge-card">
            <div class="gauge-header">
              <span class="gauge-label">👮 Polizei-Schutz</span>
              <span class="gauge-val" style="color: ${policeColor}">${police.protectionLevel}%</span>
            </div>
            <div class="rdo-sim-bar-bg">
              <div class="rdo-sim-bar-fill" style="width: ${police.protectionLevel}%; background: ${policeColor};"></div>
            </div>
            <div class="gauge-detail">
              <span>Deputys: ${police.officers.filter(o => o.status === 'active').length} / ${police.officers.length} aktiv</span>
            </div>
          </div>

          <!-- 2. Chaos -->
          <div class="rdo-town-sim-gauge-card">
            <div class="gauge-header">
              <span class="gauge-label">💥 Chaos-Level</span>
              <span class="gauge-val" style="color: ${chaosColor}">${chaos.chaosLevel}%</span>
            </div>
            <div class="rdo-sim-bar-bg">
              <div class="rdo-sim-bar-fill" style="width: ${chaos.chaosLevel}%; background: ${chaosColor};"></div>
            </div>
            <div class="gauge-detail">
              <span>Schutz-Defizit: +${chaos.penalties.policePenalty}%</span>
              <span>Sonderfiguren: +${chaos.penalties.specialFiguresPenalty}%</span>
            </div>
          </div>

          <!-- 3. Gebäude -->
          <div class="rdo-town-sim-gauge-card">
            <div class="gauge-header">
              <span class="gauge-label">🏗️ Gebäude-Health</span>
              <span class="gauge-val" style="color: ${buildingColor}">${avgBuildingHealth}%</span>
            </div>
            <div class="rdo-sim-bar-bg">
              <div class="rdo-sim-bar-fill" style="width: ${avgBuildingHealth}%; background: ${buildingColor};"></div>
            </div>
            <div class="gauge-detail">
              <span>${bHealthValues.length} Gebäude im Zustandsregister</span>
              <span>Queue: ${buildings.repairQueue.length} Tickets</span>
            </div>
          </div>

          <!-- 4. Handel -->
          <div class="rdo-town-sim-gauge-card">
            <div class="gauge-header">
              <span class="gauge-label">⚖️ Handel &amp; Preise</span>
              <span class="gauge-val" style="color: #60a5fa">${trade.tradeIndex}%</span>
            </div>
            <div class="rdo-sim-bar-bg">
              <div class="rdo-sim-bar-fill" style="width: ${trade.tradeIndex}%; background: #60a5fa;"></div>
            </div>
            <div class="gauge-detail">
              <span>Regulär: ${trade.prices.regularGoodsMultiplier}x | Schmuggel: ${trade.prices.contrabandMultiplier}x</span>
              <span>Wagen: ${Math.round(trade.deliveryWagon.nextDeliverySeconds)}s | Zug: ${Math.round(trade.trainDelivery.nextTrainSeconds)}s</span>
            </div>
          </div>

          <!-- 5. Sozialverhalten -->
          <div class="rdo-town-sim-gauge-card">
            <div class="gauge-header">
              <span class="gauge-label">🍻 Sozialverhalten</span>
              <span class="gauge-val" style="color: #34d399">${social.socialHarmony}%</span>
            </div>
            <div class="rdo-sim-bar-bg">
              <div class="rdo-sim-bar-fill" style="width: ${social.socialHarmony}%; background: #34d399;"></div>
            </div>
            <div class="gauge-detail">
              <span>Besucher: ${social.venueVisitors.smithfieldsSaloon} Smithfield's, ${social.venueVisitors.keanesSaloon} Keane's, ${social.venueVisitors.cinemaTent} Kino</span>
              <span>Betrunkene: ${social.drunkCount} | Aggressive: ${social.aggressiveCount}</span>
            </div>
          </div>

          <!-- 6. Sauberkeit -->
          <div class="rdo-town-sim-gauge-card">
            <div class="gauge-header">
              <span class="gauge-label">🧹 Sauberkeit</span>
              <span class="gauge-val" style="color: ${cleanColor}">${cleanliness.townCleanliness}%</span>
            </div>
            <div class="rdo-sim-bar-bg">
              <div class="rdo-sim-bar-fill" style="width: ${cleanliness.townCleanliness}%; background: ${cleanColor};"></div>
            </div>
            <div class="gauge-detail">
              <span>Geschirr: ${cleanliness.dirtyDishesCount} Teller | Leichen: ${cleanliness.corpseCount}</span>
              <span>Ungeziefer: ${isVerminActive ? '<strong style="color:#ef4444">⚠️ Aktiv (' + cleanliness.verminCount + ')</strong>' : 'Inaktiv'}</span>
            </div>
          </div>
        </div>

        <!-- Detail Subsystems Section Grid -->
        <div class="rdo-town-sim-sub-grid">
          <!-- Subsystem A: Polizei & Respawn Leiter -->
          <div class="rdo-town-sim-panel">
            <div class="rdo-town-sim-panel-header">
              <h3>👮 1. Polizei-Streife &amp; Respawn-Leiter (${police.respawnLadderMinutes.join(', ')} Min)</h3>
            </div>
            <div class="rdo-town-sim-panel-body">
              <p class="panel-hint">Jeder lebende Streifenpolizist sichert +25% Schutz. Bei Tod greift die exponentielle Respawn-Leiter. 10 Min unfallfreier Dienst deeskalieren eine Stufe.</p>
              <table class="rdo-sim-table">
                <thead>
                  <tr>
                    <th>Deputy</th>
                    <th>Status</th>
                    <th>Leiterstufe / Intervall</th>
                    <th>Countdown</th>
                    <th>Aktion</th>
                  </tr>
                </thead>
                <tbody>
                  ${police.officers.map(o => {
                    const isAlive = o.status === 'active';
                    const intervalMin = police.respawnLadderMinutes[o.currentLadderIndex];
                    return `
                      <tr>
                        <td>
                          <strong>${escapeHtml(o.name)}</strong>
                          <div class="dim-text">${escapeHtml(o.badgeNumber)} · ${escapeHtml(o.routeId)} · Friedensradius ${o.peaceRadiusMeters} m</div>
                        </td>
                        <td>
                          <span class="rdo-sim-badge ${isAlive ? 'green' : 'red'}">${isAlive ? 'Aktiv im Dienst' : 'Gefallen'}</span>
                        </td>
                        <td>Stufe ${o.currentLadderIndex + 1} (${intervalMin} Min)</td>
                        <td>${isAlive ? '—' : `${Math.ceil(o.respawnRemainingSec)}s`}</td>
                        <td>
                          ${isAlive ? `
                            <button type="button" class="rdo-action-link danger" data-action="town-sim-kill-officer" data-officer-id="${escapeHtml(o.id)}">Erschießen</button>
                          ` : `
                            <button type="button" class="rdo-action-link green" data-action="town-sim-revive-officer" data-officer-id="${escapeHtml(o.id)}">Wiederbeleben</button>
                          `}
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>

          <!-- Subsystem B: Gebäude & Bauarbeiter-Team -->
          <div class="rdo-town-sim-panel">
            <div class="rdo-town-sim-panel-header">
              <h3>🏗️ 2. Gebäude-Reparaturen &amp; 3-Mann Bau-Team</h3>
            </div>
            <div class="rdo-town-sim-panel-body">
              <div class="team-status-banner">
                <div>
                  <strong>Bau-Team:</strong> ${buildings.repairTeam.workers.map(worker => escapeHtml(worker.name)).join(', ')}
                </div>
                <div>
                  <strong>Status:</strong> <span class="rdo-sim-badge ${buildings.repairTeam.status === 'repairing' ? 'yellow' : 'green'}">
                    ${escapeHtml(buildings.repairTeam.status)}${buildings.repairTeam.activeTicketId ? ` · ${escapeHtml(buildings.repairTeam.activeTicketId)}` : ''}
                  </span>
                </div>
              </div>
              <p class="panel-hint">Reparaturgeschwindigkeit: 15s pro 10% Schaden. Tickets werden automatisch bei Health &le; 80% eingereiht und sequenziell abgearbeitet.</p>
              
              <div class="quick-damage-bar">
                <button type="button" class="rdo-town-sim-btn secondary small" data-action="town-sim-damage-saloon">
                  🔨 Smithfield's Saloon beschädigen (-25%)
                </button>
              </div>

              <div class="repair-queue-box">
                <h4>Aktive Reparatur-Warteschlange (${buildings.repairQueue.length})</h4>
                ${buildings.repairQueue.length === 0 ? `
                  <div class="empty-hint">Keine offenen Reparaturtickets.</div>
                ` : `
                  <ul class="queue-list">
                    ${buildings.repairQueue.map(q => {
                      const repairProgress = q.status === 'in_progress' && buildings.repairTeam.requiredSeconds > 0
                        ? Math.round((buildings.repairTeam.workProgressSeconds / buildings.repairTeam.requiredSeconds) * 100)
                        : (q.status === 'completed' ? 100 : 0);
                      return `
                        <li class="queue-item">
                          <div>
                            <strong>${escapeHtml(q.buildingId)}</strong>
                            <span class="dim-text">Ziel: ${q.targetHealth}% (Fortschritt: ${repairProgress}%)</span>
                          </div>
                          <button type="button" class="rdo-action-link green" data-action="town-sim-repair-building" data-building-id="${escapeHtml(q.buildingId)}">
                            Sofort reparieren
                          </button>
                        </li>
                      `;
                    }).join('')}
                  </ul>
                `}
              </div>
            </div>
          </div>

          <!-- Subsystem C: Handel & Preis-Matrix -->
          <div class="rdo-town-sim-panel">
            <div class="rdo-town-sim-panel-header">
              <h3>📦 3. Handel, Lieferwagen &amp; Station-Zug</h3>
            </div>
            <div class="rdo-town-sim-panel-body">
              <div class="trade-logistic-grid">
                <div class="trade-card">
                  <h4>🚚 Western Delivery Wagon</h4>
                  <div>Status: <strong>${escapeHtml(trade.deliveryWagon.status)}</strong></div>
                  <div>Nächste Tour: <strong>${Math.round(trade.deliveryWagon.nextDeliverySeconds)}s</strong></div>
                  <div class="dim-text">Ziel ${escapeHtml(trade.deliveryWagon.destinationShop)} · Route ${escapeHtml(trade.deliveryWagon.currentRoute)}</div>
                  <div class="dim-text">Fracht ${trade.deliveryWagon.cargoTypes.map(escapeHtml).join(', ')}</div>
                </div>
                <div class="trade-card">
                  <h4>🚂 Valentine Station Güterzug</h4>
                  <div>Status: <strong>${escapeHtml(trade.trainDelivery.status)}</strong></div>
                  <div>Nächster Zug: <strong>${Math.round(trade.trainDelivery.nextTrainSeconds)}s</strong></div>
                  <div class="dim-text">Abladezeit ${trade.trainDelivery.unloadingDurationSeconds}s · Fracht ${trade.trainDelivery.cargoManifest.map(escapeHtml).join(', ')}</div>
                </div>
              </div>
              <h4 style="margin-top: 12px; margin-bottom: 6px;">Dynamische Preis-Matrix (Schutz &harr; Schmuggel)</h4>
              <table class="rdo-sim-table">
                <thead>
                  <tr>
                    <th>Warenkategorie</th>
                    <th>Preismultiplikator</th>
                    <th>Marktbedingung</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Reguläre Waren (Lebensmittel, Munition, Werkzeuge)</td>
                    <td><strong style="color: #60a5fa">${trade.prices.regularGoodsMultiplier}x</strong></td>
                    <td class="dim-text">Günstiger bei hoher Polizeipräsenz, teurer bei Anarchie</td>
                  </tr>
                  <tr>
                    <td>Schwarzmarkt &amp; Contraband (Schwarzbrand, Hehlerware)</td>
                    <td><strong style="color: #f87171">${trade.prices.contrabandMultiplier}x</strong></td>
                    <td class="dim-text">Teuer/selten bei wachsamer Polizei, billig bei Chaos</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <!-- Subsystem D: Sozialverhalten & Sauberkeit -->
          <div class="rdo-town-sim-panel">
            <div class="rdo-town-sim-panel-header">
              <h3>🍻 4. Sozialverhalten, Sauberkeit &amp; Bestatter Silas</h3>
            </div>
            <div class="rdo-town-sim-panel-body">
              <div class="social-clean-row">
                <div class="social-controls-box">
                  <h4>Bürger &amp; Nachtleben</h4>
                  <div class="control-row">
                    <span>Betrunkene NPCs: <strong>${social.drunkCount}</strong></span>
                    <div>
                      <button type="button" class="rdo-sim-btn-mini" data-action="town-sim-spawn-drunk">+1</button>
                      <button type="button" class="rdo-sim-btn-mini" data-action="town-sim-remove-drunk">-1</button>
                    </div>
                  </div>
                  <div class="control-row">
                    <span>Aggressive NPCs: <strong>${social.aggressiveCount}</strong></span>
                    <div>
                      <button type="button" class="rdo-sim-btn-mini" data-action="town-sim-spawn-aggressive">+1</button>
                      <button type="button" class="rdo-sim-btn-mini" data-action="town-sim-remove-aggressive">-1</button>
                    </div>
                  </div>

                </div>

                <div class="clean-controls-box">
                  <h4>Hygiene &amp; Bestattung</h4>
                  <div class="control-row">
                    <span>Schmutzgeschirr: <strong>${cleanliness.dirtyDishesCount} Teller</strong></span>
                    <div>
                      <button type="button" class="rdo-sim-btn-mini" data-action="town-sim-add-dishes">+5</button>
                      <button type="button" class="rdo-sim-btn-mini" data-action="town-sim-clean-dishes">-5</button>
                    </div>
                  </div>
                  <div class="control-row">
                    <span>Leichen: <strong>${cleanliness.corpseCount}</strong></span>
                    <div>
                      <button type="button" class="rdo-sim-btn-mini" data-action="town-sim-add-corpse">+1</button>
                    </div>
                  </div>
                  <div class="dim-text" style="margin-top: 6px;">
                    ${escapeHtml(cleanliness.undertaker.name)} · <strong>${escapeHtml(cleanliness.undertaker.status)}</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  private renderEditModal(): string {
    if (!this.activeModal) return '';

    const { type, id, validationError, validationSuccess, draftValues } = this.activeModal;

    let contentHtml = '';
    let titleText = '';

    if (type === 'node') {
      const node = this.nodes.find(n => n.id === id);
      if (!node) return '';
      titleText = `Knoten bearbeiten: ${node.title}`;
      const titleVal = draftValues?.title !== undefined ? draftValues.title : node.title;
      const descVal = draftValues?.desc !== undefined ? draftValues.desc : (node.description ?? '');
      const statusVal = draftValues?.status !== undefined ? draftValues.status : node.implementationStatus;
      const minVal = draftValues?.min !== undefined ? draftValues.min : (node.config?.minRange ?? 0);
      const maxVal = draftValues?.max !== undefined ? draftValues.max : (node.config?.maxRange ?? 100);

      contentHtml = `
        <div class="app-form-group">
          <label for="modal-node-title">Knotentitel</label>
          <input type="text" id="modal-node-title" value="${escapeHtml(titleVal)}">
        </div>
        <div class="app-form-group">
          <label for="modal-node-desc">Beschreibung</label>
          <textarea id="modal-node-desc" rows="3" style="padding: 8px; background: rgba(15,10,7,0.85); border: 1px solid rgba(186,150,105,0.3); color: #f4ecd8; border-radius: 4px;">${escapeHtml(descVal)}</textarea>
        </div>
        <div class="app-form-row">
          <div class="app-form-group">
            <label for="modal-node-status">Implementierungs-Status</label>
            <select id="modal-node-status">
              <option value="implemented" ${statusVal === 'implemented' ? 'selected' : ''}>Implemented</option>
              <option value="planned" ${statusVal === 'planned' ? 'selected' : ''}>Planned</option>
            </select>
          </div>
          <div class="app-form-group">
            <label>Knoten-Typ (Readonly)</label>
            <input type="text" value="${escapeHtml(node.nodeType)}" disabled style="opacity: 0.6;">
          </div>
        </div>
        <div class="app-form-row">
          <div class="app-form-group">
            <label for="modal-node-min">Min-Wertebereich</label>
            <input type="number" id="modal-node-min" value="${minVal}">
          </div>
          <div class="app-form-group">
            <label for="modal-node-max">Max-Wertebereich</label>
            <input type="number" id="modal-node-max" value="${maxVal}">
          </div>
        </div>
      `;
    } else if (type === 'object') {
      const obj = this.objects.find(o => o.id === id);
      if (!obj) return '';
      titleText = `Spielobjekt bearbeiten: ${obj.name}`;
      const nameVal = draftValues?.name !== undefined ? draftValues.name : obj.name;
      const descVal = draftValues?.desc !== undefined ? draftValues.desc : obj.description;
      const catVal = draftValues?.category !== undefined ? draftValues.category : obj.category;
      const statusVal = draftValues?.status !== undefined ? draftValues.status : obj.implementationStatus;

      contentHtml = `
        <div class="app-form-group">
          <label for="modal-obj-name">Objektname</label>
          <input type="text" id="modal-obj-name" value="${escapeHtml(nameVal)}">
        </div>
        <div class="app-form-group">
          <label for="modal-obj-desc">Beschreibung</label>
          <textarea id="modal-obj-desc" rows="3" style="padding: 8px; background: rgba(15,10,7,0.85); border: 1px solid rgba(186,150,105,0.3); color: #f4ecd8; border-radius: 4px;">${escapeHtml(descVal)}</textarea>
        </div>
        <div class="app-form-row">
          <div class="app-form-group">
            <label for="modal-obj-category">Kategorie</label>
            <input type="text" id="modal-obj-category" value="${escapeHtml(catVal)}">
          </div>
          <div class="app-form-group">
            <label for="modal-obj-status">Status</label>
            <select id="modal-obj-status">
              <option value="implemented" ${statusVal === 'implemented' ? 'selected' : ''}>Implemented</option>
              <option value="planned" ${statusVal === 'planned' ? 'selected' : ''}>Planned</option>
            </select>
          </div>
        </div>
      `;
    } else if (type === 'npc') {
      const npc = this.npcSpawns.find(n => n.npcKey === id || n.id === id);
      if (!npc) return '';
      titleText = `NPC-Konfiguration bearbeiten: ${npc.name}`;
      const nameVal = draftValues?.name !== undefined ? draftValues.name : npc.name;
      const roleVal = draftValues?.role !== undefined ? draftValues.role : npc.role;
      const statusVal = draftValues?.status !== undefined ? draftValues.status : npc.implementationStatus;
      const combatVal = draftValues?.combat !== undefined ? draftValues.combat : npc.preferences.combatStyle;
      const dispVal = draftValues?.disposition !== undefined ? draftValues.disposition : npc.preferences.dialogueDisposition;
      const radiusVal = draftValues?.radius !== undefined ? draftValues.radius : (npc.conditions.proximityRadiusMeters ?? 25);

      contentHtml = `
        <div class="app-form-row">
          <div class="app-form-group">
            <label for="modal-npc-name">Name</label>
            <input type="text" id="modal-npc-name" value="${escapeHtml(nameVal)}">
          </div>
          <div class="app-form-group">
            <label for="modal-npc-role">Rolle / Berufung</label>
            <input type="text" id="modal-npc-role" value="${escapeHtml(roleVal)}">
          </div>
        </div>
        <div class="app-form-row">
          <div class="app-form-group">
            <label for="modal-npc-status">Status</label>
            <select id="modal-npc-status">
              <option value="implemented" ${statusVal === 'implemented' ? 'selected' : ''}>Implemented</option>
              <option value="planned" ${statusVal === 'planned' ? 'selected' : ''}>Planned</option>
            </select>
          </div>
          <div class="app-form-group">
            <label for="modal-npc-radius">Auslöse-Radius (Meter)</label>
            <input type="number" id="modal-npc-radius" value="${radiusVal}">
          </div>
        </div>
        <div class="app-form-row">
          <div class="app-form-group">
            <label for="modal-npc-combat">Kampf-Verhalten</label>
            <input type="text" id="modal-npc-combat" value="${escapeHtml(combatVal)}">
          </div>
          <div class="app-form-group">
            <label for="modal-npc-disposition">Gesprächs-Disposition</label>
            <input type="text" id="modal-npc-disposition" value="${escapeHtml(dispVal)}">
          </div>
        </div>
      `;
    }

    return `
      <div class="rdo-logic-modal-overlay" role="dialog" aria-modal="true" data-testid="logic-edit-modal">
        <div class="rdo-logic-modal">
          <div class="rdo-logic-modal-header">
            <h3>${escapeHtml(titleText)}</h3>
            <button type="button" class="small" data-action="modal-cancel">✕</button>
          </div>
          <div class="rdo-logic-modal-body">
            ${validationError ? `
              <div class="rdo-logic-modal-msg error" role="alert">
                <strong>Fehler:</strong> ${escapeHtml(validationError)}
              </div>
            ` : ''}
            ${validationSuccess ? `
              <div class="rdo-logic-modal-msg success" role="status">
                <strong>Erfolg:</strong> ${escapeHtml(validationSuccess)}
              </div>
            ` : ''}
            ${contentHtml}
          </div>
          <div class="rdo-logic-modal-footer">
            <button type="button" class="small" data-action="modal-validate" data-modal-validate>Validieren</button>
            <button type="button" class="small primary" data-action="modal-save" data-modal-save>Speichern</button>
            <button type="button" class="small" data-action="modal-cancel" data-modal-cancel>Abbrechen</button>
          </div>
        </div>
      </div>
    `;
  }

  // ==========================================
  // Event Listeners (Defensive Code Guard)
  // ==========================================
  private attachEventListeners(): void {
    const handleAction = (e: Event) => {
      try {
        const target = (e.target as HTMLElement)?.closest('[data-action]') as HTMLElement | null;
        if (!target) return;
        const action = target.dataset.action;
        if (action?.startsWith('town-sim-') && this.store.getRecovery()) return;

        switch (action) {
          case 'admin':
            if (this.onNavigate) this.onNavigate('admin');
            break;
          case 'admin-tool-assets':
            if (this.onNavigate) this.onNavigate('admin-assets');
            break;
          case 'admin-tool-worldeditor':
            if (this.onNavigate) this.onNavigate('admin-worldeditor');
            break;
          case 'dismiss-feedback':
            this.feedbackMessage = null;
            this.errorMessage = null;
            this.render();
            break;
          case 'logic-reset-defaults':
            void this.resetToDefaults();
            break;
          case 'logic-save-draft':
            this.saveDraft();
            break;
          case 'logic-undo':
          case 'logic-redo':
            if (!this.store.getRecovery() && (action === 'logic-undo' ? this.store.undo() : this.store.redo())) {
              this.restoreDraftView();
              this.render();
            }
            break;
          case 'logic-recover-restore':
          case 'logic-recover-restart':
            this.recoverDraft(action === 'logic-recover-restore' ? 'restore' : 'restart');
            break;
          case 'logic-export-recovery':
            this.exportRecoveredDrafts();
            break;
          case 'edit-node': {
            const nodeId = target.dataset.nodeId;
            if (nodeId) this.openEditModal('node', nodeId);
            break;
          }
          case 'edit-object': {
            const objectId = target.dataset.objectId;
            if (objectId) this.openEditModal('object', objectId);
            break;
          }
          case 'edit-npc': {
            const npcKey = target.dataset.npcKey;
            if (npcKey) this.openEditModal('npc', npcKey);
            break;
          }
          case 'modal-validate':
            this.handleModalValidate();
            break;
          case 'modal-save':
            this.handleModalSave();
            break;
          case 'modal-cancel':
            this.closeEditModal();
            break;
          case 'logic-test-cycle':
            this.addTestCycle();
            break;
          case 'logic-resolve-cycle':
            this.resolveCycle();
            break;
          case 'logic-sim-trigger': {
            if (this.selectedNodeId) {
              this.simulateTriggerFlow(this.selectedNodeId);
            }
            break;
          }
          case 'toggle-situational-context':
            this.toggleSituationalContext();
            break;
          case 'save-prop-bounds': {
            const objectId = target.dataset.objectId;
            const propKey = target.dataset.propKey;
            if (objectId && propKey) {
              const minInput = this.container.querySelector<HTMLInputElement>(`input[data-bound="min"][data-prop="${propKey}"]`);
              const maxInput = this.container.querySelector<HTMLInputElement>(`input[data-bound="max"][data-prop="${propKey}"]`);
              if (minInput && maxInput) {
                const min = parseFloat(minInput.value);
                const max = parseFloat(maxInput.value);
                this.updatePropertyBounds(objectId, propKey, min, max);
              }
            }
            break;
          }
          case 'navigate-asset': {
            const assetId = target.dataset.assetId;
            if (assetId && this.onNavigate) {
              this.onNavigate('admin-assets', { assetId });
            }
            break;
          }
          case 'navigate-worldeditor': {
            if (this.onNavigate) {
              this.onNavigate('admin-worldeditor');
            }
            break;
          }
          case 'focus-node': {
            const targetId = target.dataset.targetId;
            if (targetId) {
              this.selectNode(targetId);
            }
            break;
          }
          case 'create-snapshot': {
            const tagInput = this.container.querySelector<HTMLInputElement>('#rdo-snapshot-tag-input');
            const tag = tagInput?.value.trim() || `v1.${this.snapshots.length + 1}-manual-snapshot`;
            void this.createSnapshot(tag);
            break;
          }
          case 'restore-snapshot': {
            const tag = target.dataset.tag;
            if (tag) {
              void this.restoreSnapshot(tag);
            }
            break;
          }
          case 'town-sim-reset-new-game':
            this.simManager.resetToNewGame();
            this.feedbackMessage = 'Stadt-Simulation auf den Startzustand zurückgesetzt.';
            this.render();
            break;
          case 'town-sim-simulate-shootout': {
            const res = this.simManager.simulateShootout();
            this.feedbackMessage = `Schusswechsel: ${res.message}`;
            this.render();
            break;
          }
          case 'town-sim-toggle-gremlin': {
            const current = this.simManager.getState().chaos.activeSpecialFigures.includes('gremlin');
            this.simManager.toggleSpecialFigure('gremlin', !current);
            this.feedbackMessage = !current ? 'Gremlin aktiviert (+25% Chaos).' : 'Gremlin neutralisiert (-25% Chaos).';
            this.render();
            break;
          }
          case 'town-sim-kill-officer': {
            const offId = target.dataset.officerId;
            if (offId) {
              this.simManager.killOfficer(offId);
              this.feedbackMessage = `Deputy ${offId} erschossen! Schutz sinkt, Respawn-Leiter aktiv.`;
              this.render();
            }
            break;
          }
          case 'town-sim-revive-officer': {
            const offId = target.dataset.officerId;
            if (offId) {
              this.simManager.reviveOfficer(offId);
              this.feedbackMessage = `Deputy ${offId} sofort in den Dienst zurückgekehrt.`;
              this.render();
            }
            break;
          }
          case 'town-sim-damage-saloon': {
            this.simManager.damageBuilding('smithfields-saloon', 25);
            this.feedbackMessage = "Smithfield's Saloon auf 75% beschädigt. Reparaturticket automatisch in der Queue.";
            this.render();
            break;
          }
          case 'town-sim-repair-building': {
            const bId = target.dataset.buildingId;
            if (bId) {
              this.simManager.repairBuildingInstant(bId);
              this.feedbackMessage = `Gebäude ${bId} sofort repariert (100%).`;
              this.render();
            }
            break;
          }
          case 'town-sim-spawn-drunk':
            this.simManager.spawnDrunkNpc();
            this.render();
            break;
          case 'town-sim-remove-drunk':
            this.simManager.removeDrunkNpc();
            this.render();
            break;
          case 'town-sim-spawn-aggressive':
            this.simManager.spawnAggressiveNpc();
            this.render();
            break;
          case 'town-sim-remove-aggressive':
            this.simManager.removeAggressiveNpc();
            this.render();
            break;
          case 'town-sim-add-dishes':
            this.simManager.addDirtyDishes(5);
            this.render();
            break;
          case 'town-sim-clean-dishes':
            this.simManager.cleanDishes(5);
            this.render();
            break;
          case 'town-sim-add-corpse':
            this.simManager.registerCorpse();
            this.feedbackMessage = 'Leiche registriert. Bestatter Silas Graves ausgerückt.';
            this.render();
            break;
        }
      } catch (err) {
        console.error('[AdminLogicConsole] Action handler error:', err);
      }
    };

    const handleTabClick = (e: Event) => {
      try {
        const target = (e.target as HTMLElement)?.closest('[data-tab]') as HTMLElement | null;
        if (!target) return;
        const tab = target.dataset.tab as LogicConsoleTab;
        if (tab && tab !== this.activeTab) {
          this.setActiveTab(tab);
        }
      } catch (err) {
        console.error('[AdminLogicConsole] Tab switch error:', err);
      }
    };

    const handleNodeClick = (e: Event) => {
      try {
        const target = (e.target as HTMLElement)?.closest('[data-node-id]') as HTMLElement | null;
        if (!target) return;
        const nodeId = target.dataset.nodeId;
        if (nodeId && nodeId !== this.selectedNodeId) {
          this.selectNode(nodeId);
        }
      } catch (err) {
        console.error('[AdminLogicConsole] Node select error:', err);
      }
    };

    const handleObjectClick = (e: Event) => {
      try {
        const target = (e.target as HTMLElement)?.closest('[data-object-id]') as HTMLElement | null;
        if (!target) return;
        const objectId = target.dataset.objectId;
        if (objectId && objectId !== this.selectedObjectId) {
          this.selectObject(objectId);
        }
      } catch (err) {
        console.error('[AdminLogicConsole] Object select error:', err);
      }
    };

    const handleNpcClick = (e: Event) => {
      try {
        const target = (e.target as HTMLElement)?.closest('[data-npc-key]') as HTMLElement | null;
        if (!target) return;
        const npcKey = target.dataset.npcKey;
        if (npcKey && npcKey !== this.selectedNpcKey) {
          this.selectNpc(npcKey);
        }
      } catch (err) {
        console.error('[AdminLogicConsole] NPC select error:', err);
      }
    };

    const handleFilterChange = (e: Event) => {
      try {
        const target = e.target as HTMLSelectElement | null;
        if (!target || !target.dataset.filter) return;
        const filter = target.dataset.filter;
        if (filter === 'node-type') {
          this.nodeTypeFilter = target.value;
          this.render();
        } else if (filter === 'node-status') {
          this.nodeStatusFilter = target.value;
          this.render();
        } else if (filter === 'object-category') {
          this.objectCategoryFilter = target.value;
          this.render();
        } else if (filter === 'object-status') {
          this.objectStatusFilter = target.value;
          this.render();
        }
      } catch (err) {
        console.error('[AdminLogicConsole] Filter change error:', err);
      }
    };

    this.container.addEventListener('click', handleAction);
    this.container.addEventListener('click', handleTabClick);
    this.container.addEventListener('click', handleNodeClick);
    this.container.addEventListener('click', handleObjectClick);
    this.container.addEventListener('click', handleNpcClick);
    this.container.addEventListener('change', handleFilterChange);

    this.cleanupFns.push(() => {
      this.container.removeEventListener('click', handleAction);
      this.container.removeEventListener('click', handleTabClick);
      this.container.removeEventListener('click', handleNodeClick);
      this.container.removeEventListener('click', handleObjectClick);
      this.container.removeEventListener('click', handleNpcClick);
      this.container.removeEventListener('change', handleFilterChange);
    });
  }
}

export function mountLogicConsole(container: HTMLElement, options?: AdminLogicConsoleOptions): AdminLogicConsole {
  return new AdminLogicConsole(container, options);
}
