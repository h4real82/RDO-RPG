import { canReachMountWaste, type MountWasteCleanup, type MountWasteMarker, type MountWasteResult } from '@rdo-rpg/shared';

export interface MountWastePort {
  list(): Promise<MountWasteResult>;
  add(marker: MountWasteMarker): Promise<MountWasteResult>;
  clean(action: MountWasteCleanup): Promise<MountWasteResult>;
  canAssignCleaner(): boolean;
  observe?(listener: (snapshot: MountWasteResult) => void): () => void;
}

export class LocalMountWastePort implements MountWastePort {
  private readonly objects = new Map<string, MountWasteMarker>();
  private readonly removed = new Set<string>();

  async list(): Promise<MountWasteResult> { return { objects: [...this.objects.values()] }; }
  async add(marker: MountWasteMarker): Promise<MountWasteResult> {
    const changed = !this.removed.has(marker.id) && !this.objects.has(marker.id);
    if (changed) this.objects.set(marker.id, marker);
    return { changed, ...await this.list() };
  }
  async clean(action: MountWasteCleanup): Promise<MountWasteResult> {
    const marker = this.objects.get(action.id);
    const changed = Boolean(marker && canReachMountWaste(action.position, marker));
    if (changed) { this.objects.delete(action.id); this.removed.add(action.id); }
    return { changed, ...await this.list() };
  }
  canAssignCleaner(): boolean { return true; }
}
