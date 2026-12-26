import { resolveAssetFolderPath, type AdminAssetRecord } from '@rdo-rpg/shared';
import { getEnvironmentRights, isTextureAsset } from '../app/AssetDetailInspector';

export type WorldEditorArea = 'outdoor' | 'interior';

/** Returns true when an approved asset points to a 3D GLB/glTF model rather than a surface texture. */
export function isGlbAsset(asset: Pick<AdminAssetRecord, 'modelPath' | 'assetType' | 'category'> & Partial<Pick<AdminAssetRecord, 'textureMaps'>>): boolean {
  if (isTextureAsset(asset as AdminAssetRecord)) return false;
  const path = (asset.modelPath ?? '').toLowerCase();
  return path.endsWith('.glb') || path.endsWith('.gltf');
}

export interface WorldEditorAssetPickerState {
  assets: AdminAssetRecord[];
  area: WorldEditorArea;
  search: string;
  viewMode: 'tree' | 'grid';
  texturesOnly: boolean;
  selectedAssetId: string | null;
  expandedFolders: Set<string>;
  textureTileSize: number; // 48..256 (128 = 100%)
  loading: boolean;
  error: string | null;
}

export function filterAssetsForArea(
  assets: AdminAssetRecord[],
  area: WorldEditorArea,
  search = '',
  texturesOnly = false
): AdminAssetRecord[] {
  const q = search.trim().toLocaleLowerCase('de');
  return assets.filter(asset => {
    if (asset.status !== 'active') return false;
    const rights = getEnvironmentRights(asset);
    if (area === 'outdoor' && !rights.allowOutdoor) return false;
    if (area === 'interior' && !rights.allowInterior) return false;
    if (texturesOnly && !isTextureAsset(asset)) return false;
    if (!q) return true;
    const folder = resolveAssetFolderPath(asset);
    const hay = `${asset.name} ${asset.slug} ${folder} ${(asset.tags ?? []).join(' ')}`.toLocaleLowerCase('de');
    return hay.includes(q);
  });
}

