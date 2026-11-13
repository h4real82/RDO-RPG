// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rpgMenuManager } from './menu';
import type { POIDefinition } from '@rdo-rpg/shared';

describe('RpgMenuManager Input Guards and Lifecycle', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <section id="rpg-menu-modal"></section>
      <section id="poi-modal"><div id="poi-modal-content"></div></section>
      <div id="poi-prompt-banner"></div>
      <div id="fast-travel-modal"></div>
    `;
    rpgMenuManager.init();
  });

  afterEach(() => {
    if (rpgMenuManager.isAnyModalOpen()) {
      rpgMenuManager.closePOIModal();
      rpgMenuManager.closeLogbook();
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    }
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('opens the game menu with Escape and closes the topmost menu on the next fresh press', () => {
    const escape = (repeat = false) => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', repeat, cancelable: true }));
    escape();
    expect(document.getElementById('rpg-menu-modal')!.classList.contains('active')).toBe(true);
    escape(true);
    expect(document.getElementById('rpg-menu-modal')!.classList.contains('active')).toBe(true);
    escape();
    expect(rpgMenuManager.isAnyModalOpen()).toBe(false);
    rpgMenuManager.openFastTravelModal();
    escape();
    expect(rpgMenuManager.isAnyModalOpen()).toBe(false);
    expect(document.getElementById('rpg-menu-modal')!.classList.contains('active')).toBe(false);
    escape();
    expect(rpgMenuManager.isAnyModalOpen()).toBe(true);
    escape();
  });

  it('ignores Tab when Alt, Ctrl, or Meta is pressed (prevents Alt+Tab hijacking)', () => {
    for (const modifier of [{ altKey: true }, { ctrlKey: true }, { metaKey: true }]) {
      const tabEvent = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true, ...modifier });
      window.dispatchEvent(tabEvent);
      expect(tabEvent.defaultPrevented).toBe(false);
      expect(rpgMenuManager.isAnyModalOpen()).toBe(false);
    }
  });

  it('ignores "f" and "e" keys when Ctrl, Alt, or Meta is pressed', () => {
    for (const key of ['f', 'F', 'e', 'E']) {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ctrlKey: true });
      window.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
      expect(rpgMenuManager.isAnyModalOpen()).toBe(false);
    }
  });

  it('ignores hotkeys when typing inside an input element', () => {
    const input = document.createElement('input');
    document.body.append(input);
    input.focus();

    const eKey = new KeyboardEvent('keydown', { key: 'e', bubbles: true, cancelable: true });
    Object.defineProperty(eKey, 'target', { value: input });
    window.dispatchEvent(eKey);
    expect(eKey.defaultPrevented).toBe(false);
    expect(rpgMenuManager.isAnyModalOpen()).toBe(false);

    const fKey = new KeyboardEvent('keydown', { key: 'f', bubbles: true, cancelable: true });
    Object.defineProperty(fKey, 'target', { value: input });
    window.dispatchEvent(fKey);
    expect(fKey.defaultPrevented).toBe(false);
    expect(rpgMenuManager.isAnyModalOpen()).toBe(false);
  });

  it('ignores keydown when default is already prevented', () => {
    const tabEvent = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    tabEvent.preventDefault();
    window.dispatchEvent(tabEvent);
    expect(rpgMenuManager.isAnyModalOpen()).toBe(false);
  });

  it('renders a clean fallback menu with close button for unknown POI category', () => {
    const unknownPoi: POIDefinition = {
      id: 'unknown-spot',
      name: 'Unbekannter Ort',
      category: 'unknown-mystery-cat' as unknown as POIDefinition['category'],
      description: 'Ein geheimnisvoller Ort.',
      icon: '❓',
      x: 10,
      y: 20,
      radius: 3,
      promptText: 'Drücke E für unbekannten Ort',
    };

    rpgMenuManager.openPOIModal(unknownPoi);
    expect(rpgMenuManager.isAnyModalOpen()).toBe(true);

    const content = document.getElementById('poi-modal-content')!;
    expect(content.textContent).toContain('Unbekannter Ort');
    expect(content.textContent).toContain('Ein geheimnisvoller Ort.');

    const closeBtn = content.querySelector<HTMLButtonElement>('#close-generic-poi-btn')!;
    expect(closeBtn).not.toBeNull();
    closeBtn.click();
    expect(rpgMenuManager.isAnyModalOpen()).toBe(false);
  });
});
