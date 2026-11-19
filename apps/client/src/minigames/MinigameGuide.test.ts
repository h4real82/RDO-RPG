import { describe, expect, it } from 'vitest';
import { readMinigameGuide } from './MinigameGuide';
import { MINIGAMES } from './MinigameRegistry';
import { BUILDINGS } from '../game/buildings/BuildingRegistry';

describe('illustrated minigame guides', () => {
  const saloon = BUILDINGS.playable.find(building => building.id === 'smithfields-saloon');
  for (const id of ['darts', 'blackjack', 'uno-table', 'maexchen-table']) {
    it(`uses the installed ${id} rules and actual saloon floor`, () => {
      const action = saloon?.actions.find(action => action.id === id);
      expect(action?.floorId).toBe('ground');
      const { variant } = MINIGAMES.resolve(action!.gameId!, action!.variantId!);
      const guide = readMinigameGuide(variant);
      expect(guide?.image).toBe(`/runtime/valentine/frontier-ui/guide-${id}.jpg`);
      expect(guide?.controls.length).toBeGreaterThan(0);
      expect(readMinigameGuide({ ...(variant as object), rulesVersion: 'new-rules' })).toBeUndefined();
    });
  }
});
