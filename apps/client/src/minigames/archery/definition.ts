import { createImportedGame } from '../imported/ImportedGameHost';
import type { Venue } from '../types';

export function create(parent: HTMLElement, _variant: unknown, _venue: Venue) {
  return createImportedGame(parent, {
    id: 'archery', title: 'Red Dead Archery · Outlaw Duel', src: '/minigames/gemini/archery.html'
  });
}
