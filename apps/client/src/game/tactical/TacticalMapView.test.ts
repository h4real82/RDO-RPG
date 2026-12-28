// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_HUD_MINIMAP_SETTINGS } from '../../app/AppSettings';
import { TacticalMapView } from './TacticalMapView';

let view: TacticalMapView | undefined;
afterEach(() => {
  view?.dispose();
  document.body.replaceChildren();
});

function fixture() {
  const root = document.createElement('main');
  const canvas = root.appendChild(document.createElement('canvas'));
  document.body.append(root);
  let available = true;
  const capture = vi.fn();
  const pan = vi.fn();
  const orbit = vi.fn();
  const resetView = vi.fn();
  const zoom = vi.fn();
  const routeAt = vi.fn();
  const applyPreset = vi.fn(() => ({
    sectors: true, buildings: true, editorObjects: true, rooms: true,
    heatmap: false, players: true, npcs: true, minigames: true, events: true,
  }));
  view = new TacticalMapView(root, canvas, {
    canOpen: () => available,
    capture,
    pan,
    orbit,
    resetView,
    zoom,
    pick: vi.fn(),
    routeAt,
    toggleLayer: vi.fn(),
    applyPreset,
    readHudSettings: () => DEFAULT_HUD_MINIMAP_SETTINGS,
  });
  return { root, canvas, capture, pan, orbit, resetView, zoom, routeAt, view, disable: () => { available = false; } };
}

const key = (k: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));

describe('Valentine tactical overlay', () => {
  it('defaults to hidden opt-in HUD minimap without any open button or keybind hint', () => {
    const { root } = fixture();
    expect(root.querySelector('[data-tactical-open]')).toBeNull();
    expect(root.querySelector('[data-hud-enabled="false"]')).not.toBeNull();
    expect(root.querySelector('[data-hud-shape="rounded-rect"]')).not.toBeNull();
    expect(root.querySelector('[data-hud-position="bottom-left"]')).not.toBeNull();
  });

  it('opens with M, rotates with Q/E, resets with N, takes priority over game handlers and closes on Escape', () => {
    const { view, capture, pan, orbit, resetView } = fixture();
    const game = vi.fn();
    window.addEventListener('keydown', game);
    try {
      key('m');
      expect(view.isOpen).toBe(true);
      expect(capture).toHaveBeenCalledOnce();
      expect(document.activeElement?.hasAttribute('data-tactical-close')).toBe(true);
      key('ArrowRight');
      expect(pan).toHaveBeenCalledWith(42, 0);
      key('q');
      expect(orbit).toHaveBeenCalledWith(-0.14, 0);
      key('e');
      expect(orbit).toHaveBeenCalledWith(0.14, 0);
      key('n');
      expect(resetView).toHaveBeenCalledOnce();
      key('w');
      key('Escape');
      expect(game).not.toHaveBeenCalled();
      expect(view.isOpen).toBe(false);
    } finally { window.removeEventListener('keydown', game); }
  });

  it('checks modal availability, publishes reduced motion and handles graphics loss', () => {
    const { root, canvas, view, disable } = fixture();
    key('m');
    expect(view.isOpen).toBe(true);
    view.setReducedMotion(true);
    expect(root.querySelector('[data-reduced-motion="true"]')).not.toBeNull();
    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
    expect(view.graphicsLost).toBe(true);
    expect(root.querySelector('[role=status]')?.textContent).toContain('Grafik');
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(view.graphicsLost).toBe(false);
    view.close();
    disable();
    key('m');
    expect(view.isOpen).toBe(false);
  });

  it('removes its UI and listeners on disposal', () => {
    const { root, view, capture } = fixture();
    key('m');
    view.dispose();
    key('m');
    expect(capture).toHaveBeenCalledOnce();
    expect(root.children).toHaveLength(1);
    expect(view.isOpen).toBe(false);
  });
});
