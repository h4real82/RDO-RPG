import {
  normalizeShortcutKeyToken,
  resolveEffectiveBindings,
  validateShortcutBinding,
  type ShortcutBinding,
  type ShortcutOverrides,
} from '@rdo-rpg/shared';

export type HudMinimapShape = 'rounded-rect' | 'circle' | 'chamfer';
export type HudMinimapPosition = 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right';
export type HudMinimapDisplayMode = 'minimal' | 'navigation' | 'full';
export type HudMinimapOrientation = 'north-up' | 'heading-up';

export interface HudMinimapShortcuts {
  openBriefing: string;
  toggleHud: string;
  cycleHudDisplay: string;
  hudZoomIn: string;
  hudZoomOut: string;
}

export interface HudMinimapSettings {
  enabled: boolean;
  opacity: number;
  shape: HudMinimapShape;
  position: HudMinimapPosition;
  size: number;
  zoomLevel: number;
  displayMode: HudMinimapDisplayMode;
  orientation: HudMinimapOrientation;
  showPlayers: boolean;
  showNpcs: boolean;
  showActivities: boolean;
  showEditorObjects: boolean;
  shortcuts: HudMinimapShortcuts;
}

export interface AppSettings {
  version: 1;
  uiScale: number;
  pixelRatioCap: 1 | 1.5 | 2;
  reducedMotion: boolean;
  mouseSensitivity: number;
  scrollSensitivity: number;
  hudMinimap: HudMinimapSettings;
  shortcutOverrides: ShortcutOverrides;
}

export const APP_SETTINGS_KEY = 'rdo-rpg:app-settings:v1';

const HUD_ACTION_MAP: Readonly<Record<keyof HudMinimapShortcuts, string>> = {
  openBriefing: 'tactical.openBriefing',
  toggleHud: 'tactical.toggleHud',
  cycleHudDisplay: 'tactical.cycleHudDisplay',
  hudZoomIn: 'tactical.hudZoomIn',
  hudZoomOut: 'tactical.hudZoomOut',
};

const VALID_SHAPES: readonly HudMinimapShape[] = ['rounded-rect', 'circle', 'chamfer'];
const VALID_POSITIONS: readonly HudMinimapPosition[] = ['bottom-left', 'bottom-right', 'top-left', 'top-right'];
const VALID_DISPLAY_MODES: readonly HudMinimapDisplayMode[] = ['minimal', 'navigation', 'full'];
const VALID_ORIENTATIONS: readonly HudMinimapOrientation[] = ['north-up', 'heading-up'];

export const DEFAULT_HUD_MINIMAP_SETTINGS: HudMinimapSettings = {
  enabled: false,
  opacity: 45,
  shape: 'rounded-rect',
  position: 'bottom-left',
  size: 100,
  zoomLevel: 120,
  displayMode: 'navigation',
  orientation: 'north-up',
  showPlayers: true,
  showNpcs: true,
  showActivities: true,
  showEditorObjects: true,
  shortcuts: {
    openBriefing: 'm',
    toggleHud: 'k',
    cycleHudDisplay: 'v',
    hudZoomIn: ']',
    hudZoomOut: '[',
  },
};

export function normalizeShortcutKey(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim().toLowerCase();
  if (trimmed === '') return '';
  if (trimmed.length === 1 || /^f([1-9]|1[0-2])$/.test(trimmed)) return trimmed;
  return fallback;
}

export function syncHudShortcutsFromOverrides(overrides: ShortcutOverrides): HudMinimapShortcuts {
  const resolved = resolveEffectiveBindings(overrides);
  const d = DEFAULT_HUD_MINIMAP_SETTINGS.shortcuts;
  return {
    openBriefing: resolved[HUD_ACTION_MAP.openBriefing]?.key ?? (overrides[HUD_ACTION_MAP.openBriefing] === null ? '' : d.openBriefing),
    toggleHud: resolved[HUD_ACTION_MAP.toggleHud]?.key ?? (overrides[HUD_ACTION_MAP.toggleHud] === null ? '' : d.toggleHud),
    cycleHudDisplay: resolved[HUD_ACTION_MAP.cycleHudDisplay]?.key ?? (overrides[HUD_ACTION_MAP.cycleHudDisplay] === null ? '' : d.cycleHudDisplay),
    hudZoomIn: resolved[HUD_ACTION_MAP.hudZoomIn]?.key ?? (overrides[HUD_ACTION_MAP.hudZoomIn] === null ? '' : d.hudZoomIn),
    hudZoomOut: resolved[HUD_ACTION_MAP.hudZoomOut]?.key ?? (overrides[HUD_ACTION_MAP.hudZoomOut] === null ? '' : d.hudZoomOut),
  };
}

