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
  DEFAULT_GAME_OBJECTS,
  DEFAULT_GAME_LOGIC_NODES,
  DEFAULT_NPC_SPAWNS,
  findCyclePath
} from '@rdo-rpg/shared';

export function escapeHtml(str: unknown): string {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export type LogicConsoleTab = 'graph' | 'objects' | 'npc-spawns' | 'snapshots';

export interface AdminLogicConsoleOptions {
  initialAssetId?: string | null;
  initialNodeId?: string | null;
  initialTab?: LogicConsoleTab;
  onNavigate?: (screen: string, params?: Record<string, string>) => void;
  apiBaseUrl?: string;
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

  constructor(container: HTMLElement, options: AdminLogicConsoleOptions = {}) {
    this.container = container;
    this.onNavigate = options.onNavigate;
    this.apiBaseUrl = options.apiBaseUrl ?? '/api/admin/logic';

    this.nodes = options.initialNodes ? [...options.initialNodes] : [...DEFAULT_GAME_LOGIC_NODES];
    this.objects = options.initialObjects ? [...options.initialObjects] : [...DEFAULT_GAME_OBJECTS];
    this.npcSpawns = options.initialNpcSpawns ? [...options.initialNpcSpawns] : [...DEFAULT_NPC_SPAWNS];
    this.snapshots = options.initialSnapshots ? [...options.initialSnapshots] : [
      {
        id: 'snp-default-01',
        graphId: 'main_game_loop',
        versionTag: 'v1.0-release-baseline',
        snapshotData: { nodeCount: this.nodes.length, nodes: this.nodes },
        createdAt: '2026-11-18T12:00:00.000Z'
      }
    ];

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
    this.render();
    this.attachEventListeners();
    void this.loadBackendData(options.initialAssetId, options.initialNodeId);
  }

  public async loadBackendData(preserveAssetId?: string | null, preserveNodeId?: string | null): Promise<void> {
    try {
      const [nodesRes, objectsRes, npcsRes, snapsRes] = await Promise.all([
        fetch(`${this.apiBaseUrl}/nodes?graphId=main_game_loop`, { credentials: 'same-origin' }).catch(() => null),
        fetch(`${this.apiBaseUrl}/objects`, { credentials: 'same-origin' }).catch(() => null),
        fetch(`${this.apiBaseUrl}/npc-spawns`, { credentials: 'same-origin' }).catch(() => null),
        fetch(`${this.apiBaseUrl}/snapshots?graphId=main_game_loop`, { credentials: 'same-origin' }).catch(() => null)
      ]);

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

    if (min > max) {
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

    this.feedbackMessage = `Grenzwerte für "${prop.label}" erfolgreich aktualisiert: [${min} .. ${max}].`;
    this.errorMessage = null;

    // Send async backend patch
    void fetch(`${this.apiBaseUrl}/objects/${objectId}`, {
      method: 'PATCH',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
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
    this.feedbackMessage = `Snapshot "${versionTag}" erfolgreich erstellt.`;

    void fetch(`${this.apiBaseUrl}/snapshots`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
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

    const data = target.snapshotData as any;
    if (Array.isArray(data?.nodes)) {
      this.nodes = JSON.parse(JSON.stringify(data.nodes));
      this.validateCycleState();
      this.feedbackMessage = `Stand auf Version "${versionTag}" (${this.nodes.length} Knoten) zurückgesetzt.`;

      void fetch(`${this.apiBaseUrl}/snapshots/${versionTag}/restore`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ graphId: 'main_game_loop' })
      }).catch(() => null);

      if (!this.disposed) this.render();
    }
  }

  public async resetToDefaults(): Promise<void> {
    this.nodes = [...DEFAULT_GAME_LOGIC_NODES];
    this.objects = [...DEFAULT_GAME_OBJECTS];
    this.npcSpawns = [...DEFAULT_NPC_SPAWNS];
    this.validateCycleState();
    this.feedbackMessage = 'Alle Spielregeln, Grenzwerte und NPC-Matrizen auf die Werkseinstellungen zurückgesetzt.';

    void fetch(`${this.apiBaseUrl}/reset`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ graphId: 'main_game_loop' })
    }).catch(() => null);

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
  private render(): void {
    if (this.disposed) return;

    const implementedNodesCount = this.nodes.filter(n => n.implementationStatus === 'implemented').length;
    const implementedObjectsCount = this.objects.filter(o => o.implementationStatus === 'implemented').length;
    const isCycle = this.cycleWarning !== null;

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
          <div style="display: flex; gap: 8px;">
            <button type="button" data-action="logic-reset-defaults" class="small">Auf Standard zurücksetzen</button>
          </div>
        </div>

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
        </nav>

        <!-- Active Tab Content -->
        <div class="rdo-logic-tab-body">
          ${this.renderActiveTabContent()}
        </div>
      </div>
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
                <span class="rdo-logic-status-badge ${escapeHtml(selectedNode.implementationStatus)}">
                  ${selectedNode.implementationStatus === 'implemented' ? '● Implemented' : '○ In Planning'}
                </span>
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
                <span class="rdo-logic-status-badge ${escapeHtml(selectedObj.implementationStatus)}">
                  ${selectedObj.implementationStatus === 'implemented' ? '● Implemented' : '○ Planned'}
                </span>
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
                <span class="rdo-logic-status-badge ${escapeHtml(selectedNpc.implementationStatus)}">
                  ${selectedNpc.implementationStatus === 'implemented' ? '● Implemented' : '○ Planned'}
                </span>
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
  // Event Listeners (Defensive Code Guard)
  // ==========================================
  private attachEventListeners(): void {
    const handleAction = (e: Event) => {
      try {
        const target = (e.target as HTMLElement)?.closest('[data-action]') as HTMLElement | null;
        if (!target) return;
        const action = target.dataset.action;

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
