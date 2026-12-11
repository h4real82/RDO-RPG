// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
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
  const zoom = vi.fn();
  view = new TacticalMapView(root, canvas, {
    canOpen: () => available, capture, pan, zoom, pick: vi.fn(), toggleLayer: vi.fn(),
  });
  const button = root.querySelector<HTMLButtonElement>('[data-tactical-open]')!;
  return { root, canvas, button, capture, pan, zoom, view, disable: () => { available = false; } };
}

const key = (key: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

describe('Valentine tactical overlay', () => {
  it('captures gameplay until Escape, takes priority over game handlers and restores focus', () => {
    const { button, view, capture, pan } = fixture();
    const game = vi.fn();
    window.addEventListener('keydown', game);
    try {
      button.focus();
      button.click();
      expect(view.isOpen).toBe(true);
      expect(capture).toHaveBeenCalledOnce();
      expect(document.activeElement?.hasAttribute('data-tactical-close')).toBe(true);
      key('ArrowRight');
      expect(pan).toHaveBeenCalledWith(42, 0);
      key('w');
      key('Escape');
      expect(game).not.toHaveBeenCalled();
      expect(view.isOpen).toBe(false);
      expect(document.activeElement).toBe(button);
    } finally { window.removeEventListener('keydown', game); }
  });

  it('checks modal availability, publishes reduced motion and handles graphics loss', () => {
    const { root, canvas, view, disable } = fixture();
    key('l');
    expect(view.isOpen).toBe(true);
    view.setReducedMotion(true);
    expect(root.querySelector('[data-tactical-motion=reduced]')).not.toBeNull();
    canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
    expect(view.graphicsLost).toBe(true);
    expect(root.querySelector('[role=status]')?.textContent).toContain('Grafik');
    canvas.dispatchEvent(new Event('webglcontextrestored'));
    expect(view.graphicsLost).toBe(false);
    view.close();
    disable();
    key('l');
    expect(view.isOpen).toBe(false);
  });

  it('removes its UI and listeners on disposal', () => {
    const { root, view, capture } = fixture();
    key('l');
    view.dispose();
    key('l');
    expect(capture).toHaveBeenCalledOnce();
    expect(root.children).toHaveLength(1);
    expect(view.isOpen).toBe(false);
  });
});
