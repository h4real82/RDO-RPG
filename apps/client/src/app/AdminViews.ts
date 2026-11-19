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

export function adminGatewayView(profile: PlayerAccount | null): string {
  const user = UserSessionStore.getUser();
  const isOwner = Boolean(user?.isOwner ?? profile?.isOwner);
  const role = user?.role ?? profile?.role ?? 'user';
  const displayName = user?.username ?? profile?.displayName ?? 'Administrator';

  return `
    <div class="app-admin-hub">
      <div class="app-eyebrow">ADMIN-SYS · MANAGEMENT SUITE</div>
      <h1 class="app-ledger-title">Administrations-Zentrale</h1>
      <p class="app-lead">
        Autoritatives Backoffice für Level-Design, Asset-Kataloge, Regellogik und Betreiber-Dashboards.
        Angemeldet als <strong>${escapeAdmin(displayName)}</strong> (Rolle: <code>${escapeAdmin(role)}</code>${isOwner ? ', <em>Owner-Tag aktiv</em>' : ''}).
      </p>

      <div class="app-admin-grid">
        <!-- Tool 1: Hotel- and Valentine-Worldeditor (H4R-246) -->
        <article class="app-admin-card" data-card="worldeditor">
          <div>
            <div class="app-admin-card-header">
              <span class="app-admin-badge">TOOL-ED-02</span>
              <span class="app-admin-status-chip implemented">Bereit</span>
            </div>
            <h2>Hotel- &amp; Welteditor</h2>
            <p>Räumliche 3D-Editierumgebung für Innen- und Außenbereiche (Saints Hotel &amp; Valentine). Platzieren von Möbeln, Oberflächen-Retexturierung und JSON-Layout-Diffs.</p>
          </div>
          <div class="app-admin-card-actions">
            <button type="button" class="primary" data-action="admin-tool-worldeditor">Layouts öffnen</button>
            <button type="button" data-action="admin-launch-worldeditor" data-target="valentine:hotel:upper">3D-Editor starten</button>
          </div>
        </article>

        <!-- Tool 2: Asset-Manager (H4R-247) -->
        <article class="app-admin-card" data-card="asset-manager">
          <div>
            <div class="app-admin-card-header">
              <span class="app-admin-badge">TOOL-AST-01</span>
              <span class="app-admin-status-chip implemented">Bereit</span>
            </div>
            <h2>Asset-Manager</h2>
            <p>Zentraler grafischer Katalog für 3D-Modelle, PBR-Texturen, Bounding-Boxen und Polycounts. Multi-View-Vergleich und Kategoriematrix.</p>
          </div>
          <div class="app-admin-card-actions">
            <button type="button" class="primary" data-action="admin-tool-assets">Assets verwalten</button>
          </div>
        </article>

        <!-- Tool 3: Logic-Management Console (H4R-248) -->
        <article class="app-admin-card" data-card="logic-console">
          <div>
            <div class="app-admin-card-header">
              <span class="app-admin-badge">TOOL-LOGIC-01</span>
              <span class="app-admin-status-chip implemented">Bereit</span>
            </div>
            <h2>Logic-Management Console</h2>
            <p>Visuelle Zustandsmaschine, Wertebereiche (Min/Max) und Ereignis-Trigger. Inklusive NPC-Spawn- &amp; KI-Matrix sowie zirkulärem Abhängigkeits-Guard.</p>
          </div>
          <div class="app-admin-card-actions">
            <button type="button" class="primary" data-action="admin-tool-logic">Logik-Knoten öffnen</button>
          </div>
        </article>

        <!-- Tool 4: Live Ops & Telemetry Dashboard (H4R-249 Part A) -->
        <article class="app-admin-card ${isOwner ? '' : 'locked'}" data-card="live-ops">
          <div>
            <div class="app-admin-card-header">
              <span class="app-admin-badge ${isOwner ? 'owner' : 'locked'}">${isOwner ? 'OWNER TIER' : 'OWNER REQUIRED'}</span>
              <span class="app-admin-status-chip ${isOwner ? 'implemented' : 'planned'}">${isOwner ? 'Aktiv' : 'Gesperrt'}</span>
            </div>
            <h2>Live Ops &amp; Telemetrie</h2>
            <p>Echtzeit-Servermetriken (20Hz Game Loop), Speicher- und Raumauslastung, globales Benutzerregister und Moderationsaktionen.</p>
          </div>
          <div class="app-admin-card-actions">
            ${isOwner
      ? '<button type="button" class="primary" data-action="admin-tool-liveops">Dashboard öffnen</button>'
      : '<button type="button" disabled title="Nur für Owner zugänglich">Gesperrt (Owner Tag nötig)</button>'
    }
          </div>
        </article>

        <!-- Tool 5: Ads-Management (H4R-249 Part B) -->
        <article class="app-admin-card ${isOwner ? '' : 'locked'}" data-card="ads-manager">
          <div>
            <div class="app-admin-card-header">
              <span class="app-admin-badge ${isOwner ? 'owner' : 'locked'}">${isOwner ? 'OWNER TIER' : 'OWNER REQUIRED'}</span>
              <span class="app-admin-status-chip ${isOwner ? 'implemented' : 'planned'}">${isOwner ? 'Aktiv' : 'Gesperrt'}</span>
            </div>
            <h2>Ads-Management</h2>
            <p>Aussteuerung dynamischer In-Game-Werbeflächen (Kino-Vorfilm, Holzplakate, Saloon-Karten) und Budget-Tracking mit ROI-Telemetrie.</p>
          </div>
          <div class="app-admin-card-actions">
            ${isOwner
      ? '<button type="button" class="primary" data-action="admin-tool-ads">Kampagnen öffnen</button>'
      : '<button type="button" disabled title="Nur für Owner zugänglich">Gesperrt (Owner Tag nötig)</button>'
    }
          </div>
        </article>
      </div>

      <div style="margin-top: 24px;">
        <button type="button" data-action="back">Zurück zum Hauptmenü</button>
      </div>
    </div>
  `;
}

