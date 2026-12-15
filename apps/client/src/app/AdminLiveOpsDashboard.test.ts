// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  AdminLiveOpsDashboard,
  mountLiveOpsDashboard
} from './AdminLiveOpsDashboard';
import { UserSessionStore } from './UserSessionStore';
import { DEFAULT_GLOBAL_USERS, type LiveOpsServerMetrics } from '@rdo-rpg/shared';

describe('AdminLiveOpsDashboard (H4R-249 Live Ops & Telemetry)', () => {
  let container: HTMLElement;
  let dashboard: AdminLiveOpsDashboard;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    UserSessionStore.setUser(null);
  });

  afterEach(() => {
    dashboard?.dispose();
    container.remove();
    vi.restoreAllMocks();
  });

  describe('Strict Owner-Only Access Control', () => {
    it('blocks non-owner users and displays access denied banner', () => {
      dashboard = mountLiveOpsDashboard(container, {
        isOwner: false
      });

      expect(container.innerHTML).toContain('[Zugriff verweigert] Owner-Tag erforderlich');
      expect(container.innerHTML).toContain('ausschließlich für Administratoren mit verifiziertem Owner-Tag');
      expect(container.querySelector('[data-table="rooms"]')).toBeNull();
      expect(container.querySelector('[data-table="users"]')).toBeNull();
    });

    it('denies user actions when user is not owner', async () => {
      dashboard = mountLiveOpsDashboard(container, {
        isOwner: false
      });

      const success = await dashboard.performUserAction('u-1', 'set_ban', { isBanned: true });
      expect(success).toBe(false);
    });

    it('renders full operational dashboard when user has verified owner role', () => {
      dashboard = mountLiveOpsDashboard(container, {
        isOwner: true
      });

      expect(container.innerHTML).toContain('TOOL-OPS-01');
      expect(container.innerHTML).toContain('OWNER TIER');
      expect(container.innerHTML).toContain('Game Loop (20Hz Target)');
      expect(container.innerHTML).toContain('V8 Heap Speicher');
      expect(container.innerHTML).not.toContain('[Zugriff verweigert]');
    });
  });

  describe('Telemetry & Colyseus Room Inspection', () => {
    const customMetrics: LiveOpsServerMetrics = {
      serverTime: '2026-11-19T18:00:00.000Z',
      uptimeSeconds: 7200,
      targetTickRateHz: 20,
      actualTickRateHz: 20.0,
      tickDriftMs: 0.6,
      cpuPercent: 3.8,
      memory: {
        heapUsedMb: 64.2,
        heapTotalMb: 128.0,
        rssMb: 150.0,
        externalMb: 12.0
      },
      activeRooms: [
        {
          roomId: 'valentine_saloon',
          name: 'Valentine Smithfields Saloon',
          clientsCount: 4,
          maxClients: 32,
          avgPingMs: 22,
          errorRatePct: 0.0
        },
        {
          roomId: 'horse_circuit',
          name: 'Valentine Circuit Horse Race',
          clientsCount: 2,
          maxClients: 8,
          avgPingMs: 19,
          errorRatePct: 0.0
        }
      ],
      totalConnections: 6
    };

    it('renders 20Hz game loop, tick jitter and V8 memory metrics correctly', () => {
      dashboard = mountLiveOpsDashboard(container, {
        isOwner: true,
        initialMetrics: customMetrics
      });

      const metrics = dashboard.getMetrics();
      expect(metrics).not.toBeNull();
      expect(metrics?.targetTickRateHz).toBe(20);
      expect(metrics?.actualTickRateHz).toBe(20.0);
      expect(metrics?.memory.heapUsedMb).toBe(64.2);

      expect(container.innerHTML).toContain('20.0 Hz');
      expect(container.innerHTML).toContain('0.6 ms');
      expect(container.innerHTML).toContain('64.2 / 128 MB');
      expect(container.innerHTML).toContain('50% Auslastung');
      expect(container.innerHTML).toContain('Valentine Smithfields Saloon');
      expect(container.innerHTML).toContain('Valentine Circuit Horse Race');
    });

    it('falls back to mock-safe offline telemetry when network is unavailable', () => {
      dashboard = mountLiveOpsDashboard(container, {
        isOwner: true
      });

      const metrics = dashboard.getMetrics();
      expect(metrics).not.toBeNull();
      expect(metrics?.targetTickRateHz).toBe(20);
      expect(metrics?.activeRooms.length).toBeGreaterThan(0);
    });
  });

  describe('Global User Directory & Search Filtering', () => {
    beforeEach(() => {
      dashboard = mountLiveOpsDashboard(container, {
        isOwner: true,
        initialTab: 'users'
      });
    });

    it('lists seeded global users with role badges and active session indicators', () => {
      const users = dashboard.getUsers();
      expect(users.length).toBeGreaterThanOrEqual(DEFAULT_GLOBAL_USERS.length);

      // Check for owner user
      const ownerUser = users.find(u => u.isOwner);
      expect(ownerUser).toBeDefined();
      expect(container.innerHTML).toContain(ownerUser!.displayName);
      expect(container.innerHTML).toContain('OWNER');

      // Table contains table header
      expect(container.querySelector('[data-table="users"]')).not.toBeNull();
    });

    it('filters users by search query (username, accountId, email)', () => {
      dashboard.setSearchQuery('Mongo');
      const filtered = dashboard.getFilteredUsers();
      expect(filtered.length).toBe(1);
      expect(filtered[0].displayName).toBe('Mongo Peter');

      dashboard.setSearchQuery('non_existent_player_xyz');
      expect(dashboard.getFilteredUsers().length).toBe(0);
      expect(container.innerHTML).toContain('Keine passenden Spieler gefunden');
    });

    it('filters users by role (admin vs user)', () => {
      dashboard.setRoleFilter('admin');
      const adminUsers = dashboard.getFilteredUsers();
      expect(adminUsers.every(u => u.role === 'admin')).toBe(true);
      expect(adminUsers.length).toBeGreaterThan(0);

      dashboard.setRoleFilter('user');
      const standardUsers = dashboard.getFilteredUsers();
      expect(standardUsers.every(u => u.role === 'user')).toBe(true);
    });
  });

  describe('Account Management & Moderation Actions', () => {
    beforeEach(() => {
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ ok: true }));
      dashboard = mountLiveOpsDashboard(container, {
        isOwner: true,
        initialTab: 'users'
      });
    });

    it('supports banning and unbanning users', async () => {
      const targetUser = dashboard.getUsers().find(u => !u.isOwner);
      expect(targetUser).toBeDefined();

      // Ban user
      const banSuccess = await dashboard.performUserAction(targetUser!.accountId, 'set_ban', { isBanned: true });
      expect(banSuccess).toBe(true);

      const updated = dashboard.getUsers().find(u => u.accountId === targetUser!.accountId);
      expect(updated?.isBanned).toBe(true);

      // Audit log recorded
      const audit = dashboard.getAuditLogs();
      expect(audit.some(log => log.action === 'set_ban' && log.targetUser === targetUser!.displayName)).toBe(true);

      // Unban user
      const unbanSuccess = await dashboard.performUserAction(targetUser!.accountId, 'set_ban', { isBanned: false });
      expect(unbanSuccess).toBe(true);
      expect(dashboard.getUsers().find(u => u.accountId === targetUser!.accountId)?.isBanned).toBe(false);
    });

    it('supports muting and unmuting users', async () => {
      const targetUser = dashboard.getUsers().find(u => !u.isOwner);
      expect(targetUser).toBeDefined();

      const muteSuccess = await dashboard.performUserAction(targetUser!.accountId, 'set_mute', { isMuted: true });
      expect(muteSuccess).toBe(true);

      const updated = dashboard.getUsers().find(u => u.accountId === targetUser!.accountId);
      expect(updated?.isMuted).toBe(true);

      const audit = dashboard.getAuditLogs();
      expect(audit.some(log => log.action === 'set_mute')).toBe(true);
    });

    it('supports force logout / session kick', async () => {
      const targetUser = dashboard.getUsers().find(u => !u.isOwner && u.activeSession);
      expect(targetUser).toBeDefined();

      const kickSuccess = await dashboard.performUserAction(targetUser!.accountId, 'force_logout');
      expect(kickSuccess).toBe(true);

      const updated = dashboard.getUsers().find(u => u.accountId === targetUser!.accountId);
      expect(updated?.activeSession).toBeUndefined();

      const audit = dashboard.getAuditLogs();
      expect(audit.some(log => log.action === 'force_logout')).toBe(true);
    });

    it('supports promoting / demoting roles', async () => {
      const targetUser = dashboard.getUsers().find(u => !u.isOwner && u.role === 'user');
      expect(targetUser).toBeDefined();

      const promoteSuccess = await dashboard.performUserAction(targetUser!.accountId, 'update_role', { role: 'admin' });
      expect(promoteSuccess).toBe(true);

      const updated = dashboard.getUsers().find(u => u.accountId === targetUser!.accountId);
      expect(updated?.role).toBe('admin');

      const audit = dashboard.getAuditLogs();
      expect(audit.some(log => log.action === 'update_role')).toBe(true);
    });

    it('leaves roles unchanged on a rejected mutation and omits password reset', async () => {
      vi.mocked(fetch).mockResolvedValueOnce(Response.json({ error: 'owner_required' }, { status: 403 }));
      const player = dashboard.getUsers().find(user => user.role === 'user')!;
      expect(await dashboard.performUserAction(player.accountId, 'update_role', { role: 'admin' })).toBe(false);
      expect(player.role).toBe('user');
      expect(container.querySelector('[data-action="reset-pw"]')).toBeNull();
    });
  });

  describe('Tabs and Navigation', () => {
    it('switches between telemetry, users, and audit tabs', () => {
      dashboard = mountLiveOpsDashboard(container, {
        isOwner: true
      });

      expect(dashboard.getActiveTab()).toBe('telemetry');
      expect(container.querySelector('[data-tab-panel="telemetry"]')).not.toBeNull();

      dashboard.setActiveTab('users');
      expect(dashboard.getActiveTab()).toBe('users');
      expect(container.querySelector('[data-tab-panel="users"]')).not.toBeNull();

      dashboard.setActiveTab('audit');
      expect(dashboard.getActiveTab()).toBe('audit');
      expect(container.querySelector('[data-tab-panel="audit"]')).not.toBeNull();
    });

    it('controls auto-refresh polling interval', () => {
      dashboard = mountLiveOpsDashboard(container, {
        isOwner: true
      });

      expect(dashboard.isAutoRefreshing()).toBe(false);
      dashboard.startAutoRefresh(1000);
      expect(dashboard.isAutoRefreshing()).toBe(true);
      dashboard.stopAutoRefresh();
      expect(dashboard.isAutoRefreshing()).toBe(false);
    });

    it('does not duplicate event listeners or explode audit logs after repeated renders and auto-refreshes', async () => {
      vi.spyOn(globalThis, 'fetch').mockImplementation(async () => Response.json({ ok: true }));
      dashboard = mountLiveOpsDashboard(container, {
        isOwner: true
      });

      dashboard.setActiveTab('users');
      // Simulate 20 consecutive renders / refreshes
      for (let i = 0; i < 20; i++) {
        dashboard.setActiveTab('users');
      }

      const muteBtn = container.querySelector<HTMLButtonElement>('[data-action="toggle-mute"]');
      expect(muteBtn).not.toBeNull();

      const initialLogCount = dashboard.getAuditLogs().length;
      muteBtn!.click();

      // Wait a tick for async handler
      await new Promise(r => setTimeout(r, 10));

      const newLogCount = dashboard.getAuditLogs().length;
      expect(newLogCount).toBe(initialLogCount + 1);
    });
  });

  describe('Live Mode (No Fake Fixtures, DB Status, Prune & Persisted Audit Trail)', () => {
    it('does not display fake fallback metrics or fake users in liveMode when API fails', async () => {
      vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 503 }));

      dashboard = mountLiveOpsDashboard(container, {
        isOwner: true,
        liveMode: true
      });

      await vi.waitFor(() => {
        expect(container.innerHTML).toContain('Live-Daten teilweise nicht verfügbar');
      });

      expect(dashboard.getMetrics()).toBeNull();
      expect(dashboard.getUsers()).toEqual([]);
      expect(container.innerHTML).not.toContain('Mongo Peter');
      expect(container.innerHTML).not.toContain('52.4 / 96 MB');
    });

    it('renders live DB status, prunes expired sessions, and loads persisted audit logs', async () => {
      const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes('/live-ops/metrics')) {
          return Response.json({
            metrics: {
              serverTime: '2026-12-15T23:00:00.000Z',
              uptimeSeconds: 360,
              targetTickRateHz: 20,
              actualTickRateHz: 20.0,
              tickDriftMs: 0.4,
              telemetrySource: 'live',
              eventLoopLagMs: { mean: 0.3, p99: 1.2, max: 2.0 },
              cpuPercent: 2.1,
              memory: { heapUsedMb: 44.0, heapTotalMb: 90.0, rssMb: 110.0 },
              dbStatus: { connected: true, engine: 'PGlite', activeSessions: 3, registeredAccounts: 12, auditLogCount: 1 },
              activeRooms: [
                { roomId: 'rm-1', roomName: 'world_room', name: 'Valentine Town Exterior', clientsCount: 2, maxClients: 64, status: 'online' }
              ],
              totalConnections: 2
            }
          });
        }
        if (url.includes('/live-ops/users')) {
          return Response.json({
            users: [
              {
                accountId: '00000000-0000-4000-8000-000000000001',
                displayName: 'h4real82',
                email: 'h4real82@gmail.com',
                role: 'admin',
                isOwner: true,
                isBanned: false,
                isMuted: false,
                coins: '5000',
                createdAt: '2026-12-15T10:00:00.000Z',
                activeSessionCount: 1,
                activeSession: { tokenHash: 'active', lastSeenAt: '2026-12-15T22:55:00.000Z', socketConnected: true }
              }
            ],
            total: 1
          });
        }
        if (url.includes('/live-ops/audit-logs')) {
          return Response.json({
            logs: [
              {
                id: 'aud-db-1',
                actorId: '00000000-0000-4000-8000-000000000001',
                actorDisplayName: 'h4real82',
                toolSource: 'live_ops',
                action: 'user_moderation:set_mute',
                targetId: '00000000-0000-4000-8000-000000000002',
                afterState: { isMuted: true },
                createdAt: '2026-12-15T22:50:00.000Z'
              }
            ],
            total: 1
          });
        }
        if (url.includes('/live-ops/maintenance/prune-sessions') && init?.method === 'POST') {
          return Response.json({ ok: true, prunedSessions: 4, prunedTokens: 1, prunedFlows: 0 });
        }
        return new Response(null, { status: 404 });
      });

      dashboard = mountLiveOpsDashboard(container, {
        isOwner: true,
        liveMode: true
      });

      await vi.waitFor(() => {
        expect(container.querySelector('[data-section="db-status"]')).not.toBeNull();
      });

      expect(container.innerHTML).toContain('Datenbank &amp; Sitzungen (PGlite)');
      expect(container.innerHTML).toContain('Event-Loop P99: 1.2 ms');
      expect(container.innerHTML).toContain('rm-1');

      const pruneBtn = container.querySelector<HTMLButtonElement>('[data-action="prune-sessions"]');
      expect(pruneBtn).not.toBeNull();
      pruneBtn!.click();

      await vi.waitFor(() => {
        expect(container.innerHTML).toContain('Bereinigt: 4 Sitzungen, 1 Tokens, 0 OAuth-Flows.');
      });
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/admin/live-ops/maintenance/prune-sessions',
        expect.objectContaining({ method: 'POST', headers: expect.objectContaining({ 'X-RDO-Request': '1' }) })
      );

      dashboard.setActiveTab('audit');
      expect(container.innerHTML).toContain('user_moderation:set_mute');
      expect(container.innerHTML).toContain('h4real82');
    });
  });
});
