import type { TacticalKind } from './TacticalSelection';

export const tacticalLayers = {
  sectors: '▱ Sektoren',
  buildings: '■ Gebäude',
  players: '▲ Spieler',
  npcs: '● NPCs',
  minigames: '◆ Minigames',
  events: '◇ Ereignisse',
};

export type TacticalLayer = keyof typeof tacticalLayers;

export const layerByKind: Record<TacticalKind, TacticalLayer> = {
  sector: 'sectors', building: 'buildings', player: 'players', npc: 'npcs', minigame: 'minigames', event: 'events',
};

export function isTacticalLayer(value?: string): value is TacticalLayer {
  return value != null && Object.hasOwn(tacticalLayers, value);
}

export class TacticalLayerControls {
  private readonly hidden = new Set<TacticalLayer>();

  set(layer: TacticalLayer, visible: boolean): void {
    if (visible) this.hidden.delete(layer);
    else this.hidden.add(layer);
  }

  visible(kind: TacticalKind): boolean {
    return !this.hidden.has(layerByKind[kind]);
  }
}
