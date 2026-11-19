import { describe, expect, it } from 'vitest';
import {
  createSittableFunction,
  createStorageFunction,
  createLightFunction,
  createMediaFunction,
  createMinigameFunction,
  createDoorFunction,
  createCustomFunction,
  validateFunctionDefinition,
} from './EditorFunctionRegistry';

describe('EditorFunctionRegistry (Milestone M3 / Paket P4)', () => {
  it('creates schema-compliant sittable functions', () => {
    const fn = createSittableFunction('sofa-seat-1', { seatCount: 3, height: 0.45 });
    expect(fn.type).toBe('sittable');
    expect(fn.properties.seatCount).toBe(3);
    expect(fn.states.vacant?.isDefault).toBe(true);

    const validation = validateFunctionDefinition(fn);
    expect(validation.valid).toBe(true);
  });

  it('creates schema-compliant storage functions with quirks', () => {
    const fn = createStorageFunction('wardrobe-storage-1', { capacity: 40, locked: false });
    expect(fn.type).toBe('storage');
    expect(fn.properties.capacity).toBe(40);
    expect(fn.states.closed?.isDefault).toBe(true);
    expect(fn.quirks).toContain('creaking_hinge');

    const validation = validateFunctionDefinition(fn);
    expect(validation.valid).toBe(true);
  });

  it('creates schema-compliant light and media functions', () => {
    const light = createLightFunction('bedside-lamp-1', { intensity: 1.5, color: '#ffcc77' });
    expect(light.type).toBe('light');
    expect(validateFunctionDefinition(light).valid).toBe(true);

    const media = createMediaFunction('lounge-radio-1', { channel: 'saloon_piano', defaultOn: false });
    expect(media.type).toBe('media');
    expect(validateFunctionDefinition(media).valid).toBe(true);
  });

  it('creates schema-compliant minigame, door, and custom functions', () => {
    const minigame = createMinigameFunction('poker-table-1', { gameId: 'poker', maxPlayers: 6 });
    expect(minigame.type).toBe('minigame');
    expect(validateFunctionDefinition(minigame).valid).toBe(true);

    const door = createDoorFunction('room-door-1', { leadsTo: 'hotel-upper-hall', locked: true });
    expect(door.type).toBe('door');
    expect(validateFunctionDefinition(door).valid).toBe(true);

    const custom = createCustomFunction('inspect-trophy-1', 'custom', { text: 'A magnificent 12-point stag' }, ['dusty']);
    expect(custom.type).toBe('custom');
    expect(validateFunctionDefinition(custom).valid).toBe(true);
  });

  it('rejects invalid function definition schemas', () => {
    const invalid = {
      id: '',
      type: 'unknown-type-hack',
      properties: {},
    };
    const result = validateFunctionDefinition(invalid);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });
});
