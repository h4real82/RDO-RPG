import { createImportedGame } from '../imported/ImportedGameHost';
import type { Venue } from '../types';

export function create(parent: HTMLElement, _variant: unknown, _venue: Venue) {
  return createImportedGame(parent, {
    id: 'color-cards',
    title: 'Valentine UNO',
    src: '/minigames/gemini/uno.html',
    description: '3D-Saloon · du gegen drei Bots · eigenständige lokale Übung'
  });
}
