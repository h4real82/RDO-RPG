import { CornholeGame } from './CornholeGame';
import type { Venue } from '../types';

export function create(parent: HTMLElement, variant: unknown, _venue: Venue) {
  return new CornholeGame(parent, variant);
}
