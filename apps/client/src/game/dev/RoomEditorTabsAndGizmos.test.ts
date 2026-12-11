// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';

vi.mock('three', async (importOriginal) => {
  const actual = await importOriginal<typeof import('three')>();
  class MockWebGLRenderer {
    domElement = document.createElement('canvas');
    setPixelRatio = vi.fn();
    setSize = vi.fn();
    render = vi.fn();
    dispose = vi.fn();
    toneMapping = actual.ACESFilmicToneMapping;
    toneMappingExposure = 1.0;
  }
  return {
    ...actual,
    WebGLRenderer: MockWebGLRenderer,
  };
});

import { startRoomEditor } from './RoomEditor';

describe('RoomEditor Tabs, Gizmos & Tools Handoff', () => {
  it('renders tabbed inspector with objects, walls, materials, and world panes', () => {
    const root = document.createElement('div');
    document.body.append(root);

    const dispose = startRoomEditor(root);

    // Header & Exit button
    const header = root.querySelector('.rdo-editor-header');
    expect(header).not.toBeNull();
    const exitBtn = root.querySelector<HTMLButtonElement>('[data-exit-btn]');
    expect(exitBtn).not.toBeNull();
    const dirtyBadge = root.querySelector<HTMLElement>('.rdo-dirty-badge');
    expect(dirtyBadge).not.toBeNull();
    expect(dirtyBadge?.textContent).toContain('Gespeichert');

    // Tabs
    const tabs = root.querySelectorAll<HTMLButtonElement>('.rdo-tab-btn');
    expect(tabs.length).toBe(4);
    const tabNames = Array.from(tabs).map(t => t.dataset.tab);
    expect(tabNames).toEqual(['objects', 'walls', 'materials', 'world']);

    // Panes
    const objectsPane = root.querySelector<HTMLElement>('[data-pane="objects"]');
    const wallsPane = root.querySelector<HTMLElement>('[data-pane="walls"]');
    const materialsPane = root.querySelector<HTMLElement>('[data-pane="materials"]');
    const worldPane = root.querySelector<HTMLElement>('[data-pane="world"]');

    expect(objectsPane).not.toBeNull();
    expect(wallsPane).not.toBeNull();
    expect(materialsPane).not.toBeNull();
    expect(worldPane).not.toBeNull();
    expect(objectsPane?.classList.contains('active')).toBe(true);

    // Tab switching
    const wallsTab = root.querySelector<HTMLButtonElement>('.rdo-tab-btn[data-tab="walls"]')!;
    wallsTab.click();
    expect(wallsPane?.classList.contains('active')).toBe(true);
    expect(objectsPane?.classList.contains('active')).toBe(false);

    // Interaction Zone Card & Inputs
    const zoneCard = root.querySelector<HTMLElement>('[data-zone-card]');
    expect(zoneCard).not.toBeNull();
    const zoneEnabled = root.querySelector<HTMLInputElement>('[data-zone-enabled]');
    const zoneType = root.querySelector<HTMLSelectElement>('[data-zone-type]');
    const zoneRadius = root.querySelector<HTMLInputElement>('[data-zone-radius]');
    const zoneYaw = root.querySelector<HTMLInputElement>('[data-zone-yaw]');

    expect(zoneEnabled).not.toBeNull();
    expect(zoneType).not.toBeNull();
    expect(zoneRadius).not.toBeNull();
    expect(zoneYaw).not.toBeNull();

    // Gizmo Mode Button
    const gizmoModeBtn = root.querySelector<HTMLButtonElement>('[data-gizmo-mode]');
    expect(gizmoModeBtn).not.toBeNull();
    expect(gizmoModeBtn?.textContent).toContain('Modus: Verschieben');

    gizmoModeBtn?.click();
    expect(gizmoModeBtn?.textContent).toContain('Modus: Drehen');

    gizmoModeBtn?.click();
    expect(gizmoModeBtn?.textContent).toContain('Modus: Verschieben');

    // Cross-Tool Deep Link Buttons
    const jumpAssetsBtn = root.querySelector<HTMLButtonElement>('[data-jump-assets]');
    const jumpLogicBtn = root.querySelector<HTMLButtonElement>('[data-jump-logic]');
    expect(jumpAssetsBtn).not.toBeNull();
    expect(jumpLogicBtn).not.toBeNull();

    dispose();
    root.remove();
  });

  it('displays confirmation modal when exiting with dirty draft', () => {
    const root = document.createElement('div');
    document.body.append(root);

    const dispose = startRoomEditor(root);

    // Select a movable object and modify X
    const objectsSelect = root.querySelector<HTMLSelectElement>('[data-objects]')!;
    const movableOption = Array.from(objectsSelect.options).find(o => !o.text.includes('geschützt'));
    if (movableOption) {
      objectsSelect.value = movableOption.value;
      objectsSelect.dispatchEvent(new Event('change'));
    }

    const xInput = root.querySelector<HTMLInputElement>('.rdo-room-fields input')!;
    xInput.value = (parseFloat(xInput.value) + 0.5).toString();
    xInput.dispatchEvent(new Event('change'));

    // Check dirty badge
    const dirtyBadge = root.querySelector<HTMLElement>('.rdo-dirty-badge');
    expect(dirtyBadge?.textContent).toContain('Nicht gespeichert');

    // Click exit button
    const exitBtn = root.querySelector<HTMLButtonElement>('[data-exit-btn]')!;
    exitBtn.click();

    // Modal should appear
    const modal = root.querySelector('.rdo-modal');
    expect(modal).not.toBeNull();
    expect(modal?.textContent).toContain('Ungespeicherte Änderungen');

    // Cancel modal
    const cancelBtn = modal?.querySelector<HTMLButtonElement>('[data-modal-cancel]');
    expect(cancelBtn).not.toBeNull();
    cancelBtn?.click();

    expect(root.querySelector('.rdo-modal')).toBeNull();

    // Clicking cross-tool deep-link while dirty also guards via requestExit
    const jumpAssetsBtn = root.querySelector<HTMLButtonElement>('[data-jump-assets]')!;
    jumpAssetsBtn.click();
    expect(root.querySelector('.rdo-modal')).not.toBeNull();
    expect(root.querySelector('.rdo-modal')?.textContent).toContain('Ungespeicherte Änderungen');

    dispose();
    root.remove();
  });
});
