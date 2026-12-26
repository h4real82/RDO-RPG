import { renderAssetPickerHtml, type WorldEditorAssetPickerState } from './WorldEditorAssetPicker';
import type { GizmoAxisPoint } from './WorldEditorOrbitCamera';
import type { EditorPlacedObject } from './WorldEditorPlacementLayer';

export interface EditorDoorway {
  edgeIndex: number;
  tStart: number;
  tEnd: number;
}

export interface EditorSurfaceTexture {
  assetId: string;
  url: string;
  name: string;
  tileSize: number;
}

export type SelectedSurface =
  | { kind: 'floor'; roomId: string }
  | { kind: 'wall'; roomId: string; edgeIndex: number; side: 'inside' | 'outside' };

export interface EditorRoomEntry {
  id: string;
  numericId: number;
  name: string;
  color: string;
  polygon: [number, number][]; // normalized [0..1, 0..1] inside interior floorplan
  doorway?: EditorDoorway;
  doorways?: EditorDoorway[];
  floorTexture?: EditorSurfaceTexture;
  /** Dual-sided wall textures keyed by `${edgeIndex}:inside` or `${edgeIndex}:outside`. */
  wallTextures?: Record<string, EditorSurfaceTexture>;
}

export interface EditorFloorSummary {
  id: string;
  label: string;
}

export interface WorldEditorPanelState {
  profileName: string;
  area: 'outdoor' | 'interior';
  sector: string;
  buildingCount: number;
  selectedBuildingId: string | null;
  selectedBuildingName: string | null;
  selectedBuildingFloorCount: number;
  buildingName: string;
  activeFloorId: string;
  floorLabel: string;
  availableFloors: EditorFloorSummary[];
  viewMode: '3d' | '2d';
  positionCollapsed: boolean;
  panelCollapsed: boolean;
  roomToolOpen: boolean;
  roomEditMode: boolean;
  assetPickerOpen: boolean;
  rooms: EditorRoomEntry[];
  selectedRoomId: string | null;
  pivotRoomId?: string | null;
  selectedSurface?: SelectedSurface | null;
  placements?: EditorPlacedObject[];
  selectedPlacementId?: string | null;
  saveSource?: 'server' | 'local' | null;
  canUndo: boolean;
  canRedo: boolean;
  dirty: boolean;
  picker: WorldEditorAssetPickerState;
}

