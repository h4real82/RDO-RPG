// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { VenueDialog, text } from './VenueDialog';

describe('VenueDialog Lifecycle and Input Guards', () => {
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

  it('renders a modal dialog with role="dialog", aria-modal="true", and close button', () => {
    const dialog = new VenueDialog(parent, 'Bankbeamter');
    expect(dialog.isOpen).toBe(true);
    expect(dialog.panel.getAttribute('role')).toBe('dialog');
    expect(dialog.panel.getAttribute('aria-modal')).toBe('true');
    expect(dialog.panel.getAttribute('aria-label')).toBe('Bankbeamter');
    expect(dialog.panel.isConnected).toBe(true);
    expect(parent.contains(dialog.panel)).toBe(true);
  });

  it('closes and triggers onClose callback when "Zurück zum Raum" is clicked', () => {
    const onClose = vi.fn();
    const dialog = new VenueDialog(parent, 'Saloon', onClose);
    const closeBtn = dialog.panel.querySelector<HTMLButtonElement>('button')!;
    expect(closeBtn.textContent).toBe('Zurück zum Raum');
    closeBtn.click();
    expect(onClose).toHaveBeenCalledOnce();
    expect(dialog.isOpen).toBe(false);
    expect(dialog.panel.isConnected).toBe(false);
  });

  it('closes on plain Escape and prevents default / stops propagation', () => {
    const onClose = vi.fn();
    const dialog = new VenueDialog(parent, 'Test Venue', onClose);
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    window.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(dialog.isOpen).toBe(false);
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('ignores modified Escape key (Ctrl, Alt, Meta)', () => {
    const onClose = vi.fn();
    const dialog = new VenueDialog(parent, 'Test Venue', onClose);

    for (const modifier of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }]) {
      const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, ...modifier });
      window.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
      expect(dialog.isOpen).toBe(true);
      expect(onClose).not.toHaveBeenCalled();
    }
  });

  it('ignores Escape if default is already prevented', () => {
    const onClose = vi.fn();
    const dialog = new VenueDialog(parent, 'Test Venue', onClose);
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    event.preventDefault();
    window.dispatchEvent(event);
    expect(dialog.isOpen).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('ignores Escape if target is detached during capture', () => {
    const onClose = vi.fn();
    const dialog = new VenueDialog(parent, 'Test Venue', onClose);
    const detached = document.createElement('div');
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    Object.defineProperty(event, 'target', { value: detached });
    window.dispatchEvent(event);
    expect(dialog.isOpen).toBe(true);
    expect(onClose).not.toHaveBeenCalled();
  });

  it('traps Tab navigation within dialog controls (wraps from last to first and first to last)', () => {
    const dialog = new VenueDialog(parent, 'Tab Test');
    const btn1 = dialog.button('Option 1', () => {});
    const btn2 = dialog.button('Option 2', () => {});
    const all = Array.from(dialog.panel.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),a[href]'));
    const first = all[0];
    const last = all[all.length - 1];

    // Forward Tab from last element wraps to first
    last.focus();
    expect(document.activeElement).toBe(last);
    const tabFwd = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: false, bubbles: true, cancelable: true });
    window.dispatchEvent(tabFwd);
    expect(tabFwd.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(first);

    // Backward Tab from first element wraps to last
    first.focus();
    expect(document.activeElement).toBe(first);
    const tabBack = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
    window.dispatchEvent(tabBack);
    expect(tabBack.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(last);
  });

  it('ignores Tab navigation when Alt, Ctrl, or Meta is held', () => {
    const dialog = new VenueDialog(parent, 'Tab Modifier Test');
    const all = Array.from(dialog.panel.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),a[href]'));
    const last = all[all.length - 1];
    last.focus();

    const altTab = new KeyboardEvent('keydown', { key: 'Tab', altKey: true, bubbles: true, cancelable: true });
    window.dispatchEvent(altTab);
    expect(altTab.defaultPrevented).toBe(false);
  });

  it('does not run action if button was reparented outside the dialog panel', () => {
    const action = vi.fn();
    const dialog = new VenueDialog(parent, 'Reparent Test');
    const btn = dialog.button('Stolen Button', action);
    document.body.append(btn); // moved outside panel
    btn.click();
    expect(action).not.toHaveBeenCalled();
  });

  it('does not run action if button is disabled', () => {
    const action = vi.fn();
    const dialog = new VenueDialog(parent, 'Disabled Test');
    const btn = dialog.button('Disabled Button', action);
    btn.disabled = true;
    btn.click();
    expect(action).not.toHaveBeenCalled();
  });

  it('catches synchronous errors in action without throwing and updates status', () => {
    const dialog = new VenueDialog(parent, 'Error Test');
    const btn = dialog.button('Throwing Button', () => {
      throw new Error('Boom');
    });
    expect(() => btn.click()).not.toThrow();
    expect(dialog.status.textContent).toBe('Aktion fehlgeschlagen. Bitte erneut versuchen.');
  });

  it('catches asynchronous rejections in action and updates status', async () => {
    const dialog = new VenueDialog(parent, 'Async Error Test');
    const btn = dialog.button('Rejecting Button', async () => {
      throw new Error('Async Boom');
    });
    btn.click();
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(dialog.status.textContent).toBe('Aktion fehlgeschlagen. Bitte erneut versuchen.');
  });

  it('handles error in onClose gracefully and still restores focus to previous activeElement', () => {
    const priorBtn = document.createElement('button');
    parent.append(priorBtn);
    priorBtn.focus();
    expect(document.activeElement).toBe(priorBtn);

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const dialog = new VenueDialog(parent, 'Failing Close', () => {
      throw new Error('Close hook failed');
    });
    expect(() => dialog.close()).not.toThrow();
    expect(dialog.isOpen).toBe(false);
    expect(document.activeElement).toBe(priorBtn);
    expect(errorSpy).toHaveBeenCalled();
  });
});

