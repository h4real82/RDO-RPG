import { createImportedGame } from '../imported/ImportedGameHost';
import type { Venue } from '../types';

export function create(parent: HTMLElement, _variant: unknown, _venue: Venue) {
  return createImportedGame(parent, {
    id: 'boxing', title: 'Outlaw Brawlers · RDR2 Edition', src: '/minigames/gemini/boxing.html'
  });
}
