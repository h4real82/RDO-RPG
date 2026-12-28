// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startAppShell } from './AppShell';

describe('AppShell Editor Navigation Guards', () => {
  let root: HTMLElement;
  let cleanup: (() => void) | undefined;

  beforeEach(() => {
    root = document.createElement('div');
    document.body.append(root);

    // Mock window.matchMedia if not present
    if (!window.matchMedia) {
      window.matchMedia = vi.fn().mockImplementation((query) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      }));
    }
  });

  afterEach(() => {
    cleanup?.();
    cleanup = undefined;
    root.remove();
    document.body.replaceChildren();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('keeps the admin editor unavailable to guests, including through a forged menu action', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ accounts: false })));
    cleanup = startAppShell(root);
    expect(root.querySelector('[data-action="admin"]')).toBeNull();
    const attemptedEntry = document.createElement('button');
    attemptedEntry.dataset.action = 'admin-tool-worldeditor';
    root.querySelector('.app-overlay')?.append(attemptedEntry);
    expect(attemptedEntry.isConnected).toBe(true);
    attemptedEntry.click();
    expect(root.querySelector('.app-admin-fullscreen')).toBeNull();
  });

  it.each([true, false])('opens the World-Editor asset list (eligible asset present: %s)', async (eligible) => {
    const profile = { id: 'editor', displayName: 'Editor', role: 'admin', isOwner: false, coins: '5000', inventory: [], discord: null };
    const fetchMock = vi.fn(async (input: RequestInfo | URL, _options?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/auth/capabilities')) return Response.json({ accounts: true });
      if (url.endsWith('/api/me')) return Response.json({ profile });
      if (url.endsWith('/api/admin/assets?status=active')) return Response.json({ assets: [
        { name: 'Entwurf', status: 'draft', modelPath: '/runtime/draft.glb', gameplayProperties: { environment: 'outdoor' } },
        { name: 'Innenobjekt', status: 'active', modelPath: '/runtime/indoor.glb', gameplayProperties: { environment: 'interior' } },
        { name: 'Fehlende Datei', status: 'active', modelPath: null, gameplayProperties: { environment: 'outdoor' } },
        ...(eligible ? [{ name: 'Laterne', status: 'active', modelPath: '/runtime/lamp.glb', gameplayProperties: { environment: 'outdoor' } }] : []),
      ] });
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);
    cleanup = startAppShell(root);
    const admin = () => root.querySelector<HTMLButtonElement>('[data-action="admin"]');
    await vi.waitFor(() => expect(admin()).not.toBeNull());
    admin()?.click();
    const weLink = root.querySelector<HTMLAnchorElement>('[data-action="admin-tool-worldeditor"]');
    expect(weLink?.getAttribute('href')).toContain('/world-editor.html?profile=');
    expect(weLink?.getAttribute('target')).toBe('_blank');
    expect(weLink?.getAttribute('rel')).toBe('noopener noreferrer');
    cleanup();
    cleanup = undefined;
    window.history.replaceState({}, '', '/?view=app-concept&screen=admin-worldeditor');
    cleanup = startAppShell(root);
    await vi.waitFor(() => expect(root.querySelector('[data-world-editor] details')).not.toBeNull());
    const panel = root.querySelector<HTMLDetailsElement>('[data-world-editor] details');
    expect(panel?.querySelector('summary')?.textContent).toBe('Assets');
    expect(panel?.open).toBe(true);
    await vi.waitFor(() => expect(root.querySelector('[data-world-assets]')?.textContent)
      .toBe(eligible ? 'Laterne' : 'Keine freigegebenen Außenbereich-Assets.'));
    const catalogCalls = fetchMock.mock.calls.filter(([url]) => String(url).includes('/api/admin/assets?status=active'));
    expect(catalogCalls.length).toBeGreaterThan(0);
    for (const [url, options] of catalogCalls) {
      expect([url, options?.method ?? 'GET']).toEqual(['/api/admin/assets?status=active', 'GET']);
    }
  });

  it('opens the editor asset studio and preserves the static logic preview', async () => {
    const profile = { id: 'editor', displayName: 'Editor', role: 'admin', isOwner: false, coins: '5000', inventory: [], discord: null };
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/auth/capabilities')) return Response.json({ accounts: true });
      if (url.endsWith('/api/me')) return Response.json({ profile });
      if (url.endsWith('/api/admin/editor-assets/refresh')) return Response.json({ assets: [{
        id: 'ag:lamp', name: 'Straßenlampe', category: 'prop', environment: 'unknown',
        status: 'draft', revision: 'r1', url: null, productionUrl: null, releaseReady: false,
        lods: [0, 1, 2, 3].map(level => ({ id: 'lamp-' + level, level, url: null, status: 'draft', verified: true })),
      }, {
        id: 'ag:conflict', name: 'Konflikt', category: 'prop', environment: 'outdoor',
        status: 'draft', revision: 'r2', url: null, productionUrl: null, releaseReady: false,
        issue: 'conflicting_lods',
        lods: [0, 2].map(level => ({ id: 'conflict-' + level, level, url: null, status: 'draft', verified: true })),
      }] });
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal('fetch', fetchMock);
    cleanup = startAppShell(root);
    await vi.waitFor(() => expect(root.querySelector('[data-action="admin"]')).not.toBeNull());
    root.querySelector<HTMLButtonElement>('[data-action="admin"]')?.click();

    const assetLink = root.querySelector<HTMLAnchorElement>('[data-action="admin-tool-assets"]');
    expect(assetLink).not.toBeNull();
    expect(assetLink?.getAttribute('target')).toBe('_blank');
    expect(assetLink?.getAttribute('href')).toContain('/assets.html');

    cleanup?.();
    window.history.replaceState(null, '', '/?view=app-concept&screen=admin-assets-preview');
    cleanup = startAppShell(root);
    await vi.waitFor(() => expect(root.querySelectorAll('[data-asset-select]')).toHaveLength(2));
    expect(root.querySelectorAll('[data-asset-lod]')).toHaveLength(4);
    expect(root.querySelector('[data-editor-asset-details]')?.textContent).toContain('Datei geprüft');
    expect(root.querySelector<HTMLButtonElement>('[data-asset-approval]')?.disabled).toBe(true);
    root.querySelector<HTMLButtonElement>('[data-asset-lod="lamp-2"]')?.click();
    expect(root.querySelector('[data-asset-lod="lamp-2"]')?.getAttribute('aria-pressed')).toBe('true');

    root.querySelector<HTMLButtonElement>('[data-asset-select="ag:conflict"]')?.click();
    const details = root.querySelector('[data-editor-asset-details]');
    expect(details?.textContent).toContain('Fehlende LOD-Stufen: 1, 3');
    expect(details?.textContent).toContain('Widersprüchliche LOD-Zuordnung');
    expect(root.querySelector<HTMLButtonElement>('[data-asset-approval]')?.disabled).toBe(true);

    root.querySelector<HTMLButtonElement>('.app-admin-fullscreen-bar [data-action="admin"]')?.click();
    root.querySelector<HTMLButtonElement>('[data-action="admin-tool-logic"]')?.click();
    expect(root.querySelector('.app-admin-logic-preview')).not.toBeNull();
    expect(Array.from(root.querySelectorAll('.app-admin-logic-preview .app-admin-empty-panel h2'), heading => heading.textContent)).toEqual([
      'Grundeigenschaften der Karte', 'Aktive Minigames & Interaktionseigenschaften', 'Karten-Assets & Zuweisungen', 'Szenen-Skripte'
    ]);
    expect(fetchMock.mock.calls.some(([input]) => /\/api\/admin\/logic/.test(String(input)))).toBe(false);
  });

  it('keeps admin dashboard actions attached to their intended tool cards', async () => {
    const profile = { id: 'editor', displayName: 'Editor', role: 'admin', isOwner: false, coins: '5000', inventory: [], discord: null };
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/auth/capabilities')) return Response.json({ accounts: true });
      if (url.endsWith('/api/me')) return Response.json({ profile });
      return new Response(null, { status: 404 });
    }));
    cleanup = startAppShell(root);
    await vi.waitFor(() => expect(root.querySelector('[data-action="admin"]')).not.toBeNull());
    root.querySelector<HTMLButtonElement>('[data-action="admin"]')?.click();
    expect(root.querySelector('[data-card="worldeditor"] [data-action="admin-tool-worldeditor"]')).not.toBeNull();
    expect(root.querySelector('[data-card="asset-manager"] [data-action="admin-tool-assets"]')).not.toBeNull();
    expect(root.querySelector('[data-card="logic-console"] [data-action="admin-tool-logic"]')).not.toBeNull();
    expect(root.querySelector('[data-card="dashboard"] [data-action="admin-tool-dashboard"]')).toBeNull();
    expect(root.querySelector('[data-card="logic-console"] [data-action="admin-tool-dashboard"]')).toBeNull();
    expect(root.querySelector('[data-card="logic-console"] [data-action="admin-tool-assets-live"]')).toBeNull();
  });

  it('does not expose admin screens from an unauthenticated deep link', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ accounts: false })));
    const original = window.location.href;
    window.history.replaceState(null, '', '/?view=app-concept&screen=admin-assets-preview');
    cleanup = startAppShell(root);
    await vi.waitFor(() => expect(root.querySelector('.app-admin-fullscreen')).toBeNull());
    expect(root.querySelector('.app-admin-hub')).toBeNull();
    window.history.replaceState(null, '', original);
  });
});
