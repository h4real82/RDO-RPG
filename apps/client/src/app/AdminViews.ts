import type { PlayerAccount } from '@rdo-rpg/shared';
import { UserSessionStore } from './UserSessionStore';
import './AdminViews.css';

export function escapeAdmin(str: unknown): string {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function adminFullscreenFrame(toolTitle: string, profileName: string, content: string, backLabel = '← Zurück zum Admin Dashboard'): string {
  return `
    <div class="app-admin-fullscreen">
      <div class="app-admin-fullscreen-bar">
        <button type="button" data-action="admin">${escapeAdmin(backLabel)}</button>
        <span class="app-admin-fullscreen-meta">${escapeAdmin(toolTitle).toUpperCase()} · Session-Profil: ${escapeAdmin(profileName || 'Standard')}</span>
      </div>
      <div class="app-admin-fullscreen-body">
        ${content}
      </div>
    </div>
  `;
}

export function resolveAssetManagerUrl(profileId?: string): string {
  const configured = (import.meta.env.VITE_ASSET_MANAGER_URL as string | undefined)?.trim();
  let base = configured ? configured.replace(/\/+$/, '') : '';
  if (!base && typeof window !== 'undefined') {
    const { hostname, protocol } = window.location;
    if (hostname === 'alpha.rdo-rpg.de') base = `${protocol}//assets-alpha.rdo-rpg.de`;
    else if (hostname === 'staging.rdo-rpg.de') return '/api/staging-gate/asset-manager';
    else base = '/assets.html';
  }
  if (!base) base = '/assets.html';
  if (!profileId) return base;
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}profile=${encodeURIComponent(profileId)}`;
}

export function resolveWorldEditorUrl(params?: {
  profileId?: string;
  assetId?: string;
  targetId?: string;
  building?: string;
  floor?: string;
}): string {
  const configured = (import.meta.env.VITE_WORLD_EDITOR_URL as string | undefined)?.trim();
  let base = configured ? configured.replace(/\/+$/, '') : '';
  if (!base && typeof window !== 'undefined') {
    const { hostname, protocol } = window.location;
    if (hostname === 'alpha.rdo-rpg.de') base = `${protocol}//world-editor-alpha.rdo-rpg.de`;
    else if (hostname === 'staging.rdo-rpg.de') return '/api/staging-gate/world-editor';
    else base = '/world-editor.html';
  }
  if (!base) base = '/world-editor.html';
  if (!params) return base;
  const qs = new URLSearchParams();
  if (params.profileId) qs.set('profile', params.profileId);
  if (params.assetId) qs.set('assetId', params.assetId);
  if (params.targetId) qs.set('targetId', params.targetId);
  if (params.building) qs.set('building', params.building);
  if (params.floor) qs.set('floor', params.floor);
  const query = qs.toString();
  if (!query) return base;
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}${query}`;
}

export function resolveLogicManagerUrl(params?: {
  targetId?: string;
  buildingId?: string;
  floorId?: string;
  roomId?: string;
  entityId?: string;
  assetSlug?: string;
}): string {
  const configured = (import.meta.env.VITE_LOGIC_MANAGER_URL as string | undefined)?.trim();
  let base = configured ? configured.replace(/\/+$/, '') : '';
  if (!base && typeof window !== 'undefined') {
    const { hostname, protocol } = window.location;
    if (hostname === 'alpha.rdo-rpg.de' || hostname === 'world-editor-alpha.rdo-rpg.de') {
      base = `${protocol}//logic-manager-alpha.rdo-rpg.de`;
    } else if (hostname === 'staging.rdo-rpg.de' || hostname === 'world-editor-staging.rdo-rpg.de') {
      base = `${protocol}//logic-manager-staging.rdo-rpg.de`;
    } else {
      base = '/logic-manager.html';
    }
  }
  if (!base) base = '/logic-manager.html';
  if (!params) return base;
  const qs = new URLSearchParams();
  if (params.targetId) qs.set('targetId', params.targetId);
  if (params.buildingId) qs.set('buildingId', params.buildingId);
  if (params.floorId) qs.set('floorId', params.floorId);
  if (params.roomId) qs.set('roomId', params.roomId);
  if (params.entityId) qs.set('entityId', params.entityId);
  if (params.assetSlug) qs.set('assetSlug', params.assetSlug);
  const query = qs.toString();
  if (!query) return base;
  const sep = base.includes('?') ? '&' : '?';
  return `${base}${sep}${query}`;
}

