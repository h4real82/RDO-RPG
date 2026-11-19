import type { RoomFixture } from './RoomDraft';

export interface OutdoorCatalogItem {
  id: string;
  name: string;
  kind: string;
  defaultSize: { x: number; y: number; z: number };
  color: string;
  collision: boolean;
  blocksMovement: boolean;
  walkable?: boolean;
}

export const OUTDOOR_CATALOG: OutdoorCatalogItem[] = [
  {
    id: 'outdoor-barrel',
    name: 'Holzfass (Regen/Vorratsfass)',
    kind: 'barrel',
    defaultSize: { x: 0.65, y: 0.95, z: 0.65 },
    color: '#8b5a2b',
    collision: true,
    blocksMovement: true,
  },
  {
    id: 'outdoor-feed-barrel',
    name: 'Futterfass / Eimer',
    kind: 'feed-barrel',
    defaultSize: { x: 0.55, y: 0.75, z: 0.55 },
    color: '#704214',
    collision: true,
    blocksMovement: true,
  },
  {
    id: 'outdoor-bench',
    name: 'Verandabank mit Holzlehne',
    kind: 'bench',
    defaultSize: { x: 1.8, y: 0.85, z: 0.65 },
    color: '#5c4033',
    collision: true,
    blocksMovement: true,
  },
  {
    id: 'outdoor-railing',
    name: 'Holzgeländer mit Balustern',
    kind: 'railing',
    defaultSize: { x: 2.5, y: 0.95, z: 0.15 },
    color: '#6e4726',
    collision: true,
    blocksMovement: true,
  },
  {
    id: 'outdoor-exterior-stair',
    name: 'Außentreppe mit Handlauf',
    kind: 'exterior-stair',
    defaultSize: { x: 1.6, y: 1.2, z: 2.2 },
    color: '#543d2b',
    collision: true,
    blocksMovement: false,
    walkable: true,
  },
  {
    id: 'outdoor-streetlamp',
    name: 'Straßenlaterne / Öllampe',
    kind: 'streetlamp',
    defaultSize: { x: 0.45, y: 2.8, z: 0.45 },
    color: '#2d3748',
    collision: true,
    blocksMovement: true,
  },
  {
    id: 'outdoor-hitching-post',
    name: 'Anbindebalken für Pferde',
    kind: 'hitching-post',
    defaultSize: { x: 2.2, y: 0.95, z: 0.35 },
    color: '#4a3525',
    collision: true,
    blocksMovement: true,
  },
];

export function createOutdoorFixture(
  item: OutdoorCatalogItem,
  position: { x: number; y: number; z: number },
  yaw = 0
): RoomFixture {
  const uuid = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : 'uuid-' + Math.random().toString(36).substring(2, 11);

  return {
    id: `entwurf-outdoor-${uuid}`,
    kind: item.kind,
    position: { ...position },
    size: { ...item.defaultSize },
    yaw,
    color: item.color,
    collision: item.collision,
  };
}

export function isOutdoorKind(kind?: string): boolean {
  if (!kind) return false;
  return OUTDOOR_CATALOG.some(item => item.kind === kind);
}
