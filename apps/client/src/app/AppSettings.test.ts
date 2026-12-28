import { describe, expect, it } from 'vitest';
import {
  DEFAULT_HUD_MINIMAP_SETTINGS,
  loadAppSettings,
  normalizeAppSettings,
  resetShortcutOverrides,
  saveAppSettings,
  validateHudShortcut,
} from './AppSettings';

describe('local app settings', () => {
  it('defaults corrupt/version-mismatched settings and validates supported values', () => {
    expect(loadAppSettings({ getItem: () => '{broken' }).uiScale).toBe(100);
    expect(loadAppSettings({ getItem: () => '{"version":99,"uiScale":150}' }).uiScale).toBe(100);
    expect(normalizeAppSettings({ version: 1, uiScale: 999, pixelRatioCap: 9, reducedMotion: 'yes', mouseSensitivity: 999, scrollSensitivity: 63 })).toEqual({
      version: 1,
      uiScale: 150,
      pixelRatioCap: 2,
      reducedMotion: false,
      mouseSensitivity: 150,
      scrollSensitivity: 75,
      hudMinimap: DEFAULT_HUD_MINIMAP_SETTINGS,
      shortcutOverrides: {},
    });
  });

  it('persists HUD minimap defaults (opt-in off, bottom-left rounded rect, 45% opacity) and validates shortcuts', () => {
    expect(DEFAULT_HUD_MINIMAP_SETTINGS.enabled).toBe(false);
    expect(DEFAULT_HUD_MINIMAP_SETTINGS.position).toBe('bottom-left');
    expect(DEFAULT_HUD_MINIMAP_SETTINGS.shape).toBe('rounded-rect');
    expect(DEFAULT_HUD_MINIMAP_SETTINGS.opacity).toBe(45);
    expect(DEFAULT_HUD_MINIMAP_SETTINGS.shortcuts.openBriefing).toBe('m');

    expect(validateHudShortcut('w', 'openBriefing', DEFAULT_HUD_MINIMAP_SETTINGS.shortcuts).ok).toBe(false);
    expect(validateHudShortcut('k', 'openBriefing', DEFAULT_HUD_MINIMAP_SETTINGS.shortcuts).ok).toBe(false);
    expect(validateHudShortcut('g', 'toggleHud', DEFAULT_HUD_MINIMAP_SETTINGS.shortcuts).ok).toBe(false);
    expect(validateHudShortcut('n', 'toggleHud', DEFAULT_HUD_MINIMAP_SETTINGS.shortcuts)).toEqual({ ok: true, key: 'n' });

    let stored = '';
    const storage = { getItem: () => stored, setItem: (_key: string, value: string) => { stored = value; } };
    const custom = normalizeAppSettings({
      version: 1,
      uiScale: 125,
      pixelRatioCap: 1,
      reducedMotion: true,
      mouseSensitivity: 125,
      scrollSensitivity: 75,
      hudMinimap: { ...DEFAULT_HUD_MINIMAP_SETTINGS, enabled: true, opacity: 60, shape: 'circle', position: 'top-right' },
      shortcutOverrides: { 'tactical.toggleHud': { key: 'n' } },
    });
    expect(custom.hudMinimap.shortcuts.toggleHud).toBe('n');
    expect(saveAppSettings(storage, custom)).toBe(true);
    expect(loadAppSettings(storage)).toEqual(custom);
    expect(resetShortcutOverrides(custom).shortcutOverrides).toEqual({});
    expect(resetShortcutOverrides(custom).hudMinimap.shortcuts.toggleHud).toBe('k');
    expect(loadAppSettings({ getItem: () => { throw new Error('blocked'); } }).uiScale).toBe(100);
    expect(saveAppSettings({ setItem: () => { throw new Error('blocked'); } }, loadAppSettings(storage))).toBe(false);
  });

  it('migrates legacy RDO-100 hudMinimap.shortcuts into shortcutOverrides', () => {
    const loaded = normalizeAppSettings({
      version: 1,
      hudMinimap: {
        ...DEFAULT_HUD_MINIMAP_SETTINGS,
        shortcuts: {
          ...DEFAULT_HUD_MINIMAP_SETTINGS.shortcuts,
          toggleHud: 'o',
        },
      },
    });
    expect(loaded.shortcutOverrides['tactical.toggleHud']).toEqual({ key: 'o' });
    expect(loaded.hudMinimap.shortcuts.toggleHud).toBe('o');
  });
});
