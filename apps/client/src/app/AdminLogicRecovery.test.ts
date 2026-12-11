// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_TOWN_SIMULATION_STATE } from '@rdo-rpg/shared';
import { mountLogicConsole } from './AdminLogicConsole';
import {
  ADMIN_LOGIC_STORAGE_KEY,
  AdminLogicStore,
} from './AdminLogicStore';

const timestamp = '2026-11-22T20:00:00.000Z';

function draft(townSimulation: unknown, version = 1) {
  return JSON.stringify({ version, timestamp, nodes: [], objects: [], npcSpawns: [], townSimulation });
}

describe('Admin logic draft recovery', () => {
  beforeEach(() => localStorage.clear());

  it('migrates the real pre-simulation v1 draft, keeping the original and empty registers', () => {
    const original = draft(undefined);
    localStorage.setItem(ADMIN_LOGIC_STORAGE_KEY, original);

    const store = new AdminLogicStore();

    expect(store.getRecovery()).toBeNull();
    expect(store.getDraftData().nodes).toEqual([]);
    expect(store.getTownSimulation()).toEqual(DEFAULT_TOWN_SIMULATION_STATE);
    expect(JSON.parse(localStorage.getItem(ADMIN_LOGIC_STORAGE_KEY)!)).toMatchObject({
      version: 2,
      townSimulation: DEFAULT_TOWN_SIMULATION_STATE,
    });
    expect(Object.values({ ...localStorage })).toContain(original);
  });

  it('quarantines a nested-invalid save before restoring a verified earlier revision', () => {
    const store = new AdminLogicStore();
    expect(store.saveDraft({ nodes: [] })).toBe(true);
    store.setTownSimulation({ ...DEFAULT_TOWN_SIMULATION_STATE, timestamp: 20 });

    const corrupt = draft({
      ...DEFAULT_TOWN_SIMULATION_STATE,
      trade: { ...DEFAULT_TOWN_SIMULATION_STATE.trade, deliveryWagon: { status: 'en_route' } },
    });
    localStorage.setItem(ADMIN_LOGIC_STORAGE_KEY, corrupt);
    const reopened = new AdminLogicStore();

    expect(reopened.getRecovery()).toMatchObject({ raw: corrupt, canRestore: true });
    expect(reopened.getTownSimulation()).toEqual(DEFAULT_TOWN_SIMULATION_STATE);
    expect(reopened.saveDraft()).toBe(false);
    expect(localStorage.getItem(ADMIN_LOGIC_STORAGE_KEY)).toBe(corrupt);
    expect(reopened.recoverDraft('restore')).toBe(true);
    expect(reopened.getRecovery()).toBeNull();
    expect(reopened.getTownSimulation().timestamp).toBe(0);
    expect(new AdminLogicStore().getRecoveryArchive()).toEqual([corrupt]);
  });

  it('keeps an unsupported version exportable after explicitly starting over', () => {
    const unknown = draft(DEFAULT_TOWN_SIMULATION_STATE, 42);
    localStorage.setItem(ADMIN_LOGIC_STORAGE_KEY, unknown);
    const store = new AdminLogicStore();

    expect(store.getRecovery()).toMatchObject({ raw: unknown, canRestore: false });
    expect(store.recoverDraft('restore')).toBe(false);
    expect(store.recoverDraft('restart')).toBe(true);
    expect(new AdminLogicStore().getTownSimulation()).toEqual(DEFAULT_TOWN_SIMULATION_STATE);
    expect(store.getRecoveryArchive()).toEqual([unknown]);
  });

  it('keeps the original storage intact if its mandatory quarantine write fails', () => {
    const corrupt = '{"broken":';
    localStorage.setItem(ADMIN_LOGIC_STORAGE_KEY, corrupt);
    const store = new AdminLogicStore();
    const storage = window.localStorage;
    const descriptor = Object.getOwnPropertyDescriptor(window, 'localStorage');
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        getItem: storage.getItem.bind(storage),
        setItem: () => { throw new DOMException('Storage quota exceeded', 'QuotaExceededError'); },
      },
    });

    const warn = vi.spyOn(globalThis.console, 'warn').mockImplementation(() => {});
    try {
      expect(store.recoverDraft('restart')).toBe(false);
      expect(localStorage.getItem(ADMIN_LOGIC_STORAGE_KEY)).toBe(corrupt);
      expect(store.getRecoveryArchive()).toContain(corrupt);
    } finally {
      warn.mockRestore();
      if (descriptor) Object.defineProperty(window, 'localStorage', descriptor);
      else Reflect.deleteProperty(window, 'localStorage');
    }
  });

  it('does not expose entries that would crash logic graph or spawn inspection', () => {
    const malformed = JSON.stringify({ version: 1, timestamp, nodes: [null], objects: [], npcSpawns: [] });
    localStorage.setItem(ADMIN_LOGIC_STORAGE_KEY, malformed);
    const store = new AdminLogicStore();

    expect(store.getRecovery()).toMatchObject({ raw: malformed, canRestore: false });
    expect(store.getDraftData().nodes?.every(node => typeof node.id === 'string')).toBe(true);
  });

  it('offers recovery at the console and restores the local simulation into the active console', () => {
    localStorage.setItem(ADMIN_LOGIC_STORAGE_KEY, 'broken');
    const store = new AdminLogicStore();
    const root = document.createElement('div');
    const console = mountLogicConsole(root, { store, initialTab: 'town-sim' });

    try {
      expect(root.textContent).toContain('Beschädigter oder unbekannter lokaler Entwurf');
      expect(root.querySelector('[data-action="logic-export-recovery"]')).toBeTruthy();
      const restart = root.querySelector<HTMLButtonElement>('[data-action="logic-recover-restart"]');
      expect(restart).toBeTruthy();
      restart?.click();

      expect(root.textContent).toContain('Neuer lokaler Entwurf gestartet');
      expect(console.getTownSimulationState()).toEqual(DEFAULT_TOWN_SIMULATION_STATE);
      expect(root.querySelector('[data-action="logic-export-recovery"]')).toBeTruthy();
    } finally {
      console.dispose();
    }
  });


  it('isolates town actions to the console and checkpoints the local console save', () => {
    const store = new AdminLogicStore();
    const root = document.createElement('div');
    const console = mountLogicConsole(root, { store, initialTab: 'town-sim' });

    try {
      root.querySelector<HTMLButtonElement>('[data-action="town-sim-spawn-drunk"]')?.click();
      expect(console.getTownSimulationState().social.drunkCount).toBe(1);
      expect(new AdminLogicStore().getTownSimulation().social.drunkCount).toBe(1);
    } finally {
      console.dispose();
    }
  });

  it('undoes draft changes without rewinding the simulation clock or silently saving staged edits', () => {
    const store = new AdminLogicStore();
    expect(store.saveDraft()).toBe(true);
    const original = localStorage.getItem(ADMIN_LOGIC_STORAGE_KEY);

    store.stageDraft({ nodes: [] });
    store.setTownSimulation({ ...DEFAULT_TOWN_SIMULATION_STATE, timestamp: 20 });

    expect(localStorage.getItem(ADMIN_LOGIC_STORAGE_KEY)).toBe(original);
    expect(store.undo()).toBe(true);
    expect(store.getNodes().length).toBeGreaterThan(0);
    expect(store.getTownSimulation().timestamp).toBe(20);
    expect(store.redo()).toBe(true);
    expect(store.getNodes()).toEqual([]);
  });
});
