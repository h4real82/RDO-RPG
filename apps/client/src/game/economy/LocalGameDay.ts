const STORAGE_KEY = 'rdo_solo_play_seconds_v1';
const DAY_SECONDS = 24 * 60;
const CHECKPOINT_SECONDS = 15;

/** Solo Valentine uses fixed daylight. Advance its economy day by active play. */
export class LocalGameDay {
  private saved = 0;
  private elapsed = 0;

  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'>) {
    this.saved = this.read();
  }

  get day(): number {
    return Math.floor((this.saved + this.elapsed) / DAY_SECONDS);
  }

  advance(delta: number): void {
    const before = this.day;
    this.elapsed += delta;
    if (this.day !== before || this.elapsed >= CHECKPOINT_SECONDS) this.save();
  }

  save(): void {
    if (this.elapsed <= 0) return;
    try {
      const total = Math.max(this.saved + this.elapsed, this.read());
      this.storage.setItem(STORAGE_KEY, String(total));
      this.saved = total;
      this.elapsed = 0;
    } catch {
      // Keep unsaved play time in memory so a later checkpoint can retry.
    }
  }

  private read(): number {
    try {
      const value = Number(this.storage.getItem(STORAGE_KEY));
      return Number.isFinite(value) && value >= 0 ? value : 0;
    } catch {
      return 0;
    }
  }
}
