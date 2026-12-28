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
}

export const APP_SETTINGS_KEY = 'rdo-rpg:app-settings:v1';

const RESERVED_GAME_KEYS = new Set([
  'w', 'a', 's', 'd', 'shift', 'q', 'e', '+', '=', '-', '0', 'home', 'f', 'h', 'escape', 'tab', 'enter', ' ',
]);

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

export function validateHudShortcut(
  key: string,
  action: keyof HudMinimapShortcuts,
  current: HudMinimapShortcuts,
): { ok: true; key: string } | { ok: false; reason: string } {
  const normalized = normalizeShortcutKey(key, '__invalid__');
  if (normalized === '__invalid__') {
    return { ok: false, reason: 'Bitte eine einzelne Taste oder F1–F12 wählen.' };
  }
  if (normalized === '') return { ok: true, key: '' };
  if (RESERVED_GAME_KEYS.has(normalized)) {
    return { ok: false, reason: `Taste „${normalized.toUpperCase()}“ ist bereits durch die Spielsteuerung belegt.` };
  }
  for (const [otherAction, otherKey] of Object.entries(current)) {
    if (otherAction !== action && otherKey && otherKey.toLowerCase() === normalized) {
      return { ok: false, reason: `Taste „${normalized.toUpperCase()}“ wird bereits von einer anderen Kartenfunktion genutzt.` };
    }
  }
  return { ok: true, key: normalized };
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
  };
  if (!value || typeof value !== 'object' || (value as Record<string, unknown>).version !== 1) return defaults;
  const data = value as Record<string, unknown>;
  return {
    version: 1,
    uiScale: typeof data.uiScale === 'number' && Number.isFinite(data.uiScale) ? Math.max(100, Math.min(150, Math.round(data.uiScale))) : 100,
    pixelRatioCap: [1, 1.5, 2].includes(data.pixelRatioCap as number) ? data.pixelRatioCap as AppSettings['pixelRatioCap'] : 2,
    reducedMotion: typeof data.reducedMotion === 'boolean' ? data.reducedMotion : defaults.reducedMotion,
    mouseSensitivity: typeof data.mouseSensitivity === 'number' && Number.isFinite(data.mouseSensitivity) ? Math.max(50, Math.min(150, Math.round(data.mouseSensitivity / 25) * 25)) : 100,
    scrollSensitivity: typeof data.scrollSensitivity === 'number' && Number.isFinite(data.scrollSensitivity) ? Math.max(50, Math.min(150, Math.round(data.scrollSensitivity / 25) * 25)) : 100,
    hudMinimap: normalizeHudMinimapSettings(data.hudMinimap),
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
