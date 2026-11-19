import { describe, it, expect, beforeEach } from 'vitest';
import { adminGatewayView, adminLiveOpsView, adminAdsView } from './AdminViews';
import { accountHeader } from './AccountViews';
import { UserSessionStore } from './UserSessionStore';
import { AccountController } from './AccountController';

describe('Admin & Owner Guard Rails and Main Menu Login', () => {
  let controller: AccountController;

  beforeEach(() => {
    UserSessionStore.setUser(null);
    controller = new AccountController(() => {});
    controller.state = 'signed-out';
    controller.profile = null;
  });

  describe('accountHeader (Main Menu Top-Right)', () => {
    it('renders clean Western "Login / Account" button with open-login-modal action when not logged in', () => {
      const html = accountHeader(controller);
      expect(html).toContain('Login / Account');
      expect(html).toContain('data-action="open-login-modal"');
      expect(html).not.toContain('Logout');
    });

    it('displays username and quick Logout option when user is logged in', () => {
      UserSessionStore.setUser({
        id: 'u-123',
        username: 'h4real',
        role: 'ADMIN',
        isOwner: true
      });

      const html = accountHeader(controller);
      expect(html).toContain('h4real');
      expect(html).toContain('ADMIN · OWNER');
      expect(html).toContain('data-action="quick-logout"');
      expect(html).toContain('Logout');
      expect(html).not.toContain('data-action="open-login-modal"');
    });

    it('displays username and Logout option for regular logged-in users', () => {
      UserSessionStore.setUser({
        id: 'u-456',
        username: 'ArthurMorgan',
        role: 'USER',
        isOwner: false
      });

      const html = accountHeader(controller);
      expect(html).toContain('ArthurMorgan');
      expect(html).toContain('data-action="quick-logout"');
      expect(html).not.toContain('ADMIN');
    });
  });

  describe('Admin Gateway & Owner-Tier Tool Isolation', () => {
    it('locks Live Ops and Ads-Management cards in adminGatewayView when isOwner is false', () => {
      UserSessionStore.setUser({
        id: 'admin-1',
        username: 'AdminUser',
        role: 'ADMIN',
        isOwner: false
      });

      const html = adminGatewayView({
        id: 'admin-1',
        displayName: 'AdminUser',
        characterId: 'c1',
        coins: '1000',
        role: 'admin',
        isOwner: false,
        inventory: [],
        discord: null
      });

      // Live Ops card is locked
      expect(html).toContain('data-card="live-ops"');
      expect(html).toContain('app-admin-card locked');
      expect(html).toContain('OWNER REQUIRED');
      expect(html).toContain('Gesperrt (Owner Tag nötig)');
      expect(html).not.toContain('data-action="admin-tool-liveops"');

      // Ads card is locked
      expect(html).toContain('data-card="ads-manager"');
      expect(html).toContain('OWNER REQUIRED');
      expect(html).not.toContain('data-action="admin-tool-ads"');
    });

    it('unlocks Live Ops and Ads-Management cards in adminGatewayView when isOwner is true', () => {
      UserSessionStore.setUser({
        id: 'owner-1',
        username: 'h4real',
        role: 'ADMIN',
        isOwner: true
      });

      const html = adminGatewayView({
        id: 'owner-1',
        displayName: 'h4real',
        characterId: 'c1',
        coins: '5000',
        role: 'admin',
        isOwner: true,
        inventory: [],
        discord: null
      });

      // Live Ops card is unlocked
      expect(html).toContain('data-card="live-ops"');
      expect(html).toContain('OWNER TIER');
      expect(html).toContain('data-action="admin-tool-liveops"');
      expect(html).toContain('Dashboard öffnen');

      // Ads card is unlocked
      expect(html).toContain('data-card="ads-manager"');
      expect(html).toContain('OWNER TIER');
      expect(html).toContain('data-action="admin-tool-ads"');
      expect(html).toContain('Kampagnen öffnen');
    });

    it('adminLiveOpsView blocks non-owner with access denied banner', () => {
      const lockedHtml = adminLiveOpsView(false);
      expect(lockedHtml).toContain('[Zugriff verweigert] Owner-Tag erforderlich');
      expect(lockedHtml).toContain('ausschließlich für Administratoren mit verifiziertem Owner-Tag freigegeben');

      const activeHtml = adminLiveOpsView(true);
      expect(activeHtml).toContain('Live Ops &amp; Telemetrie Dashboard');
      expect(activeHtml).toContain('Game Loop Tick Rate');
      expect(activeHtml).not.toContain('[Zugriff verweigert]');
    });

    it('adminAdsView blocks non-owner with access denied banner', () => {
      const lockedHtml = adminAdsView(false);
      expect(lockedHtml).toContain('[Zugriff verweigert] Owner-Tag erforderlich');
      expect(lockedHtml).toContain('ausschließlich für Administratoren mit verifiziertem Owner-Tag freigegeben');

      const activeHtml = adminAdsView(true);
      expect(activeHtml).toContain('Ads-Management &amp; Kampagnen-CMS');
      expect(activeHtml).toContain('Aktive Kampagnen');
      expect(activeHtml).not.toContain('[Zugriff verweigert]');
    });
  });
});