export async function fetchApprovedEditorAssets(signal?: AbortSignal): Promise<AdminAssetRecord[]> {
  const res = await fetch('/api/admin/assets?status=active', {
    credentials: 'include',
    cache: 'no-store',
    signal,
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Asset-Manager antwortete mit HTTP ${res.status}`);
  }
  const data = await res.json().catch(() => null);
  return Array.isArray(data?.assets) ? (data.assets as AdminAssetRecord[]) : [];
}

function escapeHtml(str: unknown): string {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function groupAssetsByTopFolder(assets: AdminAssetRecord[]): Map<string, Map<string, AdminAssetRecord[]>> {
  const tree = new Map<string, Map<string, AdminAssetRecord[]>>();
  for (const asset of assets) {
    const full = resolveAssetFolderPath(asset);
    const parts = full.split('/').filter(Boolean);
    const root = parts[0] || (isTextureAsset(asset) ? 'Strukturen' : '3D Modelle');
    const sub = parts[1] || (isTextureAsset(asset) ? 'Texturen' : 'Allgemein');
    if (!tree.has(root)) tree.set(root, new Map());
    const subMap = tree.get(root)!;
    if (!subMap.has(sub)) subMap.set(sub, []);
    subMap.get(sub)!.push(asset);
  }
  return tree;
}

export function renderAssetPickerHtml(state: WorldEditorAssetPickerState, showSlider: boolean): string {
  const filtered = filterAssetsForArea(state.assets, state.area, state.search, state.texturesOnly);
  const selected = filtered.find(a => a.id === state.selectedAssetId) ?? state.assets.find(a => a.id === state.selectedAssetId) ?? null;
  const pct = Math.round((state.textureTileSize / 128) * 100);
  const tree = groupAssetsByTopFolder(filtered);

  let bodyHtml = '';
  if (state.loading) {
    bodyHtml = `<div class="we-tree-empty">Lade freigegebene Assets …</div>`;
  } else if (state.error) {
    bodyHtml = `<div class="we-tree-empty">${escapeHtml(state.error)}</div>`;
  } else if (filtered.length === 0) {
    bodyHtml = `<div class="we-tree-empty">Keine freigegebenen ${state.area === 'outdoor' ? 'Außenbereich' : 'Innenbereich'}-Assets.</div>`;
  } else if (state.viewMode === 'grid') {
    bodyHtml = filtered.map(asset => {
      const sel = asset.id === state.selectedAssetId;
      const thumb = asset.thumbnailUrl || asset.textureMaps?.albedo || '';
      return `
        <button type="button" class="we-tree-asset ${sel ? 'is-selected' : ''}" data-we-asset-id="${escapeHtml(asset.id)}" draggable="true">
          ${thumb ? `<img class="we-tree-thumb" src="${escapeHtml(thumb)}" alt="" loading="lazy" />` : `<span class="we-tree-thumb" aria-hidden="true"></span>`}
          <span>${escapeHtml(asset.name)}</span>
        </button>
      `;
    }).join('');
  } else {
    const roots = [...tree.keys()].sort((a, b) => a.localeCompare(b, 'de'));
    bodyHtml = roots.map(root => {
      const rootExpanded = state.expandedFolders.has(root) || state.search.trim().length > 0;
      const subMap = tree.get(root)!;
      const subKeys = [...subMap.keys()].sort((a, b) => a.localeCompare(b, 'de'));
      const subHtml = rootExpanded
        ? subKeys.map(sub => {
            const subKey = `${root}/${sub}`;
            const subExpanded = state.expandedFolders.has(subKey) || state.search.trim().length > 0;
            const items = subMap.get(sub)!;
            const itemsHtml = subExpanded
              ? items.map(asset => {
                  const sel = asset.id === state.selectedAssetId;
                  const thumb = asset.thumbnailUrl || asset.textureMaps?.albedo || '';
                  return `
                    <button type="button" class="we-tree-asset ${sel ? 'is-selected' : ''}" style="padding-left:24px;" data-we-asset-id="${escapeHtml(asset.id)}" draggable="true">
                      ${thumb ? `<img class="we-tree-thumb" src="${escapeHtml(thumb)}" alt="" loading="lazy" />` : ''}
                      <span>${escapeHtml(asset.name)}</span>
                    </button>
                  `;
                }).join('')
              : '';
            return `
              <button type="button" class="we-tree-folder" style="padding-left:14px;" data-we-folder="${escapeHtml(subKey)}">
                <span>${subExpanded ? '▾' : '▸'}</span><span>${escapeHtml(sub)}</span>
              </button>
              ${itemsHtml}
            `;
          }).join('')
        : '';
      return `
        <button type="button" class="we-tree-folder" data-we-folder="${escapeHtml(root)}">
          <span>${rootExpanded ? '▾' : '▸'}</span><span>${escapeHtml(root)}</span>
        </button>
        ${subHtml}
      `;
    }).join('');
  }

  return `
    <section class="we-card" aria-label="Asset auswählen">
      <div class="we-card-title-row" style="cursor:default;">
        <h2 class="we-card-title">Asset auswählen</h2>
        <div style="display:flex;align-items:center;gap:4px;">
          <button type="button" class="we-icon-btn" style="width:24px;height:24px;font-size:12px;" data-we-action="refresh-assets" title="Freigaben aus Asset-Manager neu laden" aria-label="Assets aktualisieren">↻</button>
          <button type="button" class="we-icon-btn" style="width:24px;height:24px;font-size:14px;" data-we-action="toggle-asset-picker" title="Asset-Auswahl minimieren" aria-label="Asset-Auswahl schließen">×</button>
        </div>
      </div>
      <div class="we-picker-toolbar">
        <button type="button" class="we-icon-btn ${state.viewMode === 'grid' ? 'is-active' : ''}" data-we-action="toggle-picker-view" title="Ansicht wechseln" aria-label="Ansicht wechseln">▦</button>
        <button type="button" class="we-icon-btn ${state.texturesOnly ? 'is-active' : ''}" data-we-action="toggle-textures-only" title="Nur Texturen/Materialien" aria-label="Filter">⏷</button>
        <input type="search" data-we-asset-search value="${escapeHtml(state.search)}" placeholder="Suchen …" aria-label="Assets suchen" />
      </div>
      <div class="we-tree ${state.viewMode === 'grid' ? 'is-grid' : ''}" role="tree" aria-label="Asset-Ordnerstruktur">
        ${bodyHtml}
      </div>
      <button type="button" class="we-btn-primary" data-we-action="add-selected-asset" ${selected ? '' : 'disabled'}>Hinzufügen</button>
      ${showSlider ? `
        <div class="we-slider-row">
          <div class="we-slider-label">
            <label for="we-texture-size">Texturgröße</label>
            <output id="we-texture-size-out">${pct} %</output>
          </div>
          <input id="we-texture-size" type="range" min="48" max="256" step="8" value="${state.textureTileSize}" data-we-texture-size aria-label="Texturgröße ändern" />
        </div>
      ` : ''}
      ${state.area === 'outdoor' ? `
        <div class="we-tooltip-green" role="note">
          Um ein Asset der Karte hinzuzufügen ein Asset auswählen und dann den Hinzufügen Button drücken, oder das Asset per Drag&amp;Drop auf die Karte ziehen.
        </div>
      ` : ''}
    </section>
  `;
}
