import { expect, it } from 'vitest';
import { activePlayerModels, bindActivePlayerModels } from './ActivePlayerModels';

it('keeps the confirmed session models available to minigames until that session ends', () => {
  const releaseOld = bindActivePlayerModels({ characterId: 'cowboy-03', horseId: 'horse-02' });
  const release = bindActivePlayerModels({ characterId: 'cowboy-06', horseId: 'horse-08', characterColor: 'petrol' });
  releaseOld();
  expect(activePlayerModels().character.id).toBe('cowboy-06');
  expect(activePlayerModels().mount.id).toBe('horse-08');
  expect(activePlayerModels().clothingColor.id).toBe('petrol');
  release();
  expect(activePlayerModels().character.id).toBe('cowboy-01');
});
