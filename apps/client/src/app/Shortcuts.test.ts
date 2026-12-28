import { describe, expect, it } from 'vitest';
import {
  SHORTCUT_DEFINITIONS,
  detectRegistryConflicts,
  formatShortcutLabel,
  getFixedShortcuts,
  matchesShortcut,
  normalizeShortcutEvent,
  resolveEffectiveBindings,
  scopesOverlap,
  validateShortcutBinding,
} from '@rdo-rpg/shared';

describe('central shortcut registry (@rdo-rpg/shared)', () => {
  it('has zero overlapping default conflicts across the entire registry', () => {
    expect(detectRegistryConflicts(SHORTCUT_DEFINITIONS)).toEqual([]);
  });

  it('keeps core gameplay keys fixed and rejects rebinding or stealing them', () => {
    const fixedKeys = getFixedShortcuts().map(s => s.defaultBinding.key);
    expect(fixedKeys).toEqual(expect.arrayContaining(['w', 'a', 's', 'd', 'space', 'shift', 'escape', 'tab', 'enter']));
    expect(validateShortcutBinding('core.forward', 'x').ok).toBe(false);
    expect(validateShortcutBinding('tactical.openBriefing', 'w').ok).toBe(false);
    expect(validateShortcutBinding('tactical.openBriefing', 'space').ok).toBe(false);
    expect(validateShortcutBinding('tactical.openBriefing', 'shift').ok).toBe(false);
  });

  it('prevents duplicates in overlapping scopes while allowing isolated scopes', () => {
    expect(scopesOverlap('global', 'world')).toBe(true);
    expect(scopesOverlap('global', 'vehicle')).toBe(true);
    expect(scopesOverlap('world', 'vehicle')).toBe(false);
    expect(scopesOverlap('global', 'editor')).toBe(false);
    expect(scopesOverlap('global', 'minigame:blackjack')).toBe(false);

    // Global M conflicts with vehicle radio if attempted
    expect(validateShortcutBinding('vehicle.radioNext', 'm').ok).toBe(false);
    // Global F conflicts with world interact
    expect(validateShortcutBinding('tactical.toggleHud', 'f').ok).toBe(false);
    // Free key succeeds
    expect(validateShortcutBinding('tactical.toggleHud', 'n').ok).toBe(true);
  });

  it('handles German QWERTZ dead keys (acute accent ´ -> code Equal)', () => {
    const normalized = normalizeShortcutEvent({ key: 'Dead', code: 'Equal' });
    expect(normalized).toEqual({ key: '´', code: 'Equal' });
    expect(matchesShortcut({ key: 'Dead', code: 'Equal' }, normalized)).toBe(true);
    expect(formatShortcutLabel(normalized)).toBe('´');
    expect(formatShortcutLabel({ key: 'space' })).toBe('Leertaste');
  });

  it('resolves overrides cleanly without mutating defaults', () => {
    const resolved = resolveEffectiveBindings({ 'tactical.openBriefing': { key: 'b' } });
    expect(resolved['tactical.openBriefing']?.key).toBe('b');
    expect(resolved['tactical.toggleHud']?.key).toBe('k');
  });
});