export function resolveDashboardUrl(dashboardOrigin = ''): string {
  const configured = dashboardOrigin.trim().replace(/\/+$/, '');
  if (configured) return configured;
  if (typeof window !== 'undefined') {
    const { hostname, protocol } = window.location;
    if (hostname === 'alpha.rdo-rpg.de') return `${protocol}//dashboard-alpha.rdo-rpg.de`;
    if (hostname === 'staging.rdo-rpg.de') return `${protocol}//dashboard-staging.rdo-rpg.de`;
  }
  return '';
}

export function adminGatewayView(profile: PlayerAccount | null, sessionProfiles = '', activeProfileName = 'Standard', minigameCount = 15, dashboardOrigin = '', adsAllowed = false): string {
  const user = UserSessionStore.getUser();
  const isOwner = Boolean(user?.isOwner ?? profile?.isOwner);
  const role = user?.role ?? profile?.role ?? 'user';
  const displayName = user?.username ?? profile?.displayName ?? 'Administrator';
  const dashboardUrl = isOwner ? resolveDashboardUrl(dashboardOrigin) : '';

  return `
    <div class="app-admin-hub">
      <div class="app-eyebrow">Administrations-Zentrale · Session-Profil &amp; Tools</div>
      <h1 class="app-ledger-title">Admin Dashboard</h1>
      <p class="app-lead">
        Kompakte Steuerung des aktiven Session-Profils. Angemeldet als <strong>${escapeAdmin(displayName)}</strong> (<code>${escapeAdmin(role)}</code>${isOwner ? ' · Owner' : ''}).
      </p>

      ${isOwner && adsAllowed ? '<p><button type="button" class="app-dashboard-link" data-action="admin-tool-ads">Ads-Management</button></p>' : ''}
      ${sessionProfiles}

      <div class="app-admin-kpis" aria-label="Profil-Kennzahlen">
        <div class="app-admin-kpi"><strong>14</strong><span>GEBÄUDE</span></div>
        <div class="app-admin-kpi"><strong>${minigameCount}</strong><span>MINIGAMES</span></div>
        <div class="app-admin-kpi"><strong>16</strong><span>3D-ASSETS</span></div>
      </div>

      <div class="app-eyebrow">Admin-Tools für Profil „${escapeAdmin(activeProfileName)}“ (Klick öffnet Vollbild)</div>
      <div class="app-admin-grid">
        <!-- Tool 1: World-Editor (Standalone) -->
        <article class="app-admin-card" data-card="worldeditor">
          <div>
            <div class="app-admin-card-header">
              <span class="app-admin-status-chip implemented">Eigenständig</span>
            </div>
            <h2>World-Editor</h2>
            <p>Außen- &amp; Innenansichten, Wand/Raum-Tool, Texturen &amp; Asset-Freigaben (öffnet in neuem Fenster).</p>
          </div>
          <div class="app-admin-card-actions">
            <a class="primary" style="display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:.85em 1em;text-decoration:none;width:100%;" href="${escapeAdmin(resolveWorldEditorUrl({ profileId: activeProfileName }))}" target="_blank" rel="noopener noreferrer" data-action="admin-tool-worldeditor">World-Editor öffnen ↗</a>
          </div>
        </article>

        <!-- Tool 2: Eigenständiger Asset-Manager (Zwischenmodul) -->
        <article class="app-admin-card" data-card="asset-manager">
          <div>
            <div class="app-admin-card-header">
              <span class="app-admin-status-chip implemented">Eigenständig</span>
            </div>
            <h2>Asset-Manager</h2>
            <p>Globale 3D-Bibliothek, Thumbnails, Detailprüfung und World-Editor-Freigaben (öffnet in neuem Fenster).</p>
          </div>
          <div class="app-admin-card-actions">
            <a class="primary" style="display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:.85em 1em;text-decoration:none;width:100%;" href="${escapeAdmin(resolveAssetManagerUrl())}" target="_blank" rel="noopener noreferrer" data-action="admin-tool-assets">Asset-Manager öffnen ↗</a>
          </div>
        </article>

        <!-- Tool 3: Logic-Management Console (H4R-248) -->
        <article class="app-admin-card" data-card="logic-console">
          <div>
            <div class="app-admin-card-header">
              <span class="app-admin-badge">TOOL-LOGIC-01</span>
              <span class="app-admin-status-chip">Vorbereitet</span>
            </div>
            <h2>Logikwerkzeuge</h2>
            <p>Grundeigenschaften, Minigame-Interaktionen, Asset-Zuweisungen und Szenen-Skripte.</p>
          </div>
          <div class="app-admin-card-actions">
            <button type="button" class="primary" data-action="admin-tool-logic">Logikwerkzeuge (Vollbild) ↗</button>
          </div>
        </article>

        ${dashboardUrl ? `<!-- Tool 4: Operations Dashboard (Owner) -->
        <article class="app-admin-card" data-card="dashboard">
          <div>
            <div class="app-admin-card-header">
              <span class="app-admin-status-chip implemented">Owner</span>
            </div>
            <h2>Dashboard</h2>
            <p>Live-Telemetrie, Konten, Moderation, Staging-Zugänge und Betriebsstatus (öffnet in neuem Fenster).</p>
          </div>
          <div class="app-admin-card-actions">
            <a class="primary" style="display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:.85em 1em;text-decoration:none;width:100%;" href="${escapeAdmin(dashboardUrl)}" target="_blank" rel="noopener noreferrer" data-action="admin-tool-dashboard">Dashboard öffnen ↗</a>
          </div>
        </article>` : ''}
      </div>
    </div>
  `;
}

