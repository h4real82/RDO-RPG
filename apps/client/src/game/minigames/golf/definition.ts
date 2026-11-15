import { GolfGame } from './GolfGame';
import type { Venue } from '../types';

export function create(parent: HTMLElement, _variant: unknown, _venue: Venue) {
  let game: GolfGame | undefined;

  return {
    get isOpen() {
      return Boolean(game);
    },
    open() {
      if (game) return;
      game = new GolfGame(parent, {
        onClose: () => {
          game?.dispose();
          game = undefined;
        },
      });
    },
    dispose() {
      game?.dispose();
      game = undefined;
    },
  };
}
