import { describe, expect, it } from 'vitest';
import { readPlayerModelSelection, storePlayerModelSelection } from './PlayerModelSelection';

describe('player model selection', () => {
  it('uses the current choice for launch even when browser writes are blocked', () => {
    const storage = {
      getItem: () => 'horse-01',
      setItem: () => { throw new Error('blocked'); },
    };
    expect(storePlayerModelSelection(storage, 'blocked', { kind: 'horses', id: 'horse-04' })).toBe(false);
    expect(readPlayerModelSelection(storage, 'blocked').horseId).toBe('horse-04');
    expect(readPlayerModelSelection(storage, 'guest').horseId).toBe('horse-01');
  });
  it('keeps an account selection separate from guest and other accounts', () => {
    const values = new Map([
      ['rdo-rpg:model-preview:guest:characters', 'cowboy-02'],
      ['rdo-rpg:model-preview:guest:horses', 'horse-02'],
      ['rdo-rpg:model-preview:alice:horses', 'horse-04'],
    ]);
    const storage = { getItem: (key: string) => values.get(key) ?? null };
    expect(readPlayerModelSelection(storage, 'alice', 'cowboy-05')).toEqual({ characterId: 'cowboy-05', horseId: 'horse-04' });
    expect(readPlayerModelSelection(storage, 'bob')).toEqual({ characterId: 'cowboy-01', horseId: 'horse-01' });
    expect(readPlayerModelSelection(storage, 'guest')).toEqual({ characterId: 'cowboy-02', horseId: 'horse-02' });
  });

  it('reads existing guest selections and ignores invalid saved model IDs', () => {
    const values = new Map([['rdo-rpg:model-preview:guest:horses', 'horse-09'], ['rdo-rpg:horse-id', 'horse-07']]);
    expect(readPlayerModelSelection({ getItem: key => values.get(key) ?? null }, 'guest', 'cowboy-04'))
      .toEqual({ characterId: 'cowboy-04', horseId: 'horse-07' });
  });
});
