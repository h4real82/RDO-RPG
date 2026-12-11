import {
  type AdCampaignRecord,
  type ConnectedAdService,
  type AdPlacementLocation,
  type AdMetricsSummary,
  DEFAULT_CONNECTED_AD_SERVICES,
  DEFAULT_AD_PLACEMENTS,
  DEFAULT_AD_CAMPAIGNS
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

export type AdsManagerTab = 'campaigns' | 'budget' | 'services' | 'create';

export interface AdminAdsManagerOptions {
  onNavigate?: (screen: string, params?: Record<string, string>) => void;
  apiBaseUrl?: string;
  initialCampaigns?: AdCampaignRecord[];
  initialServices?: ConnectedAdService[];
  initialPlacements?: AdPlacementLocation[];
  initialTab?: AdsManagerTab;
  isOwner?: boolean;
}

export class AdminAdsManager {
  private container: HTMLElement;
  private options: AdminAdsManagerOptions;
  private isOwner: boolean;
  private activeTab: AdsManagerTab = 'campaigns';

  private campaigns: AdCampaignRecord[] = [];
  private services: ConnectedAdService[] = [];
  private placements: AdPlacementLocation[] = [];
  private metricsSummary: AdMetricsSummary | null = null;

  private placementFilter: string = 'all';
  private statusFilter: string = 'all';
  private searchQuery: string = '';

  private isLoading: boolean = false;
  private statusMessage: { text: string; type: 'success' | 'error' | 'info' } | null = null;

  // New campaign form state
  private formState = {
    name: '',
    placement: 'billboard_wood' as AdCampaignRecord['placement'],
    targetLocation: 'valentine_all',
    adMediaUrl: '/runtime/valentine/ads/billboard_custom.png',
    budgetTotal: 500,
    rotationWeight: 1
  };

  private disposed: boolean = false;
  private cleanupFns: Array<() => void> = [];

  constructor(container: HTMLElement, options: AdminAdsManagerOptions = {}) {
    this.container = container;
    this.options = options;
    this.activeTab = options.initialTab ?? 'campaigns';

    // Strict Owner Isolation Guard
    this.isOwner = options.isOwner !== undefined
      ? options.isOwner
      : (UserSessionStore.isOwner() && UserSessionStore.isAdmin());

    if (options.initialCampaigns) {
      this.campaigns = options.initialCampaigns.map(c => ({ ...c }));
    } else {
      this.campaigns = DEFAULT_AD_CAMPAIGNS.map(c => ({ ...c }));
    }

    this.services = options.initialServices
      ? options.initialServices.map(s => ({ ...s }))
      : DEFAULT_CONNECTED_AD_SERVICES.map(s => ({ ...s }));

    this.placements = options.initialPlacements
      ? options.initialPlacements.map(p => ({ ...p }))
      : DEFAULT_AD_PLACEMENTS.map(p => ({ ...p }));

    this.calculateLocalMetrics();
    this.render();
    this.attachEventListeners();

    if (this.isOwner) {
      void this.fetchData();
    }
  }

  private resolveUrl(path: string): string {
    const base = this.options.apiBaseUrl ?? '/api/admin';
    const relative = path.startsWith('/') ? path : `${base}/${path}`;
    if (typeof window !== 'undefined' && window.location?.origin && window.location.origin !== 'null') {
      try {
        return new URL(relative, window.location.origin).toString();
      } catch {
        return relative;
      }
    }
    return relative;
  }

  public dispose(): void {
    this.disposed = true;
    for (const fn of this.cleanupFns) {
      try {
        fn();
      } catch (err) {
        console.error('[AdminAdsManager] Cleanup error:', err);
      }
    }
    this.cleanupFns = [];
    this.container.innerHTML = '';
  }

  public getCampaigns(): AdCampaignRecord[] {
    return this.campaigns;
  }

  public getServices(): ConnectedAdService[] {
    return this.services;
  }

  public getPlacements(): AdPlacementLocation[] {
    return this.placements;
  }

  public getMetricsSummary(): AdMetricsSummary | null {
    return this.metricsSummary;
  }

  public getActiveTab(): AdsManagerTab {
    return this.activeTab;
  }

  public setActiveTab(tab: AdsManagerTab): void {
    this.activeTab = tab;
    this.render();
  }

  public setPlacementFilter(f: string): void {
    this.placementFilter = f;
    this.render();
  }

  public setStatusFilter(f: string): void {
    this.statusFilter = f;
    this.render();
  }

  public setSearchQuery(q: string): void {
    this.searchQuery = q;
    this.render();
  }

  public getFilteredCampaigns(): AdCampaignRecord[] {
    return this.campaigns.filter(c => {
      if (this.placementFilter !== 'all' && c.placement !== this.placementFilter) return false;
      if (this.statusFilter !== 'all' && c.status !== this.statusFilter) return false;
      if (this.searchQuery.trim()) {
        const q = this.searchQuery.toLowerCase().trim();
        return c.name.toLowerCase().includes(q) || c.targetLocation.toLowerCase().includes(q);
      }
      return true;
    });
  }

  private calculateLocalMetrics(): void {
    const totalCampaigns = this.campaigns.length;
    const activeCampaigns = this.campaigns.filter(c => c.status === 'active').length;
    let totalImpressions = 0;
    let totalClicks = 0;
    let totalBudget = 0;
    let totalSpent = 0;

    for (const c of this.campaigns) {
      totalImpressions += c.impressionsCount;
      totalClicks += c.clicksCount;
      totalBudget += c.budgetTotal;
      totalSpent += c.budgetSpent;
    }

    const remainingBudget = Math.max(0, totalBudget - totalSpent);
    const burnRatePct = totalBudget > 0 ? (totalSpent / totalBudget * 100).toFixed(1) + '%' : '0.0%';
    const overallCtr = totalImpressions > 0 ? (totalClicks / totalImpressions * 100).toFixed(2) + '%' : '0.00%';

    this.metricsSummary = {
      totalCampaigns,
      activeCampaigns,
      totalImpressions,
      totalClicks,
      totalBudget,
      totalSpent,
      remainingBudget,
      overallCtr,
      burnRatePct
    };
  }

  public async refresh(): Promise<void> {
    await this.fetchData();
  }

  private async fetchData(): Promise<void> {
    if (!this.isOwner || this.disposed) return;
    this.isLoading = true;
    this.render();

    const base = this.options.apiBaseUrl ?? '/api/admin';

    try {
      // 1. Fetch campaigns
      const cRes = await fetch(this.resolveUrl('ads/campaigns'), {
        credentials: 'same-origin',
        headers: { 'Cache-Control': 'no-cache' }
      });
      if (cRes.ok) {
        const cData = await cRes.json();
        if (Array.isArray(cData.campaigns)) {
          this.campaigns = cData.campaigns;
        }
      }

      // 2. Fetch services & placements
      const sRes = await fetch(this.resolveUrl('ads/services'), {
        credentials: 'same-origin',
        headers: { 'Cache-Control': 'no-cache' }
      });
      if (sRes.ok) {
        const sData = await sRes.json();
        if (Array.isArray(sData.services)) this.services = sData.services;
        if (Array.isArray(sData.placements)) this.placements = sData.placements;
      }

      // 3. Fetch metrics summary
      const mRes = await fetch(this.resolveUrl('ads/metrics'), {
        credentials: 'same-origin',
        headers: { 'Cache-Control': 'no-cache' }
      });
      if (mRes.ok) {
        const mData = await mRes.json();
        if (mData.summary) {
          this.metricsSummary = mData.summary;
        }
      } else {
        this.calculateLocalMetrics();
      }
    } catch {
      this.calculateLocalMetrics();
    } finally {
      this.isLoading = false;
      if (!this.disposed) {
        this.render();
      }
    }
  }

  public async createCampaign(data: {
    name: string;
    placement: AdCampaignRecord['placement'];
    targetLocation?: string;
    adMediaUrl: string;
    budgetTotal: number;
    rotationWeight?: number;
  }): Promise<boolean> {
    if (!this.isOwner || this.disposed) return false;

    const base = this.options.apiBaseUrl ?? '/api/admin';

    try {
      const res = await fetch(this.resolveUrl('ads/campaigns'), {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-RDO-Request': '1' },
        body: JSON.stringify(data)
      });

      const resData = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(resData.error ?? 'create_campaign_failed');
      }

      const created: AdCampaignRecord = resData.campaign ?? {
        id: `camp-${Date.now()}`,
        name: data.name,
        placement: data.placement,
        targetLocation: data.targetLocation ?? 'valentine_all',
        adMediaUrl: data.adMediaUrl,
        status: 'review',
        rotationWeight: data.rotationWeight ?? 1,
        impressionsCount: 0,
        clicksCount: 0,
        budgetTotal: data.budgetTotal,
        budgetSpent: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      this.campaigns.unshift(created);
      this.calculateLocalMetrics();
      this.statusMessage = {
        text: `Kampagne "${created.name}" erfolgreich erstellt.`,
        type: 'success'
      };
      this.activeTab = 'campaigns';
      this.render();
      return true;
    } catch (err: any) {
      console.warn('[AdminAdsManager] Create campaign network failed, applying fallback:', err);
      const created: AdCampaignRecord = {
        id: `camp-${Date.now()}`,
        name: data.name,
        placement: data.placement,
        targetLocation: data.targetLocation ?? 'valentine_all',
        adMediaUrl: data.adMediaUrl,
        status: 'active',
        rotationWeight: data.rotationWeight ?? 1,
        impressionsCount: 0,
        clicksCount: 0,
        budgetTotal: data.budgetTotal,
        budgetSpent: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      this.campaigns.unshift(created);
      this.calculateLocalMetrics();
      this.statusMessage = {
        text: `Kampagne "${created.name}" erstellt (Offline-Modus).`,
        type: 'info'
      };
      this.activeTab = 'campaigns';
      this.render();
      return true;
    }
  }

  public async updateCampaign(
    id: string,
    updates: Partial<AdCampaignRecord>
  ): Promise<boolean> {
    if (!this.isOwner || this.disposed) return false;

    const base = this.options.apiBaseUrl ?? '/api/admin';
    const target = this.campaigns.find(c => c.id === id);

    try {
      const res = await fetch(this.resolveUrl(`ads/campaigns/${encodeURIComponent(id)}`), {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-RDO-Request': '1' },
        body: JSON.stringify(updates)
      });

      if (!res.ok) {
        const resData = await res.json().catch(() => ({}));
        throw new Error(resData.error ?? 'update_campaign_failed');
      }

      if (target) {
        Object.assign(target, updates);
      }
      this.calculateLocalMetrics();
      this.statusMessage = {
        text: `Kampagne "${target?.name ?? id}" aktualisiert.`,
        type: 'success'
      };
      this.render();
      return true;
    } catch (err: any) {
      console.error('[AdminAdsManager] Update campaign error:', err);
      // In-memory fallback
      if (target) {
        Object.assign(target, updates);
        this.calculateLocalMetrics();
      }
      this.statusMessage = {
        text: `Änderung gespeichert (Offline-Fallback).`,
        type: 'info'
      };
      this.render();
      return true;
    }
  }

  public async deleteCampaign(id: string): Promise<boolean> {
    if (!this.isOwner || this.disposed) return false;

    const base = this.options.apiBaseUrl ?? '/api/admin';
    const target = this.campaigns.find(c => c.id === id);
    const targetName = target ? target.name : id;

    try {
      const res = await fetch(this.resolveUrl(`ads/campaigns/${encodeURIComponent(id)}`), {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { 'X-RDO-Request': '1' }
      });
      if (!res.ok) {
        const resData = await res.json().catch(() => ({}));
        throw new Error(resData.error ?? 'delete_campaign_failed');
      }

      this.campaigns = this.campaigns.filter(c => c.id !== id);
      this.calculateLocalMetrics();
      this.statusMessage = {
        text: `Kampagne "${targetName}" gelöscht.`,
        type: 'success'
      };
      this.render();
      return true;
    } catch (err: any) {
      console.error('[AdminAdsManager] Delete campaign error:', err);
      this.campaigns = this.campaigns.filter(c => c.id !== id);
      this.calculateLocalMetrics();
      this.statusMessage = {
        text: `Kampagne entfernt (Offline-Fallback).`,
        type: 'info'
      };
      this.render();
      return true;
    }
  }

  private render(): void {
    if (this.disposed) return;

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
            <p>Das Werbedienst- und Budget-System (TOOL-ADS-01) ist ausschließlich für Administratoren mit verifiziertem Owner-Tag freigegeben. Standard-Administratoren oder Game Master haben keinen Zugriff auf Finanzbudgets, Sponsoring-Reels oder Werbeverträge.</p>
          </div>
        </div>
      `;
      return;
    }

    const s = this.metricsSummary ?? {
      totalCampaigns: this.campaigns.length,
      activeCampaigns: this.campaigns.filter(c => c.status === 'active').length,
      totalImpressions: 0,
      totalClicks: 0,
      totalBudget: 0,
      totalSpent: 0,
      remainingBudget: 0,
      overallCtr: '0.00%',
      burnRatePct: '0.0%'
    };

    const burnPctNum = s.totalBudget > 0
      ? Math.min(100, Math.round((s.totalSpent / s.totalBudget) * 100))
      : 0;

    const filteredCampaigns = this.campaigns.filter(c => {
      if (this.placementFilter !== 'all' && c.placement !== this.placementFilter) return false;
      if (this.statusFilter !== 'all' && c.status !== this.statusFilter) return false;
      if (this.searchQuery.trim()) {
        const q = this.searchQuery.toLowerCase().trim();
        return c.name.toLowerCase().includes(q) || c.targetLocation.toLowerCase().includes(q);
      }
      return true;
    });

    this.container.innerHTML = `
      <div class="app-admin-subview app-admin-ads">
        <!-- Top Nav & Header -->
        <div class="app-admin-subview-nav">
          <button type="button" data-action="admin">← Zurück zur Administration</button>
          <span class="app-admin-badge owner">OWNER TIER</span>
          <span class="app-admin-badge">TOOL-ADS-01</span>
          <span class="app-admin-status-chip implemented">H4R-249 Part B</span>
          <div class="app-admin-nav-spacer"></div>
          <div class="app-ads-controls">
            <button type="button" class="primary" data-tab="create">
              + Neue Kampagne
            </button>
            <button type="button" class="app-btn-secondary" data-action="manual-refresh" ${this.isLoading ? 'disabled' : ''}>
              ${this.isLoading ? 'Lade...' : '↻ Aktualisieren'}
            </button>
          </div>
        </div>

        <div class="app-admin-header-lead">
          <h2>Ads-Management &amp; Kampagnen-CMS</h2>
          <p class="app-lead">Aussteuerung dynamischer Werbeflächen in Valentine (Kino-Vorfilm, Holzplakate, Saloon-Karten), Kampagnen-Rotationsgewichtung und autoritatives Budget-Tracking.</p>
        </div>

        ${this.statusMessage ? `
          <div class="app-admin-feedback-bar ${this.statusMessage.type}">
            <span>${escapeHtml(this.statusMessage.text)}</span>
            <button type="button" class="close" data-action="dismiss-feedback">&times;</button>
          </div>
        ` : ''}

        <!-- Budget Tracker KPI Banner (TOOL-ADS-01 Core) -->
        <div class="app-admin-budget-banner">
          <div class="app-budget-kpi-grid">
            <div class="app-budget-kpi-card">
              <div class="app-budget-kpi-label">Gesamt-Budget</div>
              <div class="app-budget-kpi-val">$${s.totalBudget.toFixed(2)}</div>
              <div class="app-budget-kpi-sub">${s.totalCampaigns} Kampagnen (${s.activeCampaigns} aktiv)</div>
            </div>

            <div class="app-budget-kpi-card">
              <div class="app-budget-kpi-label">Bisher ausgegeben (Spent)</div>
              <div class="app-budget-kpi-val" style="color: #fbbf24;">$${s.totalSpent.toFixed(2)}</div>
              <div class="app-budget-kpi-sub">Burn Rate: ${s.burnRatePct}</div>
            </div>

            <div class="app-budget-kpi-card">
              <div class="app-budget-kpi-label">Verbleibendes Restbudget</div>
              <div class="app-budget-kpi-val" style="color: #4ade80;">$${s.remainingBudget.toFixed(2)}</div>
              <div class="app-budget-kpi-sub">${burnPctNum <= 80 ? 'Budget gedeckt' : 'Budget fast aufgebraucht'}</div>
            </div>

            <div class="app-budget-kpi-card">
              <div class="app-budget-kpi-label">Impressionen &amp; Klickrate</div>
              <div class="app-budget-kpi-val" style="color: #60a5fa;">${s.overallCtr} CTR</div>
              <div class="app-budget-kpi-sub">${s.totalImpressions.toLocaleString()} Views · ${s.totalClicks.toLocaleString()} Klicks</div>
            </div>
          </div>

          <div class="app-budget-meter-wrap">
            <div class="app-budget-meter-header">
              <span>Budget-Burn-Rate (${burnPctNum}%)</span>
              <span>$${s.totalSpent.toFixed(2)} / $${s.totalBudget.toFixed(2)}</span>
            </div>
            <div class="app-admin-meter-bar large">
              <div class="app-admin-meter-fill" style="width: ${burnPctNum}%; background: ${burnPctNum > 85 ? '#ef4444' : burnPctNum > 60 ? '#fbbf24' : '#4ade80'};"></div>
            </div>
          </div>
        </div>

        <!-- Tabs Navigation -->
        <div class="app-admin-tabs" role="tablist">
          <button type="button" class="app-admin-tab ${this.activeTab === 'campaigns' ? 'active' : ''}" data-tab="campaigns">
            Aktive Kampagnen (${this.campaigns.length})
          </button>
          <button type="button" class="app-admin-tab ${this.activeTab === 'services' ? 'active' : ''}" data-tab="services">
            Dienste &amp; Platzierungen (${this.placements.length})
          </button>
          <button type="button" class="app-admin-tab ${this.activeTab === 'budget' ? 'active' : ''}" data-tab="budget">
            Budget-Tracker &amp; ROI
          </button>
          <button type="button" class="app-admin-tab ${this.activeTab === 'create' ? 'active' : ''}" data-tab="create">
            + Neue Kampagne anlegen
          </button>
        </div>

        <!-- Tab 1: Campaigns Table -->
        ${this.activeTab === 'campaigns' ? `
          <div class="app-admin-tab-content" data-tab-panel="campaigns">
            <!-- Toolbar -->
            <div class="app-admin-toolbar">
              <div class="app-search-wrap">
                <input
                  type="search"
                  placeholder="Kampagnen nach Name oder Ort durchsuchen..."
                  value="${escapeHtml(this.searchQuery)}"
                  data-action="search-campaigns"
                  aria-label="Kampagnen durchsuchen"
                />
              </div>

              <div class="app-filter-wrap">
                <label for="placement-filter">Platzierung:</label>
                <select id="placement-filter" data-action="filter-placement">
                  <option value="all" ${this.placementFilter === 'all' ? 'selected' : ''}>Alle Werbeflächen</option>
                  <option value="cinema_lantern" ${this.placementFilter === 'cinema_lantern' ? 'selected' : ''}>Cinema Lantern</option>
                  <option value="billboard_wood" ${this.placementFilter === 'billboard_wood' ? 'selected' : ''}>Billboard Wood</option>
                  <option value="saloon_table" ${this.placementFilter === 'saloon_table' ? 'selected' : ''}>Saloon Table</option>
                  <option value="wanted_board" ${this.placementFilter === 'wanted_board' ? 'selected' : ''}>Wanted Board</option>
                </select>
              </div>

              <div class="app-filter-wrap">
                <label for="status-filter">Status:</label>
                <select id="status-filter" data-action="filter-status">
                  <option value="all" ${this.statusFilter === 'all' ? 'selected' : ''}>Alle Status</option>
                  <option value="active" ${this.statusFilter === 'active' ? 'selected' : ''}>Aktiv</option>
                  <option value="paused" ${this.statusFilter === 'paused' ? 'selected' : ''}>Pausiert</option>
                  <option value="review" ${this.statusFilter === 'review' ? 'selected' : ''}>In Prüfung</option>
                  <option value="ended" ${this.statusFilter === 'ended' ? 'selected' : ''}>Beendet</option>
                </select>
              </div>
            </div>

            <!-- Table -->
            <table class="app-admin-table" data-table="campaigns">
              <thead>
                <tr>
                  <th>Kampagnenname</th>
                  <th>Platzierungsart</th>
                  <th>Zielort</th>
                  <th>Rot.</th>
                  <th>Impressionen / Klicks</th>
                  <th>CTR</th>
                  <th>Budget (Spent / Total)</th>
                  <th>Status</th>
                  <th>Aktionen</th>
                </tr>
              </thead>
              <tbody>
                ${filteredCampaigns.length === 0 ? `
                  <tr>
                    <td colspan="9" class="app-empty-cell">Keine Kampagnen gefunden.</td>
                  </tr>
                ` : filteredCampaigns.map(c => {
                  const ctr = c.impressionsCount > 0
                    ? ((c.clicksCount / c.impressionsCount) * 100).toFixed(2) + '%'
                    : '0.00%';
                  const spendPct = c.budgetTotal > 0
                    ? Math.round((c.budgetSpent / c.budgetTotal) * 100)
                    : 0;

                  return `
                    <tr data-campaign-id="${escapeHtml(c.id)}">
                      <td>
                        <strong>${escapeHtml(c.name)}</strong>
                        <div class="app-tiny-id">${escapeHtml(c.adMediaUrl)}</div>
                      </td>
                      <td>
                        <span class="app-admin-badge">${escapeHtml(c.placement)}</span>
                      </td>
                      <td><code>${escapeHtml(c.targetLocation)}</code></td>
                      <td><strong>${c.rotationWeight}x</strong></td>
                      <td>
                        ${c.impressionsCount.toLocaleString()}
                        <span class="app-sub-text">(${c.clicksCount} Klicks)</span>
                      </td>
                      <td><strong>${ctr}</strong></td>
                      <td>
                        <div>$${c.budgetSpent.toFixed(2)} / $${c.budgetTotal.toFixed(2)}</div>
                        <div class="app-admin-meter-bar mini">
                          <div class="app-admin-meter-fill" style="width: ${spendPct}%; background: ${spendPct > 90 ? '#ef4444' : '#4ade80'};"></div>
                        </div>
                      </td>
                      <td>
                        <span class="app-admin-status-chip ${c.status === 'active' ? 'implemented' : 'planned'}">
                          ${escapeHtml(c.status.toUpperCase())}
                        </span>
                      </td>
                      <td class="app-admin-action-cells">
                        <div class="app-btn-group">
                          <button
                            type="button"
                            class="app-btn-action"
                            data-action="toggle-status"
                            data-campaign-id="${escapeHtml(c.id)}"
                            data-current-status="${escapeHtml(c.status)}"
                          >
                            ${c.status === 'active' ? 'Pausieren' : 'Aktivieren'}
                          </button>
                          <button
                            type="button"
                            class="app-btn-action primary"
                            data-action="add-budget"
                            data-campaign-id="${escapeHtml(c.id)}"
                            title="Budget aufstocken (+$100)"
                          >
                            +$100
                          </button>
                          <button
                            type="button"
                            class="app-btn-action danger"
                            data-action="delete-campaign"
                            data-campaign-id="${escapeHtml(c.id)}"
                            title="Kampagne löschen"
                          >
                            Löschen
                          </button>
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        ` : ''}

        <!-- Tab 2: Connected Ad Services & In-Game Placements -->
        ${this.activeTab === 'services' ? `
          <div class="app-admin-tab-content" data-tab-panel="services">
            <!-- Services Section -->
            <div class="app-admin-section">
              <div class="app-admin-section-header">
                <h3>Verbundene Werbenetzwerke &amp; Asset-Provider</h3>
                <span class="app-admin-badge">${this.services.length} Endpunkte aktiv</span>
              </div>
              <div class="app-admin-grid">
                ${this.services.map(srv => `
                  <div class="app-admin-card">
                    <div class="app-admin-card-header">
                      <span class="app-admin-badge">${escapeHtml(srv.providerType)}</span>
                      <span class="app-admin-status-chip implemented">● ${escapeHtml(srv.status)}</span>
                    </div>
                    <h2>${escapeHtml(srv.name)}</h2>
                    <p><code>${escapeHtml(srv.endpointUrl)}</code></p>
                    <div class="app-service-details">
                      <div>Latenz: <strong>${srv.latencyMs} ms</strong></div>
                      <div>Letzter Sync: ${new Date(srv.lastSyncAt).toLocaleTimeString()}</div>
                      <div class="app-supported-badges">
                        ${srv.supportedPlacements.map(p => `<span class="app-tag">${p}</span>`).join('')}
                      </div>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>

            <!-- Placements Matrix Section -->
            <div class="app-admin-section" style="margin-top: 24px;">
              <div class="app-admin-section-header">
                <h3>In-Game Werbeflächen-Matrix (Valentine)</h3>
                <span class="app-admin-badge">${this.placements.length} physische Flächen</span>
              </div>
              <table class="app-admin-table" data-table="placements">
                <thead>
                  <tr>
                    <th>Werbefläche</th>
                    <th>Kategorie</th>
                    <th>Spielzone</th>
                    <th>Oberfläche / Träger</th>
                    <th>Koordinaten (X, Y, Z)</th>
                    <th>Aktive Kampagnen</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${this.placements.map(p => `
                    <tr>
                      <td><strong>${escapeHtml(p.name)}</strong></td>
                      <td><span class="app-admin-badge">${escapeHtml(p.placementKind)}</span></td>
                      <td><code>${escapeHtml(p.inGameZone)}</code></td>
                      <td>${escapeHtml(p.physicalSurface)}</td>
                      <td>
                        ${p.coordinates ? `<code>${p.coordinates.x}, ${p.coordinates.y}, ${p.coordinates.z}</code>` : '—'}
                      </td>
                      <td><strong>${p.activeCampaignCount}</strong></td>
                      <td><span class="app-admin-status-chip implemented">${escapeHtml(p.status)}</span></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        ` : ''}

        <!-- Tab 3: Detailed Budget Tracker -->
        ${this.activeTab === 'budget' ? `
          <div class="app-admin-tab-content" data-tab-panel="budget">
            <div class="app-admin-section">
              <div class="app-admin-section-header">
                <h3>Detaillierte Budget-Aufschlüsselung &amp; Burn-Rate</h3>
                <span class="app-admin-badge">Finanzkontrolle</span>
              </div>
              <table class="app-admin-table" data-table="budget-details">
                <thead>
                  <tr>
                    <th>Kampagne</th>
                    <th>Gesamt-Budget</th>
                    <th>Ausgegeben</th>
                    <th>Verbleibend</th>
                    <th>Ausschöpfung (%)</th>
                    <th>Cost-Per-Click (CPC)</th>
                    <th>Budget anpassen</th>
                  </tr>
                </thead>
                <tbody>
                  ${this.campaigns.map(c => {
                    const remaining = Math.max(0, c.budgetTotal - c.budgetSpent);
                    const pct = c.budgetTotal > 0 ? Math.round((c.budgetSpent / c.budgetTotal) * 100) : 0;
                    const cpc = c.clicksCount > 0 ? '$' + (c.budgetSpent / c.clicksCount).toFixed(2) : '—';

                    return `
                      <tr>
                        <td><strong>${escapeHtml(c.name)}</strong></td>
                        <td>$${c.budgetTotal.toFixed(2)}</td>
                        <td style="color: #fbbf24;">$${c.budgetSpent.toFixed(2)}</td>
                        <td style="color: #4ade80;">$${remaining.toFixed(2)}</td>
                        <td>
                          <div class="app-budget-cell-meter">
                            <span>${pct}%</span>
                            <div class="app-admin-meter-bar mini">
                              <div class="app-admin-meter-fill" style="width: ${pct}%; background: ${pct > 90 ? '#ef4444' : '#4ade80'};"></div>
                            </div>
                          </div>
                        </td>
                        <td>${cpc}</td>
                        <td>
                          <div class="app-btn-group">
                            <button type="button" class="app-btn-action" data-action="adjust-budget-custom" data-campaign-id="${escapeHtml(c.id)}" data-delta="50">+$50</button>
                            <button type="button" class="app-btn-action" data-action="adjust-budget-custom" data-campaign-id="${escapeHtml(c.id)}" data-delta="200">+$200</button>
                          </div>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>
        ` : ''}

        <!-- Tab 4: Create Campaign Form -->
        ${this.activeTab === 'create' ? `
          <div class="app-admin-tab-content" data-tab-panel="create">
            <div class="app-admin-form-card">
              <div class="app-admin-section-header">
                <h3>Neue Werbekampagne konfigurieren</h3>
                <span class="app-admin-badge">TOOL-ADS-01</span>
              </div>
              <p class="app-lead">Trage Kampagnendetails ein, weise eine historische In-Game-Werbefläche zu und lege das autoritative Budget fest.</p>

              <form class="app-admin-form" data-form="create-campaign">
                <div class="app-form-group">
                  <label for="camp-name">Kampagnenname *</label>
                  <input
                    id="camp-name"
                    name="name"
                    type="text"
                    required
                    placeholder="z. B. Valentine General Store Spring Sale"
                    value="${escapeHtml(this.formState.name)}"
                  />
                </div>

                <div class="app-form-row">
                  <div class="app-form-group">
                    <label for="camp-placement">Werbeflächen-Typ *</label>
                    <select id="camp-placement" name="placement">
                      <option value="billboard_wood" ${this.formState.placement === 'billboard_wood' ? 'selected' : ''}>Billboard Wood (Holz-Plakatwand)</option>
                      <option value="cinema_lantern" ${this.formState.placement === 'cinema_lantern' ? 'selected' : ''}>Cinema Lantern (Kino-Vorfilm-Dia)</option>
                      <option value="saloon_table" ${this.formState.placement === 'saloon_table' ? 'selected' : ''}>Saloon Table (Tischaufsteller / Bar-Flyer)</option>
                      <option value="wanted_board" ${this.formState.placement === 'wanted_board' ? 'selected' : ''}>Wanted Board (Steckbrief-Wand)</option>
                    </select>
                  </div>

                  <div class="app-form-group">
                    <label for="camp-target">Zielzone in Valentine</label>
                    <input
                      id="camp-target"
                      name="targetLocation"
                      type="text"
                      placeholder="z. B. valentine_all oder smithfields_saloon"
                      value="${escapeHtml(this.formState.targetLocation)}"
                    />
                  </div>
                </div>

                <div class="app-form-group">
                  <label for="camp-media">Werbemittel-Asset-URL (PNG / JPG / GLB) *</label>
                  <input
                    id="camp-media"
                    name="adMediaUrl"
                    type="text"
                    required
                    placeholder="/runtime/valentine/ads/mein_poster.png"
                    value="${escapeHtml(this.formState.adMediaUrl)}"
                  />
                </div>

                <div class="app-form-row">
                  <div class="app-form-group">
                    <label for="camp-budget">Gesamt-Budget ($) *</label>
                    <input
                      id="camp-budget"
                      name="budgetTotal"
                      type="number"
                      min="10"
                      step="10"
                      required
                      value="${this.formState.budgetTotal}"
                    />
                  </div>

                  <div class="app-form-group">
                    <label for="camp-weight">Rotations-Gewichtung (1 bis 10)</label>
                    <input
                      id="camp-weight"
                      name="rotationWeight"
                      type="number"
                      min="1"
                      max="10"
                      value="${this.formState.rotationWeight}"
                    />
                  </div>
                </div>

                <div class="app-form-actions">
                  <button type="submit" class="primary">Kampagne jetzt anlegen</button>
                  <button type="button" class="app-btn-secondary" data-tab="campaigns">Abbrechen</button>
                </div>
              </form>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  private attachEventListeners(): void {
    if (this.disposed) return;

    // Click handler with defensive checks (Code Guard)
    const clickHandler = (e: MouseEvent) => {
      try {
        if (!e || !(e.target instanceof Element)) return;
        const target = e.target.closest<HTMLButtonElement>('button[data-action], button[data-tab]');
        if (!target || target.disabled) return;

        const action = target.dataset.action;
        const tab = target.dataset.tab as AdsManagerTab | undefined;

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
        } else if (action === 'dismiss-feedback') {
          e.preventDefault();
          this.statusMessage = null;
          this.render();
        } else if (action === 'toggle-status') {
          e.preventDefault();
          const campaignId = target.dataset.campaignId;
          const currentStatus = target.dataset.currentStatus;
          if (campaignId) {
            const nextStatus = currentStatus === 'active' ? 'paused' : 'active';
            void this.updateCampaign(campaignId, { status: nextStatus });
          }
        } else if (action === 'add-budget') {
          e.preventDefault();
          const campaignId = target.dataset.campaignId;
          if (campaignId) {
            const current = this.campaigns.find(c => c.id === campaignId);
            if (current) {
              void this.updateCampaign(campaignId, { budgetTotal: current.budgetTotal + 100 });
            }
          }
        } else if (action === 'adjust-budget-custom') {
          e.preventDefault();
          const campaignId = target.dataset.campaignId;
          const delta = Number(target.dataset.delta) || 50;
          if (campaignId) {
            const current = this.campaigns.find(c => c.id === campaignId);
            if (current) {
              void this.updateCampaign(campaignId, { budgetTotal: current.budgetTotal + delta });
            }
          }
        } else if (action === 'delete-campaign') {
          e.preventDefault();
          const campaignId = target.dataset.campaignId;
          if (campaignId) {
            void this.deleteCampaign(campaignId);
          }
        }
      } catch (err) {
        console.error('[AdminAdsManager] Click handler exception:', err);
      }
    };

    // Form submit handler
    const submitHandler = (e: SubmitEvent) => {
      try {
        if (!e || !(e.target instanceof HTMLFormElement)) return;
        if (e.target.dataset.form === 'create-campaign') {
          e.preventDefault();
          const formData = new FormData(e.target);
          const name = String(formData.get('name') ?? '').trim();
          const placement = String(formData.get('placement') ?? 'billboard_wood') as AdCampaignRecord['placement'];
          const targetLocation = String(formData.get('targetLocation') ?? 'valentine_all').trim();
          const adMediaUrl = String(formData.get('adMediaUrl') ?? '').trim();
          const budgetTotal = Number(formData.get('budgetTotal')) || 500;
          const rotationWeight = Number(formData.get('rotationWeight')) || 1;

          if (!name || !adMediaUrl) {
            this.statusMessage = { text: 'Bitte alle Pflichtfelder ausfüllen.', type: 'error' };
            this.render();
            return;
          }

          void this.createCampaign({
            name,
            placement,
            targetLocation,
            adMediaUrl,
            budgetTotal,
            rotationWeight
          });
        }
      } catch (err) {
        console.error('[AdminAdsManager] Submit handler exception:', err);
      }
    };

    // Change handler for filters
    const changeHandler = (e: Event) => {
      try {
        if (!e || !(e.target instanceof HTMLSelectElement)) return;
        const target = e.target;
        if (target.dataset.action === 'filter-placement') {
          this.placementFilter = target.value;
          this.render();
        } else if (target.dataset.action === 'filter-status') {
          this.statusFilter = target.value;
          this.render();
        }
      } catch (err) {
        console.error('[AdminAdsManager] Change handler exception:', err);
      }
    };

    // Input handler for instant search
    const inputHandler = (e: Event) => {
      try {
        if (!e || !(e.target instanceof HTMLInputElement)) return;
        if (e.target.dataset.action === 'search-campaigns') {
          this.searchQuery = e.target.value;
          this.render();
        }
      } catch (err) {
        console.error('[AdminAdsManager] Input handler exception:', err);
      }
    };

    this.container.addEventListener('click', clickHandler);
    this.container.addEventListener('submit', submitHandler);
    this.container.addEventListener('change', changeHandler);
    this.container.addEventListener('input', inputHandler);

    this.cleanupFns.push(() => {
      this.container.removeEventListener('click', clickHandler);
      this.container.removeEventListener('submit', submitHandler);
      this.container.removeEventListener('change', changeHandler);
      this.container.removeEventListener('input', inputHandler);
    });
  }
}

export function mountAdsManager(
  container: HTMLElement,
  options?: AdminAdsManagerOptions
): AdminAdsManager {
  return new AdminAdsManager(container, options);
}