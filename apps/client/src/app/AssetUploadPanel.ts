import { ASSIGNABLE_ASSET_FOLDERS, UPLOADED_FOLDER_PATH } from '@rdo-rpg/shared';
import type {
  AssetUploadAnalysisReport,
  AssetUploadCollisionKind,
  AssetUploadEnvironment
} from '@rdo-rpg/world-contracts';

function esc(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface AssetUploadPanelOptions {
  apiBaseUrl: string;
  onCommitted: (slug: string) => void;
}

export function openAssetUploadPanel(options: AssetUploadPanelOptions): () => void {
  const overlay = document.createElement('div');
  overlay.className = 'rdo-modal-backdrop rdo-upload-backdrop';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', 'Asset hochladen und analysieren');

  let currentReport: AssetUploadAnalysisReport | null = null;
  let busy = false;
  let errorText: string | null = null;
  let statusText: string | null = null;
  let disposed = false;

  const close = () => {
    if (disposed) return;
    disposed = true;
    if (currentReport?.uploadId) {
      try {
        void fetch(`${options.apiBaseUrl}/upload/${encodeURIComponent(currentReport.uploadId)}`, {
          method: 'DELETE',
          credentials: 'same-origin'
        }).catch(() => undefined);
      } catch {
        // Ignore cleanup errors
      }
    }
    window.removeEventListener('keydown', onKeyDown);
    overlay.remove();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    try {
      if (e.key === 'Escape') {
        e.preventDefault();
        close();
      }
    } catch {
      // Defensive guard
    }
  };
  window.addEventListener('keydown', onKeyDown);

  const render = () => {
    if (disposed) return;
    const r = currentReport;
    overlay.innerHTML = `
      <div class="rdo-modal rdo-upload-modal">
        <div class="rdo-modal-header">
          <h3>Asset hochladen &amp; analysieren</h3>
          <button type="button" class="small text-btn" data-upload-action="close" aria-label="Schließen">✕</button>
        </div>
        <div class="rdo-modal-body rdo-upload-body">
          ${errorText ? `<div class="rdo-upload-alert error">${esc(errorText)}</div>` : ''}
          ${statusText ? `<div class="rdo-upload-alert ok">${esc(statusText)}</div>` : ''}

          <label class="rdo-upload-dropzone${busy ? ' is-busy' : ''}" data-upload-dropzone>
            <input type="file" accept=".glb,.png,.jpg,.jpeg,.webp" data-upload-input ${busy ? 'disabled' : ''} />
            <strong>${busy ? 'Analysiere Datei …' : 'Datei hierher ziehen oder auswählen'}</strong>
            <span>Erlaubt: .glb, .png, .jpg, .webp (max. 50 MB). Server prüft Dubletten, Header, Grounding &amp; Budget.</span>
          </label>

          ${r ? `
            <div class="rdo-upload-report">
              <div class="rdo-upload-report-badges">
                <span class="rdo-badge ${r.readyForDraft ? 'ok' : 'err'}">${r.readyForDraft ? 'Bereit als Entwurf' : 'Blockiert'}</span>
                <span class="rdo-badge">${esc(r.assetType.toUpperCase())}</span>
                <span class="rdo-badge">${(r.fileSizeBytes / 1048576).toFixed(2)} MB</span>
                ${r.assetType === 'model' ? `<span class="rdo-badge">${r.triangleCount.toLocaleString('de-DE')} Tris</span>` : ''}
                ${r.hasSkin ? `<span class="rdo-badge ok">Rig: ${r.jointCount} Joints</span>` : ''}
                ${r.animationClips.length ? `<span class="rdo-badge ok">${r.animationClips.length} Clips</span>` : ''}
                ${r.assetType === 'model' ? `<span class="rdo-badge ${r.isGrounded ? 'ok' : 'warn'}">minY: ${r.minY ?? 'n/a'}</span>` : ''}
              </div>

              ${r.blockingReasons.length > 0 ? `
                <div class="rdo-upload-alert error">
                  <strong>Blocker:</strong>
                  <ul>${r.blockingReasons.map(b => `<li>${esc(b)}</li>`).join('')}</ul>
                </div>
              ` : ''}

              ${r.gltfWarnings.length > 0 ? `
                <div class="rdo-upload-alert warn">
                  <strong>Hinweise:</strong>
                  <ul>${r.gltfWarnings.map(w => `<li>${esc(w)}</li>`).join('')}</ul>
                </div>
              ` : ''}

              ${r.readyForDraft ? `
                <form class="rdo-upload-form" data-upload-form>
                  <label>Slug (englisch ASCII snake_case)
                    <input type="text" name="slug" value="${esc(r.suggestedSlug)}" required pattern="[a-z0-9]+(_[a-z0-9]+)*" />
                  </label>
                  <label>Anzeigename
                    <input type="text" name="name" value="${esc(r.suggestedName)}" required />
                  </label>
                  <label>Zielordner (Library-Struktur)
                    <select name="folderPath">
                      ${ASSIGNABLE_ASSET_FOLDERS.map(f => `
                        <option value="${esc(f.path)}" ${f.path === UPLOADED_FOLDER_PATH ? 'selected' : ''}>${esc(f.label)}</option>
                      `).join('')}
                    </select>
                  </label>
                  <label>Umgebung
                    <select name="environment">
                      <option value="unknown" ${r.suggestedEnvironment === 'unknown' ? 'selected' : ''}>Unbestätigt</option>
                      <option value="outdoor" ${r.suggestedEnvironment === 'outdoor' ? 'selected' : ''}>Outdoor</option>
                      <option value="indoor" ${r.suggestedEnvironment === 'indoor' ? 'selected' : ''}>Indoor</option>
                    </select>
                  </label>
                  <label>Kollision
                    <select name="collisionKind">
                      <option value="box" ${r.suggestedCollisionKind === 'box' ? 'selected' : ''}>Box</option>
                      <option value="cylinder" ${r.suggestedCollisionKind === 'cylinder' ? 'selected' : ''}>Cylinder</option>
                      <option value="convex_hull" ${r.suggestedCollisionKind === 'convex_hull' ? 'selected' : ''}>Convex Hull</option>
                      <option value="character_capsule" ${r.suggestedCollisionKind === 'character_capsule' ? 'selected' : ''}>Character Capsule</option>
                      <option value="none" ${r.suggestedCollisionKind === 'none' ? 'selected' : ''}>Keine</option>
                    </select>
                  </label>
                  <div class="rdo-upload-actions">
                    <button type="button" class="small text-btn" data-upload-action="close">Abbrechen</button>
                    <button type="submit" class="primary" ${busy ? 'disabled' : ''}>Als Entwurf in Library aufnehmen</button>
                  </div>
                </form>
              ` : ''}
            </div>
          ` : ''}
        </div>
      </div>
    `;
  };

  const analyzeFile = async (file: File) => {
    busy = true;
    errorText = null;
    statusText = null;
    render();
    try {
      const buf = await file.arrayBuffer();
      const res = await fetch(`${options.apiBaseUrl}/upload/analyze`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': file.type || 'application/octet-stream',
          'X-Upload-Filename': encodeURIComponent(file.name)
        },
        body: buf
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.report) {
        errorText = data?.error ? `Analyse fehlgeschlagen: ${data.error}` : `HTTP ${res.status}`;
        currentReport = null;
      } else {
        currentReport = data.report as AssetUploadAnalysisReport;
      }
    } catch (err) {
      errorText = err instanceof Error ? err.message : 'Upload fehlgeschlagen';
      currentReport = null;
    } finally {
      busy = false;
      render();
    }
  };

  overlay.addEventListener('click', e => {
    try {
      const target = e.target as HTMLElement | null;
      if (target === overlay || target?.closest('[data-upload-action="close"]')) {
        close();
      }
    } catch {
      // Defensive guard
    }
  });

  overlay.addEventListener('change', e => {
    try {
      const input = e.target as HTMLInputElement | null;
      if (!input?.matches('[data-upload-input]')) return;
      const file = input.files?.[0];
      if (file) void analyzeFile(file);
    } catch {
      // Defensive guard
    }
  });

  overlay.addEventListener('dragover', e => {
    if ((e.target as HTMLElement | null)?.closest('[data-upload-dropzone]')) {
      e.preventDefault();
    }
  });

  overlay.addEventListener('drop', e => {
    try {
      const zone = (e.target as HTMLElement | null)?.closest('[data-upload-dropzone]');
      if (!zone) return;
      e.preventDefault();
      const file = e.dataTransfer?.files?.[0];
      if (file) void analyzeFile(file);
    } catch {
      // Defensive guard
    }
  });

  overlay.addEventListener('submit', e => {
    try {
      const form = e.target as HTMLFormElement | null;
      if (!form?.matches('[data-upload-form]') || !currentReport) return;
      e.preventDefault();
      const fd = new FormData(form);
      const folderPath = String(fd.get('folderPath') || UPLOADED_FOLDER_PATH).trim();
      const payload = {
        uploadId: currentReport.uploadId,
        slug: String(fd.get('slug') || '').trim(),
        name: String(fd.get('name') || '').trim(),
        category: currentReport.suggestedCategory || 'props_world',
        folderPath,
        environment: String(fd.get('environment') || 'both') as AssetUploadEnvironment,
        collisionKind: String(fd.get('collisionKind') || 'box') as AssetUploadCollisionKind,
        tags: ['uploaded']
      };
      busy = true;
      errorText = null;
      render();
      void (async () => {
        try {
          const res = await fetch(`${options.apiBaseUrl}/upload/commit`, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          const data = await res.json().catch(() => null);
          if (!res.ok || !data?.ok) {
            errorText = data?.error ? `Speichern fehlgeschlagen: ${data.error}` : `HTTP ${res.status}`;
            busy = false;
            render();
            return;
          }
          currentReport = null; // Already committed & deleted from staging
          statusText = `Übernommen als Entwurf: ${data.slug}`;
          busy = false;
          options.onCommitted(data.slug);
          close();
        } catch (err) {
          errorText = err instanceof Error ? err.message : 'Commit fehlgeschlagen';
          busy = false;
          render();
        }
      })();
    } catch {
      // Defensive guard
    }
  });

  document.body.appendChild(overlay);
  render();
  return close;
}
