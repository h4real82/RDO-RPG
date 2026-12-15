import {
  type LiveOpsServerMetrics,
  type GlobalUserRecord,
  type AdminAuditLogRecord,
  type UserRole,
  DEFAULT_GLOBAL_USERS
} from '@rdo-rpg/shared';
import { UserSessionStore } from './UserSessionStore';

export function escapeHtml(str: unknown): string {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export type LiveOpsTab = 'telemetry' | 'users' | 'audit';

export interface AdminLiveOpsDashboardOptions {
  onNavigate?: (screen: string, params?: Record<string, string>) => void;
  apiBaseUrl?: string;
  initialMetrics?: LiveOpsServerMetrics;
  initialUsers?: GlobalUserRecord[];
  initialTab?: LiveOpsTab;
  pollingIntervalMs?: number;
  isOwner?: boolean;
  liveMode?: boolean;
}

export interface ModerationLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  toolSource?: string;
  action: string;
  targetUser: string;
  details: string;
}

export class AdminLiveOpsDashboard {
  private container: HTMLElement;
  private options: AdminLiveOpsDashboardOptions;
  private isOwner: boolean;
  private liveMode: boolean;
  private activeTab: LiveOpsTab = 'telemetry';

  private metrics: LiveOpsServerMetrics | null = null;
  private users: GlobalUserRecord[] = [];
  private totalUsersCount: number | null = null;
  private searchQuery: string = '';
  private roleFilter: string = 'all';
  private auditSourceFilter: string = 'all';

  private isAutoRefresh: boolean = false;
  private refreshTimer: number | null = null;
  private isLoading: boolean = false;
  private loadError: string | null = null;
  private lastUpdated: string = '';
  private statusMessage: { text: string; type: 'success' | 'error' | 'info' } | null = null;

  private sessionAuditLogs: ModerationLogEntry[] = [];
  private persistedAuditLogs: ModerationLogEntry[] = [];
  private totalAuditLogsCount: number | null = null;
  private pendingUserActions: Set<string> = new Set();
  private maintenanceBusy: boolean = false;
  private disposed: boolean = false;
  private cleanupFns: Array<() => void> = [];