export function adminAssetsView(assetId?: string | null): string {
  return `
    <div class="app-admin-subview" id="admin-assets-root" data-selected-asset="${escapeAdmin(assetId ?? '')}">
      <div id="admin-assets-mount">
        <!-- Live AdminAssetManager mounts here -->
        <div class="app-loading" role="status">Lade Asset-Manager und 3D-Katalog ...</div>
      </div>
    </div>
  `;
}

export function adminLogicView(assetId?: string | null, nodeId?: string | null): string {
  return `
    <div class="app-admin-subview" id="admin-logic-root" data-selected-asset="${escapeAdmin(assetId ?? '')}" data-selected-node="${escapeAdmin(nodeId ?? '')}">
      <div id="admin-logic-mount">
        <!-- Live AdminLogicConsole mounts here -->
        <div class="app-loading" role="status">Lade Logic-Management Console, Regelwerk &amp; NPC-Matrix ...</div>
      </div>
    </div>
  `;
}

function adminEmptyPanel(title: string, className = ''): string {
  return `<section class="app-admin-empty-panel ${className}" aria-label="${escapeAdmin(title)}"><h2>${escapeAdmin(title)}</h2><div class="app-admin-empty-state" role="status"><span>Leer</span></div></section>`;
}

export function adminAssetsPreviewView(): string {
  return `<div class="app-admin-workspace app-admin-assets-preview" data-editor-asset-catalog>
    <header class="asset-studio-toolbar">
      <h2>Asset Management Studio</h2>
      <input type="search" aria-label="Assets suchen" placeholder="Assets suchen …" data-editor-asset-search>
      <button type="button" data-editor-asset-refresh>Katalog abgleichen</button>
    </header>
    <nav class="asset-studio-categories" aria-label="Asset-Kategorien">
      <h3>Kategorien</h3><div data-editor-asset-categories></div>
    </nav>
    <section class="asset-studio-library" aria-label="Bibliothek">
      <div class="asset-studio-library-heading">
        <h3>Bibliothek</h3>
        <label>Freigabestatus <select data-editor-asset-status-filter><option value="">Alle</option><option value="draft">Entwurf</option><option value="approved">Freigegeben</option></select></label>
      </div>
      <p data-editor-asset-status role="status">Katalog wird geladen …</p>
      <div class="asset-studio-cards" data-editor-asset-list></div>
    </section>
    <aside class="asset-studio-inspector" aria-label="Asset-Inspektor">
      <h3 data-editor-asset-title>Asset-Inspektor</h3>
      <div class="asset-studio-preview" data-editor-asset-preview>Keine Vorschau verfügbar</div>
      <div data-editor-asset-details>Kein Asset ausgewählt</div>
    </aside>
  </div>`;
}

