import {
  ASSIGNABLE_ASSET_FOLDERS,
  resolveAssetFolderPath,
  type AdminAssetRecord,
} from '@rdo-rpg/shared';

function esc(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export type PreviewMode = 'pbr' | 'wireframe';

export function isReleasedStatus(status: AdminAssetRecord['status']): boolean {
  return status === 'active';
}

export function statusLabel(status: AdminAssetRecord['status']): string {
  return status === 'active' ? 'freigegeben' : 'nicht freigegeben';
}

export function statusClass(status: AdminAssetRecord['status']): string {
  return status === 'active' ? 'is-active' : 'is-draft';
}

export function getEnvironmentRights(asset: AdminAssetRecord): { allowOutdoor: boolean; allowInterior: boolean } {
  const gp = asset.gameplayProperties ?? {};
  if (typeof gp.allowOutdoor === 'boolean' || typeof gp.allowInterior === 'boolean') {
    return {
      allowOutdoor: Boolean(gp.allowOutdoor),
      allowInterior: Boolean(gp.allowInterior),
    };
  }
  const env = typeof gp.environment === 'string' ? gp.environment : 'both';
  if (env === 'outdoor') return { allowOutdoor: true, allowInterior: false };
  if (env === 'interior') return { allowOutdoor: false, allowInterior: true };
  if (env === 'none') return { allowOutdoor: false, allowInterior: false };
  return { allowOutdoor: true, allowInterior: true };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(2).replace('.', ',')} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function isTextureAsset(asset: AdminAssetRecord): boolean {
  if (asset.assetType === 'texture') return true;
  if (resolveAssetFolderPath(asset).startsWith('Strukturen/')) return true;
  if (asset.modelPath && /\.(png|jpe?g|webp|tga|bmp)$/i.test(asset.modelPath)) return true;
  return !asset.modelPath && Boolean(asset.textureMaps?.albedo || asset.thumbnailUrl);
}

export function renderAssetDetailInspector(
  asset: AdminAssetRecord | null,
  previewMode: PreviewMode,
  isSaving: boolean
): string {
  if (!asset) {
    return `
      <aside class="rdo-am-inspector rdo-am-inspector-empty" aria-label="Detail-Inspektor">
        <div class="rdo-am-panel-title">DETAIL-INSPEKTOR</div>
        <p class="rdo-am-muted">Wähle links ein Asset aus, um Vorschau, Metadaten und Freigabe zu prüfen.</p>
      </aside>
    `;
  }

  const gp = asset.gameplayProperties ?? {};
  const isTexture = isTextureAsset(asset);
  const currentFolder = resolveAssetFolderPath(asset);
  const { allowOutdoor, allowInterior } = getEnvironmentRights(asset);
  const isReleased = isReleasedStatus(asset.status);
  const shortSha = typeof asset.sha256 === 'string' && asset.sha256.length >= 12
    ? `${asset.sha256.slice(0, 6)}…${asset.sha256.slice(-4)}`
    : '—';
  const collisionObj = gp.collision as { kind?: string } | undefined;
  const collisionKind = typeof gp.collisionKind === 'string'
    ? gp.collisionKind
    : (typeof collisionObj?.kind === 'string' ? collisionObj.kind : '—');
  const rigInfo = gp.rigify as { jointCount?: number } | undefined;
  const hasRig = Boolean(gp.hasSkin || rigInfo || gp.hadExistingSkin);
  const tagsValue = (asset.tags ?? []).join(', ');
  const previewImageUrl = asset.thumbnailUrl || asset.textureMaps?.albedo || (isTexture ? asset.modelPath : '') || '';

  return `
    <aside class="rdo-am-inspector" aria-label="Detail-Inspektor">
      <div class="rdo-am-inspector-head">
        <span class="rdo-am-panel-title">DETAIL-INSPEKTOR</span>
        <span class="rdo-am-chip ${statusClass(asset.status)}">${esc(statusLabel(asset.status))}</span>
      </div>

      <h3 class="rdo-am-inspector-title">${esc(asset.name)}</h3>
      <code class="rdo-am-slug">${esc(asset.slug)}</code>

      <div class="rdo-am-viewport">
        ${isTexture && previewImageUrl ? `
          <img src="${esc(previewImageUrl)}" alt="${esc(asset.name)}" class="rdo-am-texture-preview" />
        ` : `
          <div class="rdo-am-viewport-modes" role="group" aria-label="Ansichtsmodus">
            <button type="button" class="rdo-am-mode-pill${previewMode === 'pbr' ? ' is-active' : ''}" data-action="set-preview-mode" data-mode="pbr">PBR</button>
            <button type="button" class="rdo-am-mode-pill${previewMode === 'wireframe' ? ' is-active' : ''}" data-action="set-preview-mode" data-mode="wireframe">Wireframe</button>
          </div>
          <div class="rdo-am-canvas-host" data-am-3d-host>
            <div class="rdo-am-viewport-placeholder">3D-Vorschau wird geladen …</div>
          </div>
        `}
        <button type="button" class="rdo-am-viewport-expand" data-action="open-fullscreen-viewer" data-asset-id="${esc(asset.id)}" title="Im Vollbild-Detailbrowser öffnen">
          Detailbrowser ⛶
        </button>
      </div>

      <dl class="rdo-am-meta-grid">
        <div class="rdo-am-meta-cell">
          <dt>DATEIGRÖSSE</dt>
          <dd>${esc(formatBytes(asset.fileSizeBytes))}</dd>
        </div>
        <div class="rdo-am-meta-cell">
          <dt>${isTexture ? 'TYP' : 'POLYGONE'}</dt>
          <dd>${isTexture ? 'Textur / Material' : (asset.polyCount || 0).toLocaleString('de-DE')}</dd>
        </div>
        <div class="rdo-am-meta-cell">
          <dt>KOLLISION</dt>
          <dd>${esc(collisionKind)}</dd>
        </div>
        <div class="rdo-am-meta-cell">
          <dt>${hasRig ? 'SKELETT' : 'SHA-256'}</dt>
          <dd>${hasRig ? `Vorhanden${rigInfo?.jointCount ? ` (${rigInfo.jointCount})` : ''}` : esc(shortSha)}</dd>
        </div>
      </dl>

      <form class="rdo-am-edit-form" data-am-edit-form data-asset-id="${esc(asset.id)}">
        <label class="rdo-am-field">
          <span>NAME</span>
          <input type="text" name="name" value="${esc(asset.name)}" required maxlength="120" />
        </label>

        <label class="rdo-am-field">
          <span>ORDNER-ZUWEISUNG</span>
          <select name="folderPath">
            ${ASSIGNABLE_ASSET_FOLDERS.map(f => `
              <option value="${esc(f.path)}"${f.path === currentFolder ? ' selected' : ''}>${esc(f.label)}</option>
            `).join('')}
          </select>
        </label>

        <div class="rdo-am-field">
          <span>VERWENDUNG / UMGEBUNG</span>
          <div class="rdo-am-checkbox-row">
            <label class="rdo-am-check">
              <input type="checkbox" name="allowOutdoor" ${allowOutdoor ? 'checked' : ''} />
              <span>Außenbereich</span>
            </label>
            <label class="rdo-am-check">
              <input type="checkbox" name="allowInterior" ${allowInterior ? 'checked' : ''} />
              <span>Innenbereich</span>
            </label>
          </div>
        </div>

        <label class="rdo-am-field">
          <span>TAGS (kommagetrennt)</span>
          <input type="text" name="tags" value="${esc(tagsValue)}" placeholder="z. B. Tier, Wolf, Wildtier" />
        </label>

        <button type="submit" class="rdo-am-btn-save" ${isSaving ? 'disabled' : ''}>
          ${isSaving ? 'Speichere …' : 'Änderungen speichern'}
        </button>
      </form>

      <div class="rdo-am-release-bar">
        ${isReleased ? `
          <button type="button" class="rdo-am-btn-secondary rdo-am-btn-full" data-action="revoke-asset" data-asset-id="${esc(asset.id)}" ${isSaving ? 'disabled' : ''}>
            World-Editor Freigabe entfernen
          </button>
        ` : `
          <button type="button" class="primary rdo-am-btn-full" data-action="release-asset" data-asset-id="${esc(asset.id)}" ${isSaving ? 'disabled' : ''}>
            Für World-Editor freigeben
          </button>
        `}

        <div class="rdo-am-handoff-row">
          <button type="button" class="rdo-am-btn-secondary" data-action="handoff-worldeditor" data-asset-id="${esc(asset.id)}" ${isReleased ? '' : 'disabled title="Erst für World-Editor freigeben"'}>
            World-Editor ↗
          </button>
          <button type="button" class="rdo-am-btn-brass" data-action="handoff-logic" data-asset-id="${esc(asset.id)}">
            Logic-Manager ↗
          </button>
          ${!isReleased ? `
            <button type="button" class="rdo-am-btn-danger" data-action="delete-asset" data-asset-id="${esc(asset.id)}" title="Asset dauerhaft löschen">
              Löschen
            </button>
          ` : ''}
        </div>
      </div>
    </aside>
  `;
}