function esc(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Z-up camera gizmo matching Stitch Screens 03–13 (Three.js remains Y-up internally). */
export function renderCameraGizmoHtml(): string {
  return `
    <div class="we-camera-gizmo" data-we-gizmo aria-label="Kamera-Gizmo (Z oben)">
      <svg viewBox="0 0 64 64" width="60" height="60" aria-hidden="true" data-we-gizmo-svg>
        <line x1="32" y1="32" x2="32" y2="11" stroke="#2563EB" stroke-width="2.5" />
        <line x1="32" y1="32" x2="51" y2="44" stroke="#DC2626" stroke-width="2.5" />
        <line x1="32" y1="32" x2="13" y2="44" stroke="#16A34A" stroke-width="2.5" />
        <circle cx="32" cy="32" r="3.5" fill="#191B23" />
        <circle cx="32" cy="11" r="6.5" fill="#2563EB" />
        <text x="32" y="14" text-anchor="middle" fill="#FFFFFF" font-size="8" font-weight="700" font-family="Source Code Pro, monospace">Z</text>
        <circle cx="51" cy="44" r="6.5" fill="#DC2626" />
        <text x="51" y="47" text-anchor="middle" fill="#FFFFFF" font-size="8" font-weight="700" font-family="Source Code Pro, monospace">X</text>
        <circle cx="13" cy="44" r="6.5" fill="#16A34A" />
        <text x="13" y="47" text-anchor="middle" fill="#FFFFFF" font-size="8" font-weight="700" font-family="Source Code Pro, monospace">Y</text>
      </svg>
    </div>
  `;
}

/** Updates the live Z-up camera gizmo SVG without rebuilding the panel DOM. */
export function updateCameraGizmoSvg(svgEl: SVGSVGElement | null, axes: GizmoAxisPoint[]): void {
  if (!svgEl) return;
  const parts = axes.map(a => `
    <line x1="32" y1="32" x2="${a.x.toFixed(1)}" y2="${a.y.toFixed(1)}" stroke="${a.color}" stroke-width="2.5" />
  `);
  parts.push(`<circle cx="32" cy="32" r="3.5" fill="#191B23" />`);
  for (const a of axes) {
    parts.push(`
      <circle cx="${a.x.toFixed(1)}" cy="${a.y.toFixed(1)}" r="6.5" fill="${a.color}" />
      <text x="${a.x.toFixed(1)}" y="${(a.y + 3).toFixed(1)}" text-anchor="middle" fill="#FFFFFF" font-size="8" font-weight="700" font-family="Source Code Pro, monospace">${a.label}</text>
    `);
  }
  svgEl.innerHTML = parts.join('');
}

function renderPositionCard(state: WorldEditorPanelState): string {
  const activeRoom =
    state.rooms.find(r => r.id === (state.pivotRoomId ?? state.selectedRoomId)) ??
    state.rooms.find(r => r.id === state.selectedRoomId) ??
    null;
  const roomChip = state.area === 'interior' && activeRoom
    ? `<span class="we-room-chip" data-we-position-room>Raum ${activeRoom.numericId}</span>`
    : '';
  const surface = state.selectedSurface ?? null;
  const surfaceRoom = surface ? state.rooms.find(r => r.id === surface.roomId) ?? null : null;
  const surfaceLabel = surface && surfaceRoom
    ? surface.kind === 'floor'
      ? `Boden · Raum ${surfaceRoom.numericId}`
      : `Wand · Raum ${surfaceRoom.numericId} (${surface.side === 'inside' ? 'Innen' : 'Außen'})`
    : null;

  if (state.positionCollapsed) {
    return `
      <section class="we-card" aria-label="Position">
        <button type="button" class="we-card-title-row" data-we-action="toggle-position" aria-expanded="false" aria-label="Positionsbereich ausklappen">
          <span class="we-card-title">Position ${roomChip}</span>
          <span>⌄</span>
        </button>
      </section>
    `;
  }

  return `
    <section class="we-card" aria-label="Aktuelle Position">
      <button type="button" class="we-card-title-row" data-we-action="toggle-position" aria-expanded="true" aria-label="Positionsbereich einklappen">
        <span class="we-card-title">Aktuelle Position ${roomChip}</span>
        <span>⌃</span>
      </button>
      <div class="we-meta-grid">
        <div>
          <span class="we-meta-label">Bereich</span>
          <span class="we-meta-value">${state.area === 'outdoor' ? 'Außenbereich' : 'Innenbereich'}</span>
        </div>
        ${state.area === 'outdoor' ? `
          <div>
            <span class="we-meta-label">Gebäude</span>
            <span class="we-meta-value">${state.buildingCount}</span>
          </div>
          ${state.selectedBuildingName ? `
            <div style="grid-column:span 2;">
              <span class="we-meta-label">Ausgewählt (${state.selectedBuildingFloorCount} ${state.selectedBuildingFloorCount === 1 ? 'Etage' : 'Etagen'})</span>
              <span class="we-meta-value">${esc(state.selectedBuildingName)}</span>
            </div>
          ` : `
            <div>
              <span class="we-meta-label">Sektor</span>
              <span class="we-meta-value">${esc(state.sector)}</span>
            </div>
          `}
        ` : `
          <div>
            <span class="we-meta-label">Stockwerk</span>
            <span class="we-meta-value">${esc(state.floorLabel)}</span>
          </div>
          <div style="grid-column:span 2;">
            <span class="we-meta-label">Gebäude</span>
            <span class="we-meta-value">${esc(state.buildingName)}</span>
          </div>
          ${surfaceLabel ? `
            <div style="grid-column:span 2;">
              <span class="we-meta-label">Markierte Fläche</span>
              <span class="we-meta-value" style="color:var(--we-primary);" data-we-selected-surface>${esc(surfaceLabel)}</span>
            </div>
          ` : ''}
        `}
      </div>
      ${state.area === 'interior' && state.availableFloors.length > 1 ? `
        <div class="we-floor-switcher" role="group" aria-label="Etage wechseln">
          ${state.availableFloors.map(floor => `
            <button type="button" class="${floor.id === state.activeFloorId ? 'is-active' : ''}" data-we-floor-id="${esc(floor.id)}" aria-pressed="${floor.id === state.activeFloorId}">${esc(floor.label)}</button>
          `).join('')}
        </div>
      ` : ''}
      ${state.area === 'interior' ? `
        <div class="we-segmented" role="group" aria-label="Ansichtsmodus">
          <button type="button" data-we-action="set-view-3d" ${state.viewMode === '3d' ? 'disabled' : ''}>3D Ansicht</button>
          <button type="button" data-we-action="set-view-2d" ${state.viewMode === '2d' ? 'disabled' : ''}>2D Ansicht</button>
        </div>
        <button type="button" class="we-btn-outline" data-we-action="exit-interior">zur Außenansicht wechseln</button>
      ` : ''}
    </section>
  `;
}

function renderRoomToolCard(state: WorldEditorPanelState): string {
  const canDelete = state.rooms.length > 1 && Boolean(state.selectedRoomId);
  const canEdit = state.rooms.length > 1 && Boolean(state.selectedRoomId);
  return `
    <section class="we-card" aria-label="Wand/ Raum Tool">
      <div class="we-card-title-row" style="cursor:default;">
        <h2 class="we-card-title">Wand/ Raum Tool</h2>
        <button type="button" class="we-icon-btn" style="width:24px;height:24px;font-size:12px;" data-we-action="toggle-room-tool" title="Wand/ Raum Tool schließen">×</button>
      </div>
      <div class="we-room-actions">
        <button type="button" data-we-action="remove-room" title="Raum entfernen" aria-label="Raum entfernen" ${canDelete ? '' : 'disabled'}>−</button>
        <button type="button" data-we-action="add-room" title="Raum hinzufügen" aria-label="Raum hinzufügen">+</button>
        <button type="button" class="${state.roomEditMode ? 'is-pressed' : ''}" data-we-action="toggle-room-edit" aria-pressed="${state.roomEditMode}" ${canEdit ? '' : 'disabled'}>Bearbeiten</button>
      </div>
      <div>
        <div class="we-meta-label" style="margin-bottom:6px;">▾ ${esc(state.floorLabel)}</div>
        <ul class="we-room-list" role="tree" aria-label="Raumaufteilung">
          ${state.rooms.map(room => {
            const selected = room.id === state.selectedRoomId;
            return `
              <li>
                <button type="button" class="we-room-item ${selected ? 'is-selected' : ''}" style="${selected ? `border-color:${room.color};` : ''}" data-we-room-id="${esc(room.id)}">
                  <span class="we-room-dot" style="background:${room.color};"></span>
                  <span>${room.numericId}</span>
                </button>
              </li>
            `;
          }).join('')}
        </ul>
      </div>
    </section>
  `;
}

export function renderPlusAssetButton(active: boolean): string {
  return `
    <button type="button" class="we-plus-asset-btn ${active ? 'is-active' : ''}" data-we-action="toggle-asset-picker" aria-pressed="${active}">
      <span class="we-c-m">+</span><span class="we-c-b">A</span><span class="we-c-t">s</span><span class="we-c-a">s</span><span class="we-c-r">e</span><span class="we-c-m">t</span>
    </button>
  `;
}

function renderSelectedPlacementCard(state: WorldEditorPanelState): string {
  const id = state.selectedPlacementId;
  if (!id || !state.placements) return '';
  const plc = state.placements.find(p => p.id === id);
  if (!plc) return '';
  const deg = Math.round((plc.rotationYaw * 180) / Math.PI);
  return `
    <section class="we-card" aria-label="Platziertes Objekt" data-we-placement-card>
      <div class="we-card-title-row" style="cursor:default;">
        <h2 class="we-card-title">Objekt</h2>
        <button type="button" class="we-icon-btn" style="width:24px;height:24px;font-size:12px;" data-we-action="delete-placement" title="Objekt entfernen (Entf)" aria-label="Objekt entfernen">🗑</button>
      </div>
      <div class="we-meta-grid">
        <div style="grid-column:span 2;">
          <span class="we-meta-label">Name</span>
          <span class="we-meta-value">${esc(plc.name)}</span>
        </div>
        <div>
          <span class="we-meta-label">Fläche</span>
          <span class="we-meta-value">${plc.surface === 'wall' ? 'Wand' : plc.surface === 'floor' ? 'Boden' : 'Gelände'}</span>
        </div>
        <div>
          <span class="we-meta-label">Drehung</span>
          <span class="we-meta-value">${deg}°</span>
        </div>
      </div>
      <div class="we-room-actions" style="margin-top:6px;">
        <button type="button" data-we-action="rotate-placement-left" aria-label="15 Grad links drehen">↺ −15°</button>
        <button type="button" data-we-action="rotate-placement-right" aria-label="15 Grad rechts drehen">↻ +15°</button>
      </div>
    </section>
  `;
}

export function renderRightDrawerHtml(state: WorldEditorPanelState): string {
  const showTextureSlider = state.area === 'interior' && state.assetPickerOpen && Boolean(state.picker.selectedAssetId);
  const hasExteriorSelection = state.area === 'outdoor' && Boolean(state.selectedBuildingId);
  const sourceBadge = state.saveSource === 'server'
    ? ' · Server'
    : state.saveSource === 'local'
      ? ' · Lokal'
      : '';

  return `
    <aside id="editor-panel" class="we-drawer" aria-label="World Editor Werkzeugbereich">
      <header class="we-drawer-header">
        <div>
          <h1 class="we-drawer-title">World Editor</h1>
          <p class="we-drawer-subtitle">Ausgewähltes Profil: ${esc(state.profileName)}${sourceBadge}</p>
        </div>
        <button type="button" class="we-circle-btn" data-we-action="collapse-panel" aria-label="Bereich einklappen" title="Bereich einklappen">›</button>
      </header>

      <div class="we-toolbar">
        <div class="we-toolbar-row">
          <button type="button" class="we-icon-btn" data-we-action="undo" title="Rückgängig" aria-label="Rückgängig" ${state.canUndo ? '' : 'disabled'}>←</button>
          <button type="button" class="we-icon-btn" data-we-action="redo" title="Wiederherstellen" aria-label="Wiederherstellen" ${state.canRedo ? '' : 'disabled'}>→</button>
        </div>
        <div class="we-toolbar-row">
          <button type="button" class="we-pill-btn" data-we-action="open-draft">Öffnen</button>
          <button type="button" class="we-pill-btn ${state.dirty ? 'is-dirty' : ''}" data-we-action="save-draft">${state.dirty ? 'Speichern*' : 'Speichern'}</button>
          <button type="button" class="we-pill-btn" data-we-action="exit-editor">Beenden</button>
        </div>
      </div>

      ${renderPositionCard(state)}

      ${renderSelectedPlacementCard(state)}

      ${hasExteriorSelection ? `
        <button type="button" class="we-btn-primary" data-we-action="enter-interior">zur Innenansicht wechseln</button>
      ` : ''}

      ${state.area === 'interior' && state.viewMode === '2d' && !state.roomToolOpen ? `
        <button type="button" class="we-btn-outline" data-we-action="toggle-room-tool">Wand/ Raum Tool</button>
      ` : ''}

      ${state.area === 'interior' && state.roomToolOpen ? renderRoomToolCard(state) : ''}

      ${state.assetPickerOpen ? renderAssetPickerHtml(state.picker, showTextureSlider) : renderPlusAssetButton(false)}

      ${!hasExteriorSelection ? `
        <button type="button" class="we-btn-outline" data-we-action="open-logic-manager">Logic-Manager</button>
      ` : ''}
    </aside>
  `;
}
