export type TacticalKind =
  | 'sector'
  | 'building'
  | 'editorObject'
  | 'room'
  | 'player'
  | 'npc'
  | 'minigame'
  | 'event';

export interface TacticalIdentity {
  kind: TacticalKind;
  entityId: string;
}

export const tacticalKinds: readonly TacticalKind[] = [
  'event',
  'minigame',
  'npc',
  'player',
  'editorObject',
  'room',
  'building',
  'sector',
];

export function selectionKey({ kind, entityId }: TacticalIdentity): string {
  return `${kind}:${entityId}`;
}

export function compareSelection(a: TacticalIdentity, b: TacticalIdentity): number {
  return tacticalKinds.indexOf(a.kind) - tacticalKinds.indexOf(b.kind) || a.entityId.localeCompare(b.entityId, 'en');
}

export function reconcileSelection<T extends TacticalIdentity>(
  selected: TacticalIdentity | undefined,
  objects: ReadonlyMap<string, T>,
  visible: (kind: TacticalKind) => boolean,
  scopeChanged = false,
): T | undefined {
  return selected && !scopeChanged && visible(selected.kind) ? objects.get(selectionKey(selected)) : undefined;
}

export function sectorContains(polygon: readonly (readonly [number, number])[], x: number, z: number): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [ax, az] = polygon[i], [bx, bz] = polygon[j];
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
  }
  return inside;
}
