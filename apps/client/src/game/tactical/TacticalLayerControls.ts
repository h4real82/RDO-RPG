import type { TacticalKind } from './TacticalSelection';

export const tacticalLayers = {
  sectors: 'Gelände & Sektoren',
  buildings: 'Gebäude',
  editorObjects: 'Editor-Objekte',
  rooms: 'Räume',
  heatmap: 'Heatmap',
  players: 'Spieler',
  npcs: 'NPCs',
  minigames: 'Minigames',
  events: 'Ereignisse',
} as const;

export type TacticalLayer = keyof typeof tacticalLayers;

export const tacticalLayerGroups: readonly { id: 'map' | 'live'; label: string; layers: readonly TacticalLayer[] }[] = [
  { id: 'map', label: 'Kartenebenen', layers: ['sectors', 'buildings', 'editorObjects', 'rooms', 'heatmap'] },
  { id: 'live', label: 'Live & Ziele', layers: ['players', 'npcs', 'minigames', 'events'] },
];

export type TacticalFilterPreset = 'all' | 'navigation' | 'live' | 'editor';

export const tacticalFilterPresets: Record<TacticalFilterPreset, { label: string; layers: readonly TacticalLayer[] }> = {
  all: {
    label: 'Alles',
    layers: ['sectors', 'buildings', 'editorObjects', 'rooms', 'players', 'npcs', 'minigames', 'events'],
  },
  navigation: {
    label: 'Navigation',
    layers: ['sectors', 'buildings'],
  },
  live: {
    label: 'Live',
    layers: ['sectors', 'buildings', 'players', 'npcs', 'minigames', 'events', 'heatmap'],
  },
  editor: {
    label: 'Editor',
    layers: ['sectors', 'buildings', 'editorObjects', 'rooms'],
  },
};

export const layerByKind: Record<TacticalKind, TacticalLayer> = {
  sector: 'sectors',
  building: 'buildings',
  editorObject: 'editorObjects',
  room: 'rooms',
  player: 'players',
  npc: 'npcs',
  minigame: 'minigames',
  event: 'events',
};

export function isTacticalLayer(value?: string): value is TacticalLayer {
  return value != null && Object.hasOwn(tacticalLayers, value);
}

export function isTacticalPreset(value?: string): value is TacticalFilterPreset {
  return value != null && Object.hasOwn(tacticalFilterPresets, value);
}

export class TacticalLayerControls {
  // Heatmap is opt-in inside the briefing so routes and labels stay crisp by default.
  private readonly hidden = new Set<TacticalLayer>(['heatmap']);

  set(layer: TacticalLayer, visible: boolean): void {
    if (visible) this.hidden.delete(layer);
    else this.hidden.add(layer);
  }

  isVisible(layer: TacticalLayer): boolean {
    return !this.hidden.has(layer);
  }

  visible(kind: TacticalKind): boolean {
    return !this.hidden.has(layerByKind[kind]);
  }

  applyPreset(preset: TacticalFilterPreset): Record<TacticalLayer, boolean> {
    const enabled = new Set(tacticalFilterPresets[preset].layers);
    const state = {} as Record<TacticalLayer, boolean>;
    for (const layer of Object.keys(tacticalLayers) as TacticalLayer[]) {
      const show = enabled.has(layer);
      this.set(layer, show);
      state[layer] = show;
    }
    return state;
  }

  snapshot(): Record<TacticalLayer, boolean> {
    const state = {} as Record<TacticalLayer, boolean>;
    for (const layer of Object.keys(tacticalLayers) as TacticalLayer[]) {
      state[layer] = !this.hidden.has(layer);
    }
    return state;
  }
}
