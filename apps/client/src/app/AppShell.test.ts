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
    vi.restoreAllMocks();
  });

  it('requests a new town simulation when launching Singleplayer from the start menu', () => {
    const bootstrap = vi.mocked(bootstrapGame);
    bootstrap.mockReturnValue({
      ready: new Promise(() => {}),
      capturePlayerState: vi.fn(),
      setPixelRatioCap: vi.fn(),
      closeInteractionMenu: vi.fn(),
      resetToRoad: vi.fn(),
      dispose: vi.fn(),
    });
    cleanup = startAppShell(root);

    for (const action of ['modes', 'start', 'launch-solo']) {
      const button = root.querySelector<HTMLButtonElement>(`button[data-action="${action}"]`);
      expect(button).not.toBeNull();
      button?.click();
    }

    expect(bootstrap).toHaveBeenCalledOnce();
    expect(bootstrap).toHaveBeenCalledWith(expect.any(HTMLElement), expect.objectContaining({
      runtimeOptions: expect.objectContaining({ newGame: true }),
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
});
