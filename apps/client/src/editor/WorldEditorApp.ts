import type { RoomLayout } from '../game/buildings/BuildingTypes';
import { isEditableTarget } from '../game/input/InputTarget';
import { buildLogicManagerContext } from './LogicManagerBridge';
import { WorldEditor2DCamera } from './WorldEditor2DCamera';
import { fetchApprovedEditorAssets, isGlbAsset } from './WorldEditorAssetPicker';
import type { EditorBuildingRecord } from './WorldEditorBuildings';
import {
  renderCameraGizmoHtml,
  renderRightDrawerHtml,
  updateCameraGizmoSvg,
  type EditorRoomEntry,
  type SelectedSurface,
  type WorldEditorPanelState,
} from './WorldEditorPanel';
import {
  loadEditorDraft,
  saveEditorDraft,
} from './WorldEditorPersistence';
import {
  createPlacementRecord,
  type EditorPlacedObject,
} from './WorldEditorPlacementLayer';
import {
  addDoorwayOnEdge,
  applyTextureToSurface,
  clamp01,
  constrainPointToDoorways,
  createInitialSaloonRooms,
  createNextRoom,
  findNearestEdge,
  getRoomDoorways,
  getSurfaceTexture,
  insertVertexOnEdge,
  moveDoorwayToPoint,
  projectPointOnEdge,
  removeDoorway,
  removeVertex,
  renderInterior2DSvg,
  resizeDoorway,
  roomAtPoint,
} from './WorldEditorRoomTool';
import { mountWorldEditorViewport, type WorldEditorHoverInfo, type WorldEditorViewport } from './WorldEditorViewport';

export interface WorldEditorAppOptions {
  profileName?: string;
  targetId?: string;
  initialAssetId?: string | null;
  initialBuilding?: string | null;
  initialFloor?: string | null;
  onExit?: () => void;
}

export interface WorldEditorApp {
  dispose(): void;
  getState(): WorldEditorPanelState;
}

function cloneRooms(rooms: EditorRoomEntry[]): EditorRoomEntry[] {
  return JSON.parse(JSON.stringify(rooms)) as EditorRoomEntry[];
}

