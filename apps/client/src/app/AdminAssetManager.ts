import {
  ALL_ASSETS_PATH,
  ASSIGNABLE_ASSET_FOLDERS,
  DEFAULT_ADMIN_ASSETS,
  assetMatchesFolder,
  buildFolderTreeCounts,
  resolveAssetFolderPath,
  type AdminAssetRecord,
} from '@rdo-rpg/shared';
import {
  AmbientLight,
  Box3,
  Color,
  DirectionalLight,
  Group,
  Mesh,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { disposeObjectResources } from '../game/world/ResourceDisposer';
import { resolveWorldEditorUrl } from './AdminViews';
import { renderAssetFolderTree } from './AssetFolderTree';
import {
  formatBytes,
  getEnvironmentRights,
  isReleasedStatus,
  isTextureAsset,
  renderAssetDetailInspector,
  statusClass,
  statusLabel,
  type PreviewMode,
} from './AssetDetailInspector';
import { openAssetFullscreenViewer } from './AssetFullscreenViewer';
import { openAssetUploadPanel } from './AssetUploadPanel';

export function escapeHtml(str: unknown): string {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export type MiddleViewMode = 'list' | 'thumbnails';

export interface AdminAssetManagerOptions {
  initialAssetId?: string | null;
  onNavigate?: (screen: string, params?: Record<string, string>) => void;
  apiBaseUrl?: string;
  initialAssets?: AdminAssetRecord[];
}

export class AdminAssetManager {
  private container: HTMLElement;
  private apiBaseUrl: string;
  private onNavigate?: (screen: string, params?: Record<string, string>) => void;

  private assets: AdminAssetRecord[] = [];
  private selectedAssetId: string | null = null;
  private selectedFolder: string = ALL_ASSETS_PATH;
  private expandedFolders: Set<string> = new Set(['3D Modelle', 'Strukturen']);
  private middleViewMode: MiddleViewMode = 'list';
  private selectedBulkIds: Set<string> = new Set();
  private isBulkEditModalOpen = false;
  private bulkTargetFolder = ASSIGNABLE_ASSET_FOLDERS[0]?.path ?? '3D Modelle/Innenbereich/Objekte';
  private searchQuery = '';
  private statusFilter: 'all' | 'active' | 'draft' = 'all';
  private envFilter = 'all';
  private previewMode: PreviewMode = 'pbr';

  private isLoading = false;
  private isSaving = false;
  private feedback: { text: string; type: 'success' | 'error' | 'info' } | null = null;
  private disposed = false;
  private cleanupFns: (() => void)[] = [];
  private closeFullscreenViewer?: () => void;

  private threeRenderer?: WebGLRenderer;
  private threeScene?: Scene;
  private threeCamera?: PerspectiveCamera;
  private threeModel?: Group;
  private threeFrameId?: number;
  private previewLoadToken = 0;
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  constructor(container: HTMLElement, options: AdminAssetManagerOptions = {}) {
    this.container = container;
    this.onNavigate = options.onNavigate;
    this.apiBaseUrl = options.apiBaseUrl ?? '/api/admin/assets';

    this.assets = options.initialAssets?.length
      ? [...options.initialAssets]
      : [...DEFAULT_ADMIN_ASSETS];

    if (options.initialAssetId) {
      const found = this.findAsset(options.initialAssetId);
      if (found) {
        this.selectedAssetId = found.id;
        this.expandToFolder(resolveAssetFolderPath(found));
      }
    } else if (this.assets.length > 0) {
      const preferred = this.assets.find(a => a.slug === 'weapon_bowie_knife') ?? this.assets[0];
      this.selectedAssetId = preferred.id;
    }

    this.render();
    this.attachEvents();
    void this.loadAssets(options.initialAssetId ?? undefined);
  }

  public dispose(): void {
    this.disposed = true;
    this.closeFullscreenViewer?.();
    this.closeFullscreenViewer = undefined;
    this.disposeThree();
    for (const fn of this.cleanupFns) {
      try { fn(); } catch { /* ignore */ }
    }
    this.cleanupFns = [];
    this.container.innerHTML = '';
  }

  public getAssets(): AdminAssetRecord[] {
    return this.assets;
  }

  public getMiddleViewMode(): MiddleViewMode {
    return this.middleViewMode;
  }

  public setMiddleViewMode(mode: MiddleViewMode): void {
    this.middleViewMode = mode;
    this.render();
  }

  public getFilteredAssets(): AdminAssetRecord[] {
    const q = this.searchQuery.trim().toLowerCase();
    return this.assets.filter(asset => {
      if (!assetMatchesFolder(asset, this.selectedFolder)) return false;
      if (this.statusFilter === 'active' && !isReleasedStatus(asset.status)) return false;
      if (this.statusFilter === 'draft' && isReleasedStatus(asset.status)) return false;
      if (this.envFilter !== 'all') {
        const rights = getEnvironmentRights(asset);
        if (this.envFilter === 'outdoor' && !rights.allowOutdoor) return false;
        if (this.envFilter === 'interior' && !rights.allowInterior) return false;
      }
      if (q) {
        const hay = `${asset.name} ${asset.slug} ${(asset.tags ?? []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  public async loadAssets(preserveId?: string): Promise<void> {
    this.isLoading = true;
    try {
      const res = await fetch(this.apiBaseUrl, {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data && Array.isArray(data.assets) && data.assets.length > 0) {
          this.assets = data.assets;
        }
      }
    } catch {
      // Offline/fallback keeps loaded catalog intact
    } finally {
      this.isLoading = false;
      if (!this.disposed) {
        if (preserveId) {
          const match = this.findAsset(preserveId);
          if (match) {
            this.selectedAssetId = match.id;
            this.expandToFolder(resolveAssetFolderPath(match));
          }
        } else if (!this.selectedAssetId && this.assets.length > 0) {
          this.selectedAssetId = this.assets[0].id;
        }
        this.render();
      }
    }
  }

  public selectAsset(idOrSlug: string): void {
    const asset = this.findAsset(idOrSlug);
    if (!asset) return;
    this.selectedAssetId = asset.id;
    this.render();
  }

  public selectFolder(folderPath: string): void {
    this.selectedFolder = folderPath;
    const filtered = this.getFilteredAssets();
    if (!filtered.some(a => a.id === this.selectedAssetId)) {
      this.selectedAssetId = filtered[0]?.id ?? null;
    }
    this.render();
  }

  public async patchAsset(id: string, updates: Partial<AdminAssetRecord>): Promise<AdminAssetRecord | null> {
    this.isSaving = true;
    this.feedback = null;
    this.render();
    try {
      const targetKey = this.findAsset(id)?.slug ?? id;
      const res = await fetch(`${this.apiBaseUrl}/${encodeURIComponent(targetKey)}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updates),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.asset) {
        this.feedback = {
          text: `Speichern fehlgeschlagen: ${data?.error ?? `HTTP ${res.status}`}`,
          type: 'error',
        };
        return null;
      }
      const updated = data.asset as AdminAssetRecord;
      const idx = this.assets.findIndex(a => a.id === updated.id || a.slug === updated.slug);
      if (idx !== -1) this.assets[idx] = updated;
      else this.assets.unshift(updated);
      this.selectedAssetId = updated.id;
      return updated;
    } catch (err) {
      this.feedback = {
        text: err instanceof Error ? err.message : 'Verbindungsfehler beim Speichern.',
        type: 'error',
      };
      return null;
    } finally {
      this.isSaving = false;
      if (!this.disposed) this.render();
    }
  }

  public getSelectedBulkIds(): string[] {
    return [...this.selectedBulkIds];
  }

  public async runBulkPatch(
    ids: string[],
    buildUpdates: (asset: AdminAssetRecord) => Partial<AdminAssetRecord>,
    successLabel: string
  ): Promise<void> {
    if (ids.length === 0) return;
    this.isSaving = true;
    this.feedback = null;
    this.render();
    let ok = 0;
    let failed = 0;
    try {
      for (const id of ids) {
        const asset = this.findAsset(id);
        if (!asset) continue;
        const updates = buildUpdates(asset);
        const targetKey = asset.slug || asset.id;
        try {
          const res = await fetch(`${this.apiBaseUrl}/${encodeURIComponent(targetKey)}`, {
            method: 'PATCH',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(updates),
          });
          const data = await res.json().catch(() => null);
          if (res.ok && data?.asset) {
            const updated = data.asset as AdminAssetRecord;
            const idx = this.assets.findIndex(a => a.id === updated.id || a.slug === updated.slug);
            if (idx !== -1) this.assets[idx] = updated;
            ok++;
          } else {
            failed++;
          }
        } catch {
          failed++;
        }
      }
      this.feedback = failed === 0
        ? { text: `${ok} Assets: ${successLabel}.`, type: 'success' }
        : { text: `${ok} aktualisiert, ${failed} fehlgeschlagen (${successLabel}).`, type: 'error' };
    } finally {
      this.isSaving = false;
      if (!this.disposed) this.render();
    }
  }

  public async runBulkDelete(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    this.isSaving = true;
    this.feedback = null;
    this.render();
    let ok = 0;
    let failed = 0;
    try {
      for (const id of ids) {
        const asset = this.findAsset(id);
        if (!asset) continue;
        const targetKey = asset.slug || asset.id;
        try {
          const res = await fetch(`${this.apiBaseUrl}/${encodeURIComponent(targetKey)}?hard=true`, {
            method: 'DELETE',
            credentials: 'same-origin',
          });
          if (res.ok) {
            this.assets = this.assets.filter(a => a.id !== asset.id && a.slug !== asset.slug);
            this.selectedBulkIds.delete(asset.id);
            ok++;
          } else {
            failed++;
          }
        } catch {
          failed++;
        }
      }
      const filtered = this.getFilteredAssets();
      if (!filtered.some(a => a.id === this.selectedAssetId)) {
        this.selectedAssetId = filtered[0]?.id ?? null;
      }
      this.feedback = failed === 0
        ? { text: `${ok} Assets dauerhaft vom Server gelöscht.`, type: 'info' }
        : { text: `${ok} gelöscht, ${failed} fehlgeschlagen.`, type: 'error' };
    } finally {
      this.isSaving = false;
      if (!this.disposed) this.render();
    }
  }

  private renderBulkEditModal(): string {
    if (!this.isBulkEditModalOpen) return '';
    return `
      <div class="rdo-modal-backdrop" data-action="close-bulk-edit" role="dialog" aria-modal="true" aria-label="Details für Auswahl bearbeiten">
        <div class="rdo-modal rdo-am-bulk-modal" onclick="event.stopPropagation()">
          <div class="rdo-modal-header">
            <h3>Details bearbeiten (${this.selectedBulkIds.size} Assets)</h3>
            <button type="button" class="small text-btn" data-action="close-bulk-edit" aria-label="Schließen">✕</button>
          </div>
          <form class="rdo-am-edit-form" data-am-bulk-form>
            <div class="rdo-am-field-row">
              <label class="rdo-am-field">
                <span>AUSSENBEREICH</span>
                <select name="allowOutdoor">
                  <option value="keep">Unverändert</option>
                  <option value="true">Erlauben (Ja)</option>
                  <option value="false">Verbieten (Nein)</option>
                </select>
              </label>
              <label class="rdo-am-field">
                <span>INNENBEREICH</span>
                <select name="allowInterior">
                  <option value="keep">Unverändert</option>
                  <option value="true">Erlauben (Ja)</option>
                  <option value="false">Verbieten (Nein)</option>
                </select>
              </label>
            </div>
            <label class="rdo-am-field">
              <span>TAGS HINZUFÜGEN (kommagetrennt)</span>
              <input type="text" name="addTags" placeholder="z. B. Holz, Prop, Saloon" />
            </label>
            <label class="rdo-am-field">
              <span>TAGS ENTFERNEN (kommagetrennt)</span>
              <input type="text" name="removeTags" placeholder="z. B. Entwurf, Alt" />
            </label>
            <div class="rdo-am-handoff-row">
              <button type="button" class="rdo-am-btn-secondary" data-action="close-bulk-edit">Abbrechen</button>
              <button type="submit" class="primary" ${this.isSaving ? 'disabled' : ''}>Auf Auswahl anwenden</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  public async deleteAsset(id: string): Promise<void> {
    this.isSaving = true;
    try {
      const res = await fetch(`${this.apiBaseUrl}/${encodeURIComponent(id)}?hard=true`, {
        method: 'DELETE',
        credentials: 'same-origin',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        this.feedback = {
          text: `Löschen fehlgeschlagen: ${data?.error ?? `HTTP ${res.status}`}`,
          type: 'error',
        };
        return;
      }
      this.assets = this.assets.filter(a => a.id !== id && a.slug !== id);
      const filtered = this.getFilteredAssets();
      this.selectedAssetId = filtered[0]?.id ?? null;
      this.feedback = { text: 'Asset wurde dauerhaft gelöscht.', type: 'info' };
    } catch (err) {
      this.feedback = {
        text: err instanceof Error ? err.message : 'Löschen fehlgeschlagen.',
        type: 'error',
      };
    } finally {
      this.isSaving = false;
      if (!this.disposed) this.render();
    }
  }

  private findAsset(idOrSlug: string): AdminAssetRecord | undefined {
    return this.assets.find(a => a.id === idOrSlug || a.slug === idOrSlug);
  }

  private expandToFolder(folderPath: string): void {
    const parts = folderPath.split('/');
    for (let i = 1; i < parts.length; i++) {
      this.expandedFolders.add(parts.slice(0, i).join('/'));
    }
  }

  private resolveThumbUrl(asset: AdminAssetRecord, isTex: boolean): string {
    if (asset.thumbnailUrl) return asset.thumbnailUrl;
    if (isTex) return asset.textureMaps?.albedo || asset.modelPath || '';
    if (asset.modelPath && asset.modelPath.startsWith('/runtime/valentine/ag/') && asset.slug) {
      return `/runtime/valentine/ag/${asset.slug}/thumb.webp`;
    }
    return '';
  }

  private render(): void {
    if (this.disposed) return;

    const counts = buildFolderTreeCounts(this.assets);
    const filtered = this.getFilteredAssets();
    const selected = this.selectedAssetId ? this.findAsset(this.selectedAssetId) ?? null : null;
    const totalCount = this.assets.length;
    const activeCount = this.assets.filter(a => isReleasedStatus(a.status)).length;
    const unapprovedCount = totalCount - activeCount;
    const folderLabel = this.selectedFolder ? this.selectedFolder.replace(/\//g, ' / ') : 'Alle Assets';

    this.disposeThree();

    this.container.innerHTML = `
      <div class="rdo-am-shell">
        <div class="rdo-am-header-row">
          <div class="rdo-am-lead">
            <h2>Asset-Manager</h2>
            <p class="app-lead">Bibliothek nach Ordnerstruktur · Detailprüfung · Freigabe für World-Editor &amp; Logic-Manager.</p>
          </div>
          <div class="rdo-am-header-actions">
            <button type="button" class="rdo-am-btn-action rdo-am-btn-secondary" data-action="refresh-assets" ${this.isLoading ? 'disabled' : ''}>
              ${this.isLoading ? 'Lade …' : '↻ Aktualisieren'}
            </button>
            <button type="button" class="rdo-am-btn-action primary" data-action="open-upload-panel">
              ↑ Asset hochladen
            </button>
          </div>
        </div>

        ${this.feedback ? `
          <div class="app-admin-feedback-bar ${this.feedback.type}" role="status">
            <span>${escapeHtml(this.feedback.text)}</span>
            <button type="button" class="close" data-action="clear-feedback" aria-label="Meldung schließen">×</button>
          </div>
        ` : ''}

        <section class="app-admin-budget-banner rdo-am-banner" aria-label="Übersicht und Filter">
          <div class="rdo-am-kpis">
            <div class="app-budget-kpi-card">
              <div class="app-budget-kpi-label">Gesamt</div>
              <div class="rdo-am-kpi-value">${totalCount}</div>
              <div class="rdo-am-kpi-sub">Katalog &amp; Uploads</div>
            </div>
            <div class="app-budget-kpi-card">
              <div class="app-budget-kpi-label">Freigegeben</div>
              <div class="rdo-am-kpi-value is-ok">${activeCount}</div>
              <div class="rdo-am-kpi-sub">Im World-Editor sichtbar</div>
            </div>
            <div class="app-budget-kpi-card">
              <div class="app-budget-kpi-label">Nicht freigegeben</div>
              <div class="rdo-am-kpi-value is-draft">${unapprovedCount}</div>
              <div class="rdo-am-kpi-sub">Noch nicht freigegeben</div>
            </div>
          </div>

          <div class="rdo-am-filters">
            <label class="rdo-am-field">
              <span>SUCHE</span>
              <input type="search" data-am-search value="${escapeHtml(this.searchQuery)}" placeholder="Name, Slug oder Tag suchen …" />
            </label>
            <label class="rdo-am-field">
              <span>STATUS</span>
              <select data-am-status>
                <option value="all"${this.statusFilter === 'all' ? ' selected' : ''}>Alle</option>
                <option value="active"${this.statusFilter === 'active' ? ' selected' : ''}>Freigegeben</option>
                <option value="draft"${this.statusFilter === 'draft' ? ' selected' : ''}>Nicht freigegeben</option>
              </select>
            </label>
            <label class="rdo-am-field">
              <span>UMGEBUNG</span>
              <select data-am-env>
                <option value="all"${this.envFilter === 'all' ? ' selected' : ''}>Alle</option>
                <option value="outdoor"${this.envFilter === 'outdoor' ? ' selected' : ''}>Außenbereich</option>
                <option value="interior"${this.envFilter === 'interior' ? ' selected' : ''}>Innenbereich</option>
              </select>
            </label>
          </div>
        </section>

        <div class="rdo-am-workspace">
          ${renderAssetFolderTree({
            selectedFolder: this.selectedFolder,
            expandedFolders: this.expandedFolders,
            counts,
          })}

          <section class="rdo-am-list-panel" aria-label="Asset-Liste">
            <div class="rdo-am-list-toolbar">
              <span class="rdo-am-panel-title">${escapeHtml(folderLabel)}</span>
              <div class="rdo-am-view-toggle" role="group" aria-label="Ansicht wechseln">
                <button type="button" class="rdo-am-mode-pill${this.middleViewMode === 'list' ? ' is-active' : ''}" data-action="set-middle-view" data-view="list">Liste</button>
                <button type="button" class="rdo-am-mode-pill${this.middleViewMode === 'thumbnails' ? ' is-active' : ''}" data-action="set-middle-view" data-view="thumbnails">Thumbnails</button>
              </div>
            </div>

            ${this.middleViewMode === 'list' ? `
              ${this.selectedBulkIds.size > 0 ? `
                <div class="rdo-am-bulk-bar" role="region" aria-label="Mehrfachauswahl-Aktionen">
                  <span class="rdo-am-bulk-count">${this.selectedBulkIds.size} ausgewählt</span>
                  <button type="button" class="rdo-am-bulk-btn is-ok" data-action="bulk-release" ${this.isSaving ? 'disabled' : ''}>Freigeben</button>
                  <button type="button" class="rdo-am-bulk-btn" data-action="bulk-revoke" ${this.isSaving ? 'disabled' : ''}>Sperren</button>
                  <select class="rdo-am-bulk-select" data-am-bulk-folder aria-label="Zielordner">
                    ${ASSIGNABLE_ASSET_FOLDERS.map(f => `
                      <option value="${escapeHtml(f.path)}"${f.path === this.bulkTargetFolder ? ' selected' : ''}>${escapeHtml(f.label)}</option>
                    `).join('')}
                  </select>
                  <button type="button" class="rdo-am-bulk-btn" data-action="bulk-move" ${this.isSaving ? 'disabled' : ''}>Verschieben</button>
                  <button type="button" class="rdo-am-bulk-btn is-brass" data-action="open-bulk-edit" ${this.isSaving ? 'disabled' : ''}>Details</button>
                  <button type="button" class="rdo-am-bulk-btn is-danger" data-action="bulk-delete" ${this.isSaving ? 'disabled' : ''}>Löschen</button>
                  <button type="button" class="rdo-am-bulk-clear" data-action="clear-bulk" title="Auswahl aufheben">✕</button>
                </div>
              ` : ''}
              <div class="rdo-am-list-head">
                <label class="rdo-am-check-cell" title="Alle sichtbaren auswählen">
                  <input type="checkbox" data-action="toggle-bulk-all" ${filtered.length > 0 && filtered.slice(0, 250).every(a => this.selectedBulkIds.has(a.id)) ? 'checked' : ''} aria-label="Alle sichtbaren Assets auswählen" />
                </label>
                <span>NAME &amp; SLUG</span>
                <span>TYP / GRÖSSE</span>
                <span>STATUS</span>
              </div>
              <div class="rdo-am-list-body">
                ${filtered.length === 0 ? `
                  <div class="rdo-am-empty">Keine Assets für diesen Ordner oder Filter gefunden.</div>
                ` : filtered.slice(0, 250).map(asset => {
                  const isSelected = asset.id === selected?.id;
                  const isBulkChecked = this.selectedBulkIds.has(asset.id);
                  const isTex = isTextureAsset(asset);
                  const thumbUrl = this.resolveThumbUrl(asset, isTex);
                  const meta = isTex
                    ? `TEX · ${formatBytes(asset.fileSizeBytes)}`
                    : `GLB · ${formatBytes(asset.fileSizeBytes)}${asset.polyCount ? ` · ${asset.polyCount.toLocaleString('de-DE')} Polys` : ''}`;
                  return `
                    <div class="rdo-am-row${isSelected ? ' is-selected' : ''}${isBulkChecked ? ' is-bulk-selected' : ''}" data-action="select-asset" data-asset-id="${escapeHtml(asset.id)}" role="button" tabindex="0">
                      <label class="rdo-am-check-cell" data-bulk-check>
                        <input type="checkbox" data-action="toggle-bulk-select" data-asset-id="${escapeHtml(asset.id)}" ${isBulkChecked ? 'checked' : ''} aria-label="${escapeHtml(asset.name)} auswählen" />
                      </label>
                      <span class="rdo-am-row-thumb" aria-hidden="true">
                        ${thumbUrl
                          ? `<img src="${escapeHtml(thumbUrl)}" alt="" loading="lazy" onerror="this.remove()" />`
                          : `<span>${isTex ? 'TEX' : '3D'}</span>`}
                      </span>
                      <span class="rdo-am-row-main">
                        <strong>${escapeHtml(asset.name)}</strong>
                        <code>${escapeHtml(asset.slug)}</code>
                      </span>
                      <span class="rdo-am-row-meta">${escapeHtml(meta)}</span>
                      <span class="rdo-am-chip ${statusClass(asset.status)}">${escapeHtml(statusLabel(asset.status))}</span>
                    </div>
                  `;
                }).join('')}
              </div>
            ` : `
              <div class="rdo-am-thumb-grid">
                ${filtered.length === 0 ? `
                  <div class="rdo-am-empty">Keine Assets für diesen Ordner oder Filter gefunden.</div>
                ` : filtered.slice(0, 250).map(asset => {
                  const isSelected = asset.id === selected?.id;
                  const isTex = isTextureAsset(asset);
                  const thumbUrl = this.resolveThumbUrl(asset, isTex);
                  return `
                    <button type="button" class="rdo-am-thumb-card${isSelected ? ' is-selected' : ''}" data-action="select-asset" data-asset-id="${escapeHtml(asset.id)}" title="${escapeHtml(asset.name)}">
                      <span class="rdo-am-thumb-img-wrap" aria-hidden="true">
                        ${thumbUrl
                          ? `<img src="${escapeHtml(thumbUrl)}" alt="" loading="lazy" onerror="this.remove()" />`
                          : `<span>${isTex ? 'TEX' : '3D'}</span>`}
                      </span>
                      <span class="rdo-am-thumb-name">${escapeHtml(asset.name)}</span>
                    </button>
                  `;
                }).join('')}
              </div>
            `}

            <div class="rdo-am-list-foot">
              ${filtered.length > 250
                ? `Zeige 250 von ${filtered.length} Treffern in „${escapeHtml(folderLabel)}“ (bitte Suche oder Unterordner nutzen).`
                : `${filtered.length} Assets in „${escapeHtml(folderLabel)}“`}
            </div>
          </section>

          ${renderAssetDetailInspector(selected, this.previewMode, this.isSaving)}
        </div>
        ${this.renderBulkEditModal()}
      </div>
    `;

    if (selected && selected.modelPath && !isTextureAsset(selected)) {
      this.mountThreePreview(selected);
    }
  }

  private attachEvents(): void {
    const onClick = (e: Event) => {
      try {
        const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-action]');
        if (!target) return;
        const action = target.dataset.action;
        const assetId = target.dataset.assetId;
        const folderPath = target.dataset.folderPath;

        switch (action) {
          case 'refresh-assets':
            void this.loadAssets(this.selectedAssetId ?? undefined);
            break;
          case 'open-upload-panel':
            openAssetUploadPanel({
              apiBaseUrl: this.apiBaseUrl,
              onCommitted: slug => {
                this.feedback = { text: `Asset „${slug}“ wurde analysiert und als nicht freigegeben aufgenommen.`, type: 'success' };
                void this.loadAssets(slug);
              },
            });
            break;
          case 'open-fullscreen-viewer':
            if (assetId) {
              const asset = this.findAsset(assetId);
              if (asset) {
                this.closeFullscreenViewer?.();
                this.closeFullscreenViewer = openAssetFullscreenViewer(asset);
              }
            }
            break;
          case 'set-middle-view': {
            const view = target.dataset.view === 'thumbnails' ? 'thumbnails' : 'list';
            this.setMiddleViewMode(view);
            break;
          }
          case 'clear-feedback':
            this.feedback = null;
            this.render();
            break;
          case 'toggle-folder':
            if (folderPath) {
              if (this.expandedFolders.has(folderPath)) this.expandedFolders.delete(folderPath);
              else this.expandedFolders.add(folderPath);
              this.render();
            }
            break;
          case 'select-folder':
            if (folderPath !== undefined) this.selectFolder(folderPath);
            break;
          case 'select-asset':
            if ((e.target as HTMLElement | null)?.closest('[data-bulk-check]')) return;
            if (assetId) this.selectAsset(assetId);
            break;
          case 'toggle-bulk-select':
            if (assetId) {
              if (this.selectedBulkIds.has(assetId)) this.selectedBulkIds.delete(assetId);
              else this.selectedBulkIds.add(assetId);
              this.render();
            }
            break;
          case 'toggle-bulk-all': {
            const visible = this.getFilteredAssets().slice(0, 250);
            const allChecked = visible.length > 0 && visible.every(a => this.selectedBulkIds.has(a.id));
            if (allChecked) {
              for (const a of visible) this.selectedBulkIds.delete(a.id);
            } else {
              for (const a of visible) this.selectedBulkIds.add(a.id);
            }
            this.render();
            break;
          }
          case 'clear-bulk':
            this.selectedBulkIds.clear();
            this.render();
            break;
          case 'bulk-release':
            void this.runBulkPatch(
              [...this.selectedBulkIds],
              () => ({ status: 'active' }),
              'für World-Editor freigegeben'
            );
            break;
          case 'bulk-revoke':
            void this.runBulkPatch(
              [...this.selectedBulkIds],
              () => ({ status: 'draft' }),
              'World-Editor Freigabe entfernt'
            );
            break;
          case 'bulk-move': {
            const folder = this.bulkTargetFolder;
            void this.runBulkPatch(
              [...this.selectedBulkIds],
              asset => ({
                gameplayProperties: {
                  ...(asset.gameplayProperties ?? {}),
                  folderPath: folder,
                },
              }),
              `verschoben nach ${folder.replace(/\//g, ' / ')}`
            ).then(() => {
              this.expandToFolder(folder);
              this.render();
            });
            break;
          }
          case 'open-bulk-edit':
            if (this.selectedBulkIds.size > 0) {
              this.isBulkEditModalOpen = true;
              this.render();
            }
            break;
          case 'close-bulk-edit':
            this.isBulkEditModalOpen = false;
            this.render();
            break;
          case 'bulk-delete': {
            const count = this.selectedBulkIds.size;
            if (count > 0 && confirm(`Sollen wirklich ${count} ausgewählte Assets dauerhaft vom Server gelöscht werden?`)) {
              void this.runBulkDelete([...this.selectedBulkIds]);
            }
            break;
          }
          case 'set-preview-mode': {
            const mode = target.dataset.mode === 'wireframe' ? 'wireframe' : 'pbr';
            this.previewMode = mode;
            this.applyPreviewMode();
            this.container.querySelectorAll<HTMLElement>('[data-action="set-preview-mode"]').forEach(btn => {
              btn.classList.toggle('is-active', btn.dataset.mode === mode);
            });
            break;
          }
          case 'release-asset':
            if (assetId) {
              void this.patchAsset(assetId, { status: 'active' }).then(updated => {
                if (updated) {
                  this.feedback = {
                    text: `„${updated.name}“ ist jetzt freigegeben (im World-Editor verfügbar).`,
                    type: 'success',
                  };
                  this.render();
                }
              });
            }
            break;
          case 'revoke-asset':
            if (assetId) {
              void this.patchAsset(assetId, { status: 'draft' }).then(updated => {
                if (updated) {
                  this.feedback = {
                    text: `World-Editor Freigabe für „${updated.name}“ entfernt (Status: nicht freigegeben).`,
                    type: 'info',
                  };
                  this.render();
                }
              });
            }
            break;
          case 'handoff-worldeditor':
            if (assetId) {
              const asset = this.findAsset(assetId);
              if (asset) {
                const targetUrl = resolveWorldEditorUrl({ assetId: asset.slug });
                window.open(targetUrl, '_blank', 'noopener,noreferrer');
              }
            }
            break;
          case 'handoff-logic':
            if (assetId) {
              const asset = this.findAsset(assetId);
              if (asset && this.onNavigate) {
                this.onNavigate('admin-logic', { assetId: asset.slug });
              } else if (asset) {
                window.location.assign(`/?view=app-concept&screen=admin-logic&assetId=${encodeURIComponent(asset.slug)}`);
              }
            }
            break;
          case 'delete-asset':
            if (assetId && confirm('Dieses Asset wirklich dauerhaft löschen?')) {
              void this.deleteAsset(assetId);
            }
            break;
        }
      } catch (err) {
        console.error('[AdminAssetManager] Click handler error:', err);
      }
    };

    const onInput = (e: Event) => {
      try {
        const el = e.target as HTMLInputElement | null;
        if (!el?.matches('[data-am-search]')) return;
        this.searchQuery = el.value;
        const caret = el.selectionStart;
        this.render();
        const nextInput = this.container.querySelector<HTMLInputElement>('[data-am-search]');
        if (nextInput) {
          nextInput.focus();
          if (caret !== null) nextInput.setSelectionRange(caret, caret);
        }
      } catch { /* guard */ }
    };

    const onChange = (e: Event) => {
      try {
        const el = e.target as HTMLSelectElement | null;
        if (!el) return;
        if (el.matches('[data-am-status]')) {
          this.statusFilter = (el.value === 'active' || el.value === 'draft') ? el.value : 'all';
          this.render();
        } else if (el.matches('[data-am-env]')) {
          this.envFilter = el.value;
          this.render();
        } else if (el.matches('[data-am-bulk-folder]')) {
          this.bulkTargetFolder = el.value;
        }
      } catch { /* guard */ }
    };

    const onSubmit = (e: Event) => {
      try {
        const bulkForm = (e.target as HTMLElement | null)?.closest<HTMLFormElement>('[data-am-bulk-form]');
        if (bulkForm) {
          e.preventDefault();
          const fd = new FormData(bulkForm);
          const outVal = String(fd.get('allowOutdoor') ?? 'keep');
          const inVal = String(fd.get('allowInterior') ?? 'keep');
          const addTags = String(fd.get('addTags') ?? '').split(',').map(t => t.trim()).filter(Boolean);
          const removeTags = new Set(
            String(fd.get('removeTags') ?? '').split(',').map(t => t.trim().toLowerCase()).filter(Boolean)
          );
          this.isBulkEditModalOpen = false;
          void this.runBulkPatch(
            [...this.selectedBulkIds],
            asset => {
              const rights = getEnvironmentRights(asset);
              const allowOutdoor = outVal === 'keep' ? rights.allowOutdoor : outVal === 'true';
              const allowInterior = inVal === 'keep' ? rights.allowInterior : inVal === 'true';
              const environment = allowOutdoor && allowInterior
                ? 'both'
                : (allowOutdoor ? 'outdoor' : (allowInterior ? 'interior' : 'none'));
              const nextTags = [
                ...new Set([
                  ...(asset.tags ?? []).filter(t => !removeTags.has(t.toLowerCase())),
                  ...addTags,
                ]),
              ];
              return {
                tags: nextTags,
                gameplayProperties: {
                  ...(asset.gameplayProperties ?? {}),
                  allowOutdoor,
                  allowInterior,
                  environment,
                },
              };
            },
            'Details aktualisiert'
          );
          return;
        }

        const form = (e.target as HTMLElement | null)?.closest<HTMLFormElement>('[data-am-edit-form]');
        if (!form) return;
        e.preventDefault();
        const id = form.dataset.assetId;
        if (!id) return;
        const current = this.findAsset(id);
        if (!current) return;

        const fd = new FormData(form);
        const name = String(fd.get('name') ?? '').trim();
        const folderPath = String(fd.get('folderPath') ?? '').trim();
        const allowOutdoor = form.querySelector<HTMLInputElement>('input[name="allowOutdoor"]')?.checked ?? false;
        const allowInterior = form.querySelector<HTMLInputElement>('input[name="allowInterior"]')?.checked ?? false;
        const environment = allowOutdoor && allowInterior
          ? 'both'
          : (allowOutdoor ? 'outdoor' : (allowInterior ? 'interior' : 'none'));
        const tags = String(fd.get('tags') ?? '')
          .split(',')
          .map(t => t.trim())
          .filter(Boolean);

        void this.patchAsset(id, {
          name: name || current.name,
          tags,
          gameplayProperties: {
            ...(current.gameplayProperties ?? {}),
            folderPath,
            allowOutdoor,
            allowInterior,
            environment,
          },
        }).then(updated => {
          if (updated) {
            this.expandToFolder(folderPath);
            this.feedback = { text: `Änderungen an „${updated.name}“ gespeichert.`, type: 'success' };
            this.render();
          }
        });
      } catch (err) {
        console.error('[AdminAssetManager] Submit error:', err);
      }
    };

    this.container.addEventListener('click', onClick);
    this.container.addEventListener('input', onInput);
    this.container.addEventListener('change', onChange);
    this.container.addEventListener('submit', onSubmit);

    this.cleanupFns.push(() => {
      this.container.removeEventListener('click', onClick);
      this.container.removeEventListener('input', onInput);
      this.container.removeEventListener('change', onChange);
      this.container.removeEventListener('submit', onSubmit);
    });
  }

  private disposeThree(): void {
    this.previewLoadToken++;
    if (this.threeFrameId !== undefined) {
      cancelAnimationFrame(this.threeFrameId);
      this.threeFrameId = undefined;
    }
    if (this.threeModel) {
      disposeObjectResources(this.threeModel);
      this.threeScene?.remove(this.threeModel);
      this.threeModel = undefined;
    }
    if (this.threeRenderer) {
      try {
        this.threeRenderer.dispose();
        this.threeRenderer.domElement.remove();
      } catch { /* ignore */ }
      this.threeRenderer = undefined;
    }
    this.threeScene = undefined;
    this.threeCamera = undefined;
  }

  private applyPreviewMode(): void {
    if (!this.threeModel) return;
    const wire = this.previewMode === 'wireframe';
    this.threeModel.traverse(obj => {
      if ((obj as Mesh).isMesh) {
        const mesh = obj as Mesh;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (m && 'wireframe' in m) {
            (m as { wireframe: boolean }).wireframe = wire;
          }
        }
      }
    });
  }

  private mountThreePreview(asset: AdminAssetRecord): void {
    const host = this.container.querySelector<HTMLElement>('[data-am-3d-host]');
    if (!host || !asset.modelPath) return;

    const width = Math.max(host.clientWidth || 376, 260);
    const height = Math.max(host.clientHeight || 220, 200);
    const token = ++this.previewLoadToken;

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: false });
    } catch {
      host.innerHTML = `<div class="rdo-am-viewport-placeholder">WebGL nicht verfügbar.</div>`;
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new Scene();
    scene.background = new Color('#120e0b');
    scene.add(new AmbientLight(0xffffff, 0.9));
    const key = new DirectionalLight(0xfff1dc, 1.4);
    key.position.set(3, 5, 4);
    scene.add(key);

    const camera = new PerspectiveCamera(40, width / height, 0.05, 100);
    camera.position.set(2.2, 1.6, 2.8);
    camera.lookAt(0, 0.6, 0);

    this.threeRenderer = renderer;
    this.threeScene = scene;
    this.threeCamera = camera;

    const dom = renderer.domElement;
    dom.style.cursor = 'grab';
    dom.addEventListener('pointerdown', (e: PointerEvent) => {
      this.isDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      dom.style.cursor = 'grabbing';
    });
    const onMove = (e: PointerEvent) => {
      if (!this.isDragging || !this.threeModel) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.threeModel.rotation.y += dx * 0.012;
      this.threeModel.rotation.x = Math.max(-0.8, Math.min(0.8, this.threeModel.rotation.x + dy * 0.008));
    };
    const onUp = () => {
      this.isDragging = false;
      dom.style.cursor = 'grab';
    };
    dom.addEventListener('pointermove', onMove);
    dom.addEventListener('pointerup', onUp);
    dom.addEventListener('pointerleave', onUp);

    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    loader.load(
      asset.modelPath,
      gltf => {
        if (this.disposed || token !== this.previewLoadToken) {
          disposeObjectResources(gltf.scene);
          return;
        }
        const root = new Group();
        const model = gltf.scene;
        const box = new Box3().setFromObject(model);
        const size = box.getSize(new Vector3());
        const center = box.getCenter(new Vector3());
        const maxDim = Math.max(size.x, size.y, size.z, 0.001);
        const scale = 1.65 / maxDim;
        model.scale.setScalar(scale);
        model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
        root.add(model);
        scene.add(root);
        this.threeModel = root;
        this.applyPreviewMode();

        const fittedCenter = new Box3().setFromObject(root).getCenter(new Vector3());
        camera.lookAt(fittedCenter);
      },
      undefined,
      err => {
        console.warn('[AdminAssetManager] 3D preview load failed:', asset.modelPath, err);
        if (!this.disposed && token === this.previewLoadToken) {
          host.innerHTML = `<div class="rdo-am-viewport-placeholder">Modell konnte nicht geladen werden.</div>`;
        }
      }
    );

    const tick = () => {
      if (this.disposed || token !== this.previewLoadToken || !this.threeRenderer) return;
      this.threeFrameId = requestAnimationFrame(tick);
      if (this.threeModel && !this.isDragging) {
        this.threeModel.rotation.y += 0.003;
      }
      this.threeRenderer.render(scene, camera);
    };
    tick();
  }
}

export function mountAssetManager(
  container: HTMLElement,
  options: AdminAssetManagerOptions = {}
): AdminAssetManager {
  return new AdminAssetManager(container, options);
}
