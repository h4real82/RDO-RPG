// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Darts301 } from './Darts301';

// Mock WebGL and Three.js DartsScene if needed
vi.mock('./DartsScene', () => {
  return {
    DartsScene: class {
      renderer = {
        domElement: document.createElement('canvas'),
        dispose: vi.fn(),
      };
      cursor = { position: { set: vi.fn() }, visible: true };
      hand = { rotation: { x: 0 }, visible: true };
      darts = { add: vi.fn() };
      throwTime = null;
      throwPower = 50;
      strength = 50;
      charging = false;
      point = vi.fn().mockReturnValue({ x: 0, y: 0 });
      makeDart = vi.fn().mockReturnValue({ visible: false, position: { set: vi.fn() } });
      clearDarts = vi.fn();
      render = vi.fn();
      dispose = vi.fn();
    },
  };
});

describe('Darts301 Input Guards and Lifecycle', () => {
  let parent: HTMLDivElement;

  beforeEach(() => {
    parent = document.createElement('div');
    document.body.append(parent);
  });

  afterEach(() => {
    parent.remove();
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  it('renders a modal dialog with role="dialog" and aria-modal="true"', () => {
    const darts = new Darts301(parent);
    darts.open();
    expect(darts.isOpen).toBe(true);
    const panel = parent.querySelector('.darts301');
    expect(panel).not.toBeNull();
    expect(panel?.getAttribute('role')).toBe('dialog');
    expect(panel?.getAttribute('aria-modal')).toBe('true');
    darts.dispose();
  });

  it('ignores keydown when Ctrl, Alt, or Meta is held', () => {
    const darts = new Darts301(parent);
    darts.open();

    for (const modifier of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }]) {
      const tabEvent = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true, ...modifier });
      document.dispatchEvent(tabEvent);
      expect(tabEvent.defaultPrevented).toBe(false);

      const escEvent = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, ...modifier });
      document.dispatchEvent(escEvent);
      expect(escEvent.defaultPrevented).toBe(false);
    }

    darts.dispose();
  });

  it('ignores keydown if default is already prevented', () => {
    const darts = new Darts301(parent);
    darts.open();

    const escEvent = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    escEvent.preventDefault();
    document.dispatchEvent(escEvent);

    const panel = parent.querySelector('.darts301')!;
    const menuEl = panel.querySelector('.darts301__menu') as HTMLElement;
    expect(menuEl.hidden).toBe(true);

    darts.dispose();
  });

  it('ignores keydown if target is detached', () => {
    const darts = new Darts301(parent);
    darts.open();

    const detached = document.createElement('div');
    const escEvent = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    Object.defineProperty(escEvent, 'target', { value: detached });
    document.dispatchEvent(escEvent);

    const panel = parent.querySelector('.darts301')!;
    const menuEl = panel.querySelector('.darts301__menu') as HTMLElement;
    expect(menuEl.hidden).toBe(true);

    darts.dispose();
  });

  it('handles leave and resume via Escape key', () => {
    const darts = new Darts301(parent);
    darts.open();

    const panel = parent.querySelector('.darts301')!;
    const menuEl = panel.querySelector('.darts301__menu') as HTMLElement;
    expect(menuEl.hidden).toBe(true);

    // First Escape opens confirmation menu
    const esc1 = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.dispatchEvent(esc1);
    expect(esc1.defaultPrevented).toBe(true);
    expect(menuEl.hidden).toBe(false);

    // Second Escape resumes game
    const esc2 = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.dispatchEvent(esc2);
    expect(esc2.defaultPrevented).toBe(true);
    expect(menuEl.hidden).toBe(true);

    darts.dispose();
  });

  it('restores focus to previous activeElement on dispose', () => {
    const prior = document.createElement('button');
    parent.append(prior);
    prior.focus();
    expect(document.activeElement).toBe(prior);

    const darts = new Darts301(parent);
    darts.open();
    expect(darts.isOpen).toBe(true);

    darts.dispose();
    expect(darts.isOpen).toBe(false);
    expect(document.activeElement).toBe(prior);
  });
});