export function mountWorldEditorApp(root: HTMLElement, options: WorldEditorAppOptions = {}): WorldEditorApp {
  if (!root) throw new Error('WorldEditorApp root is required');

  const initialRooms = createInitialSaloonRooms();
  const camera2d = new WorldEditor2DCamera();
  const roomStoreByFloor = new Map<string, EditorRoomEntry[]>();
  const placementsStoreByKey = new Map<string, EditorPlacedObject[]>();
  let baseRevision = 'rev-0';
  const targetId = options.targetId || 'valentine-main';

  interface HistorySnapshot {
    rooms: EditorRoomEntry[];
    placements: EditorPlacedObject[];
  }

  const clonePlacements = (items: readonly EditorPlacedObject[]): EditorPlacedObject[] =>
    JSON.parse(JSON.stringify(items)) as EditorPlacedObject[];

  let toastTimer: number | undefined;
  let toastEl: HTMLElement | null = null;
  let disposed = false;
  let draggingVertex: { roomId: string; index: number } | null = null;
  let draggingDoor: { roomId: string; doorwayIndex: number; mode: 'move' | 'start' | 'end' } | null = null;
  type ContextMenuState =
    | { kind: 'edge'; x: number; y: number; roomId: string; edgeIndex: number; point: [number, number]; t: number }
    | { kind: 'vertex'; x: number; y: number; roomId: string; vertexIndex: number }
    | { kind: 'door'; x: number; y: number; roomId: string; doorwayIndex: number };
  let contextMenu: ContextMenuState | null = null;
  let hoverBuilding: EditorBuildingRecord | null = null;
  let frame2d = 0;
  let prev2dTime = 0;
  const abortController = new AbortController();

  // Base static viewport frame + dynamic overlay slots
  root.innerHTML = `
    <div class="we-shell" data-we-shell>
      <div class="we-viewport">
        <div class="we-canvas-host" data-we-canvas></div>
        <div class="we-room-svg" data-we-room-svg hidden></div>
        <div class="we-viewport-badge" data-we-badge>VALENTINE · HAUPTSTRASSE (3D)</div>
        <div class="we-center-dot" aria-hidden="true"></div>
        <div class="we-hover-label" data-we-hover-label hidden></div>
        <output class="we-viewport-coords" data-we-coords aria-live="off"></output>
        <p class="we-viewport-status" data-we-status role="status"></p>
        <div data-we-cta-slot></div>
      </div>
      <div data-we-gizmo-slot>${renderCameraGizmoHtml()}</div>
      <div data-we-drawer-slot></div>
      <button type="button" class="we-expand-btn" data-we-expand hidden aria-label="Bereich ausklappen" title="Bereich ausklappen">‹</button>
      <div data-we-context-slot></div>
      <div data-we-toast-slot></div>
    </div>
  `;

  const shellEl = root.querySelector<HTMLElement>('[data-we-shell]')!;
  const canvasHost = root.querySelector<HTMLElement>('[data-we-canvas]')!;
  const roomSvgHost = root.querySelector<HTMLElement>('[data-we-room-svg]')!;
  const badgeEl = root.querySelector<HTMLElement>('[data-we-badge]')!;
  const hoverLabelEl = root.querySelector<HTMLElement>('[data-we-hover-label]')!;
  const coordsEl = root.querySelector<HTMLOutputElement>('[data-we-coords]')!;
  const statusEl = root.querySelector<HTMLElement>('[data-we-status]')!;
  const ctaSlot = root.querySelector<HTMLElement>('[data-we-cta-slot]')!;
  const drawerSlot = root.querySelector<HTMLElement>('[data-we-drawer-slot]')!;
  const gizmoSvg = root.querySelector<SVGSVGElement>('[data-we-gizmo-svg]');
  const expandBtn = root.querySelector<HTMLButtonElement>('[data-we-expand]')!;
  const contextSlot = root.querySelector<HTMLElement>('[data-we-context-slot]')!;
  const toastSlot = root.querySelector<HTMLElement>('[data-we-toast-slot]')!;

  function closeContextMenu(): void {
    if (!contextMenu) return;
    contextMenu = null;
    contextSlot.innerHTML = '';
  }

  function openContextMenu(next: ContextMenuState): void {
    contextMenu = next;
    const left = Math.min(window.innerWidth - 190, Math.max(8, next.x));
    const top = Math.min(window.innerHeight - 100, Math.max(8, next.y));
    const buttons = next.kind === 'edge'
      ? `
          <button type="button" data-we-ctx-action="add-vertex">+ Raumpunkt</button>
          <button type="button" data-we-ctx-action="add-doorway">+ Durchgang</button>
        `
      : `<button type="button" class="is-danger" data-we-ctx-action="remove-item">Entfernen</button>`;
    contextSlot.innerHTML = `<div class="we-context-menu" role="menu" style="left:${left}px;top:${top}px;">${buttons}</div>`;
  }

  let activeBuilding: EditorBuildingRecord | null = null;

  const state: WorldEditorPanelState = {
    profileName: options.profileName || 'Standard',
    area: 'outdoor',
    sector: 'B',
    buildingCount: 0,
    selectedBuildingId: null,
    selectedBuildingName: null,
    selectedBuildingFloorCount: 0,
    buildingName: "Smithfield’s Saloon",
    activeFloorId: 'ground',
    floorLabel: 'Erdgeschoss',
    availableFloors: [],
    viewMode: '3d',
    positionCollapsed: false,
    panelCollapsed: false,
    roomToolOpen: false,
    roomEditMode: false,
    assetPickerOpen: Boolean(options.initialAssetId),
    rooms: initialRooms,
    selectedRoomId: initialRooms[0].id,
    pivotRoomId: initialRooms[0].id,
    selectedSurface: null,
    placements: [],
    selectedPlacementId: null,
    saveSource: null,
    canUndo: false,
    canRedo: false,
    dirty: false,
    picker: {
      assets: [],
      area: 'outdoor',
      search: '',
      viewMode: 'tree',
      texturesOnly: false,
      selectedAssetId: options.initialAssetId ?? null,
      expandedFolders: new Set(['3D Modelle', 'Strukturen', '3D Modelle/Außenbereich', 'Strukturen/Texturen']),
      textureTileSize: 128,
      loading: true,
      error: null,
    },
  };

  let undoStack: HistorySnapshot[] = [];
  let redoStack: HistorySnapshot[] = [];

  const viewport: WorldEditorViewport = mountWorldEditorViewport({
    canvasHost,
    statusEl,
    coordsEl,
    onGizmoUpdate: axes => updateCameraGizmoSvg(gizmoSvg, axes),
    onHoverBuilding: (info: WorldEditorHoverInfo | null) => {
      hoverBuilding = info?.building ?? null;
      if (!info || info.building.id === state.selectedBuildingId || state.area !== 'outdoor') {
        hoverLabelEl.hidden = true;
        return;
      }
      const floorText = `${info.building.floorCount} ${info.building.floorCount === 1 ? 'Etage' : 'Etagen'}`;
      hoverLabelEl.innerHTML = `${info.building.name}<small>${floorText}</small>`;
      hoverLabelEl.style.left = `${info.screenX}px`;
      hoverLabelEl.style.top = `${info.screenY}px`;
      hoverLabelEl.hidden = false;
    },
    onPivotRoomChange: (room) => {
      state.pivotRoomId = room?.id ?? state.selectedRoomId;
      updateLiveRoomChip();
    },
    onSelectSurface: (surface) => {
      state.selectedSurface = surface;
      state.selectedPlacementId = null;
      if (surface) state.selectedRoomId = surface.roomId;
      const layout = currentFloorLayout();
      if (layout) viewport.updateInterior(layout, state.rooms, state.selectedRoomId, state.selectedSurface);
      syncActivePlacements();
      render();
    },
    onSelectPlacement: (placementId) => {
      state.selectedPlacementId = placementId;
      if (placementId) state.selectedSurface = null;
      syncActivePlacements();
      render();
    },
    onSelectBuilding: (building: EditorBuildingRecord | null) => {
      // NEVER resets or teleports the camera!
      state.selectedBuildingId = building?.id ?? null;
      state.selectedBuildingName = building?.name ?? null;
      state.selectedBuildingFloorCount = building?.floorCount ?? 0;
      viewport.setSelectedBuilding(state.selectedBuildingId);
      hoverLabelEl.hidden = true;
      syncExteriorCta();
      render();
    },
  });

  state.buildingCount = viewport.buildingRecords.length;

  function activeFloorKey(): string {
    return `${activeBuilding?.id ?? 'default'}:${state.activeFloorId}`;
  }

  function activePlacementKey(): string {
    return state.area === 'outdoor' ? 'outdoor' : activeFloorKey();
  }

  function currentFloorLayout(): RoomLayout | undefined {
    return activeBuilding?.floors.find(f => f.id === state.activeFloorId)?.layout ?? activeBuilding?.floors[0]?.layout;
  }

  function syncActivePlacements(): void {
    const items = state.placements ?? [];
    viewport.syncPlacements(state.area, items, state.selectedPlacementId ?? null);
  }

  function saveRoomsForActiveFloor(): void {
    roomStoreByFloor.set(activeFloorKey(), cloneRooms(state.rooms));
    placementsStoreByKey.set(activePlacementKey(), clonePlacements(state.placements ?? []));
  }

  function loadRoomsForActiveFloor(): void {
    const existing = roomStoreByFloor.get(activeFloorKey());
    if (existing && existing.length > 0) {
      state.rooms = cloneRooms(existing);
    } else {
      state.rooms = createInitialSaloonRooms();
    }
    const existingPlacements = placementsStoreByKey.get(activePlacementKey());
    state.placements = existingPlacements ? clonePlacements(existingPlacements) : [];
    state.selectedPlacementId = null;
    state.selectedRoomId = state.rooms[0]?.id ?? null;
    undoStack = [];
    redoStack = [];
    state.canUndo = false;
    state.canRedo = false;
    syncActivePlacements();
  }

  function pushHistory(): void {
    undoStack.push({
      rooms: cloneRooms(state.rooms),
      placements: clonePlacements(state.placements ?? []),
    });
    if (undoStack.length > 50) undoStack.shift();
    redoStack = [];
    state.canUndo = undoStack.length > 0;
    state.canRedo = false;
    state.dirty = true;
  }

  function showToast(message: string, isError = false): void {
    if (toastTimer) window.clearTimeout(toastTimer);
    toastSlot.innerHTML = `<div class="we-toast ${isError ? 'is-error' : ''}" role="${isError ? 'alert' : 'status'}">${message}</div>`;
    toastEl = toastSlot.firstElementChild as HTMLElement | null;
    toastTimer = window.setTimeout(() => {
      if (toastEl) toastSlot.innerHTML = '';
    }, 3600);
  }

  function syncExteriorCta(): void {
    if (state.area === 'outdoor' && state.selectedBuildingId) {
      ctaSlot.innerHTML = `<button type="button" class="we-transition-cta" data-we-action="enter-interior">zur Innenansicht wechseln</button>`;
      badgeEl.textContent = `AUSSEN · ${(state.selectedBuildingName ?? 'GEBÄUDE').toUpperCase()}`;
    } else if (state.area === 'outdoor') {
      ctaSlot.innerHTML = '';
      badgeEl.textContent = `VALENTINE · HAUPTSTRASSE (${state.buildingCount} GEBÄUDE)`;
    }
  }

  function enterInteriorFor(building: EditorBuildingRecord, floorId?: string): void {
    activeBuilding = building;
    state.area = 'interior';
    state.buildingName = building.name;
    state.availableFloors = building.floors.map(f => ({ id: f.id, label: f.label }));
    const targetFloor = building.floors.find(f => f.id === floorId) ?? building.floors[0];
    state.activeFloorId = targetFloor.id;
    state.floorLabel = targetFloor.label;
    state.viewMode = '3d';
    state.positionCollapsed = false;
    state.roomToolOpen = false;
    state.roomEditMode = false;
    hoverLabelEl.hidden = true;
    ctaSlot.innerHTML = '';
    loadRoomsForActiveFloor();
    camera2d.reset(0, 0, 1);
    canvasHost.hidden = false;
    roomSvgHost.hidden = true;
    badgeEl.textContent = `${building.name.toUpperCase()} · ${targetFloor.label.toUpperCase()} (3D)`;
    viewport.enterInterior(targetFloor.layout, state.rooms, state.selectedRoomId);
    render();
  }

  function exitToExterior(): void {
    saveRoomsForActiveFloor();
    state.area = 'outdoor';
    state.roomToolOpen = false;
    state.roomEditMode = false;
    state.viewMode = '3d';
    state.placements = clonePlacements(placementsStoreByKey.get('outdoor') ?? []);
    state.selectedPlacementId = null;
    camera2d.clearInput();
    canvasHost.hidden = false;
    roomSvgHost.hidden = true;
    // Restore the exact previous exterior camera!
    viewport.enterExterior(true);
    syncActivePlacements();
    syncExteriorCta();
    render();
  }

  function switchFloor(floorId: string): void {
    if (!activeBuilding || floorId === state.activeFloorId) return;
    if (state.dirty && !window.confirm('Es gibt ungespeicherte Änderungen auf dieser Etage. Trotzdem wechseln?')) {
      return;
    }
    const nextFloor = activeBuilding.floors.find(f => f.id === floorId);
    if (!nextFloor) return;
    saveRoomsForActiveFloor();
    state.activeFloorId = nextFloor.id;
    state.floorLabel = nextFloor.label;
    state.roomEditMode = false;
    state.dirty = false;
    loadRoomsForActiveFloor();
    camera2d.reset(0, 0, 1);
    if (state.viewMode === '2d') {
      badgeEl.textContent = `${activeBuilding.name.toUpperCase()} · ${nextFloor.label.toUpperCase()} (2D)`;
      renderRoomSvg();
    } else {
      badgeEl.textContent = `${activeBuilding.name.toUpperCase()} · ${nextFloor.label.toUpperCase()} (3D)`;
      viewport.enterInterior(nextFloor.layout, state.rooms, state.selectedRoomId);
    }
    render();
  }

  function syncInteriorViewMode(): void {
    const layout = currentFloorLayout();
    if (!layout) return;
    if (state.viewMode === '2d') {
      viewport.setPaused(true);
      canvasHost.hidden = true;
      roomSvgHost.hidden = false;
      badgeEl.textContent = `${state.buildingName.toUpperCase()} · ${state.floorLabel.toUpperCase()} (2D)`;
      coordsEl.value = `Innen 2D · Zoom ${Math.round(camera2d.zoom * 100)} %`;
      renderRoomSvg();
    } else {
      canvasHost.hidden = false;
      roomSvgHost.hidden = true;
      camera2d.clearInput();
      viewport.setPaused(false);
      viewport.updateInterior(layout, state.rooms, state.selectedRoomId, state.selectedSurface);
      badgeEl.textContent = `${state.buildingName.toUpperCase()} · ${state.floorLabel.toUpperCase()} (3D)`;
    }
  }

  function updateLiveRoomChip(): void {
    const room = state.rooms.find(r => r.id === (state.pivotRoomId ?? state.selectedRoomId));
    const chip = drawerSlot.querySelector<HTMLElement>('[data-we-position-room]');
    if (chip && room) chip.textContent = `Raum ${room.numericId}`;
  }

  function currentFloorDims(): { w: number; d: number } {
    const layout = currentFloorLayout();
    return { w: Math.max(2, layout?.width ?? 16), d: Math.max(2, layout?.depth ?? 12) };
  }

  function clamp2DCameraToWalls(prevX: number, prevZ: number): void {
    const { w, d } = currentFloorDims();
    const prevNorm: [number, number] = [prevX / w + 0.5, prevZ / d + 0.5];
    const nextNorm: [number, number] = [camera2d.centerX / w + 0.5, camera2d.centerZ / d + 0.5];
    const constrained = constrainPointToDoorways(state.rooms, prevNorm, nextNorm);
    camera2d.centerX = (constrained[0] - 0.5) * w;
    camera2d.centerZ = (constrained[1] - 0.5) * d;
    const room = roomAtPoint(state.rooms, constrained);
    if (room && room.id !== state.pivotRoomId) {
      state.pivotRoomId = room.id;
      updateLiveRoomChip();
    }
  }

  function renderRoomSvg(): void {
    if (state.area !== 'interior' || state.viewMode !== '2d') return;
    const { w, d } = currentFloorDims();
    const currentRoom = roomAtPoint(state.rooms, [camera2d.centerX / w + 0.5, camera2d.centerZ / d + 0.5]);
    if (currentRoom) state.pivotRoomId = currentRoom.id;
    roomSvgHost.classList.toggle('is-interactive', true);
    roomSvgHost.classList.toggle('is-panning', camera2d.isPanning);
    roomSvgHost.innerHTML = renderInterior2DSvg({
      rooms: state.rooms,
      selectedRoomId: state.selectedRoomId,
      selectedSurface: state.selectedSurface,
      roomToolOpen: state.roomToolOpen,
      roomEditMode: state.roomEditMode,
      width: Math.max(640, root.clientWidth || window.innerWidth),
      height: Math.max(480, root.clientHeight || window.innerHeight),
      floorLayout: currentFloorLayout(),
      panX: camera2d.centerX,
      panZ: camera2d.centerZ,
      zoom: camera2d.zoom,
    });
    updateLiveRoomChip();
    coordsEl.value = `Innen 2D · ${currentRoom ? `Raum ${currentRoom.numericId} · ` : ''}${Math.round(camera2d.zoom * 100)} %`;
  }

  function render(): void {
    if (disposed) return;
    state.picker.area = state.area;
    shellEl.classList.toggle('is-panel-collapsed', state.panelCollapsed);
    expandBtn.hidden = !state.panelCollapsed;
    drawerSlot.innerHTML = renderRightDrawerHtml(state);
  }

  async function refreshAssets(): Promise<void> {
    state.picker.loading = true;
    state.picker.error = null;
    render();
    try {
      const assets = await fetchApprovedEditorAssets(abortController.signal);
      if (disposed) return;
      state.picker.assets = assets;
      state.picker.loading = false;
      if (options.initialAssetId && !state.picker.selectedAssetId) {
        const match = assets.find(a => a.slug === options.initialAssetId || a.id === options.initialAssetId);
        if (match) state.picker.selectedAssetId = match.id;
      }
      render();
    } catch (err) {
      if (disposed || abortController.signal.aborted) return;
      state.picker.loading = false;
      state.picker.error = err instanceof Error ? err.message : 'Assetliste nicht verfügbar.';
      render();
    }
  }

  async function saveDraft(): Promise<void> {
    try {
      saveRoomsForActiveFloor();
      const result = await saveEditorDraft(
        {
          targetId,
          buildingId: state.area === 'outdoor' ? null : (activeBuilding?.id ?? null),
          buildingName: state.buildingName,
          floorId: state.area === 'outdoor' ? 'exterior' : state.activeFloorId,
          rooms: state.rooms,
          placements: state.placements ?? [],
          savedAt: new Date().toISOString(),
        },
        activePlacementKey(),
        baseRevision
      );
      baseRevision = result.revision;
      state.saveSource = result.source;
      state.dirty = false;
      render();
      showToast(result.message);
    } catch {
      showToast('Speichern fehlgeschlagen.', true);
    }
  }

  async function openDraft(): Promise<void> {
    try {
      const result = await loadEditorDraft(
        targetId,
        state.area === 'outdoor' ? null : (activeBuilding?.id ?? null),
        state.area === 'outdoor' ? 'exterior' : state.activeFloorId,
        activePlacementKey()
      );
      if (!result.snapshot) {
        showToast(result.message);
        return;
      }
      pushHistory();
      baseRevision = result.revision;
      state.saveSource = result.source;
      state.rooms = result.snapshot.rooms;
      state.placements = result.snapshot.placements;
      state.selectedRoomId = state.rooms[0]?.id ?? null;
      state.selectedPlacementId = null;
      state.dirty = false;
      saveRoomsForActiveFloor();
      syncActivePlacements();
      if (state.area === 'interior') syncInteriorViewMode();
      render();
      showToast(result.message);
    } catch {
      showToast('Entwurf konnte nicht gelesen werden.', true);
    }
  }

  function placeAssetAt(assetId: string, clientX?: number, clientY?: number): boolean {
    const asset = state.picker.assets.find(a => a.id === assetId);
    if (!asset || !isGlbAsset(asset)) return false;
    const hit = viewport.pickPlacementTargetAt(clientX, clientY);
    if (!hit) return false;
    pushHistory();
    const record = createPlacementRecord({
      asset,
      area: state.area,
      targetKey: activePlacementKey(),
      surface: hit.surface,
      position: hit.position,
      normal: hit.normal,
      roomId: hit.roomId ?? state.pivotRoomId ?? state.selectedRoomId ?? undefined,
    });
    state.placements = [...(state.placements ?? []), record];
    state.selectedPlacementId = record.id;
    state.selectedSurface = null;
    saveRoomsForActiveFloor();
    syncActivePlacements();
    render();
    showToast(`„${asset.name}“ platziert.`);
    return true;
  }

  function rotateSelectedPlacement(deltaRad: number): void {
    const id = state.selectedPlacementId;
    if (!id || !state.placements) return;
    const target = state.placements.find(p => p.id === id);
    if (!target) return;
    pushHistory();
    target.rotationYaw += deltaRad;
    saveRoomsForActiveFloor();
    syncActivePlacements();
    render();
  }

  function deleteSelectedPlacement(): void {
    const id = state.selectedPlacementId;
    if (!id || !state.placements) return;
    const target = state.placements.find(p => p.id === id);
    if (!target) return;
    pushHistory();
    state.placements = state.placements.filter(p => p.id !== id);
    state.selectedPlacementId = null;
    saveRoomsForActiveFloor();
    syncActivePlacements();
    render();
    showToast(`„${target.name}“ entfernt.`);
  }

  function handleAction(action: string): void {
    switch (action) {
      case 'collapse-panel':
        state.panelCollapsed = true;
        render();
        break;
      case 'expand-panel':
        state.panelCollapsed = false;
        render();
        break;
      case 'toggle-position':
        state.positionCollapsed = !state.positionCollapsed;
        render();
        break;
      case 'toggle-asset-picker':
        state.assetPickerOpen = !state.assetPickerOpen;
        render();
        break;
      case 'refresh-assets':
        void refreshAssets();
        break;
      case 'toggle-picker-view':
        state.picker.viewMode = state.picker.viewMode === 'tree' ? 'grid' : 'tree';
        render();
        break;
      case 'toggle-textures-only':
        state.picker.texturesOnly = !state.picker.texturesOnly;
        render();
        break;
      case 'enter-interior': {
        const b = viewport.buildingRecords.find(r => r.id === state.selectedBuildingId);
        if (b) enterInteriorFor(b);
        break;
      }
      case 'exit-interior':
        exitToExterior();
        break;
      case 'set-view-3d':
        state.viewMode = '3d';
        state.roomToolOpen = false;
        state.roomEditMode = false;
        syncInteriorViewMode();
        render();
        break;
      case 'set-view-2d':
        state.viewMode = '2d';
        state.positionCollapsed = false;
        syncInteriorViewMode();
        render();
        break;
      case 'toggle-room-tool':
        state.roomToolOpen = !state.roomToolOpen;
        if (state.roomToolOpen) state.positionCollapsed = true;
        else state.roomEditMode = false;
        if (state.viewMode === '2d') renderRoomSvg();
        render();
        break;
      case 'add-room': {
        pushHistory();
        const next = createNextRoom(state.rooms);
        state.rooms = [...state.rooms, next];
        state.selectedRoomId = next.id;
        saveRoomsForActiveFloor();
        if (state.viewMode === '2d') renderRoomSvg();
        else syncInteriorViewMode();
        render();
        break;
      }
      case 'remove-room': {
        if (state.rooms.length <= 1 || !state.selectedRoomId) return;
        pushHistory();
        state.rooms = state.rooms.filter(r => r.id !== state.selectedRoomId);
        state.selectedRoomId = state.rooms[state.rooms.length - 1]?.id ?? null;
        if (state.rooms.length <= 1) state.roomEditMode = false;
        saveRoomsForActiveFloor();
        if (state.viewMode === '2d') renderRoomSvg();
        else syncInteriorViewMode();
        render();
        break;
      }
      case 'toggle-room-edit':
        if (state.rooms.length <= 1) return;
        state.roomEditMode = !state.roomEditMode;
        if (state.viewMode === '2d') renderRoomSvg();
        render();
        break;
      case 'add-selected-asset': {
        const asset = state.picker.assets.find(a => a.id === state.picker.selectedAssetId);
        if (!asset) return;
        if (isGlbAsset(asset)) {
          placeAssetAt(asset.id);
          return;
        }
        const url = asset.textureMaps?.albedo || asset.thumbnailUrl || '';
        if (state.area === 'interior' && url) {
          // CRITICAL FIX: Target explicitly selected surface (floor or wall side),
          // otherwise fall back to the room where the white focus point sits (pivotRoomId)!
          const targetSurface: SelectedSurface | null = state.selectedSurface
            ?? (state.pivotRoomId ? { kind: 'floor', roomId: state.pivotRoomId } : null)
            ?? (state.selectedRoomId ? { kind: 'floor', roomId: state.selectedRoomId } : null);
          if (!targetSurface) return;
          pushHistory();
          const appliedRoom = applyTextureToSurface(state.rooms, targetSurface, {
            assetId: asset.id,
            url,
            name: asset.name,
            tileSize: state.picker.textureTileSize,
          });
          if (appliedRoom) {
            saveRoomsForActiveFloor();
            if (state.viewMode === '2d') renderRoomSvg();
            else syncInteriorViewMode();
            render();
            const where = targetSurface.kind === 'floor'
              ? `Boden Raum ${appliedRoom.numericId}`
              : `Wand Raum ${appliedRoom.numericId} (${targetSurface.side === 'inside' ? 'Innenseite' : 'Außenseite'})`;
            showToast(`„${asset.name}“ auf ${where} angewendet.`);
          }
        } else {
          showToast(`„${asset.name}“ ist eine Textur (bitte in der Innenansicht auf Boden oder Wand anwenden).`);
        }
        break;
      }
      case 'rotate-placement-left':
        rotateSelectedPlacement(-Math.PI / 12);
        break;
      case 'rotate-placement-right':
        rotateSelectedPlacement(Math.PI / 12);
        break;
      case 'delete-placement':
        deleteSelectedPlacement();
        break;
      case 'undo': {
        const prev = undoStack.pop();
        if (!prev) return;
        redoStack.push({
          rooms: cloneRooms(state.rooms),
          placements: clonePlacements(state.placements ?? []),
        });
        state.rooms = prev.rooms;
        state.placements = prev.placements;
        state.selectedPlacementId = null;
        state.canUndo = undoStack.length > 0;
        state.canRedo = true;
        if (!state.rooms.some(r => r.id === state.selectedRoomId)) {
          state.selectedRoomId = state.rooms[0]?.id ?? null;
        }
        saveRoomsForActiveFloor();
        syncActivePlacements();
        if (state.area === 'interior') {
          if (state.viewMode === '2d') renderRoomSvg();
          else syncInteriorViewMode();
        }
        render();
        break;
      }
      case 'redo': {
        const next = redoStack.pop();
        if (!next) return;
        undoStack.push({
          rooms: cloneRooms(state.rooms),
          placements: clonePlacements(state.placements ?? []),
        });
        state.rooms = next.rooms;
        state.placements = next.placements;
        state.selectedPlacementId = null;
        state.canUndo = true;
        state.canRedo = redoStack.length > 0;
        saveRoomsForActiveFloor();
        syncActivePlacements();
        if (state.area === 'interior') {
          if (state.viewMode === '2d') renderRoomSvg();
          else syncInteriorViewMode();
        }
        render();
        break;
      }
      case 'save-draft':
        void saveDraft();
        break;
      case 'open-draft':
        void openDraft();
        break;
      case 'open-logic-manager': {
        const result = buildLogicManagerContext({
          targetId,
          buildingId: activeBuilding?.id ?? state.selectedBuildingId,
          floorId: state.area === 'interior' ? state.activeFloorId : null,
          roomId: state.area === 'interior' ? state.selectedRoomId : null,
          assetSlug: state.picker.assets.find(a => a.id === state.picker.selectedAssetId)?.slug ?? null,
        });
        showToast(result.message);
        break;
      }
      case 'exit-editor':
        if (state.dirty && !window.confirm('Es gibt ungespeicherte Änderungen. World-Editor trotzdem schließen?')) {
          return;
        }
        options.onExit?.();
        break;
    }
  }

  // 2D camera keyboard pan loop
  const tick2d = (now: number): void => {
    if (disposed) return;
    const dt = prev2dTime ? (now - prev2dTime) / 1000 : 0;
    prev2dTime = now;
    if (state.area === 'interior' && state.viewMode === '2d') {
      const prevX = camera2d.centerX;
      const prevZ = camera2d.centerZ;
      if (camera2d.updateKeys(dt, 8)) {
        clamp2DCameraToWalls(prevX, prevZ);
        renderRoomSvg();
      }
    }
    frame2d = requestAnimationFrame(tick2d);
  };
  frame2d = requestAnimationFrame(tick2d);

  const onClick = (event: Event): void => {
    try {
      const target = event.target as Element | null;
      if (!target) return;
      const ctxEl = target.closest<HTMLElement>('[data-we-ctx-action]');
      if (ctxEl?.dataset.weCtxAction && contextMenu) {
        const menu = contextMenu;
        const ctxAction = ctxEl.dataset.weCtxAction;
        closeContextMenu();
        const room = state.rooms.find(r => r.id === menu.roomId);
        if (room) {
          if (ctxAction === 'add-vertex' && menu.kind === 'edge') {
            pushHistory();
            if (insertVertexOnEdge(room, menu.edgeIndex, menu.point)) {
              saveRoomsForActiveFloor();
              renderRoomSvg();
              showToast('Raumpunkt hinzugefügt.');
            }
          } else if (ctxAction === 'add-doorway' && menu.kind === 'edge') {
            pushHistory();
            if (addDoorwayOnEdge(room, menu.edgeIndex, menu.t)) {
              saveRoomsForActiveFloor();
              renderRoomSvg();
              showToast('Durchgang hinzugefügt.');
            }
          } else if (ctxAction === 'remove-item' && menu.kind === 'vertex') {
            if (room.polygon.length <= 3) {
              showToast('Ein Raum benötigt mindestens 3 Eckpunkte.', true);
            } else {
              pushHistory();
              if (removeVertex(room, menu.vertexIndex)) {
                saveRoomsForActiveFloor();
                renderRoomSvg();
                showToast('Raumpunkt entfernt.');
              }
            }
          } else if (ctxAction === 'remove-item' && menu.kind === 'door') {
            pushHistory();
            if (removeDoorway(room, menu.doorwayIndex)) {
              saveRoomsForActiveFloor();
              renderRoomSvg();
              showToast('Durchgang entfernt.');
            }
          }
        }
        return;
      }
      if (contextMenu && !target.closest('.we-context-menu')) {
        closeContextMenu();
        return;
      }
      if (target === expandBtn || expandBtn.contains(target)) {
        handleAction('expand-panel');
        return;
      }
      const actionEl = target.closest<HTMLElement>('[data-we-action]');
      if (actionEl?.dataset.weAction) {
        handleAction(actionEl.dataset.weAction);
        return;
      }
      const floorEl = target.closest<HTMLElement>('[data-we-floor-id]');
      if (floorEl?.dataset.weFloorId) {
        switchFloor(floorEl.dataset.weFloorId);
        return;
      }
      const folderEl = target.closest<HTMLElement>('[data-we-folder]');
      if (folderEl?.dataset.weFolder) {
        const key = folderEl.dataset.weFolder;
        if (state.picker.expandedFolders.has(key)) state.picker.expandedFolders.delete(key);
        else state.picker.expandedFolders.add(key);
        render();
        return;
      }
      const assetEl = target.closest<HTMLElement>('[data-we-asset-id]');
      if (assetEl?.dataset.weAssetId) {
        state.picker.selectedAssetId = assetEl.dataset.weAssetId;
        render();
        return;
      }
      const roomBtn = target.closest<HTMLElement>('[data-we-room-id]');
      if (roomBtn?.dataset.weRoomId) {
        state.selectedRoomId = roomBtn.dataset.weRoomId;
        if (state.area === 'interior' && state.viewMode === '2d') renderRoomSvg();
        else if (state.area === 'interior') syncInteriorViewMode();
        render();
        return;
      }
      const wallEl = target.closest<HTMLElement>('[data-we-wall-room]');
      if (wallEl?.dataset.weWallRoom && state.area === 'interior' && state.viewMode === '2d' && !state.roomToolOpen) {
        const side = wallEl.dataset.weWallSide === 'outside' ? 'outside' : 'inside';
        state.selectedSurface = {
          kind: 'wall',
          roomId: wallEl.dataset.weWallRoom,
          edgeIndex: Number(wallEl.dataset.weWallEdge ?? 0),
          side,
        };
        state.selectedRoomId = wallEl.dataset.weWallRoom;
        renderRoomSvg();
        render();
        return;
      }
      const floorRoomEl = target.closest<HTMLElement>('[data-we-floor-room]');
      if (floorRoomEl?.dataset.weFloorRoom && state.area === 'interior' && state.viewMode === '2d' && !state.roomToolOpen) {
        state.selectedSurface = { kind: 'floor', roomId: floorRoomEl.dataset.weFloorRoom };
        state.selectedRoomId = floorRoomEl.dataset.weFloorRoom;
        renderRoomSvg();
        render();
        return;
      }
      const roomShape = target.closest<HTMLElement>('[data-we-room-shape]');
      if (roomShape?.dataset.weRoomShape && state.area === 'interior' && state.viewMode === '2d') {
        state.selectedRoomId = roomShape.dataset.weRoomShape;
        renderRoomSvg();
        render();
      }
    } catch (err) {
      console.error('WorldEditorApp click error', err);
    }
  };

  const onInput = (event: Event): void => {
    try {
      const target = event.target as HTMLInputElement | null;
      if (!target) return;
      if (target.matches('[data-we-asset-search]')) {
        state.picker.search = target.value;
        const pos = target.selectionStart ?? target.value.length;
        render();
        const nextInput = drawerSlot.querySelector<HTMLInputElement>('[data-we-asset-search]');
        if (nextInput) {
          nextInput.focus();
          nextInput.setSelectionRange(pos, pos);
        }
        return;
      }
      if (target.matches('[data-we-texture-size]')) {
        const val = Number(target.value);
        if (!Number.isFinite(val)) return;
        state.picker.textureTileSize = Math.max(48, Math.min(256, val));
        const out = drawerSlot.querySelector<HTMLOutputElement>('#we-texture-size-out');
        if (out) out.textContent = `${Math.round((state.picker.textureTileSize / 128) * 100)} %`;
        const activeTex = getSurfaceTexture(state.rooms, state.selectedSurface ?? (state.pivotRoomId ? { kind: 'floor', roomId: state.pivotRoomId } : null));
        if (activeTex) {
          activeTex.tileSize = state.picker.textureTileSize;
          state.dirty = true;
          saveRoomsForActiveFloor();
          if (state.viewMode === '2d') renderRoomSvg();
          else syncInteriorViewMode();
        }
      }
    } catch (err) {
      console.error('WorldEditorApp input error', err);
    }
  };

  const onPointerDown = (event: Event): void => {
    try {
      const p = event as PointerEvent;
      const target = p.target as Element | null;
      if (state.area === 'interior' && state.viewMode === '2d') {
        if (p.button === 0) {
          const doorHandleRoom = target?.getAttribute('data-we-door-handle');
          const doorEnd = target?.getAttribute('data-we-door-end');
          const doorIdx = Number(target?.getAttribute('data-we-door-idx') ?? 0);
          if (doorHandleRoom && (doorEnd === 'start' || doorEnd === 'end')) {
            pushHistory();
            draggingDoor = { roomId: doorHandleRoom, doorwayIndex: doorIdx, mode: doorEnd };
            p.preventDefault();
            return;
          }
          const doorMoveRoom = target?.getAttribute('data-we-door-move');
          if (doorMoveRoom) {
            pushHistory();
            draggingDoor = { roomId: doorMoveRoom, doorwayIndex: Number(target?.getAttribute('data-we-door-idx') ?? 0), mode: 'move' };
            p.preventDefault();
            return;
          }
          const vRoom = target?.getAttribute('data-we-vertex-room');
          const vIdx = target?.getAttribute('data-we-vertex-idx');
          if (vRoom && vIdx !== null) {
            pushHistory();
            draggingVertex = { roomId: vRoom, index: Number(vIdx) };
            p.preventDefault();
            return;
          }
        }
        if (p.button === 1 && target?.closest('[data-we-room-svg]')) {
          p.preventDefault();
          camera2d.startPan(p.clientX, p.clientY);
          roomSvgHost.classList.add('is-panning');
        }
      }
    } catch (err) {
      console.error('WorldEditorApp pointerdown error', err);
    }
  };

  const getNormalizedFloorPoint = (clientX: number, clientY: number): [number, number] | null => {
    const svg = roomSvgHost.querySelector('svg');
    if (!svg) return null;
    const fx = Number(svg.getAttribute('data-floor-x') || 0);
    const fy = Number(svg.getAttribute('data-floor-y') || 0);
    const fw = Number(svg.getAttribute('data-floor-w') || 1);
    const fh = Number(svg.getAttribute('data-floor-h') || 1);
    const rect = svg.getBoundingClientRect();
    return [clamp01((clientX - rect.left - fx) / fw), clamp01((clientY - rect.top - fy) / fh)];
  };

  const onPointerMove = (event: Event): void => {
    try {
      const p = event as PointerEvent;
      if (camera2d.isPanning) {
        const svg = roomSvgHost.querySelector('svg');
        const baseScale = Number(svg?.getAttribute('data-base-scale') || 20);
        const prevX = camera2d.centerX;
        const prevZ = camera2d.centerZ;
        if (camera2d.movePan(p.clientX, p.clientY, baseScale)) {
          clamp2DCameraToWalls(prevX, prevZ);
          renderRoomSvg();
        }
        return;
      }
      if (draggingDoor) {
        const room = state.rooms.find(r => r.id === draggingDoor!.roomId);
        const pt = getNormalizedFloorPoint(p.clientX, p.clientY);
        if (room && pt && room.polygon.length >= 2) {
          const doors = getRoomDoorways(room);
          const door = doors[draggingDoor.doorwayIndex];
          if (door) {
            if (draggingDoor.mode === 'move') {
              moveDoorwayToPoint(room, pt, draggingDoor.doorwayIndex);
            } else {
              const eIdx = door.edgeIndex % room.polygon.length;
              const a = room.polygon[eIdx];
              const b = room.polygon[(eIdx + 1) % room.polygon.length];
              const t = projectPointOnEdge(a, b, pt);
              resizeDoorway(room, draggingDoor.mode, t, draggingDoor.doorwayIndex);
            }
            renderRoomSvg();
          }
        }
        return;
      }
      if (!draggingVertex) return;
      const pt = getNormalizedFloorPoint(p.clientX, p.clientY);
      const room = state.rooms.find(r => r.id === draggingVertex!.roomId);
      if (room && pt && room.polygon[draggingVertex.index]) {
        room.polygon[draggingVertex.index] = pt;
        renderRoomSvg();
      }
    } catch (err) {
      console.error('WorldEditorApp pointermove error', err);
    }
  };

  const onPointerUp = (): void => {
    if (camera2d.isPanning) {
      camera2d.endPan();
      roomSvgHost.classList.remove('is-panning');
    }
    draggingVertex = null;
    draggingDoor = null;
  };

  const onContextMenu = (event: Event): void => {
    try {
      if (state.area !== 'interior' || state.viewMode !== '2d' || !state.roomToolOpen || !state.roomEditMode) return;
      const m = event as MouseEvent;
      const target = m.target as Element | null;
      const vRoom = target?.getAttribute('data-we-vertex-room');
      const vIdx = target?.getAttribute('data-we-vertex-idx');
      if (vRoom && vIdx !== null) {
        m.preventDefault();
        openContextMenu({ kind: 'vertex', x: m.clientX, y: m.clientY, roomId: vRoom, vertexIndex: Number(vIdx) });
        return;
      }

      const dRoom = target?.getAttribute('data-we-door-move') ?? target?.getAttribute('data-we-door-handle');
      if (dRoom) {
        m.preventDefault();
        const dIdx = Number(target?.getAttribute('data-we-door-idx') ?? 0);
        openContextMenu({ kind: 'door', x: m.clientX, y: m.clientY, roomId: dRoom, doorwayIndex: dIdx });
        return;
      }

      const pt = getNormalizedFloorPoint(m.clientX, m.clientY);
      if (!pt) return;
      const attrRoom = target?.getAttribute('data-we-edge-room');
      const attrIdx = target?.getAttribute('data-we-edge-idx');
      if (attrRoom && attrIdx !== null) {
        const room = state.rooms.find(r => r.id === attrRoom);
        if (!room) return;
        m.preventDefault();
        const eIdx = Number(attrIdx);
        const a = room.polygon[eIdx];
        const b = room.polygon[(eIdx + 1) % room.polygon.length];
        const t = projectPointOnEdge(a, b, pt);
        openContextMenu({ kind: 'edge', x: m.clientX, y: m.clientY, roomId: room.id, edgeIndex: eIdx, point: pt, t });
        return;
      }

      if (state.selectedRoomId) {
        const sel = state.rooms.find(r => r.id === state.selectedRoomId);
        if (sel && sel.numericId > 1) {
          const nearest = findNearestEdge(sel, pt, false);
          if (nearest && nearest.dist <= 0.06) {
            m.preventDefault();
            openContextMenu({
              kind: 'edge',
              x: m.clientX,
              y: m.clientY,
              roomId: sel.id,
              edgeIndex: nearest.edgeIndex,
              point: nearest.point,
              t: nearest.t,
            });
          }
        }
      }
    } catch (err) {
      console.error('WorldEditorApp contextmenu error', err);
    }
  };

  const onWheel = (event: Event): void => {
    try {
      if (state.area !== 'interior' || state.viewMode !== '2d') return;
      const w = event as WheelEvent;
      const target = w.target as Element | null;
      if (!target?.closest('[data-we-room-svg]')) return;
      w.preventDefault();
      const svg = roomSvgHost.querySelector('svg');
      const baseScale = Number(svg?.getAttribute('data-base-scale') || 20);
      const viewCenterX = (root.clientWidth - 288) / 2;
      const viewCenterY = root.clientHeight / 2;
      camera2d.zoomAtOffset(w.clientX - viewCenterX, w.clientY - viewCenterY, w.deltaY, baseScale);
      renderRoomSvg();
    } catch (err) {
      console.error('WorldEditorApp wheel error', err);
    }
  };

  const onKeyDown = (event: Event): void => {
    try {
      const k = event as KeyboardEvent;
      if (isEditableTarget(k.target)) return;
      if (state.area === 'interior' && state.viewMode === '2d') {
        camera2d.keyDown(k.key, false);
      }
      if ((k.ctrlKey || k.metaKey) && k.key.toLowerCase() === 'z') {
        k.preventDefault();
        handleAction(k.shiftKey ? 'redo' : 'undo');
      } else if ((k.ctrlKey || k.metaKey) && k.key.toLowerCase() === 'y') {
        k.preventDefault();
        handleAction('redo');
      } else if ((k.ctrlKey || k.metaKey) && k.key.toLowerCase() === 's') {
        k.preventDefault();
        handleAction('save-draft');
      } else if ((k.key === 'Delete' || k.key === 'Backspace') && state.selectedPlacementId) {
        k.preventDefault();
        deleteSelectedPlacement();
      } else if (k.key === 'Escape') {
        // Strict Escape cascade per spec
        if (contextMenu) {
          closeContextMenu();
        } else if (state.selectedPlacementId) {
          state.selectedPlacementId = null;
          syncActivePlacements();
          render();
        } else if (state.roomEditMode) {
          state.roomEditMode = false;
          if (state.viewMode === '2d') renderRoomSvg();
          render();
        } else if (state.assetPickerOpen) {
          state.assetPickerOpen = false;
          render();
        } else if (state.area === 'outdoor' && state.selectedBuildingId) {
          state.selectedBuildingId = null;
          state.selectedBuildingName = null;
          state.selectedBuildingFloorCount = 0;
          viewport.setSelectedBuilding(null);
          syncExteriorCta();
          render();
        } else if (state.area === 'interior') {
          exitToExterior();
        }
      }
    } catch (err) {
      console.error('WorldEditorApp keydown error', err);
    }
  };

  const onKeyUp = (event: Event): void => {
    camera2d.keyUp((event as KeyboardEvent).key);
  };

  const onVisibilityChange = (): void => {
    if (document.visibilityState === 'visible') {
      void refreshAssets();
    }
  };

  // --- Drag & Drop from Asset Picker onto Floors and Dual-Sided Walls (2D & 3D) ---
  let draggedAssetId: string | null = null;

  const onDragStart = (event: Event): void => {
    try {
      const d = event as DragEvent;
      const target = d.target as HTMLElement | null;
      const assetEl = target?.closest<HTMLElement>('[data-we-asset-id]');
      const id = assetEl?.dataset.weAssetId;
      if (!id) return;
      draggedAssetId = id;
      state.picker.selectedAssetId = id;
      d.dataTransfer?.setData('text/plain', id);
      if (d.dataTransfer) d.dataTransfer.effectAllowed = 'copy';
    } catch (err) {
      console.error('WorldEditorApp dragstart error', err);
    }
  };

  const onDragOver = (event: Event): void => {
    try {
      const d = event as DragEvent;
      const target = d.target as Element | null;
      if (!target) return;
      if (target.closest('[data-we-room-svg]') || target.closest('[data-we-canvas]')) {
        d.preventDefault();
        if (d.dataTransfer) d.dataTransfer.dropEffect = 'copy';
      }
    } catch (err) {
      console.error('WorldEditorApp dragover error', err);
    }
  };

  const onDrop = (event: Event): void => {
    try {
      const d = event as DragEvent;
      const target = d.target as Element | null;
      if (!target) return;
      const assetId = d.dataTransfer?.getData('text/plain') || draggedAssetId;
      draggedAssetId = null;
      if (!assetId) return;
      const asset = state.picker.assets.find(a => a.id === assetId);
      if (!asset) return;
      if (isGlbAsset(asset)) {
        d.preventDefault();
        placeAssetAt(asset.id, d.clientX, d.clientY);
        return;
      }
      const url = asset.textureMaps?.albedo || asset.thumbnailUrl || '';

      let surface: SelectedSurface | null = null;
      if (state.area === 'interior' && state.viewMode === '2d') {
        const wallEl = target.closest<HTMLElement>('[data-we-wall-room]');
        if (wallEl?.dataset.weWallRoom) {
          surface = {
            kind: 'wall',
            roomId: wallEl.dataset.weWallRoom,
            edgeIndex: Number(wallEl.dataset.weWallEdge ?? 0),
            side: wallEl.dataset.weWallSide === 'outside' ? 'outside' : 'inside',
          };
        } else {
          const floorEl = target.closest<HTMLElement>('[data-we-floor-room]');
          if (floorEl?.dataset.weFloorRoom) {
            surface = { kind: 'floor', roomId: floorEl.dataset.weFloorRoom };
          } else {
            const pt = getNormalizedFloorPoint(d.clientX, d.clientY);
            const hitRoom = pt ? roomAtPoint(state.rooms, pt) : null;
            if (hitRoom) surface = { kind: 'floor', roomId: hitRoom.id };
          }
        }
      } else if (state.area === 'interior' && state.viewMode === '3d') {
        surface = viewport.pickInteriorSurfaceAt(d.clientX, d.clientY);
      }

      if (!surface && state.area === 'interior') return;
      d.preventDefault();
      if (state.area === 'interior' && surface && url) {
        pushHistory();
        const applied = applyTextureToSurface(state.rooms, surface, {
          assetId: asset.id,
          url,
          name: asset.name,
          tileSize: state.picker.textureTileSize,
        });
        state.selectedSurface = surface;
        state.selectedRoomId = surface.roomId;
        if (applied) {
          saveRoomsForActiveFloor();
          if (state.viewMode === '2d') renderRoomSvg();
          else syncInteriorViewMode();
          render();
          const label = surface.kind === 'floor'
            ? `Boden Raum ${applied.numericId}`
            : `Wand Raum ${applied.numericId} (${surface.side === 'inside' ? 'Innenseite' : 'Außenseite'})`;
          showToast(`„${asset.name}“ per Drag & Drop auf ${label} angewendet.`);
        }
      }
    } catch (err) {
      console.error('WorldEditorApp drop error', err);
    }
  };

  const onBeforeUnload = (event: BeforeUnloadEvent): void => {
    try {
      if (!state.dirty) return;
      event.preventDefault();
      event.returnValue = '';
    } catch {
      // Defensive guard
    }
  };

  root.addEventListener('click', onClick);
  root.addEventListener('contextmenu', onContextMenu);
  root.addEventListener('input', onInput);
  root.addEventListener('pointerdown', onPointerDown);
  root.addEventListener('wheel', onWheel, { passive: false });
  root.addEventListener('dragstart', onDragStart);
  root.addEventListener('dragover', onDragOver);
  root.addEventListener('drop', onDrop);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('beforeunload', onBeforeUnload);
  document.addEventListener('visibilitychange', onVisibilityChange);

  syncExteriorCta();
  render();
  void refreshAssets();

  // Optional direct building entry via query param (?building=<id>)
  if (options.initialBuilding) {
    const match = viewport.buildingRecords.find(
      b => b.id === options.initialBuilding || b.name.toLowerCase() === options.initialBuilding!.toLowerCase()
    );
    if (match) enterInteriorFor(match, options.initialFloor ?? undefined);
  }

  void hoverBuilding;

  return {
    getState: () => state,
    dispose() {
      if (disposed) return;
      disposed = true;
      abortController.abort();
      if (frame2d) cancelAnimationFrame(frame2d);
      if (toastTimer) window.clearTimeout(toastTimer);
      camera2d.clearInput();
      root.removeEventListener('click', onClick);
      root.removeEventListener('contextmenu', onContextMenu);
      root.removeEventListener('input', onInput);
      root.removeEventListener('pointerdown', onPointerDown);
      root.removeEventListener('wheel', onWheel);
      root.removeEventListener('dragstart', onDragStart);
      root.removeEventListener('dragover', onDragOver);
      root.removeEventListener('drop', onDrop);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('beforeunload', onBeforeUnload);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      viewport.dispose();
    },
  };
}
