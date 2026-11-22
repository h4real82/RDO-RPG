// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  AdminAdsManager,
  mountAdsManager
} from './AdminAdsManager';
import { UserSessionStore } from './UserSessionStore';
import {
  DEFAULT_CONNECTED_AD_SERVICES,
  DEFAULT_AD_PLACEMENTS,
  DEFAULT_AD_CAMPAIGNS,
  type AdCampaignRecord
} from '@rdo-rpg/shared';

describe('AdminAdsManager (H4R-249 Ads Management & Budget Tracker)', () => {
  let container: HTMLElement;
  let adsManager: AdminAdsManager;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    UserSessionStore.setUser(null);
  });

  afterEach(() => {
    adsManager?.dispose();
    container.remove();
    vi.restoreAllMocks();
  });

  describe('Strict Owner-Only Access Control', () => {
    it('blocks non-owner users and displays access denied banner', () => {
      adsManager = mountAdsManager(container, {
        isOwner: false
      });

      expect(container.innerHTML).toContain('[Zugriff verweigert] Owner-Tag erforderlich');
      expect(container.innerHTML).toContain('ausschließlich für Administratoren mit verifiziertem Owner-Tag freigegeben');
      expect(container.querySelector('[data-table="campaigns"]')).toBeNull();
      expect(container.querySelector('.app-budget-kpi-grid')).toBeNull();
    });

    it('denies campaign mutations when user is not owner', async () => {
      adsManager = mountAdsManager(container, {
        isOwner: false
      });

      const createRes = await adsManager.createCampaign({
        name: 'Unauthorized Ad',
        placement: 'billboard_wood',
        targetLocation: 'valentine_main_street',
        adMediaUrl: '/ads/test.png',
        budgetTotal: 100,
        rotationWeight: 1
      });
      expect(createRes).toBe(false);

      const updateRes = await adsManager.updateCampaign('camp-001', { status: 'paused' });
      expect(updateRes).toBe(false);

      const deleteRes = await adsManager.deleteCampaign('camp-001');
      expect(deleteRes).toBe(false);
    });

    it('renders full Ads-Management & Budget Tracker when user is owner', () => {
      adsManager = mountAdsManager(container, {
        isOwner: true
      });

      expect(container.innerHTML).toContain('TOOL-ADS-01');
      expect(container.innerHTML).toContain('OWNER TIER');
      expect(container.innerHTML).toContain('Gesamt-Budget');
      expect(container.innerHTML).toContain('Bisher ausgegeben (Spent)');
      expect(container.innerHTML).toContain('Verbleibendes Restbudget');
      expect(container.innerHTML).not.toContain('[Zugriff verweigert]');
    });
  });

  describe('Budget Tracker & Financial Metrics', () => {
    const mockCampaigns: AdCampaignRecord[] = [
      {
        id: 'camp_1',
        name: 'Whiskey Promo',
        placement: 'saloon_table',
        targetLocation: 'valentine_saloon',
        adMediaUrl: '/ads/whiskey.png',
        status: 'active',
        budgetTotal: 1000,
        budgetSpent: 250,
        impressionsCount: 5000,
        clicksCount: 200,
        rotationWeight: 2,
        createdAt: '2026-11-01T00:00:00.000Z',
        updatedAt: '2026-11-01T00:00:00.000Z'
      },
      {
        id: 'camp_2',
        name: 'Gunsmith Sale',
        placement: 'billboard_wood',
        targetLocation: 'valentine_gunsmith',
        adMediaUrl: '/ads/gunsmith.png',
        status: 'active',
        budgetTotal: 500,
        budgetSpent: 450,
        impressionsCount: 2000,
        clicksCount: 100,
        rotationWeight: 1,
        createdAt: '2026-11-05T00:00:00.000Z',
        updatedAt: '2026-11-05T00:00:00.000Z'
      }
    ];

    it('computes total budget, spend, remaining budget, burn rate and CTR accurately', () => {
      adsManager = mountAdsManager(container, {
        isOwner: true,
        initialCampaigns: mockCampaigns
      });

      const metrics = adsManager.getMetricsSummary();
      expect(metrics).not.toBeNull();
      expect(metrics?.totalBudget).toBe(1500);
      expect(metrics?.totalSpent).toBe(700);
      expect(metrics?.remainingBudget).toBe(800);
      expect(metrics?.totalImpressions).toBe(7000);
      expect(metrics?.totalClicks).toBe(300);
      // Burn rate: 700 / 1500 = 46.7%
      expect(metrics?.burnRatePct).toBe('46.7%');
      // CTR: 300 / 7000 = 4.29%
      expect(metrics?.overallCtr).toBe('4.29%');

      // Verify DOM rendering of Budget Banner
      expect(container.innerHTML).toContain('$1500.00');
      expect(container.innerHTML).toContain('$700.00');
      expect(container.innerHTML).toContain('$800.00');
      expect(container.innerHTML).toContain('46.7%');
      expect(container.innerHTML).toContain('4.29% CTR');
    });

    it('handles budget adjustments through updateCampaign', async () => {
      adsManager = mountAdsManager(container, {
        isOwner: true,
        initialCampaigns: mockCampaigns
      });

      // Increase budget of camp_1 from 1000 to 1250
      const ok = await adsManager.updateCampaign('camp_1', { budgetTotal: 1250 });
      expect(ok).toBe(true);

      const campaign = adsManager.getCampaigns().find(c => c.id === 'camp_1');
      expect(campaign?.budgetTotal).toBe(1250);

      const metrics = adsManager.getMetricsSummary();
      expect(metrics?.totalBudget).toBe(1750);
      expect(metrics?.remainingBudget).toBe(1050);
    });
  });

  describe('Connected Ad Services & Placement/Location Mapping', () => {
    beforeEach(() => {
      adsManager = mountAdsManager(container, {
        isOwner: true,
        initialTab: 'services'
      });
    });

    it('renders connected ad service endpoints with statuses and supported placements', () => {
      const services = adsManager.getServices();
      expect(services.length).toBeGreaterThanOrEqual(DEFAULT_CONNECTED_AD_SERVICES.length);

      expect(container.innerHTML).toContain('Valentine Cinema Lantern Network');
      expect(container.innerHTML).toContain('Frontier Local Asset Provider');
      expect(container.innerHTML).toContain('cinema_lantern');
    });

    it('renders physical in-game placement matrix with location names', () => {
      const placements = adsManager.getPlacements();
      expect(placements.length).toBeGreaterThanOrEqual(DEFAULT_AD_PLACEMENTS.length);

      expect(container.innerHTML).toContain('Valentine Main Street Wooden Billboard');
      expect(container.innerHTML).toContain('Valentine Train Station Notice Board');
      expect(container.innerHTML).toContain('billboard_wood');
    });
  });

  describe('Campaign CMS Operations (Create, Filter, Status Toggle, Delete)', () => {
    beforeEach(() => {
      adsManager = mountAdsManager(container, {
        isOwner: true,
        initialTab: 'campaigns'
      });
    });

    it('lists initial campaigns and supports search and placement filtering', () => {
      const initial = adsManager.getCampaigns();
      expect(initial.length).toBeGreaterThanOrEqual(DEFAULT_AD_CAMPAIGNS.length);

      // Search
      adsManager.setSearchQuery('Winchester');
      const filtered = adsManager.getFilteredCampaigns();
      expect(filtered.length).toBe(1);
      expect(filtered[0].name).toContain('Winchester');

      // Placement filter
      adsManager.setSearchQuery('');
      adsManager.setPlacementFilter('cinema_lantern');
      const cinemaCampaigns = adsManager.getFilteredCampaigns();
      expect(cinemaCampaigns.every(c => c.placement === 'cinema_lantern')).toBe(true);
      expect(cinemaCampaigns.length).toBeGreaterThan(0);

      // Reset filter
      adsManager.setPlacementFilter('all');
      expect(adsManager.getFilteredCampaigns().length).toBe(initial.length);
    });

    it('toggles campaign status between active and paused', async () => {
      const campaign = adsManager.getCampaigns()[0];
      const initialStatus = campaign.status;
      const targetStatus = initialStatus === 'active' ? 'paused' : 'active';

      const ok = await adsManager.updateCampaign(campaign.id, { status: targetStatus });
      expect(ok).toBe(true);

      const inList = adsManager.getCampaigns().find(c => c.id === campaign.id);
      expect(inList?.status).toBe(targetStatus);
    });

    it('creates a new ad campaign with placement, location and budget', async () => {
      const ok = await adsManager.createCampaign({
        name: 'Cornwall Kerosene & Tar',
        placement: 'billboard_wood',
        targetLocation: 'valentine_station',
        adMediaUrl: '/runtime/valentine/ads/cornwall.png',
        budgetTotal: 750,
        rotationWeight: 3
      });

      expect(ok).toBe(true);
      const created = adsManager.getCampaigns().find(c => c.name === 'Cornwall Kerosene & Tar');
      expect(created).toBeDefined();
      expect(created?.budgetTotal).toBe(750);
      expect(created?.status).toBe('active');

      // DOM displays new campaign
      expect(container.innerHTML).toContain('Cornwall Kerosene &amp; Tar');
    });

    it('deletes an ad campaign', async () => {
      const initialCount = adsManager.getCampaigns().length;
      const targetId = adsManager.getCampaigns()[0].id;

      const deleted = await adsManager.deleteCampaign(targetId);
      expect(deleted).toBe(true);

      expect(adsManager.getCampaigns().length).toBe(initialCount - 1);
      expect(adsManager.getCampaigns().some(c => c.id === targetId)).toBe(false);
    });
  });

  describe('Tabs Switching', () => {
    it('switches between campaigns, budget, services, and create tabs', () => {
      adsManager = mountAdsManager(container, {
        isOwner: true
      });

      expect(adsManager.getActiveTab()).toBe('campaigns');
      expect(container.querySelector('[data-tab-panel="campaigns"]')).not.toBeNull();

      adsManager.setActiveTab('budget');
      expect(adsManager.getActiveTab()).toBe('budget');
      expect(container.querySelector('[data-tab-panel="budget"]')).not.toBeNull();

      adsManager.setActiveTab('services');
      expect(adsManager.getActiveTab()).toBe('services');
      expect(container.querySelector('[data-tab-panel="services"]')).not.toBeNull();

      adsManager.setActiveTab('create');
      expect(adsManager.getActiveTab()).toBe('create');
      expect(container.querySelector('[data-tab-panel="create"]')).not.toBeNull();
    });

    it('does not duplicate event listeners or trigger repeated updates on button clicks after tab switching', async () => {
      adsManager = mountAdsManager(container, {
        isOwner: true
      });

      // Rapidly switch tabs multiple times
      for (let i = 0; i < 15; i++) {
        adsManager.setActiveTab(i % 2 === 0 ? 'budget' : 'campaigns');
      }
      adsManager.setActiveTab('campaigns');

      const toggleBtn = container.querySelector<HTMLButtonElement>('[data-action="toggle-status"]');
      expect(toggleBtn).not.toBeNull();

      const updateSpy = vi.spyOn(adsManager, 'updateCampaign');
      toggleBtn!.click();

      await new Promise(r => setTimeout(r, 10));

      expect(updateSpy).toHaveBeenCalledTimes(1);
    });
  });
});