export function adminWorldeditorView(): string {
  return `
    <div class="app-admin-subview">
      <div class="app-admin-subview-nav">
        <button type="button" data-action="admin">← Zurück zur Administration</button>
        <span class="app-admin-badge">TOOL-ED-02</span>
        <span class="app-admin-status-chip implemented">H4R-246</span>
      </div>
      <h2>Hotel- &amp; Valentine-Worldeditor (Spatial Layout Suite)</h2>
      <p class="app-lead">Verwalte Raum-Layouts, Objekt-Platzierungen und persistente JSON-Diffs für Gebäude und Straßen.</p>

      <div class="app-admin-metrics-row">
        <div class="app-admin-metric-card">
          <div class="app-admin-metric-label">Aktive Zonen</div>
          <div class="app-admin-metric-value">2</div>
        </div>
        <div class="app-admin-metric-card">
          <div class="app-admin-metric-label">Gespeicherte Diffs</div>
          <div class="app-admin-metric-value">4</div>
        </div>
        <div class="app-admin-metric-card">
          <div class="app-admin-metric-label">Format-Version</div>
          <div class="app-admin-metric-value">v4</div>
        </div>
      </div>

      <table class="app-admin-table">
        <thead>
          <tr>
            <th>Zone / Umgebung</th>
            <th>Version</th>
            <th>Status</th>
            <th>Letzte Änderung</th>
            <th>Aktionen</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Saints Hotel · 1. OG</strong></td>
            <td>v4.2</td>
            <td><span class="app-admin-status-chip implemented">Aktiv</span></td>
            <td>18.11.2026</td>
            <td><button type="button" class="primary" data-action="admin-launch-worldeditor" data-target="valentine:hotel:upper">Im 3D-Editor bearbeiten</button></td>
          </tr>
          <tr>
            <td><strong>Hotel-Veranda · Außenbereich</strong></td>
            <td>v2.1</td>
            <td><span class="app-admin-status-chip implemented">Aktiv</span></td>
            <td>17.11.2026</td>
            <td><button type="button" class="primary" data-action="admin-launch-worldeditor" data-target="valentine:hotel:veranda">Im 3D-Editor bearbeiten</button></td>
          </tr>
          <tr>
            <td><strong>Smithfields Saloon · Erdgeschoss</strong></td>
            <td>v1.5</td>
            <td><span class="app-admin-status-chip implemented">Aktiv</span></td>
            <td>15.11.2026</td>
            <td><button type="button" class="primary" data-action="admin-launch-worldeditor" data-target="valentine:saloon:ground">Im 3D-Editor bearbeiten</button></td>
          </tr>
          <tr>
            <td><strong>Saints Hotel · Erdgeschoss</strong></td>
            <td>v1.0</td>
            <td><span class="app-admin-status-chip planned">Entwurf</span></td>
            <td>14.11.2026</td>
            <td><button type="button" data-action="admin-launch-worldeditor" data-target="valentine:hotel:ground">Im 3D-Editor bearbeiten</button></td>
          </tr>
        </tbody>
      </table>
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

export function adminLiveOpsView(isOwner: boolean): string {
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

  return `
    <div class="app-admin-subview" id="admin-liveops-root">
      <div id="admin-liveops-mount">
        <div class="app-admin-subview-nav">
          <button type="button" data-action="admin">← Zurück zur Administration</button>
          <span class="app-admin-badge owner">OWNER TIER</span>
          <span class="app-admin-status-chip implemented">H4R-249 Part A</span>
        </div>
        <h2>Live Ops &amp; Telemetrie Dashboard</h2>
        <p class="app-lead">Echtzeit-Servermetriken, Colyseus-Räume und globales Benutzermanagement.</p>

        <div class="app-admin-metrics-row">
          <div class="app-admin-metric-card">
            <div class="app-admin-metric-label">Game Loop Tick Rate</div>
            <div class="app-admin-metric-value" style="color: #4ade80;">20.0 Hz</div>
          </div>
          <div class="app-admin-metric-card">
            <div class="app-admin-metric-label">Tick Drift</div>
            <div class="app-admin-metric-value">0.8 ms</div>
          </div>
          <div class="app-admin-metric-card">
            <div class="app-admin-metric-label">V8 Heap Used</div>
            <div class="app-admin-metric-value">48.2 MB</div>
          </div>
          <div class="app-admin-metric-card">
            <div class="app-admin-metric-label">Aktive Verbindungen</div>
            <div class="app-admin-metric-value">1</div>
          </div>
        </div>

        <div class="app-loading" role="status">Initialisiere Live Ops Controller &amp; Echtzeit-Telemetrie ...</div>
      </div>
    </div>
  `;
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

  return `
    <div class="app-admin-subview" id="admin-ads-root">
      <div id="admin-ads-mount">
        <div class="app-admin-subview-nav">
          <button type="button" data-action="admin">← Zurück zur Administration</button>
          <span class="app-admin-badge owner">OWNER TIER</span>
          <span class="app-admin-status-chip implemented">H4R-249 Part B</span>
        </div>
        <h2>Ads-Management &amp; Kampagnen-CMS</h2>
        <p class="app-lead">Dynamische In-Game-Werbeflächen, Kino-Diaschau und Budget-Tracking.</p>

        <div class="app-admin-metrics-row">
          <div class="app-admin-metric-card">
            <div class="app-admin-metric-label">Aktive Kampagnen</div>
            <div class="app-admin-metric-value">3</div>
          </div>
          <div class="app-admin-metric-card">
            <div class="app-admin-metric-label">Gesamt-Impressionen</div>
            <div class="app-admin-metric-value">1.420</div>
          </div>
          <div class="app-admin-metric-card">
            <div class="app-admin-metric-label">Klickrate (CTR)</div>
            <div class="app-admin-metric-value">4.15%</div>
          </div>
        </div>

        <div class="app-loading" role="status">Initialisiere Ads-Manager &amp; Budget-Tracker ...</div>
      </div>
    </div>
  `;
}
