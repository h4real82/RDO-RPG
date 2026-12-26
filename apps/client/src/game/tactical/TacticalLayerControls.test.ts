import { describe, expect, it } from 'vitest';
import { TacticalLayerControls, isTacticalLayer } from './TacticalLayerControls';
import { compareSelection, sectorContains, selectionKey, type TacticalIdentity } from './TacticalSelection';

describe('tactical filter and picking order', () => {
  it('applies independent booleans and resolves coincident entities independent of insertion order', () => {
    const layers = new TacticalLayerControls();
    const candidates: TacticalIdentity[] = [
      { kind: 'sector', entityId: 'A' }, { kind: 'building', entityId: '2' },
      { kind: 'minigame', entityId: 'b' }, { kind: 'minigame', entityId: 'a' },
      { kind: 'event', entityId: 'a' },
    ];
    const hit = () => selectionKey(candidates.filter(({ kind }) => layers.visible(kind)).sort(compareSelection)[0]);
    expect(hit()).toBe('event:a');
    layers.set('events', false);
    expect(hit()).toBe('minigame:a');
    layers.set('minigames', false);
    expect(hit()).toBe('building:2');
    layers.set('buildings', false);
    expect(hit()).toBe('sector:A');
    expect(isTacticalLayer('toString')).toBe(false);
  });

  it('restricts terrain picking to the configured sector polygon', () => {
    const polygon: [number, number][] = [[-3, -3], [-1, -3], [-1, -1], [-3, -1]];
    expect(sectorContains(polygon, -2, -2)).toBe(true);
    expect(sectorContains(polygon, 0, -2)).toBe(false);
  });
});
