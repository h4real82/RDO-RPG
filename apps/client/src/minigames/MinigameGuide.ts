import type { MinigameDefinition } from './types';

export interface MinigameGuide {
  rulesVersion: string;
  image: string;
  spot: string;
  rule: string;
  controls: string;
}

export interface MinigameCatalogEntry {
  id: string;
  title: string;
  planned: boolean;
  statusLabel: 'In Vorbereitung' | 'Spielbar';
  guide?: MinigameGuide;
  locations: string[];
  rule: string;
  controls: string;
}

/** Hide guide copy and media when the ruleset has changed since review. */
export function readMinigameGuide(variant: unknown): MinigameGuide | undefined {
  if (!variant || typeof variant !== 'object') return undefined;
  const { rulesVersion, guide } = variant as { rulesVersion?: string; guide?: Partial<MinigameGuide> };
  if (!rulesVersion || !guide || guide.rulesVersion !== rulesVersion) return undefined;
  if (!guide.image || !guide.spot || !guide.rule || !guide.controls) return undefined;
  return { rulesVersion, image: guide.image, spot: guide.spot, rule: guide.rule, controls: guide.controls };
}

export function formatMinigameCatalogEntry(game: MinigameDefinition, locations: string[]): MinigameCatalogEntry {
  let guide: MinigameGuide | undefined;
  for (const v of game.variants.values()) {
    guide = readMinigameGuide(v);
    if (guide) break;
  }
  const planned = game.planned;
  return {
    id: game.id,
    title: game.name ?? game.id,
    planned,
    statusLabel: planned ? 'In Vorbereitung' : 'Spielbar',
    guide,
    locations: locations.length ? locations : ['Valentine · Ortsbereich / Saloon'],
    rule: planned
      ? (game.notes ?? 'Dieses Minigame befindet sich derzeit in Vorbereitung.')
      : (guide?.rule ?? game.notes ?? 'Interagiere mit F am jeweiligen Spielort in Valentine.'),
    controls: planned
      ? 'In Vorbereitung · Noch nicht im Spiel verfügbar'
      : (guide?.controls ?? 'F = Beitreten · Maus / Tastatur = Spielen · Esc = Beenden'),
  };
}