  constructor(container: HTMLElement, options: AdminLiveOpsDashboardOptions = {}) {
    this.container = container;
    this.options = options;
    this.activeTab = options.initialTab ?? 'telemetry';
    this.liveMode = Boolean(options.liveMode);

    // Strict Owner Isolation Guard
    this.isOwner = options.isOwner !== undefined
      ? options.isOwner
      : (UserSessionStore.isOwner() && UserSessionStore.isAdmin());

    if (options.initialMetrics) {
      this.metrics = { ...options.initialMetrics };
    } else if (!this.liveMode) {
      this.metrics = this.createFallbackMetrics();
    }

    if (options.initialUsers) {
      this.users = options.initialUsers.map(u => ({ ...u }));
    } else if (!this.liveMode) {
      this.users = DEFAULT_GLOBAL_USERS.map(u => ({ ...u }));
    }

    this.render();
    this.attachEventListeners();

    if (this.isOwner) {
      void this.fetchData();
      if (options.pollingIntervalMs && options.pollingIntervalMs > 0) {
        this.startAutoRefresh(options.pollingIntervalMs);
      }
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.stopAutoRefresh();
    for (const fn of this.cleanupFns) {
      try {
        fn();
      } catch (err) {
        console.error('[AdminLiveOpsDashboard] Cleanup error:', err);
      }
    }
    this.cleanupFns = [];
    this.container.innerHTML = '';
  }

  public getMetrics(): LiveOpsServerMetrics | null {
    return this.metrics;
  }

  public getUsers(): GlobalUserRecord[] {
    return this.users;
  }

  public getAuditLogs(): ModerationLogEntry[] {
    if (this.persistedAuditLogs.length > 0) {
      return this.persistedAuditLogs;
    }
    return this.sessionAuditLogs;
  }

  public async refresh(): Promise<void> {
    await this.fetchData();
  }

  public startAutoRefresh(intervalMs = 5000): void {
    this.stopAutoRefresh();
    this.isAutoRefresh = true;
    this.refreshTimer = window.setInterval(() => {
      if (!this.disposed && this.isOwner) {
        void this.fetchData(true);
      }
    }, intervalMs);
    this.render();
  }

  public stopAutoRefresh(): void {
    this.isAutoRefresh = false;
    if (this.refreshTimer !== null) {
      window.clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
    this.render();
  }

  public isAutoRefreshing(): boolean {
    return this.isAutoRefresh;
  }

  public getActiveTab(): LiveOpsTab {
    return this.activeTab;
  }

  public setActiveTab(tab: LiveOpsTab): void {
    this.activeTab = tab;
    this.render();
  }

  public setSearchQuery(q: string): void {
    this.searchQuery = q;
    this.render();
  }

  public setRoleFilter(filter: string): void {
    this.roleFilter = filter;
    this.render();
  }

  public setAuditSourceFilter(filter: string): void {
    this.auditSourceFilter = filter;
    this.render();
  }

  public getFilteredUsers(): GlobalUserRecord[] {
    return this.users.filter(u => {
      if (this.roleFilter === 'owner' && !u.isOwner) return false;
      if (this.roleFilter === 'banned' && !u.isBanned) return false;
      if (this.roleFilter === 'muted' && !u.isMuted) return false;
      if (
        this.roleFilter !== 'all' &&
        this.roleFilter !== 'owner' &&
        this.roleFilter !== 'banned' &&
        this.roleFilter !== 'muted' &&
        u.role.toLowerCase() !== this.roleFilter
      ) {
        return false;
      }
      if (this.searchQuery.trim()) {
        const q = this.searchQuery.toLowerCase().trim();
        const matchesName = u.displayName.toLowerCase().includes(q);
        const matchesEmail = u.email ? u.email.toLowerCase().includes(q) : false;
        const matchesId = u.accountId.toLowerCase().includes(q);
        return matchesName || matchesEmail || matchesId;
      }
      return true;
    });
  }

  private mapAuditRecord(record: AdminAuditLogRecord): ModerationLogEntry {
    const detailsPayload = record.beforeState !== undefined || record.afterState !== undefined
      ? JSON.stringify({
          ...(record.beforeState !== undefined ? { before: record.beforeState } : {}),
          ...(record.afterState !== undefined ? { after: record.afterState } : {})
        })
      : '-';

    return {
      id: record.id,
      timestamp: record.createdAt ? new Date(record.createdAt).toLocaleString() : '',
      actor: record.actorDisplayName ?? record.actorId,
      toolSource: record.toolSource,
      action: record.action,
      targetUser: record.targetId ?? '-',
      details: detailsPayload
    };
  }

  private async fetchData(isBackground = false): Promise<void> {
    if (!this.isOwner || this.disposed) return;
    if (!isBackground) {
      this.isLoading = true;
      this.render();
    }

    const base = this.options.apiBaseUrl ?? '/api/admin';
    const errors: string[] = [];

    try {
      const [mRes, uRes, aRes] = await Promise.all([
        fetch(`${base}/live-ops/metrics`, {
          credentials: 'same-origin',
          headers: { 'Cache-Control': 'no-cache' }
        }),
        fetch(`${base}/live-ops/users?limit=100`, {
          credentials: 'same-origin',
          headers: { 'Cache-Control': 'no-cache' }
        }),
        fetch(`${base}/live-ops/audit-logs?limit=100`, {
          credentials: 'same-origin',
          headers: { 'Cache-Control': 'no-cache' }
        })
      ]);

      if (mRes.ok) {
        const mData = await mRes.json();
        if (mData?.metrics) {
          this.metrics = mData.metrics;
        }
      } else {
        errors.push(`Telemetrie (HTTP ${mRes.status})`);
        if (!this.liveMode && !this.metrics) {
          this.metrics = this.createFallbackMetrics();
        }
      }

      if (uRes.ok) {
        const uData = await uRes.json();
        if (Array.isArray(uData?.users)) {
          this.users = uData.users;
          this.totalUsersCount = typeof uData.total === 'number' ? uData.total : uData.users.length;
        }
      } else {
        errors.push(`Benutzerregister (HTTP ${uRes.status})`);
      }

      if (aRes.ok) {
        const aData = await aRes.json();
        if (Array.isArray(aData?.logs)) {
          this.persistedAuditLogs = (aData.logs as AdminAuditLogRecord[]).map(r => this.mapAuditRecord(r));
          this.totalAuditLogsCount = typeof aData.total === 'number' ? aData.total : aData.logs.length;
        }
      } else if (aRes.status !== 404) {
        errors.push(`Audit-Logs (HTTP ${aRes.status})`);
      }

      this.loadError = errors.length > 0 && this.liveMode
        ? `Live-Daten teilweise nicht verfügbar: ${errors.join(', ')}.`
        : null;
    } catch {
      if (this.liveMode) {
        this.loadError = 'Verbindung zum Live-Ops-Server fehlgeschlagen.';
      } else if (!this.metrics) {
        this.metrics = this.createFallbackMetrics();
      }
    } finally {
      this.isLoading = false;
      this.lastUpdated = new Date().toLocaleTimeString();
      if (!this.disposed) {
        this.render();
      }
    }
  }

  private createFallbackMetrics(): LiveOpsServerMetrics {
    return {
      serverTime: new Date().toISOString(),
      uptimeSeconds: 14200,
      targetTickRateHz: 20,
      actualTickRateHz: 20.0,
      tickDriftMs: 0.8,
      cpuPercent: 4.5,
      memory: {
        heapUsedMb: 52.4,
        heapTotalMb: 96.0,
        rssMb: 124.8,
        externalMb: 8.2
      },
      activeRooms: [
        { roomId: 'world_room', name: 'Valentine Town Exterior', clientsCount: 1, maxClients: 64, avgPingMs: 24, errorRatePct: 0.0 },
        { roomId: 'valentine_source', name: 'Valentine Source Boundary', clientsCount: 0, maxClients: 64, avgPingMs: 18, errorRatePct: 0.0 },
        { roomId: 'horse_race', name: 'Valentine Circuit Horse Race', clientsCount: 0, maxClients: 4, avgPingMs: 20, errorRatePct: 0.0 },
        { roomId: 'private_session', name: 'Private Homestead Session', clientsCount: 0, maxClients: 8, avgPingMs: 15, errorRatePct: 0.0 }
      ],
      totalConnections: 1
    };
  }

  public async pruneExpiredSessions(): Promise<boolean> {
    if (!this.isOwner || this.disposed || this.maintenanceBusy) return false;
    this.maintenanceBusy = true;
    this.render();

    const base = this.options.apiBaseUrl ?? '/api/admin';
    try {
      const res = await fetch(`${base}/live-ops/maintenance/prune-sessions`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-RDO-Request': '1' }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error ?? 'prune_failed');
      }
      this.statusMessage = {
        text: `Bereinigt: ${Number(data.prunedSessions ?? 0)} Sitzungen, ${Number(data.prunedTokens ?? 0)} Tokens, ${Number(data.prunedFlows ?? 0)} OAuth-Flows.`,
        type: 'success'
      };
      await this.fetchData(true);
      return true;
    } catch {
      this.statusMessage = {
        text: 'Bereinigung abgelaufener Sitzungen fehlgeschlagen.',
        type: 'error'
      };
      this.render();
      return false;
    } finally {
      this.maintenanceBusy = false;
      if (!this.disposed) this.render();
    }
  }

  public async performUserAction(
    accountId: string,
    action: 'update_role' | 'set_ban' | 'set_mute' | 'force_logout',
    payload: { role?: UserRole; isOwner?: boolean; isBanned?: boolean; isMuted?: boolean } = {}
  ): Promise<boolean> {
    if (!this.isOwner || this.disposed) return false;

    const actionKey = `${accountId}:${action}`;
    if (this.pendingUserActions.has(actionKey)) return false;
    this.pendingUserActions.add(actionKey);

    const base = this.options.apiBaseUrl ?? '/api/admin';
    const target = this.users.find(u => u.accountId === accountId);
    const targetName = target ? target.displayName : accountId;

    try {
      const res = await fetch(`${base}/live-ops/users/${encodeURIComponent(accountId)}/action`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-RDO-Request': '1' },
        body: JSON.stringify({ action, ...payload })
      });

      const resData = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(resData.error ?? 'action_failed');
      }

      // Update in-memory state
      if (target) {
        if (action === 'update_role') {
          if (payload.role !== undefined) target.role = payload.role;
          if (payload.isOwner !== undefined) target.isOwner = payload.isOwner;
        } else if (action === 'set_ban') {
          if (payload.isBanned !== undefined) target.isBanned = payload.isBanned;
        } else if (action === 'set_mute') {
          if (payload.isMuted !== undefined) target.isMuted = payload.isMuted;
        } else if (action === 'force_logout') {
          target.activeSession = undefined;
          target.activeSessionCount = 0;
        }
      }

      // Record optimistic audit entry for instant display
      const entry: ModerationLogEntry = {
        id: `aud-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
        timestamp: new Date().toLocaleTimeString(),
        actor: UserSessionStore.getUser()?.username ?? 'Owner Admin',
        toolSource: 'live_ops',
        action,
        targetUser: targetName,
        details: JSON.stringify(payload)
      };
      this.sessionAuditLogs.unshift(entry);
      if (this.persistedAuditLogs.length > 0) {
        this.persistedAuditLogs.unshift(entry);
      }

      this.statusMessage = {
        text: `Aktion "${action}" für ${targetName} erfolgreich ausgeführt.`,
        type: 'success'
      };
      this.render();
      if (this.liveMode) {
        void this.fetchData(true);
      }
      return true;
    } catch (err) {
      const code = err instanceof Error ? err.message : 'action_failed';
      this.statusMessage = {
        text: `Aktion für ${targetName} fehlgeschlagen (${code}).`,
        type: 'error'
      };
      this.render();
      return false;
    } finally {
      this.pendingUserActions.delete(actionKey);
    }
  }

  private render(): void {
    if (this.disposed) return;

    const activeEl = typeof document !== 'undefined' ? document.activeElement : null;
    const preserveSearchFocus = activeEl instanceof HTMLInputElement && activeEl.dataset.action === 'search-users';
    const selStart = preserveSearchFocus ? activeEl.selectionStart : null;
    const selEnd = preserveSearchFocus ? activeEl.selectionEnd : null;

    if (!this.isOwner) {
      this.container.innerHTML = `
        <div class="app-admin-subview">
          <div class="app-admin-subview-nav">
            <button type="button" data-action="admin">← Zurück zur Administration</button>
            <span class="app-admin-badge locked">OWNER REQUIRED</span>
            <span class="app-admin-status-chip planned">Gesperrt</span>
          </div>
          <div class="app-admin-lock-banner">
            <h3>[Zugriff verweigert] Owner-Tag erforderlich</h3>
            <p>Das Live Ops &amp; Telemetrie Dashboard (TOOL-OPS-01) ist ausschließlich für Administratoren mit verifiziertem Owner-Tag freigegeben. Standard-Administratoren oder Game Master haben keinen Zugriff auf Echtzeit-Metriken, Server-Sockets oder Benutzer-Credentials.</p>
          </div>
        </div>
      `;
      return;
    }

    const m = this.metrics;
    const heapPct = m && m.memory.heapTotalMb > 0
      ? Math.round((m.memory.heapUsedMb / m.memory.heapTotalMb) * 100)
      : 0;

    const filteredUsers = this.getFilteredUsers();
    const auditPool = this.getAuditLogs();
    const filteredAuditLogs = this.auditSourceFilter === 'all'
      ? auditPool
      : auditPool.filter(entry => (entry.toolSource ?? 'live_ops') === this.auditSourceFilter);
    const currentUserId = UserSessionStore.getUser()?.id;

    this.container.innerHTML = `
      <div class="app-admin-subview app-admin-liveops">
        <!-- Top Nav & Header -->
        <div class="app-admin-subview-nav">
          <button type="button" data-action="admin">← Zurück zur Administration</button>
          <span class="app-admin-badge owner">OWNER TIER</span>
          <span class="app-admin-badge">TOOL-OPS-01</span>
          <span class="app-admin-status-chip implemented">${m?.telemetrySource === 'live' ? 'Live-Telemetrie' : 'Bereit'}</span>
          <div class="app-admin-nav-spacer"></div>
          <div class="app-liveops-controls">
            <span class="app-liveops-update-time">${this.lastUpdated ? `Stand: ${escapeHtml(this.lastUpdated)}` : 'Lade …'}</span>
            <button type="button" class="app-btn-secondary" data-action="toggle-autorefresh">
              ${this.isAutoRefresh ? '■ Auto-Refresh Stopp' : '▶ Auto-Refresh (5s)'}
            </button>
            <button type="button" class="primary" data-action="manual-refresh" ${this.isLoading ? 'disabled' : ''}>
              ${this.isLoading ? 'Aktualisiere ...' : '↻ Jetzt aktualisieren'}
            </button>
          </div>
        </div>

        <div class="app-admin-header-lead">
          <h2>Live Ops &amp; Telemetrie Dashboard</h2>
          <p class="app-lead">Echtzeit-Telemetrie der 20Hz Server-Schleife, V8-Engine-Speicher, Colyseus-Räume, Datenbankstatus und globales Benutzermanagement.</p>
        </div>

        ${this.loadError ? `
          <div class="app-admin-feedback-bar error" role="alert">
            <span>${escapeHtml(this.loadError)}</span>
          </div>
        ` : ''}

        ${this.statusMessage ? `
          <div class="app-admin-feedback-bar ${this.statusMessage.type}">
            <span>${escapeHtml(this.statusMessage.text)}</span>
            <button type="button" class="close" data-action="dismiss-feedback">&times;</button>
          </div>
        ` : ''}

        <!-- Tab Navigation -->
        <div class="app-admin-tabs" role="tablist">
          <button type="button" class="app-admin-tab ${this.activeTab === 'telemetry' ? 'active' : ''}" data-tab="telemetry">
            Server-Telemetrie &amp; Räume
          </button>
          <button type="button" class="app-admin-tab ${this.activeTab === 'users' ? 'active' : ''}" data-tab="users">
            Globales Benutzer-Register (${this.totalUsersCount ?? this.users.length})
          </button>
          <button type="button" class="app-admin-tab ${this.activeTab === 'audit' ? 'active' : ''}" data-tab="audit">
            Moderations-Historie (${this.totalAuditLogsCount ?? auditPool.length})
          </button>
        </div>

        <!-- Tab 1: Telemetry & Rooms -->
        ${this.activeTab === 'telemetry' ? `
          <div class="app-admin-tab-content" data-tab-panel="telemetry">
            ${!m ? `
              <div class="app-loading" role="status">
                ${this.isLoading ? 'Lade Live-Telemetrie vom Server …' : 'Keine Live-Telemetrie verfügbar.'}
              </div>
            ` : `
              <div class="app-admin-metrics-row">
                <div class="app-admin-metric-card">
                  <div class="app-admin-metric-label">Game Loop (${m.targetTickRateHz}Hz Target)</div>
                  <div class="app-admin-metric-value" style="color: ${m.telemetrySource === 'unmeasured' ? '#c4b59d' : '#4ade80'};">
                    ${m.telemetrySource === 'unmeasured' ? 'Warte …' : `${m.actualTickRateHz.toFixed(1)} Hz`}
                  </div>
                  <div class="app-admin-metric-sub">50ms Intervall · ${m.telemetrySource === 'unmeasured' ? 'Messung läuft' : (m.tickDriftMs <= 2.0 ? 'Optimal' : 'Drift erkannt')}</div>
                </div>

                <div class="app-admin-metric-card">
                  <div class="app-admin-metric-label">Tick Drift / Jitter</div>
                  <div class="app-admin-metric-value" style="color: ${m.tickDriftMs <= 1.0 ? '#4ade80' : '#fbbf24'};">
                    ${m.telemetrySource === 'unmeasured' ? '—' : `${m.tickDriftMs.toFixed(1)} ms`}
                  </div>
                  <div class="app-admin-metric-sub">${m.eventLoopLagMs ? `Event-Loop P99: ${m.eventLoopLagMs.p99.toFixed(1)} ms` : 'Event-Loop-Sampler aktiv'}</div>
                </div>

                <div class="app-admin-metric-card">
                  <div class="app-admin-metric-label">V8 Heap Speicher</div>
                  <div class="app-admin-metric-value">
                    ${m.memory.heapUsedMb} / ${m.memory.heapTotalMb} MB
                  </div>
                  <div class="app-admin-meter-bar">
                    <div class="app-admin-meter-fill" style="width: ${heapPct}%; background: ${heapPct > 80 ? '#ef4444' : '#4ade80'};"></div>
                  </div>
                  <div class="app-admin-metric-sub">${heapPct}% Auslastung · RSS: ${m.memory.rssMb} MB</div>
                </div>

                <div class="app-admin-metric-card">
                  <div class="app-admin-metric-label">Aktive Verbindungen</div>
                  <div class="app-admin-metric-value" style="color: #60a5fa;">
                    ${m.totalConnections}
                  </div>
                  <div class="app-admin-metric-sub">Uptime: ${Math.floor(m.uptimeSeconds / 60)} min · CPU: ${m.cpuPercent ?? 0}%</div>
                </div>
              </div>

              ${m.dbStatus ? `
                <div class="app-admin-section" data-section="db-status">
                  <div class="app-admin-section-header">
                    <h3>Datenbank &amp; Sitzungen (${escapeHtml(m.dbStatus.engine)})</h3>
                    <div class="app-btn-group">
                      <span class="app-admin-status-chip ${m.dbStatus.connected ? 'implemented' : 'planned'}">
                        ${m.dbStatus.connected ? 'Verbunden' : 'Getrennt'}
                      </span>
                      <button type="button" class="app-btn-action" data-action="prune-sessions" ${this.maintenanceBusy ? 'disabled' : ''}>
                        ${this.maintenanceBusy ? 'Bereinige …' : 'Abgelaufene Sitzungen bereinigen'}
                      </button>
                    </div>
                  </div>
                  <div class="app-admin-metrics-row">
                    <div class="app-admin-metric-card">
                      <div class="app-admin-metric-label">Registrierte Konten</div>
                      <div class="app-admin-metric-value">${m.dbStatus.registeredAccounts}</div>
                    </div>
                    <div class="app-admin-metric-card">
                      <div class="app-admin-metric-label">Aktive HTTP-Sitzungen</div>
                      <div class="app-admin-metric-value">${m.dbStatus.activeSessions}</div>
                    </div>
                    <div class="app-admin-metric-card">
                      <div class="app-admin-metric-label">Persistierte Audit-Einträge</div>
                      <div class="app-admin-metric-value">${m.dbStatus.auditLogCount}</div>
                    </div>
                  </div>
                </div>
              ` : ''}

              <!-- Colyseus Room Inspector -->
              <div class="app-admin-section">
                <div class="app-admin-section-header">
                  <h3>Colyseus Raum-Inspektor</h3>
                  <span class="app-admin-badge">${m.activeRooms.length} Räume registriert</span>
                </div>
                <table class="app-admin-table" data-table="rooms">
                  <thead>
                    <tr>
                      <th>Raum ID</th>
                      <th>Zonenname</th>
                      <th>Clients / Max</th>
                      <th>Avg Ping</th>
                      <th>Fehlerrate</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${m.activeRooms.map(r => {
                      const statusLabel = r.status === 'locked' ? 'Gesperrt' : (r.clientsCount > 0 ? 'Online' : 'Bereit');
                      const statusClass = r.status === 'locked' ? 'planned' : 'implemented';
                      return `
                      <tr>
                        <td>
                          <code>${escapeHtml(r.roomId)}</code>
                          ${r.private ? '<span class="app-admin-badge">Privat</span>' : ''}
                        </td>
                        <td><strong>${escapeHtml(r.name)}</strong></td>
                        <td>
                          <span class="app-tag ${r.clientsCount > 0 ? 'online' : 'idle'}">
                            ${r.clientsCount} / ${r.maxClients}
                          </span>
                        </td>
                        <td>${r.avgPingMs !== undefined ? `${r.avgPingMs} ms` : '—'}</td>
                        <td>${r.errorRatePct !== undefined ? `${r.errorRatePct.toFixed(1)}%` : '—'}</td>
                        <td>
                          <span class="app-admin-status-chip ${statusClass}">
                            ${statusLabel}
                          </span>
                        </td>
                      </tr>
                    `;}).join('')}
                  </tbody>
                </table>
              </div>
            `}
          </div>
        ` : ''}

        <!-- Tab 2: Global User Directory & Moderation -->
        ${this.activeTab === 'users' ? `
          <div class="app-admin-tab-content" data-tab-panel="users">
            <!-- Filter & Search Toolbar -->
            <div class="app-admin-toolbar">
              <div class="app-search-wrap">
                <input
                  type="search"
                  placeholder="Spieler suchen (Name, E-Mail, ID)..."
                  value="${escapeHtml(this.searchQuery)}"
                  data-action="search-users"
                  aria-label="Spieler suchen"
                />
              </div>

              <div class="app-filter-wrap">
                <label for="role-filter">Filter:</label>
                <select id="role-filter" data-action="filter-role">
                  <option value="all" ${this.roleFilter === 'all' ? 'selected' : ''}>Alle Rollen</option>
                  <option value="admin" ${this.roleFilter === 'admin' ? 'selected' : ''}>Admin</option>
                  <option value="gamemaster" ${this.roleFilter === 'gamemaster' ? 'selected' : ''}>Game Master</option>
                  <option value="user" ${this.roleFilter === 'user' ? 'selected' : ''}>User / Standard</option>
                  <option value="owner" ${this.roleFilter === 'owner' ? 'selected' : ''}>Nur Owner</option>
                  <option value="banned" ${this.roleFilter === 'banned' ? 'selected' : ''}>Nur Gesperrte</option>
                  <option value="muted" ${this.roleFilter === 'muted' ? 'selected' : ''}>Nur Stummgeschaltete</option>
                </select>
              </div>

              <div class="app-toolbar-stats">
                ${filteredUsers.length} von ${this.users.length} Nutzern angezeigt
              </div>
            </div>

            <!-- Global Users Table -->
            <table class="app-admin-table" data-table="users">
              <thead>
                <tr>
                  <th>Spieler / Name</th>
                  <th>E-Mail / ID</th>
                  <th>Rolle &amp; Tier</th>
                  <th>Coins</th>
                  <th>Aktive Session</th>
                  <th>Status</th>
                  <th>Moderations-Aktionen</th>
                </tr>
              </thead>
              <tbody>
                ${filteredUsers.length === 0 ? `
                  <tr>
                    <td colspan="7" class="app-empty-cell">Keine passenden Spieler gefunden.</td>
                  </tr>
                ` : filteredUsers.map(u => {
                  const isSelf = Boolean(currentUserId && u.accountId === currentUserId);
                  return `
                  <tr data-user-id="${escapeHtml(u.accountId)}">
                    <td>
                      <strong>${escapeHtml(u.displayName)}</strong>
                      ${u.isOwner ? '<span class="app-owner-pill">OWNER</span>' : ''}
                    </td>
                    <td>
                      <div class="app-sub-text">${escapeHtml(u.email ?? 'keine E-Mail')}</div>
                      <code class="app-tiny-id">${escapeHtml(u.accountId)}</code>
                    </td>
                    <td>
                      <span class="app-role-badge ${escapeHtml(u.role)}">${escapeHtml(u.role.toUpperCase())}</span>
                    </td>
                    <td><strong>${escapeHtml(u.coins)}</strong></td>
                    <td>
                      ${u.activeSession ? `
                        <span class="app-session-indicator active" title="Verbunden">
                          ● Online${(u.activeSessionCount ?? 1) > 1 ? ` (${u.activeSessionCount})` : ''}
                        </span>
                        <div class="app-tiny-text">${escapeHtml(new Date(u.activeSession.lastSeenAt).toLocaleString())}</div>
                      ` : `
                        <span class="app-session-indicator offline">○ Offline</span>
                      `}
                    </td>
                    <td>
                      ${u.isBanned ? '<span class="app-status-badge banned">GESPERRT</span>' : ''}
                      ${u.isMuted ? '<span class="app-status-badge muted">MUTED</span>' : ''}
                      ${!u.isBanned && !u.isMuted ? '<span class="app-status-badge active">AKTIV</span>' : ''}
                    </td>
                    <td class="app-admin-action-cells">
                      <div class="app-btn-group">
                        <select data-action="change-role" data-user-id="${escapeHtml(u.accountId)}" title="Rolle ändern">
                          <option value="user" ${u.role === 'user' ? 'selected' : ''}>User</option>
                          <option value="gamemaster" ${u.role === 'gamemaster' ? 'selected' : ''}>Game Master</option>
                          <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Admin</option>
                        </select>

                        <button
                          type="button"
                          class="app-btn-action ${u.isBanned ? 'success' : 'danger'}"
                          data-action="toggle-ban"
                          data-user-id="${escapeHtml(u.accountId)}"
                          data-state="${u.isBanned}"
                          ${isSelf && !u.isBanned ? 'disabled' : ''}
                          title="${isSelf && !u.isBanned ? 'Eigenes Konto kann nicht gesperrt werden' : (u.isBanned ? 'Spieler entsperren' : 'Spieler sperren')}"
                        >
                          ${u.isBanned ? 'Entsperren' : 'Sperren'}
                        </button>

                        <button
                          type="button"
                          class="app-btn-action"
                          data-action="toggle-mute"
                          data-user-id="${escapeHtml(u.accountId)}"
                          data-state="${u.isMuted}"
                          title="${u.isMuted ? 'Mute aufheben' : 'Chat stummschalten'}"
                        >
                          ${u.isMuted ? 'Unmute' : 'Mute'}
                        </button>

                        <button
                          type="button"
                          class="app-btn-action warning"
                          data-action="force-logout"
                          data-user-id="${escapeHtml(u.accountId)}"
                          title="Sitzung sofort beenden (Kick)"
                        >
                          Kick
                        </button>
                      </div>
                    </td>
                  </tr>
                `;}).join('')}
              </tbody>
            </table>
          </div>
        ` : ''}

        <!-- Tab 3: Moderation Audit History -->
        ${this.activeTab === 'audit' ? `
          <div class="app-admin-tab-content" data-tab-panel="audit">
            <div class="app-admin-section">
              <div class="app-admin-section-header">
                <h3>Verifizierte Admin- &amp; Moderations-Aktionen (Audit Trail)</h3>
                <div class="app-filter-wrap">
                  <label for="audit-source-filter">Quelle:</label>
                  <select id="audit-source-filter" data-action="filter-audit-source">
                    <option value="all" ${this.auditSourceFilter === 'all' ? 'selected' : ''}>Alle Bereiche</option>
                    <option value="live_ops" ${this.auditSourceFilter === 'live_ops' ? 'selected' : ''}>Live-Ops</option>
                    <option value="worldeditor" ${this.auditSourceFilter === 'worldeditor' ? 'selected' : ''}>World-Editor</option>
                    <option value="asset_manager" ${this.auditSourceFilter === 'asset_manager' ? 'selected' : ''}>Asset-Manager</option>
                    <option value="logic_console" ${this.auditSourceFilter === 'logic_console' ? 'selected' : ''}>Logikwerkzeuge</option>
                  </select>
                  <span class="app-admin-badge">${filteredAuditLogs.length} Einträge</span>
                </div>
              </div>
              ${filteredAuditLogs.length === 0 ? `
                <div class="app-admin-empty-state">
                  Noch keine protokollierten Aktionen für diese Auswahl vorhanden. Alle Rollenwechsel, Sperren, Sitzungsbereinigungen und Editor-Änderungen werden serverseitig protokolliert.
                </div>
              ` : `
                <table class="app-admin-table" data-table="audit">
                  <thead>
                    <tr>
                      <th>Zeitpunkt</th>
                      <th>Administrator</th>
                      <th>Bereich</th>
                      <th>Aktion</th>
                      <th>Ziel</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${filteredAuditLogs.map(a => `
                      <tr>
                        <td><code>${escapeHtml(a.timestamp)}</code></td>
                        <td><strong>${escapeHtml(a.actor)}</strong></td>
                        <td><span class="app-admin-badge">${escapeHtml(a.toolSource ?? 'live_ops')}</span></td>
                        <td><span class="app-admin-badge">${escapeHtml(a.action)}</span></td>
                        <td>${escapeHtml(a.targetUser)}</td>
                        <td><code class="app-tiny-id">${escapeHtml(a.details)}</code></td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              `}
            </div>
          </div>
        ` : ''}
      </div>
    `;

    if (preserveSearchFocus) {
      const nextInput = this.container.querySelector<HTMLInputElement>('input[data-action="search-users"]');
      if (nextInput) {
        nextInput.focus();
        if (selStart !== null && selEnd !== null) {
          try {
            nextInput.setSelectionRange(selStart, selEnd);
          } catch {
            // Some synthetic DOM environments ignore selection ranges on search inputs.
          }
        }
      }
    }
  }

  private attachEventListeners(): void {
    if (this.disposed) return;

    // Click handler with defensive checks (Rule: Code Guard)
    const clickHandler = (e: MouseEvent) => {
      try {
        if (!e || !(e.target instanceof Element)) return;
        const target = e.target.closest<HTMLButtonElement>('button[data-action], button[data-tab]');
        if (!target || target.disabled) return;

        const action = target.dataset.action;
        const tab = target.dataset.tab as LiveOpsTab | undefined;

        if (tab) {
          e.preventDefault();
          this.activeTab = tab;
          this.render();
          return;
        }

        if (action === 'admin') {
          e.preventDefault();
          this.options.onNavigate?.('admin');
        } else if (action === 'manual-refresh') {
          e.preventDefault();
          void this.fetchData();
        } else if (action === 'toggle-autorefresh') {
          e.preventDefault();
          if (this.isAutoRefresh) {
            this.stopAutoRefresh();
          } else {
            this.startAutoRefresh(this.options.pollingIntervalMs ?? 5000);
          }
        } else if (action === 'prune-sessions') {
          e.preventDefault();
          void this.pruneExpiredSessions();
        } else if (action === 'dismiss-feedback') {
          e.preventDefault();
          this.statusMessage = null;
          this.render();
        } else if (action === 'toggle-ban') {
          e.preventDefault();
          const userId = target.dataset.userId;
          const currentBanned = target.dataset.state === 'true';
          if (userId) {
            void this.performUserAction(userId, 'set_ban', { isBanned: !currentBanned });
          }
        } else if (action === 'toggle-mute') {
          e.preventDefault();
          const userId = target.dataset.userId;
          const currentMuted = target.dataset.state === 'true';
          if (userId) {
            void this.performUserAction(userId, 'set_mute', { isMuted: !currentMuted });
          }
        } else if (action === 'force-logout') {
          e.preventDefault();
          const userId = target.dataset.userId;
          if (userId) {
            void this.performUserAction(userId, 'force_logout');
          }
        }
      } catch (err) {
        console.error('[AdminLiveOpsDashboard] Click handler exception:', err);
      }
    };

    // Change handler for inputs and selects
    const changeHandler = (e: Event) => {
      try {
        if (!e || !(e.target instanceof Element)) return;
        const target = e.target;

        if (target instanceof HTMLSelectElement && target.dataset.action === 'change-role') {
          const userId = target.dataset.userId;
          const newRole = target.value as UserRole;
          if (userId && newRole) {
            void this.performUserAction(userId, 'update_role', { role: newRole });
          }
        } else if (target instanceof HTMLSelectElement && target.dataset.action === 'filter-role') {
          this.roleFilter = target.value;
          this.render();
        } else if (target instanceof HTMLSelectElement && target.dataset.action === 'filter-audit-source') {
          this.auditSourceFilter = target.value;
          this.render();
        }
      } catch (err) {
        console.error('[AdminLiveOpsDashboard] Change handler exception:', err);
      }
    };

    // Input handler for instant search
    const inputHandler = (e: Event) => {
      try {
        if (!e || !(e.target instanceof HTMLInputElement)) return;
        if (e.target.dataset.action === 'search-users') {
          this.searchQuery = e.target.value;
          this.render();
        }
      } catch (err) {
        console.error('[AdminLiveOpsDashboard] Input handler exception:', err);
      }
    };

    this.container.addEventListener('click', clickHandler);
    this.container.addEventListener('change', changeHandler);
    this.container.addEventListener('input', inputHandler);

    this.cleanupFns.push(() => {
      this.container.removeEventListener('click', clickHandler);
      this.container.removeEventListener('change', changeHandler);
      this.container.removeEventListener('input', inputHandler);
    });
  }
}

export function mountLiveOpsDashboard(
  container: HTMLElement,
  options?: AdminLiveOpsDashboardOptions
): AdminLiveOpsDashboard {
  return new AdminLiveOpsDashboard(container, options);
}
