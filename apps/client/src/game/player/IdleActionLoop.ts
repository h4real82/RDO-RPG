interface IdleRule<Action> {
  action: Action;
  minimum: number;
  extraWait: number;
  duration: number;
  marker?: number;
}

export interface IdleActionFrame<Action> {
  action: Action;
  id: string;
  progress: number;
  influence: number;
}

export class IdleActionLoop<Action> {
  frame?: IdleActionFrame<Action>;
  private interrupted?: IdleActionFrame<Action>;
  private queue?: IdleRule<Action>;
  private wait = 0;
  private elapsed = 0;
  private markerSent = false;

  constructor(
    private readonly rules: readonly IdleRule<Action>[],
    private readonly random = Math.random,
    private readonly nextId: () => string = () => crypto.randomUUID(),
    private readonly onMarker?: (event: { action: Action; id: string }) => void,
  ) {}

  get pose(): IdleActionFrame<Action> | undefined { return this.frame ?? this.interrupted; }

  update(seconds: number, idle: boolean): IdleActionFrame<Action> | undefined {
    if (!Number.isFinite(seconds) || seconds < 0 || this.rules.length === 0) return this.frame;
    if (!idle && this.frame) this.interrupted = this.frame;
    if (this.interrupted) {
      this.interrupted.influence -= seconds / .18;
      if (this.interrupted.influence <= 0) this.interrupted = undefined;
    }
    if (!idle) {
      this.queue = undefined;
      this.frame = undefined;
      return undefined;
    }
    if (!this.queue) {
      this.queue = this.rules[Math.min(this.rules.length - 1, Math.floor(this.random() * this.rules.length))];
      this.wait = this.queue.minimum + this.random() * this.queue.extraWait;
    }
    if (!this.frame) {
      this.wait -= seconds;
      if (this.wait > 1e-7) return undefined;
      this.elapsed = 0;
      this.markerSent = false;
      this.frame = { action: this.queue.action, id: this.nextId(), progress: 0, influence: 1 };
      return this.frame;
    }
    this.elapsed += seconds;
    this.frame.progress = Math.min(1, this.elapsed / this.queue.duration);
    if (!this.markerSent && this.queue.marker !== undefined && this.frame.progress >= this.queue.marker) {
      this.markerSent = true;
      this.onMarker?.({ action: this.frame.action, id: this.frame.id });
    }
    if (this.frame.progress === 1) {
      this.frame = undefined;
      this.queue = undefined;
    }
    return this.frame;
  }
}

export const riderIdleActions = [
  { action: 'nose', minimum: 45, extraWait: 38, duration: 3.4 },
  { action: 'scratch', minimum: 54, extraWait: 41, duration: 2.8 },
  { action: 'smoke', minimum: 78, extraWait: 62, duration: 12 },
] as const;
export type RiderIdleAction = typeof riderIdleActions[number]['action'];

export const horseIdleActions = [
  { action: 'paw', minimum: 16, extraWait: 21, duration: 2.25 },
  { action: 'tail', minimum: 12, extraWait: 17, duration: 1.85 },
  { action: 'waste', minimum: 72, extraWait: 61, duration: 4.8, marker: .64 },
] as const;
export type HorseIdleAction = typeof horseIdleActions[number]['action'];