export function adminLogicPreviewView(): string {
  return `<div class="app-admin-workspace app-admin-logic-preview">${[
    'Grundeigenschaften der Karte',
    'Aktive Minigames & Interaktionseigenschaften',
    'Karten-Assets & Zuweisungen',
    'Szenen-Skripte'
  ].map(title => `<section class="app-admin-empty-panel"><h2>${escapeAdmin(title)}</h2><div class="app-admin-empty-state" role="status">Leer</div></section>`).join('')}</div>`;
}

export function adminWorldEditorView(): string {
  return `<div class="app-admin-workspace app-admin-world-editor" data-world-editor>
    <section class="app-admin-world-viewport" aria-label="3D-Viewport">
      <div data-world-canvas class="app-admin-world-canvas" tabindex="0" aria-label="Valentine-Grundkarte"></div>
      <p class="app-admin-world-controls">WASD bewegen · Q/E Höhe · Rechte Maustaste + Ziehen umsehen</p>
      <output data-world-coordinates class="app-admin-world-controls" aria-live="off"></output>
      <p data-world-status class="app-admin-world-status" role="status"></p>
    </section>
    <aside class="app-admin-empty-panel app-admin-world-inspector">
      <details open><summary>Assets</summary><div data-world-assets aria-live="polite">Assetliste wird geladen …</div></details>
    </aside>
  </div>`;
}

export function adminDashboardView(isOwner: boolean): string {
  if (!isOwner) {
    return `
      <div class="app-admin-subview">
        <div class="app-admin-subview-nav">
          <button type="button" data-action="admin">← Zurück zur Administration</button>
        </div>
        <div class="app-admin-lock-banner">
          <h3>[Zugriff verweigert] Owner-Tag erforderlich</h3>
          <p>Dieses Telemetrie- und Überwachungssystem (TOOL-OPS-01) ist ausschließlich für Administratoren mit verifiziertem Owner-Tag freigegeben.</p>
        </div>
      </div>
    `;
  }

  return `<div class="app-admin-subview"><div class="app-admin-subview-nav"><button type="button" data-action="admin">← Zurück zur Administration</button><span class="app-admin-badge owner">OWNER</span></div><h2>Dashboard &amp; Telemetrie</h2><p class="app-lead">Hier sollen laufende Sessions beobachtet und Owner-Datenbankwerkzeuge bereitgestellt werden.</p><p role="status">Die Live-Daten und Datenbankbearbeitung sind noch nicht angeschlossen. Es werden keine Beispielmetriken angezeigt.</p></div>`;
}

export function adminAdsView(isOwner: boolean): string {
  if (!isOwner) {
    return `
      <div class="app-admin-subview">
        <div class="app-admin-subview-nav">
          <button type="button" data-action="admin">← Zurück zur Administration</button>
        </div>
        <div class="app-admin-lock-banner">
          <h3>[Zugriff verweigert] Owner-Tag erforderlich</h3>
          <p>Dieses Werbemanagement- und Budget-System (TOOL-ADS-01) ist ausschließlich für Administratoren mit verifiziertem Owner-Tag freigegeben.</p>
        </div>
      </div>
    `;
  }

  return `<div class="app-admin-subview"><div class="app-admin-subview-nav"><button type="button" data-action="admin">← Zurück zur Administration</button><span class="app-admin-badge owner">OWNER</span></div><h2>Ads-Management</h2><p class="app-lead">Platzhalter. Planung und Umsetzung folgen später.</p></div>`;
}
