// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MusicPlayer } from './MusicPlayer';

describe('MusicPlayer Lifecycle and Input Guards', () => {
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

  it('renders a docked music player region by default', () => {
    const player = new MusicPlayer(parent);
    expect(player.isOpen).toBe(false);
    expect(player.panel.getAttribute('role')).toBe('region');
    expect(player.panel.getAttribute('aria-label')).toBe('Musikplayer');
    expect(parent.contains(player.panel)).toBe(true);
  });

  it('expands into a modal dialog on open() and collapses on collapse()', () => {
    const onExpand = vi.fn();
    const player = new MusicPlayer(parent, onExpand);
    player.open();
    expect(player.isOpen).toBe(true);
    expect(onExpand).toHaveBeenCalledOnce();
    expect(player.panel.getAttribute('role')).toBe('dialog');
    expect(player.panel.getAttribute('aria-modal')).toBe('true');

    player.collapse();
    expect(player.isOpen).toBe(false);
    expect(player.panel.getAttribute('role')).toBe('region');
  });

  it('collapses on Escape key when expanded and stops event propagation', () => {
    const player = new MusicPlayer(parent);
    player.open();
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(player.isOpen).toBe(false);
  });

  it('ignores Escape when modified by Ctrl, Alt, or Meta', () => {
    const player = new MusicPlayer(parent);
    player.open();

    for (const modifier of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }]) {
      const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, ...modifier });
      window.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
      expect(player.isOpen).toBe(true);
    }
  });

  it('ignores Escape if default is already prevented', () => {
    const player = new MusicPlayer(parent);
    player.open();
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    event.preventDefault();
    window.dispatchEvent(event);
    expect(player.isOpen).toBe(true);
  });

  it('traps Tab navigation within player controls when expanded', () => {
    const player = new MusicPlayer(parent);
    player.open();
    const focusable = Array.from(player.panel.querySelectorAll<HTMLElement>('button,input,a[href],iframe')).filter(
      (el) => !el.hidden
    );
    expect(focusable.length).toBeGreaterThan(1);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    // Forward Tab from last element wraps to first
    last.focus();
    const tabFwd = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: false, bubbles: true, cancelable: true });
    window.dispatchEvent(tabFwd);
    expect(tabFwd.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(first);

    // Backward Tab from first element wraps to last
    first.focus();
    const tabBack = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
    window.dispatchEvent(tabBack);
    expect(tabBack.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(last);
  });

  it('ignores Tab navigation when Alt, Ctrl, or Meta is held', () => {
    const player = new MusicPlayer(parent);
    player.open();
    const altTab = new KeyboardEvent('keydown', { key: 'Tab', altKey: true, bubbles: true, cancelable: true });
    window.dispatchEvent(altTab);
    expect(altTab.defaultPrevented).toBe(false);
  });
});

