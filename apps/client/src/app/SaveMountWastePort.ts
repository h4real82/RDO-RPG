import type { MountWasteCleanup, MountWasteMarker, MountWasteResult } from '@rdo-rpg/shared';
import { LocalMountWastePort, type MountWastePort } from '../game/sessions/MountWastePort';
import type { SessionProfileClient } from './SessionProfileClient';

export class SaveMountWastePort implements MountWastePort {
  private readonly local = new LocalMountWastePort();
  private migration: Promise<void> = Promise.resolve();
  constructor(private readonly client: SessionProfileClient, private saveId?: string) {}

  bind(saveId: string): Promise<void> {
    const transfer = (async () => {
      const pending = await this.local.list();
      for (const marker of pending.objects) await this.client.addMountWaste(saveId, marker);
      this.saveId = saveId;
    })();
    this.migration = transfer.catch(() => {});
    return transfer;
  }

  async list(): Promise<MountWasteResult> {
    await this.migration;
    return this.saveId ? this.client.listMountWaste(this.saveId) : this.local.list();
  }

  async add(marker: MountWasteMarker): Promise<MountWasteResult> {
    await this.migration;
    return this.saveId ? this.client.addMountWaste(this.saveId, marker) : this.local.add(marker);
  }

  async clean(action: MountWasteCleanup): Promise<MountWasteResult> {
    await this.migration;
    return this.saveId ? this.client.cleanMountWaste(this.saveId, action.id) : this.local.clean(action);
  }

  canAssignCleaner(): boolean { return true; }
}
