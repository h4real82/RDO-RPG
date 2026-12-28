// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startAppShell } from './AppShell';
import { EditorAccessController } from './EditorAccessController';
import { bootstrapGame } from '../game/bootstrap';
import { UserSessionStore } from './UserSessionStore';

vi.mock('../game/bootstrap', () => ({ bootstrapGame: vi.fn() }));

describe('AppShell Login Modal & Universal Placeholders', () => {
  let root: HTMLElement;
  let cleanup: (() => void) | undefined;

  beforeEach(() => {
    root = document.createElement('div');
    document.body.append(root);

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
    EditorAccessController.setShared(null);
    UserSessionStore.setUser(null);
    window.history.replaceState(null, '', '/');
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('loads the server profile and save list before launching a new Singleplayer world', async () => {
    const bootstrap = vi.mocked(bootstrapGame);
    const revision = { id:'revision-one', profileId:'profile-one', number:1, baseRevision:'sha256:base', configRevision:'sha256:config',
      content:{kind:'base-only',manifestUrl:'/runtime/valentine/verified-scene/rdo_world_manifest.json',manifestSha256:'a'.repeat(64),publishedRevisions:{}}, createdAt:'2026-11-26T00:00:00.000Z' };
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url=String(input);
      if(url.endsWith('/session-profiles/default/singleplayer'))return Response.json({profile:{id:'profile-one',name:'Standard',revision}});
      if(url.endsWith('/game-saves/singleplayer'))return Response.json({saves:[]});
      if(url.endsWith('/auth/capabilities'))return Response.json({accounts:true});
      if(url.endsWith('/me'))return new Response(null,{status:401});
      return new Response(null,{status:404});
    }));
    bootstrap.mockReturnValue({
      ready: new Promise(() => {}),
      setPixelRatioCap: vi.fn(),
      closeInteractionMenu: vi.fn(),
      resetToRoad: vi.fn(),
      capturePlayerState: vi.fn(),
      dispose: vi.fn(),
    });
    cleanup = startAppShell(root);

    root.querySelector<HTMLButtonElement>('button[data-action="modes"]')?.click();
    await vi.waitFor(()=>expect(root.querySelector<HTMLButtonElement>('button[data-action="new-solo"]')?.disabled).toBe(false));
    root.querySelector<HTMLButtonElement>('button[data-action="new-solo"]')?.click();
    await vi.waitFor(()=>expect(root.querySelector('button[data-action="launch-solo"]')).not.toBeNull());
    root.querySelector<HTMLButtonElement>('button[data-action="launch-solo"]')?.click();

    await vi.waitFor(()=>expect(bootstrap).toHaveBeenCalledOnce());
    expect(bootstrap).toHaveBeenCalledWith(expect.any(HTMLElement), expect.objectContaining({
      runtimeOptions: expect.objectContaining({ newGame: true, profileRevision: revision }),
    }));
  });

  it('renders universal placeholders in login modal without personal identifiers', async () => {
    cleanup = startAppShell(root);
    await new Promise((r) => setTimeout(r, 20));

    // Open login modal
    const loginTrigger = root.querySelector<HTMLButtonElement>('button[data-action="open-login-modal"]');
    expect(loginTrigger).not.toBeNull();
    loginTrigger?.click();
    await new Promise((r) => setTimeout(r, 20));

    // Verify modal inputs exist
    const identifierInput = root.querySelector<HTMLInputElement>('#modal-login-identifier');
    const passwordInput = root.querySelector<HTMLInputElement>('#modal-login-password');

    expect(identifierInput).not.toBeNull();
    expect(passwordInput).not.toBeNull();

    // Check universal placeholder text
    expect(identifierInput?.placeholder).toBe('E-Mail-Adresse oder Benutzername');
    expect(passwordInput?.placeholder).toBe('Passwort');

    // Ensure hardcoded personal hints are not present
    expect(identifierInput?.placeholder).not.toContain('h4real');
    expect(identifierInput?.placeholder).not.toContain('h4real82@gmail.com');

    // Verify 1:1 FigCraft 2-column Ledger Modal structure and tab switching
    expect(root.querySelector('.app-auth-ledger-modal')).not.toBeNull();
    root.querySelector<HTMLButtonElement>('button[data-action="auth-tab-register"]')?.click();
    await new Promise((r) => setTimeout(r, 10));
    expect(root.querySelector('#modal-reg-name')).not.toBeNull();
    expect(root.querySelector('#modal-reg-pw2')).not.toBeNull();

    root.querySelector<HTMLButtonElement>('button[data-action="auth-tab-login"]')?.click();
    await new Promise((r) => setTimeout(r, 10));
    expect(root.querySelector('[data-action="auth-tab-forgot"]')).toBeNull();
    expect(root.querySelector('#modal-forgot-email')).toBeNull();

    const currentTrigger = () => root.querySelector<HTMLButtonElement>('[data-action="open-login-modal"]');
    const loginInput = root.querySelector<HTMLInputElement>('#modal-login-identifier');
    loginInput?.focus();
    loginInput?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(root.querySelector('.app-auth-ledger-modal')).toBeNull();
    expect(document.activeElement).toBe(currentTrigger());

    currentTrigger()?.click();
    root.querySelector<HTMLButtonElement>('button[data-action="close-login-modal"]')?.click();
    await new Promise((r) => setTimeout(r, 25));
    expect(root.querySelector('.app-auth-ledger-modal')).toBeNull();
    expect(document.activeElement).toBe(currentTrigger());

    // Verify Einstellungen FigCraft card wrapper
    root.querySelector<HTMLButtonElement>('button[data-action="settings"]')?.click();
    await new Promise((r) => setTimeout(r, 10));
    expect(root.querySelector('.app-settings-card .app-settings')).not.toBeNull();
  });

  it('keeps the system menu control hidden in the main menu', async () => {
    cleanup = startAppShell(root);
    await new Promise((r) => setTimeout(r, 20));
    const menu = root.querySelector<HTMLButtonElement>('.app-system-toggle');
    expect(menu).not.toBeNull();
    expect(menu?.hidden).toBe(true);
    expect(root.querySelector('[data-action="main-menu"]')).toBeNull();
  });

  it('waits for server-confirmed permission on the direct administration route', async () => {
    UserSessionStore.setUser({ id: 'local-session', username: 'Local session', role: 'ADMIN', isOwner: true });
    window.history.replaceState(null, '', '/?view=app-concept&screen=admin');
    const request = vi.spyOn(window, 'fetch').mockImplementation(async input =>
      String(input).endsWith('/auth/capabilities')
        ? Response.json({ accounts: true })
        : new Response(null, { status: 401 })
    );
    cleanup = startAppShell(root);
    await vi.waitFor(() => expect(request).toHaveBeenCalledWith('/api/me', expect.anything()));
    expect(root.querySelector('#admin-scene-mount')).toBeNull();
  });

  it('shows the owner administration panel with server session profiles and no miniature renderer',async()=>{
    const profile={id:'owner-1',displayName:'H4real82',role:'owner',isOwner:true,coins:'123',inventory:[],discord:null};
    vi.stubGlobal('fetch',vi.fn(async(input:RequestInfo|URL)=>{
      const url=String(input);
      if(url.endsWith('/auth/capabilities'))return Response.json({accounts:true});
      if(url.endsWith('/api/me'))return Response.json({profile});
      if(url.endsWith('/api/session-profiles'))return Response.json({profiles:[{id:'profile-1',name:'Session_Profil_Random',revision:{id:'rev-1'}}],defaults:{singleplayer:'profile-1',multiplayer:'profile-1',discord:'profile-1'}});
      return new Response(null,{status:404});
    }));
    cleanup=startAppShell(root);
    await vi.waitFor(()=>expect(root.querySelector('button[data-action="admin"]')).not.toBeNull());
    root.querySelector<HTMLButtonElement>('button[data-action="admin"]')?.click();
    await vi.waitFor(()=>expect(root.querySelector('#session-admin-title')?.textContent).toBe('Session_Profil_Random'));
    expect(root.querySelector('#admin-scene-mount')).toBeNull();
    expect(root.querySelectorAll('[data-assign-mode]')).toHaveLength(3);
    expect(root.textContent).toContain('World-Editor');
    expect(root.querySelector('[data-action="admin-launch-worldeditor"]')).toBeNull();
  });

  it('does not render an admin menu from cached roles while the server session is unavailable', async () => {
    UserSessionStore.setUser({ id: 'cached-admin', username: 'h4real82', role: 'ADMIN', isOwner: true });
    vi.spyOn(window, 'fetch').mockResolvedValue(new Response(null, { status: 503 }));
    cleanup = startAppShell(root);
    await vi.waitFor(() => expect(root.querySelector('[data-action="admin"]')).toBeNull());
    expect(root.querySelector('[data-action="admin"]')).toBeNull();
  });

  it('renders Anleitung & Minigames dynamically and switches detail panel on click', async () => {
    cleanup = startAppShell(root);
    root.querySelector<HTMLButtonElement>('button[data-action="activities"]')?.click();
    await vi.waitFor(() => expect(root.querySelectorAll('button[data-action="select-minigame"]').length).toBeGreaterThanOrEqual(15));
    expect(root.textContent).toContain('Radiosender abspielen');
    expect(root.textContent).toContain('Kino-Zelt');
    const kartBtn = root.querySelector<HTMLButtonElement>('button[data-minigame-id="valentine-kart"]');
    expect(kartBtn).not.toBeNull();
    expect(kartBtn?.textContent).toContain('In Vorbereitung');
    expect(root.textContent).toContain('Schnautz 31');
    expect(root.textContent).not.toContain('Schnautz / Schwimmen 31');
    kartBtn?.click();
    await vi.waitFor(() => expect(root.querySelector('.app-minigame-detail')?.textContent).toContain('Valentine Kart'));
    expect(root.querySelector('.app-minigame-detail')?.textContent).toContain('In Vorbereitung');
  });

  it('renders Projektstand dynamically from project-status.json and opens Admin tools in fullscreen', async () => {
    const profile = { id: 'owner-2', displayName: 'H4real82', role: 'owner', isOwner: true, coins: '500', inventory: [], discord: null };
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/auth/capabilities')) return Response.json({ accounts: true });
      if (url.endsWith('/api/me')) return Response.json({ profile });
      if (url.endsWith('/api/session-profiles')) return Response.json({ profiles: [{ id: 'p-1', name: 'Valentine_Main', revision: { id: 'rev-1' } }], defaults: { singleplayer: 'p-1', multiplayer: 'p-1', discord: 'p-1' } });
      return new Response(null, { status: 404 });
    }));
    cleanup = startAppShell(root);
    root.querySelector<HTMLButtonElement>('button[data-action="status"]')?.click();
    await vi.waitFor(() => expect(root.querySelector('.app-status-open')?.textContent).toContain('H4R-244'));
    expect(root.querySelectorAll('.app-progress-fill').length).toBeGreaterThanOrEqual(5);

    await vi.waitFor(() => expect(root.querySelector('button[data-action="admin"]')).not.toBeNull());
    root.querySelector<HTMLButtonElement>('button[data-action="admin"]')?.click();
    await vi.waitFor(() => expect(root.querySelector('#session-admin-title')?.textContent).toBe('Valentine_Main'));
    root.querySelector<HTMLButtonElement>('button[data-action="admin-tool-worldeditor"]')?.click();
    await vi.waitFor(() => expect(root.querySelector('.app-admin-fullscreen')).not.toBeNull());
    expect(root.querySelector('.app-ledger-nav')).toBeNull();
    expect(root.querySelector('.app-admin-fullscreen-meta')?.textContent).toContain('Valentine_Main');
  });

  it('opens the slide-in Shortcuts panel, shows fixed keys, blocks conflicts, and saves free keys', async () => {
    cleanup = startAppShell(root);
    root.querySelector<HTMLButtonElement>('button[data-action="settings"]')?.click();
    await vi.waitFor(() => expect(root.querySelector('button[data-action="open-shortcuts"]')).not.toBeNull());

    const trigger = root.querySelector<HTMLButtonElement>('button[data-action="open-shortcuts"]')!;
    expect(trigger.textContent).toContain('Shortcuts');
    expect(root.querySelector('.app-settings-stage')?.getAttribute('data-panel')).toBe('general');

    trigger.click();
    await vi.waitFor(() => expect(root.querySelector('.app-settings-stage')?.getAttribute('data-panel')).toBe('shortcuts'));
    expect(root.querySelector('button[data-action="close-shortcuts"]')?.textContent?.trim()).toBe('<');

    // Toggle fixed game keys viewer
    root.querySelector<HTMLButtonElement>('button[data-action="toggle-fixed-keys"]')?.click();
    await vi.waitFor(() => expect(root.querySelector('.app-fixed-keys-panel')).not.toBeNull());
    expect(root.querySelector('.app-fixed-keys-panel')?.textContent).toContain('Leertaste');
    expect(root.querySelector('.app-fixed-keys-panel')?.textContent).toContain('Shift');

    // Escape first closes fixed keys panel
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await vi.waitFor(() => expect(root.querySelector('.app-fixed-keys-panel')).toBeNull());
    expect(root.querySelector('.app-settings-stage')?.getAttribute('data-panel')).toBe('shortcuts');

    // Capture a conflicting/fixed key (W) -> must be rejected
    root.querySelector<HTMLButtonElement>('button[data-shortcut-capture="tactical.openBriefing"]')?.click();
    await vi.waitFor(() => expect(root.querySelector('.app-shortcut-keybtn.is-capturing')).not.toBeNull());
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'w', code: 'KeyW' }));
    await vi.waitFor(() => expect(root.querySelector('.app-shortcut-feedback.is-error')).not.toBeNull());
    expect(root.querySelector('.app-shortcut-feedback.is-error')?.textContent).toContain('feste Spieltaste');

    // Capture a free key (N) -> must be saved
    root.querySelector<HTMLButtonElement>('button[data-shortcut-capture="tactical.toggleHud"]')?.click();
    await vi.waitFor(() => expect(root.querySelector('.app-shortcut-keybtn.is-capturing')).not.toBeNull());
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', code: 'KeyN' }));
    await vi.waitFor(() => expect(root.querySelector('.app-shortcut-feedback.is-ok')?.textContent).toContain('N'));

    // Back button '<' rolls back to general settings panel
    root.querySelector<HTMLButtonElement>('button[data-action="close-shortcuts"]')?.click();
    await vi.waitFor(() => expect(root.querySelector('.app-settings-stage')?.getAttribute('data-panel')).toBe('general'));
  });
});
