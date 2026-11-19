// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startAppShell } from './AppShell';
import { EditorAccessController } from './EditorAccessController';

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
    EditorAccessController.setShared(null);
    vi.restoreAllMocks();
  });

  it('does NOT render Welteditor button for guests with canAccessEditor=false', async () => {
    const mockAccess = new EditorAccessController();
    mockAccess.canAccessEditor = false;
    mockAccess.highestRole = 'guest';
    EditorAccessController.setShared(mockAccess);

    cleanup = startAppShell(root);
    await new Promise((r) => setTimeout(r, 10));

    const editorBtn = root.querySelector('button[data-action="world-editor"]');
    expect(editorBtn).toBeNull();
  });

  it('renders Welteditor button in navigation when canAccessEditor=true', async () => {
    const mockAccess = new EditorAccessController();
    mockAccess.canAccessEditor = true;
    mockAccess.highestRole = 'decorator';
    vi.spyOn(mockAccess, 'load').mockImplementation(async () => null);
    EditorAccessController.setShared(mockAccess);

    cleanup = startAppShell(root);
    await new Promise((r) => setTimeout(r, 10));

    const editorBtn = root.querySelector('button[data-action="world-editor"]');
    expect(editorBtn).not.toBeNull();
    expect(editorBtn?.textContent).toContain('Welteditor');
  });
});