function hudShortcutsToOverrides(shortcuts: HudMinimapShortcuts): ShortcutOverrides {
  const d = DEFAULT_HUD_MINIMAP_SETTINGS.shortcuts;
  const result: ShortcutOverrides = {};
  for (const key of Object.keys(HUD_ACTION_MAP) as (keyof HudMinimapShortcuts)[]) {
    const actionId = HUD_ACTION_MAP[key];
    if (shortcuts[key] === '') {
      result[actionId] = null;
    } else if (shortcuts[key] !== d[key]) {
      result[actionId] = { key: shortcuts[key] };
    }
  }
  return result;
}

export function normalizeShortcutOverrides(rawOverrides: unknown, legacyHudShortcuts?: HudMinimapShortcuts): ShortcutOverrides {
  const base: ShortcutOverrides = legacyHudShortcuts ? hudShortcutsToOverrides(legacyHudShortcuts) : {};
  if (!rawOverrides || typeof rawOverrides !== 'object') {
    return base;
  }
  const source = rawOverrides as Record<string, unknown>;
  const accepted: ShortcutOverrides = { ...base };
  for (const [actionId, value] of Object.entries(source)) {
    if (value === null) {
      const check = validateShortcutBinding(actionId, null, accepted);
      if (check.ok) accepted[actionId] = null;
      continue;
    }
    if (!value || typeof value !== 'object') continue;
    const raw = value as Record<string, unknown>;
    const token = normalizeShortcutKeyToken(raw.key);
    if (!token) continue;
    const binding: ShortcutBinding = typeof raw.code === 'string' && raw.code
      ? { key: token, code: raw.code }
      : { key: token };
    const check = validateShortcutBinding(actionId, binding, accepted);
    if (check.ok && check.binding !== undefined) {
      accepted[actionId] = check.binding;
    }
  }
  return accepted;
}

export function validateHudShortcut(
  key: string,
  action: keyof HudMinimapShortcuts,
  current: HudMinimapShortcuts,
): { ok: true; key: string } | { ok: false; reason: string } {
  const actionId = HUD_ACTION_MAP[action];
  const currentOverrides = hudShortcutsToOverrides(current);
  const check = validateShortcutBinding(actionId, key, currentOverrides);
  if (!check.ok) {
    return { ok: false, reason: check.reason ?? 'Taste nicht zulässig.' };
  }
  return { ok: true, key: check.binding?.key ?? '' };
}

export function resetShortcutOverrides(settings: AppSettings): AppSettings {
  const shortcutOverrides: ShortcutOverrides = {};
  return {
    ...settings,
    shortcutOverrides,
    hudMinimap: {
      ...settings.hudMinimap,
      shortcuts: { ...DEFAULT_HUD_MINIMAP_SETTINGS.shortcuts },
    },
  };
}

function clampRounded(value: unknown, min: number, max: number, step: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const rounded = Math.round(value / step) * step;
  return Math.max(min, Math.min(max, rounded));
}

