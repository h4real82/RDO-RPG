// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  AdminLogicConsole,
  mountLogicConsole
} from './AdminLogicConsole';
import {
  DEFAULT_GAME_OBJECTS,
  DEFAULT_GAME_LOGIC_NODES,
  DEFAULT_NPC_SPAWNS
} from '@rdo-rpg/shared';

describe('AdminLogicConsole (H4R-248 Logic-Management Console)', () => {
  let container: HTMLElement;
  let consoleMgr: AdminLogicConsole;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    consoleMgr?.dispose();
    container.remove();
  });

  describe('1. Routing, Deep-Links & Initialization', () => {
    it('initializes with default seed data and selects the first node and object', () => {
      consoleMgr = mountLogicConsole(container);
      expect(consoleMgr.getNodes().length).toBeGreaterThanOrEqual(DEFAULT_GAME_LOGIC_NODES.length);
      expect(consoleMgr.getObjects().length).toBeGreaterThanOrEqual(DEFAULT_GAME_OBJECTS.length);
      expect(consoleMgr.getNpcSpawns().length).toBeGreaterThanOrEqual(DEFAULT_NPC_SPAWNS.length);

      expect(container.innerHTML).toContain('TOOL-LOGIC-01');
      expect(container.innerHTML).toContain('Logic-Management Console');

      const selectedNode = consoleMgr.getSelectedNode();
      expect(selectedNode).not.toBeNull();
      expect(selectedNode?.id).toBe(DEFAULT_GAME_LOGIC_NODES[0].id);

      const selectedObj = consoleMgr.getSelectedObject();
      expect(selectedObj).not.toBeNull();
      expect(selectedObj?.id).toBe(DEFAULT_GAME_OBJECTS[0].id);
    });

    it('preselects and focuses referenced assetId from deep-link into objects inspector', () => {
      consoleMgr = mountLogicConsole(container, {
        initialAssetId: 'prop_hotel_bed_double'
      });

      expect(consoleMgr.getActiveTab()).toBe('objects');
      const selected = consoleMgr.getSelectedObject();
      expect(selected).not.toBeNull();
      expect(selected?.assetId).toBe('prop_hotel_bed_double');
      expect(selected?.name).toContain('Deluxe Doppelbett Saints Hotel');

      // Inspector displays object details and bounds
      expect(container.innerHTML).toContain('Deluxe Doppelbett Saints Hotel');
      expect(container.innerHTML).toContain('Komfort-Wert');
      expect(container.innerHTML).toContain('Belegungs-Status');
    });

    it('preselects and focuses referenced nodeId from deep-link into logic graph', () => {
      consoleMgr = mountLogicConsole(container, {
        initialNodeId: 'cond_saloon_drunk_threshold'
      });

      expect(consoleMgr.getActiveTab()).toBe('graph');
      const selected = consoleMgr.getSelectedNode();
      expect(selected).not.toBeNull();
      expect(selected?.id).toBe('cond_saloon_drunk_threshold');

      // Inspector displays node details
      expect(container.innerHTML).toContain('Drunkenness Threshold Check');
      expect(container.innerHTML).toContain('threshold');
    });

    it('switches tabs smoothly between graph, objects, npc-spawns, and snapshots', () => {
      consoleMgr = mountLogicConsole(container);
      expect(consoleMgr.getActiveTab()).toBe('graph');

      consoleMgr.setActiveTab('objects');
      expect(consoleMgr.getActiveTab()).toBe('objects');
      expect(container.innerHTML).toContain('Objekte &amp; Wertebereiche');

      consoleMgr.setActiveTab('npc-spawns');
      expect(consoleMgr.getActiveTab()).toBe('npc-spawns');
      expect(container.innerHTML).toContain('NPC-Spawn &amp; Szenen-Matrix');

      consoleMgr.setActiveTab('snapshots');
      expect(consoleMgr.getActiveTab()).toBe('snapshots');
      expect(container.innerHTML).toContain('Snapshots &amp; Versionen');
    });
  });

  describe('2. Visual Game Logic Graph & DFS Cycle Detection', () => {
    beforeEach(() => {
      consoleMgr = mountLogicConsole(container, { initialTab: 'graph' });
    });

    it('verifies that the initial node graph is an acyclic DAG without circular loops', () => {
      const cycleCheck = consoleMgr.checkCycle();
      expect(cycleCheck.hasCycle).toBe(false);
      expect(cycleCheck.cycle).toBeNull();

      expect(container.innerHTML).toContain('Directed Acyclic Graph (DAG) Prüfung bestanden');
      expect(container.innerHTML).not.toContain('ZIRKULÄRE ABHÄNGIGKEIT GEFUNDEN');
    });

    it('detects and displays a warning banner when a circular dependency is introduced', () => {
      consoleMgr.addTestCycle();

      const cycleCheck = consoleMgr.checkCycle();
      expect(cycleCheck.hasCycle).toBe(true);
      expect(cycleCheck.cycle).not.toBeNull();
      expect(cycleCheck.cycle!.length).toBeGreaterThanOrEqual(3);

      expect(container.innerHTML).toContain('ZIRKULÄRE ABHÄNGIGKEIT GEFUNDEN');
      expect(container.innerHTML).toContain('Automatisch blockiert');

      // Resolving the cycle restores clean state
      consoleMgr.resolveCycle();
      const resolvedCheck = consoleMgr.checkCycle();
      expect(resolvedCheck.hasCycle).toBe(false);
      expect(container.innerHTML).toContain('Directed Acyclic Graph (DAG) Prüfung bestanden');
    });

    it('simulates trigger flow propagation through connected downstream nodes', () => {
      const activatedNodes = consoleMgr.simulateTriggerFlow('trig_player_whiskey_drink');
      expect(activatedNodes).toContain('trig_player_whiskey_drink');
      expect(activatedNodes).toContain('cond_saloon_drunk_threshold');
      expect(activatedNodes).toContain('act_trigger_brawl_event');
      expect(activatedNodes).toContain('spawn_sheriff_patrol');
      expect(activatedNodes).toContain('state_town_alert');

      expect(container.innerHTML).toContain('Trigger-Simulation ausgeführt');
    });

    it('renders dynamic SVG bezier connection layer and highlights cycle paths', () => {
      const svg = container.querySelector('.rdo-logic-graph-connections-svg');
      expect(svg).not.toBeNull();
      const connectionPaths = svg?.querySelectorAll('path[data-source-id]');
      expect(connectionPaths && connectionPaths.length).toBeGreaterThan(0);

      // Verify bezier curve definition
      const dAttr = connectionPaths?.[0].getAttribute('d');
      expect(dAttr).toContain('M ');
      expect(dAttr).toContain('C ');

      // Trigger test cycle
      consoleMgr.addTestCycle();
      const cyclePath = container.querySelector('.rdo-svg-cycle-path');
      expect(cyclePath).not.toBeNull();
      expect(cyclePath?.getAttribute('stroke')).toBe('#ef4444');
      expect(cyclePath?.getAttribute('stroke-dasharray')).toBe('6,4');
    });
  });

  describe('3. Implemented vs. Planned Status Badges', () => {
    it('displays clear Implemented (green) and Planned (amber) badges for logic nodes', () => {
      consoleMgr = mountLogicConsole(container, { initialTab: 'graph' });
      const nodes = consoleMgr.getNodes();

      const implementedNode = nodes.find(n => n.implementationStatus === 'implemented');
      const plannedNode = nodes.find(n => n.implementationStatus === 'planned');

      expect(implementedNode).toBeDefined();
      expect(plannedNode).toBeDefined();

      expect(container.innerHTML).toContain('● Implemented');
      expect(container.innerHTML).toContain('○ Planned');
    });

    it('displays clear Implemented and Planned badges for game objects and properties', () => {
      consoleMgr = mountLogicConsole(container, { initialTab: 'objects' });
      const objects = consoleMgr.getObjects();

      const implementedObj = objects.find(o => o.implementationStatus === 'implemented');
      const plannedObj = objects.find(o => o.implementationStatus === 'planned');

      expect(implementedObj).toBeDefined();
      expect(plannedObj).toBeDefined();

      consoleMgr.selectObject(implementedObj!.id);
      expect(container.innerHTML).toContain('● Implemented');

      consoleMgr.selectObject(plannedObj!.id);
      expect(container.innerHTML).toContain('○ Planned');
    });
  });

  describe('4. Property Bounds (Min/Max), Triggers & Situational Inactive Values', () => {
    beforeEach(() => {
      consoleMgr = mountLogicConsole(container, {
        initialAssetId: 'prop_hotel_bed_double',
        initialTab: 'objects'
      });
    });

    it('displays numeric properties with explicit min/max bounds and units', () => {
      const bed = consoleMgr.getSelectedObject();
      expect(bed).not.toBeNull();

      const comfort = bed?.properties.find(p => p.key === 'comfort_rating');
      expect(comfort).toBeDefined();
      expect(comfort?.min).toBe(0);
      expect(comfort?.max).toBe(100);
      expect(comfort?.unit).toBe('%');

      expect(container.innerHTML).toContain('Komfort-Wert');
      expect(container.innerHTML).toContain('Min-Grenze');
      expect(container.innerHTML).toContain('Max-Grenze');
    });

    it('updates min/max bounds and prevents invalid ranges where min > max', () => {
      const bed = consoleMgr.getSelectedObject()!;

      // Valid update
      const success = consoleMgr.updatePropertyBounds(bed.id, 'comfort_rating', 20, 90);
      expect(success).toBe(true);
      const prop = bed.properties.find(p => p.key === 'comfort_rating');
      expect(prop?.min).toBe(20);
      expect(prop?.max).toBe(90);

      // Invalid update (min > max)
      const invalid = consoleMgr.updatePropertyBounds(bed.id, 'comfort_rating', 95, 30);
      expect(invalid).toBe(false);
      expect(container.innerHTML).toContain('Ungültige Grenzwerte');
    });

    it('displays explicit event triggers for properties with action bindings', () => {
      const bed = consoleMgr.getSelectedObject()!;
      const comfort = bed.properties.find(p => p.key === 'comfort_rating')!;

      expect(comfort.triggers.length).toBeGreaterThan(0);
      const trigger = comfort.triggers[0];
      expect(trigger.event).toBe('onMax');
      expect(trigger.action).toBe('GrantWellRestedBuff');

      expect(container.innerHTML).toContain('onMax');
      expect(container.innerHTML).toContain('GrantWellRestedBuff');
    });

    it('marks situational properties as Inactive outside context, and activates them on context toggle', () => {
      const bed = consoleMgr.getSelectedObject()!;
      const noteProp = bed.properties.find(p => p.key === 'pillow_talk_whisper');
      expect(noteProp).toBeDefined();
      expect(noteProp?.isSituational).toBe(true);
      expect(noteProp?.isInactive).toBe(true);

      // Initially inactive badge
      expect(consoleMgr.isSituationalContextActiveState()).toBe(false);
      expect(container.innerHTML).toContain('Inactive (Situativ)');
      expect(container.innerHTML).toContain('Nachtzeit (23:00 - 05:00) &amp; Zimmer 2B gebucht');

      // Toggle situational context to active
      consoleMgr.toggleSituationalContext();
      expect(consoleMgr.isSituationalContextActiveState()).toBe(true);
      expect(container.innerHTML).toContain('Active (Situativ)');
      expect(container.innerHTML).toContain('[Status: Aktiviert]');

      // Toggle back
      consoleMgr.toggleSituationalContext();
      expect(consoleMgr.isSituationalContextActiveState()).toBe(false);
      expect(container.innerHTML).toContain('Inactive (Situativ)');
    });
  });

  describe('5. NPC Spawn Matrix & Dedicated Views (Special Functions, Preferences, Scenes, Special Scenes)', () => {
    beforeEach(() => {
      consoleMgr = mountLogicConsole(container, { initialTab: 'npc-spawns' });
      consoleMgr.selectNpc('npc_sheriff_malloy');
    });

    it('displays NPC spawn prerequisites, spawn type/mode, and time of day conditions', () => {
      const sheriff = consoleMgr.getSelectedNpc();
      expect(sheriff).not.toBeNull();
      expect(sheriff?.npcKey).toBe('npc_sheriff_malloy');
      expect(sheriff?.spawnType).toBe('schedule');

      expect(container.innerHTML).toContain('Sheriff Curtis Malloy');
      expect(container.innerHTML).toContain('06:00 – 22:00');
      expect(container.innerHTML).toContain('Büro des Sheriffs ist aufgeschlossen');
    });

    it('provides a dedicated, individually listed view for Special Functions', () => {
      const sheriff = consoleMgr.getSelectedNpc()!;
      expect(sheriff.specialFunctions.length).toBeGreaterThanOrEqual(2);

      expect(container.innerHTML).toContain('2. Spezielle Funktionen (Special Functions)');
      expect(container.innerHTML).toContain('Bounty Claim Verification');
      expect(container.innerHTML).toContain('Town Peacekeeper Aura');
      expect(container.innerHTML).toContain('onTalk');
      expect(container.innerHTML).toContain('onBrawlNear');
    });

    it('provides a dedicated, individually listed view for Preferences', () => {
      const sheriff = consoleMgr.getSelectedNpc()!;
      expect(sheriff.preferences.combatStyle).toBe('defensive');
      expect(sheriff.preferences.preferredLocations).toContain("Sheriff's Office");

      expect(container.innerHTML).toContain('3. Präferenzen &amp; Verhaltensmuster (Preferences)');
      expect(container.innerHTML).toContain('Kampf-Verhalten:');
      expect(container.innerHTML).toContain('defensive');
      expect(container.innerHTML).toContain("Sheriff's Office");
      expect(container.innerHTML).toContain('Kentucky Straight Rye Whiskey');
    });

    it('provides a dedicated, individually listed view for Scenes', () => {
      const sheriff = consoleMgr.getSelectedNpc()!;
      expect(sheriff.scenes.length).toBeGreaterThanOrEqual(2);

      expect(container.innerHTML).toContain('4. Szenen &amp; Routinen (Scenes)');
      expect(container.innerHTML).toContain('Morning Cell Inspection');
      expect(container.innerHTML).toContain('Saloon Dispute Mediation');
      expect(container.innerHTML).toContain('routine');
      expect(container.innerHTML).toContain('ambient');
    });

    it('provides a dedicated, individually listed view for Special Scenes (Cinematics)', () => {
      const sheriff = consoleMgr.getSelectedNpc()!;
      expect(sheriff.specialScenes.length).toBeGreaterThanOrEqual(1);

      expect(container.innerHTML).toContain('5. Spezial-Szenen &amp; Cutscenes (Special Scenes)');
      expect(container.innerHTML).toContain('Bank Robbery Standoff Climax');
      expect(container.innerHTML).toContain('cin_bank_heist_climax');
      expect(container.innerHTML).toContain('orbit_bank_facade_dolly');
      expect(container.innerHTML).toContain('Ja (QTE/DeadEye)');
    });
  });

  describe('6. Versioned Snapshots & Rollback', () => {
    beforeEach(() => {
      consoleMgr = mountLogicConsole(container, { initialTab: 'snapshots' });
    });

    it('creates a new versioned snapshot and adds it to the version history', async () => {
      const initialCount = consoleMgr.getSnapshots().length;
      const snapshot = await consoleMgr.createSnapshot('v2.0-brawl-balancing', 'Test snapshot notes');

      expect(snapshot.versionTag).toBe('v2.0-brawl-balancing');
      expect(consoleMgr.getSnapshots().length).toBe(initialCount + 1);

      expect(container.innerHTML).toContain('v2.0-brawl-balancing');
      expect(container.innerHTML).toContain('Snapshot "v2.0-brawl-balancing" erfolgreich erstellt');
    });

    it('restores node graph state from a selected snapshot', async () => {
      await consoleMgr.createSnapshot('v1.5-checkpoint');

      // Make a change
      consoleMgr.addTestCycle();
      expect(consoleMgr.checkCycle().hasCycle).toBe(true);

      // Restore from snapshot
      await consoleMgr.restoreSnapshot('v1.5-checkpoint');
      expect(consoleMgr.checkCycle().hasCycle).toBe(false);
      expect(container.innerHTML).toContain('zurückgesetzt');
    });

    it('resets rules and matrices to system defaults', async () => {
      await consoleMgr.resetToDefaults();
      expect(consoleMgr.getNodes().length).toBe(DEFAULT_GAME_LOGIC_NODES.length);
      expect(consoleMgr.getObjects().length).toBe(DEFAULT_GAME_OBJECTS.length);
      expect(consoleMgr.getNpcSpawns().length).toBe(DEFAULT_NPC_SPAWNS.length);
      expect(container.innerHTML).toContain('Werkseinstellungen zurückgesetzt');
    });
  });

  describe('7. Cross-Tool Deep Link Navigation', () => {
    it('triggers onNavigate callback with assetId when clicking "Im Asset-Manager ansehen"', () => {
      let navigatedScreen = '';
      let navigatedParams: Record<string, string> | undefined;

      consoleMgr = mountLogicConsole(container, {
        initialAssetId: 'prop_hotel_bed_double',
        initialTab: 'objects',
        onNavigate: (screen, params) => {
          navigatedScreen = screen;
          navigatedParams = params;
        }
      });

      const navBtn = container.querySelector<HTMLButtonElement>('button[data-action="navigate-asset"]');
      expect(navBtn).not.toBeNull();
      navBtn?.click();

      expect(navigatedScreen).toBe('admin-assets');
      expect(navigatedParams?.assetId).toBe('prop_hotel_bed_double');
    });
  });

  describe('8. Edit Workflow, Modal Dialog & Draft Persistence (Befund 2 Fixes)', () => {
    it('opens edit modal for selected logic node and validates inputs', () => {
      consoleMgr = mountLogicConsole(container, { initialTab: 'graph' });
      const editBtn = container.querySelector<HTMLButtonElement>('button[data-action="edit-node"]');
      expect(editBtn).not.toBeNull();
      editBtn?.click();

      expect(consoleMgr.getActiveModal()).not.toBeNull();
      expect(consoleMgr.getActiveModal()?.type).toBe('node');
      expect(container.querySelector('[data-testid="logic-edit-modal"]')).not.toBeNull();

      // Test validation with invalid range
      const minInput = container.querySelector<HTMLInputElement>('#modal-node-min')!;
      const maxInput = container.querySelector<HTMLInputElement>('#modal-node-max')!;
      minInput.value = '200';
      maxInput.value = '50';

      const validateBtn = container.querySelector<HTMLButtonElement>('button[data-action="modal-validate"]')!;
      validateBtn.click();
      expect(container.innerHTML).toContain('Ungültiger Wertebereich');

      // Test validation with valid range
      const validMinInput = container.querySelector<HTMLInputElement>('#modal-node-min')!;
      const validMaxInput = container.querySelector<HTMLInputElement>('#modal-node-max')!;
      validMinInput.value = '10';
      validMaxInput.value = '90';
      const validBtn = container.querySelector<HTMLButtonElement>('button[data-action="modal-validate"]')!;
      validBtn.click();
      expect(container.innerHTML).toContain('Validierung erfolgreich');

      // Test cancel
      const cancelBtn = container.querySelector<HTMLButtonElement>('button[data-action="modal-cancel"]')!;
      cancelBtn.click();
      expect(consoleMgr.getActiveModal()).toBeNull();
      expect(container.querySelector('[data-testid="logic-edit-modal"]')).toBeNull();
    });

    it('saves node updates, marks draft as dirty, and updates UI and store', () => {
      consoleMgr = mountLogicConsole(container, { initialTab: 'graph' });
      const selectedNode = consoleMgr.getSelectedNode()!;

      consoleMgr.openEditModal('node', selectedNode.id);
      const titleInput = container.querySelector<HTMLInputElement>('#modal-node-title')!;
      titleInput.value = 'Geänderter Test-Knotentitel';

      const saveBtn = container.querySelector<HTMLButtonElement>('button[data-action="modal-save"]')!;
      saveBtn.click();

      expect(consoleMgr.getActiveModal()).toBeNull();
      expect(consoleMgr.getSelectedNode()?.title).toBe('Geänderter Test-Knotentitel');
      expect(consoleMgr.isDraftDirty()).toBe(true);
      expect(container.innerHTML).toContain('Geänderter Test-Knotentitel');
      expect(container.innerHTML).toContain('Änderungen erfolgreich gespeichert');

      // Save draft persists cleanly
      const saved = consoleMgr.saveDraft();
      expect(saved).toBe(true);
      expect(consoleMgr.isDraftDirty()).toBe(false);
      expect(container.innerHTML).toContain('Entwurf erfolgreich im lokalen Speicher gesichert');
    });

    it('opens edit modal and updates game object properties', () => {
      consoleMgr = mountLogicConsole(container, {
        initialAssetId: 'prop_hotel_bed_double',
        initialTab: 'objects'
      });

      const editBtn = container.querySelector<HTMLButtonElement>('button[data-action="edit-object"]');
      expect(editBtn).not.toBeNull();
      editBtn?.click();

      expect(consoleMgr.getActiveModal()?.type).toBe('object');
      const nameInput = container.querySelector<HTMLInputElement>('#modal-obj-name')!;
      nameInput.value = 'Luxus Doppelbett V2';

      const saveBtn = container.querySelector<HTMLButtonElement>('button[data-action="modal-save"]')!;
      saveBtn.click();

      expect(consoleMgr.getSelectedObject()?.name).toBe('Luxus Doppelbett V2');
      expect(container.innerHTML).toContain('Luxus Doppelbett V2');
    });

    it('opens edit modal and updates NPC configuration', () => {
      consoleMgr = mountLogicConsole(container, { initialTab: 'npc-spawns' });
      consoleMgr.selectNpc('npc_sheriff_malloy');

      const editBtn = container.querySelector<HTMLButtonElement>('button[data-action="edit-npc"]');
      expect(editBtn).not.toBeNull();
      editBtn?.click();

      expect(consoleMgr.getActiveModal()?.type).toBe('npc');
      const roleInput = container.querySelector<HTMLInputElement>('#modal-npc-role')!;
      roleInput.value = 'Veteran Lawman of the West';

      const saveBtn = container.querySelector<HTMLButtonElement>('button[data-action="modal-save"]')!;
      saveBtn.click();

      expect(consoleMgr.getSelectedNpc()?.role).toBe('Veteran Lawman of the West');
      expect(container.innerHTML).toContain('Veteran Lawman of the West');
    });
  });

  describe('5. Town Simulation & New Game SSOT (H4R-261)', () => {
    beforeEach(() => {
      consoleMgr = mountLogicConsole(container, { initialTab: 'town-sim' });
      // Reset simulation state to guarantee clean test baseline
      consoleMgr.getTownSimulationManager().resetToNewGame();
    });

    it('renders town simulation tab with 6 metrics at New Game initial values', () => {
      expect(consoleMgr.getActiveTab()).toBe('town-sim');
      expect(container.innerHTML).toContain('Valentine Spielwelt-Initialisierung &amp; Subsystem-Simulation');

      const state = consoleMgr.getTownSimulationState();
      expect(state.police.protectionLevel).toBe(100);
      expect(state.chaos.chaosLevel).toBe(0);
      expect(state.trade.tradeIndex).toBe(100);
      expect(state.social.socialHarmony).toBe(100);
      expect(state.cleanliness.townCleanliness).toBe(100);

      // Verify DOM reflects initial 100% / 0% states
      expect(container.innerHTML).toContain('100%');
      expect(container.innerHTML).toContain('0%');
      expect(container.innerHTML).toContain('Deputy Malloy Sr.');
      expect(container.innerHTML).toContain('Deputy Miller');
      expect(container.innerHTML).toContain('Deputy Cooper');
      expect(container.innerHTML).toContain('Deputy Barnes');
      expect(container.innerHTML).toContain('Jack');
      expect(container.innerHTML).toContain('Silas Graves');
    });

    it('kills an officer, reducing protection to 75% and triggering respawn ladder', () => {
      const killBtn = container.querySelector<HTMLButtonElement>('button[data-action="town-sim-kill-officer"][data-officer-id="officer-malloy-sr"]');
      expect(killBtn).not.toBeNull();
      killBtn?.click();

      const state = consoleMgr.getTownSimulationState();
      expect(state.police.protectionLevel).toBe(75);
      const officer = state.police.officers.find(o => o.id === 'officer-malloy-sr');
      expect(officer?.status).toBe('dead');
      expect(officer?.deathCount).toBe(1);
      expect(officer?.respawnRemainingSec).toBe(60); // 1st ladder rung: 1 minute = 60s
      expect(container.innerHTML).toContain('Gefallen');
    });

    it('revives a fallen officer, restoring protection to 100%', () => {
      consoleMgr.getTownSimulationManager().killOfficer('officer-malloy-sr');
      expect(consoleMgr.getTownSimulationState().police.protectionLevel).toBe(75);

      const reviveBtn = container.querySelector<HTMLButtonElement>('button[data-action="town-sim-revive-officer"][data-officer-id="officer-malloy-sr"]');
      expect(reviveBtn).not.toBeNull();
      reviveBtn?.click();

      const state = consoleMgr.getTownSimulationState();
      expect(state.police.protectionLevel).toBe(100);
      const officer = state.police.officers.find(o => o.id === 'officer-malloy-sr');
      expect(officer?.status).toBe('active');
    });

    it('damages Smithfield Saloon to 75%, automatically enqueueing sequential repair ticket', () => {
      const damageBtn = container.querySelector<HTMLButtonElement>('button[data-action="town-sim-damage-saloon"]');
      expect(damageBtn).not.toBeNull();
      damageBtn?.click();

      const state = consoleMgr.getTownSimulationState();
      expect(state.buildings.buildingHealth['smithfields-saloon']).toBe(75);
      expect(state.buildings.repairQueue.length).toBe(1);
      expect(state.buildings.repairQueue[0].buildingId).toBe('smithfields-saloon');

      // Tick simulation to begin repair
      consoleMgr.getTownSimulationManager().update(1);
      expect(consoleMgr.getTownSimulationState().buildings.repairTeam.status).toBe('repairing');
      expect(container.innerHTML).toContain('smithfields-saloon');
    });

    it('toggles Gremlin figure, dynamically increasing and decreasing chaos by 25%', () => {
      const gremlinBtn = container.querySelector<HTMLButtonElement>('button[data-action="town-sim-toggle-gremlin"]');
      expect(gremlinBtn).not.toBeNull();

      // Activate Gremlin
      gremlinBtn?.click();
      let state = consoleMgr.getTownSimulationState();
      expect(state.chaos.chaosLevel).toBe(25);
      expect(state.chaos.activeSpecialFigures).toContain('gremlin');

      // Re-query button after DOM re-render and deactivate
      const deactivateBtn = container.querySelector<HTMLButtonElement>('button[data-action="town-sim-toggle-gremlin"]');
      deactivateBtn?.click();
      state = consoleMgr.getTownSimulationState();
      expect(state.chaos.chaosLevel).toBe(0);
      expect(state.chaos.activeSpecialFigures).not.toContain('gremlin');
    });

    it('master reset restores all subsystems to exact New Game initial values', () => {
      // Cause chaos, deaths, damage and dirt
      consoleMgr.getTownSimulationManager().killOfficer('officer-malloy-sr');
      consoleMgr.getTownSimulationManager().damageBuilding('smithfields-saloon', 40);
      consoleMgr.getTownSimulationManager().addDirtyDishes(25);
      consoleMgr.getTownSimulationManager().spawnDrunkNpc();

      let state = consoleMgr.getTownSimulationState();
      expect(state.police.protectionLevel).toBe(75);
      expect(state.cleanliness.dirtyDishesCount).toBe(25);

      const resetBtn = container.querySelector<HTMLButtonElement>('button[data-action="town-sim-reset-new-game"]');
      expect(resetBtn).not.toBeNull();
      resetBtn?.click();

      state = consoleMgr.getTownSimulationState();
      expect(state.police.protectionLevel).toBe(100);
      expect(state.chaos.chaosLevel).toBe(0);
      expect(state.cleanliness.dirtyDishesCount).toBe(0);
      expect(state.buildings.repairQueue.length).toBe(0);
      expect(container.innerHTML).toContain('Spielwelt vollständig auf New Game Zustand zurückgesetzt');
    });
  });
});
