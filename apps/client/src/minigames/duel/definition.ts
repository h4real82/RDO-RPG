import { createImportedGame } from '../imported/ImportedGameHost';
import type { Venue } from '../types';

export function create(parent: HTMLElement, _variant: unknown, _venue: Venue) {
  return createImportedGame(parent, {
    id: 'duel', title: 'Red Dead Duel 1899 · Artillery Outlaws', src: '/minigames/gemini/duel.html'
  });
}