export function normalizeHudMinimapSettings(value: unknown): HudMinimapSettings {
  const d = DEFAULT_HUD_MINIMAP_SETTINGS;
  if (!value || typeof value !== 'object') {
    return { ...d, shortcuts: { ...d.shortcuts } };
  }
  const raw = value as Record<string, unknown>;
  const rawShortcuts = (raw.shortcuts && typeof raw.shortcuts === 'object' ? raw.shortcuts : {}) as Record<string, unknown>;
  const shortcuts: HudMinimapShortcuts = {
    openBriefing: normalizeShortcutKey(rawShortcuts.openBriefing, d.shortcuts.openBriefing),
    toggleHud: normalizeShortcutKey(rawShortcuts.toggleHud, d.shortcuts.toggleHud),
    cycleHudDisplay: normalizeShortcutKey(rawShortcuts.cycleHudDisplay, d.shortcuts.cycleHudDisplay),
    hudZoomIn: normalizeShortcutKey(rawShortcuts.hudZoomIn, d.shortcuts.hudZoomIn),
    hudZoomOut: normalizeShortcutKey(rawShortcuts.hudZoomOut, d.shortcuts.hudZoomOut),
  };
  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : d.enabled,
    opacity: clampRounded(raw.opacity, 20, 90, 5, d.opacity),
    shape: VALID_SHAPES.includes(raw.shape as HudMinimapShape) ? raw.shape as HudMinimapShape : d.shape,
    position: VALID_POSITIONS.includes(raw.position as HudMinimapPosition) ? raw.position as HudMinimapPosition : d.position,
    size: clampRounded(raw.size, 70, 160, 10, d.size),
    zoomLevel: clampRounded(raw.zoomLevel, 60, 240, 20, d.zoomLevel),
    displayMode: VALID_DISPLAY_MODES.includes(raw.displayMode as HudMinimapDisplayMode)
      ? raw.displayMode as HudMinimapDisplayMode : d.displayMode,
    orientation: VALID_ORIENTATIONS.includes(raw.orientation as HudMinimapOrientation)
      ? raw.orientation as HudMinimapOrientation : d.orientation,
    showPlayers: typeof raw.showPlayers === 'boolean' ? raw.showPlayers : d.showPlayers,
    showNpcs: typeof raw.showNpcs === 'boolean' ? raw.showNpcs : d.showNpcs,
    showActivities: typeof raw.showActivities === 'boolean' ? raw.showActivities : d.showActivities,
    showEditorObjects: typeof raw.showEditorObjects === 'boolean' ? raw.showEditorObjects : d.showEditorObjects,
    shortcuts,
  };
}

export function normalizeAppSettings(value: unknown, systemReducedMotion = false): AppSettings {
  const defaults: AppSettings = {
    version: 1,
    uiScale: 100,
    pixelRatioCap: 2,
    reducedMotion: systemReducedMotion,
    mouseSensitivity: 100,
    scrollSensitivity: 100,
    hudMinimap: { ...DEFAULT_HUD_MINIMAP_SETTINGS, shortcuts: { ...DEFAULT_HUD_MINIMAP_SETTINGS.shortcuts } },
    shortcutOverrides: {},
  };
  if (!value || typeof value !== 'object' || (value as Record<string, unknown>).version !== 1) return defaults;
  const data = value as Record<string, unknown>;
  const hudMinimap = normalizeHudMinimapSettings(data.hudMinimap);
  const shortcutOverrides = normalizeShortcutOverrides(data.shortcutOverrides, hudMinimap.shortcuts);
  return {
    version: 1,
    uiScale: typeof data.uiScale === 'number' && Number.isFinite(data.uiScale) ? Math.max(100, Math.min(150, Math.round(data.uiScale))) : 100,
    pixelRatioCap: [1, 1.5, 2].includes(data.pixelRatioCap as number) ? data.pixelRatioCap as AppSettings['pixelRatioCap'] : 2,
    reducedMotion: typeof data.reducedMotion === 'boolean' ? data.reducedMotion : defaults.reducedMotion,
    mouseSensitivity: typeof data.mouseSensitivity === 'number' && Number.isFinite(data.mouseSensitivity) ? Math.max(50, Math.min(150, Math.round(data.mouseSensitivity / 25) * 25)) : 100,
    scrollSensitivity: typeof data.scrollSensitivity === 'number' && Number.isFinite(data.scrollSensitivity) ? Math.max(50, Math.min(150, Math.round(data.scrollSensitivity / 25) * 25)) : 100,
    hudMinimap: {
      ...hudMinimap,
      shortcuts: syncHudShortcutsFromOverrides(shortcutOverrides),
    },
    shortcutOverrides,
  };
}

export function loadAppSettings(storage?: Pick<Storage, 'getItem'>, systemReducedMotion = false): AppSettings {
  try { return normalizeAppSettings(JSON.parse(storage?.getItem(APP_SETTINGS_KEY) ?? 'null'), systemReducedMotion); }
  catch { return normalizeAppSettings(null, systemReducedMotion); }
}

export function saveAppSettings(storage: Pick<Storage, 'setItem'> | undefined, settings: AppSettings): boolean {
  try {
    if (!storage) return false;
    storage.setItem(APP_SETTINGS_KEY, JSON.stringify(normalizeAppSettings(settings)));
    return true;
  } catch {
    return false;
  }
}
