import { describe, expect, it } from 'vitest';
import { formatMinigameCatalogEntry, readMinigameGuide } from './MinigameGuide';
import { MINIGAMES } from './MinigameRegistry';
import { BUILDINGS } from '../game/buildings/BuildingRegistry';

describe('illustrated minigame guides', () => {
  const saloon = BUILDINGS.playable.find(building => building.id === 'smithfields-saloon');
  for (const id of ['darts', 'blackjack', 'uno-table']) {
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

  it('formats active vs preparation catalog entries with F-key fallback', () => {
    const poker = MINIGAMES.all.find(g => g.id === 'poker')!;
    const schnautz = MINIGAMES.all.find(g => g.id === 'schwimmen')!;
    const pokerEntry = formatMinigameCatalogEntry(poker, ["Smithfield's Saloon"]);
    const schnautzEntry = formatMinigameCatalogEntry(schnautz, ["Keane's Saloon"]);
    expect(pokerEntry.statusLabel).toBe('Spielbar');
    expect(pokerEntry.controls).toContain('F = Beitreten');
    expect(schnautzEntry.title).toBe('Schnautz 31');
    expect(schnautzEntry.statusLabel).toBe('In Vorbereitung');
    expect(schnautzEntry.controls).toContain('In Vorbereitung');
  });
});
