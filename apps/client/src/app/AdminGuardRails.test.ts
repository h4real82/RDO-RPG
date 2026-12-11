import { describe, it, expect, beforeEach } from 'vitest';
import { adminGatewayView, adminLiveOpsView, adminAdsView } from './AdminViews';
import { accountHeader } from './AccountViews';
import { UserSessionStore } from './UserSessionStore';
import { AccountController } from './AccountController';
import type { PlayerAccount } from '@rdo-rpg/shared';

const profile = (displayName: string, role: 'admin' | 'user', isOwner: boolean): PlayerAccount => ({
  id: displayName, displayName, characterId: 'c1', coins: '5000',
  role, isOwner, inventory: [], discord: null,
});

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
      controller.state = 'authenticated';
      controller.profile = profile('h4real', 'admin', true);
      UserSessionStore.setUser({
        id: 'u-123',
        username: 'h4real',
        role: 'ADMIN',
        isOwner: true
      });

      const html = accountHeader(controller);
      expect(html).toContain('h4real');
      expect(html).toContain('OWNER · ADMIN');
      expect(html).toContain('data-action="quick-logout"');
      expect(html).toContain('Abmelden');
      expect(html).not.toContain('data-action="open-login-modal"');
    });

    it('displays username and Logout option for regular logged-in users', () => {
      controller.state = 'authenticated';
      controller.profile = profile('ArthurMorgan', 'user', false);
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
    it('keeps unpublished Live Ops and Ads-Management out of the admin dashboard', () => {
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

      expect(html).not.toContain('data-card="live-ops"');
      expect(html).not.toContain('data-action="admin-tool-liveops"');

      expect(html).not.toContain('data-action="admin-tool-ads"');
    });

    it('keeps unpublished Live Ops and Ads-Management out of the owner dashboard', () => {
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

      expect(html).not.toContain('data-card="live-ops"');
      expect(html).not.toContain('data-action="admin-tool-liveops"');
      expect(html).not.toContain('data-action="admin-tool-ads"');
    });

    it('adminLiveOpsView blocks non-owner with access denied banner', () => {
      const lockedHtml = adminLiveOpsView(false);
      expect(lockedHtml).toContain('[Zugriff verweigert] Owner-Tag erforderlich');
      expect(lockedHtml).toContain('ausschließlich für Administratoren mit verifiziertem Owner-Tag freigegeben');

      const activeHtml = adminLiveOpsView(true);
      expect(activeHtml).toContain('Live-Ops &amp; Telemetrie');
      expect(activeHtml).toContain('Die Live-Daten und Datenbankbearbeitung sind noch nicht angeschlossen');
      expect(activeHtml).not.toContain('[Zugriff verweigert]');
    });

    it('adminAdsView blocks non-owner with access denied banner', () => {
      const lockedHtml = adminAdsView(false);
      expect(lockedHtml).toContain('[Zugriff verweigert] Owner-Tag erforderlich');
      expect(lockedHtml).toContain('ausschließlich für Administratoren mit verifiziertem Owner-Tag freigegeben');

      const activeHtml = adminAdsView(true);
      expect(activeHtml).toContain('Ads-Management');
      expect(activeHtml).toContain('Planung und Umsetzung folgen später');
      expect(activeHtml).not.toContain('[Zugriff verweigert]');
    });
  });
});
