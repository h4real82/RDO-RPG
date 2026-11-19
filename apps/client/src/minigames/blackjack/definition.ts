import { createImportedGame } from '../imported/ImportedGameHost';
import type { Venue } from '../types';

export function create(parent: HTMLElement, _variant: unknown, _venue: Venue) {
  return createImportedGame(parent, {
    id: 'blackjack', title: 'Red Dead Blackjack 1899 · Valentine Saloon', src: '/minigames/gemini/blackjack.html'
  });
}
