import type { PairPosition } from './playerModels.js';

export interface MountWasteMarker {
  id: string;
  ownerId: string;
  position: PairPosition;
}

export interface MountWasteResult {
  changed?: boolean;
  objects: MountWasteMarker[];
}

export interface MountWasteCleanup {
  id: string;
  actor: 'player' | 'town';
  position: PairPosition;
}

export const MOUNT_WASTE_REACH = 2.1;

export function canReachMountWaste(position: PairPosition, marker: MountWasteMarker): boolean {
  return Math.abs(marker.position.y - position.y) <= .45
    && Math.hypot(marker.position.x - position.x, marker.position.z - position.z) <= MOUNT_WASTE_REACH;
}
