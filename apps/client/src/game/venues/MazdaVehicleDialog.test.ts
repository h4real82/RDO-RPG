// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MazdaVehicleDialog, RADIO_STATIONS } from './MazdaVehicleDialog';

describe('MazdaVehicleDialog', () => {
  let parent: HTMLElement;

  beforeEach(() => {
    parent = document.createElement('div');
    document.body.appendChild(parent);
  });

  afterEach(() => {
    parent.remove();
    document.body.innerHTML = '';
  });

  it('initializes with closed door and closed dialog', () => {
    const dialog = new MazdaVehicleDialog(parent);
    expect(dialog.isOpen).toBe(false);
    expect(dialog.isDoorOpen).toBe(false);
  });

  it('opens the garage prompt and toggles the roller door without a cockpit card', () => {
    const onToggle = vi.fn();
    const dialog = new MazdaVehicleDialog(parent, { onGarageDoorToggled: onToggle });

    dialog.openGarageDoorPrompt();
    expect(dialog.isOpen).toBe(true);

    const openBtn = parent.querySelector('button.venue-dialog__btn--primary') as HTMLButtonElement | null;
    expect(openBtn).not.toBeNull();
    expect(openBtn?.textContent).toContain('Garagentor öffnen');

    openBtn?.click();
    expect(dialog.isDoorOpen).toBe(true);
    expect(onToggle).toHaveBeenCalledWith(true);

    // The cheap instrument card is gone for good: the open state only hints at [F].
    expect(parent.textContent).toContain('[F]');
    expect(parent.textContent).not.toContain('First-Person Cockpit View');
    expect(parent.textContent).not.toContain('Spezial-Aktionen vor Gebäuden');
  });

  it('keeps the radio station catalogue for the 3D cockpit HUD', () => {
    expect(RADIO_STATIONS.length).toBeGreaterThan(1);
    expect(RADIO_STATIONS[0].name).toBe('Frontier Country FM');
  });
});
