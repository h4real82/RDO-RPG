import { Group, Vector3, type Scene } from 'three';
import { WalkingPedestrian, type PedestrianStyle } from '../npcs/WalkingPedestrian';

/**
 * Discoverable escort stops in front of town buildings.
 *
 * Nothing about these actions is listed in a menu: the invitation only appears
 * once the barn-find is parked still and close in front of the building. The
 * sequence then plays out in world space - the ladies walk (not slide) out of the
 * doorway, board the car, and only then the discreet censorship overlay covers
 * the screen. After it ends they step out and walk back inside.
 */
export type VehicleSeat = 'passenger' | 'back-left' | 'back-middle' | 'back-right';

export interface EscortGuestDefinition {
  name: string;
  seat: VehicleSeat;
  style?: PedestrianStyle;
}

export interface EscortStopDefinition {
  /** Building registry id, e.g. `hotel`. */
  id: string;
  /** Short in-world invitation shown only while parked. */
  invite: string;
  stop: { x: number; y: number; z: number };
  radius: number;
  /** Doorway the ladies come out of. */
  exit: { x: number; y: number; z: number };
  /** Kerb waypoint between doorway and car. */
  curb: { x: number; y: number; z: number };
  honks: number;
  privateDurationMs: number;
  guests: EscortGuestDefinition[];
}

export interface PedestrianActor {
  readonly root: Group;
  setLocomotion(speedMetersPerSecond: number): void;
  setPose(pose: 'stand' | 'walk' | 'sit'): void;
  update(deltaSeconds: number): void;
  dispose(): void;
}

export interface VehicleEscortOptions {
  scene: Scene;
  ground: { heightAt(x: number, z: number, referenceY?: number): number | undefined };
  stops: EscortStopDefinition[];
  getCar: () => Group | undefined;
  /** Must resolve when the overlay is gone; only then the ladies step out. */
  onCensor: (durationMs: number) => Promise<void>;
  onHonk?: () => Promise<void> | void;
  onCompleted?: (stop: EscortStopDefinition) => void;
  /**
   * Reports the guests that are currently seated in the car (empty list once they
   * step out again) so the vehicle can track its five places and the rear-bench
   * overload.
   */
  onSeatsChanged?: (guests: readonly EscortGuestDefinition[]) => void;
  createPedestrian?: (guest: EscortGuestDefinition) => PedestrianActor;
}

export type EscortPhase = 'idle' | 'walking-in' | 'private' | 'walking-out';

export interface EscortPrompt {
  stopId: string;
  text: string;
}

interface Walker {
  guest: EscortGuestDefinition;
  pedestrian: PedestrianActor;
  path: Vector3[];
  leg: number;
  speed: number;
  arrived: boolean;
}

/** Passenger and rear bench offsets in car space (+Z forward, +X right). */
export const SEAT_OFFSETS: Record<VehicleSeat, { x: number; y: number; z: number }> = {
  passenger: { x: 0.38, y: 0.0, z: -0.15 },
  'back-left': { x: -0.42, y: 0.0, z: -1.15 },
  'back-middle': { x: 0.0, y: 0.0, z: -1.15 },
  'back-right': { x: 0.42, y: 0.0, z: -1.15 }
};

/** The car counts as parked below this speed. */
export const PARKED_SPEED = 0.55;
/** How long the car must stand still before the invitation appears. */
export const REVEAL_DELAY = 0.55;
/** Walking speed of the ladies leaving/entering the building. */
export const WALK_SPEED = 1.15;
/** They run when the doorway is far from the kerb. */
export const RUN_SPEED = 2.35;
const CAR_DRIFT_LIMIT = 3.5;

const distanceXZ = (a: { x: number; z: number }, b: { x: number; z: number }): number =>
  Math.hypot(a.x - b.x, a.z - b.z);

export class VehicleEscortService {
  private phase: EscortPhase = 'idle';
  private walkers: Walker[] = [];
  private promptStop?: EscortStopDefinition;
  private activeStop?: EscortStopDefinition;
  private dwell = 0;
  private privateTimer = 0;
  private readonly spent = new Set<string>();
  private readonly anchor = new Vector3();
  private readonly door = new Vector3();
  private disposed = false;
  private car = { x: 0, y: 0, z: 0, yaw: 0, speed: 0 };

  constructor(private readonly options: VehicleEscortOptions) {}

  get phaseState(): EscortPhase {
    return this.phase;
  }

  get pedestrianCount(): number {
    return this.walkers.length;
  }

  /** Diagnostics for the dev preview (dwell before an invitation appears). */
  get diagnostics(): { stops: number; dwell: number; prompt?: string; spent: string[] } {
    return { stops: this.options.stops.length, dwell: this.dwell, prompt: this.promptStop?.id, spent: [...this.spent] };
  }

  /** Only set while the car stands still inside a stop radius. */
  get prompt(): EscortPrompt | undefined {
    return this.promptStop ? { stopId: this.promptStop.id, text: this.promptStop.invite } : undefined;
  }

  update(deltaSeconds: number, car: { x: number; y: number; z: number; yaw: number; speed: number }): void {
    if (this.disposed || !Number.isFinite(deltaSeconds)) return;
    const dt = Math.max(0, Math.min(0.1, deltaSeconds));
    this.car = { ...car };
    this.rearmDistantStops();

    if (this.phase === 'idle') {
      this.reveal(dt);
    } else if (this.phase === 'walking-in') {
      this.advance(dt);
      if (this.walkers.every(walker => walker.arrived)) this.board();
    } else if (this.phase === 'private') {
      this.privateTimer -= dt;
      if (this.privateTimer <= 0) this.dismiss();
    } else {
      this.advance(dt);
      if (this.walkers.every(walker => walker.arrived)) this.finish();
    }

    if (this.phase !== 'idle' && distanceXZ(car, this.anchor) > CAR_DRIFT_LIMIT) this.abort();
  }

  /** Starts the discovered sequence; false when nothing is being offered. */
  trigger(): boolean {
    if (this.disposed || this.phase !== 'idle') return false;
    const stop = this.promptStop;
    if (!stop || stop.guests.length === 0) return false;

    this.activeStop = stop;
    this.promptStop = undefined;
    this.dwell = 0;
    this.anchor.set(this.car.x, this.car.y, this.car.z);
    const rightX = Math.cos(this.car.yaw);
    const rightZ = -Math.sin(this.car.yaw);
    this.door.set(this.car.x + rightX * 1.2, this.car.y, this.car.z + rightZ * 1.2);

    for (let index = 0; index < stop.honks; index += 1) {
      try {
        const honk = this.options.onHonk?.();
        if (honk && typeof (honk as Promise<void>).catch === 'function') {
          void (honk as Promise<void>).catch(() => undefined);
        }
      } catch (error) {
        console.error('[VehicleEscortService] Horn failed.', error);
      }
    }

    this.walkers = stop.guests.slice(0, 3).map((guest, index) => {
      const pedestrian = this.options.createPedestrian?.(guest) ?? new WalkingPedestrian({ style: guest.style ?? 'dress' });
      pedestrian.root.position.set(stop.exit.x, stop.exit.y, stop.exit.z);
      pedestrian.root.rotation.y = Math.atan2(this.door.x - stop.exit.x, this.door.z - stop.exit.z);
      pedestrian.setPose('walk');
      this.options.scene.add(pedestrian.root);
      const target = new Vector3(
        this.door.x + rightX * 0.45 * index,
        this.door.y,
        this.door.z + rightZ * 0.45 * index
      );
      return {
        guest,
        pedestrian,
        path: [new Vector3(stop.curb.x, stop.curb.y, stop.curb.z), target],
        leg: 0,
        speed: distanceXZ(stop.exit, this.door) > 6 ? RUN_SPEED : WALK_SPEED,
        arrived: false
      } satisfies Walker;
    });

    this.phase = 'walking-in';
    return true;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clearWalkers();
    this.notifySeats([]);
    this.promptStop = undefined;
    this.phase = 'idle';
  }

  /** Cancels a running sequence, e.g. when the player leaves the car. */
  abortSequence(): void {
    if (this.phase === 'idle') return;
    this.abort();
  }

  private rearmDistantStops(): void {
    for (const stop of this.options.stops) {
      if (this.spent.has(stop.id) && distanceXZ(this.car, stop.stop) > stop.radius + 2) this.spent.delete(stop.id);
    }
  }

  private reveal(dt: number): void {
    if (this.car.speed > PARKED_SPEED) {
      this.dwell = 0;
      this.promptStop = undefined;
      return;
    }
    const candidate = this.options.stops.find(stop => !this.spent.has(stop.id) && distanceXZ(this.car, stop.stop) <= stop.radius);
    if (!candidate) {
      this.dwell = 0;
      this.promptStop = undefined;
      return;
    }
    this.dwell += dt;
    this.promptStop = this.dwell >= REVEAL_DELAY ? candidate : undefined;
  }

  private advance(dt: number): void {
    for (const walker of this.walkers) {
      const position = walker.pedestrian.root.position;
      if (walker.arrived) {
        walker.pedestrian.setLocomotion(0);
        walker.pedestrian.update(dt);
        continue;
      }
      let budget = walker.speed * dt;
      while (budget > 0 && walker.leg < walker.path.length) {
        const target = walker.path[walker.leg];
        const dx = target.x - position.x;
        const dz = target.z - position.z;
        const remaining = Math.hypot(dx, dz);
        if (remaining < 0.06) {
          walker.leg += 1;
          continue;
        }
        const step = Math.min(remaining, budget);
        position.x += (dx / remaining) * step;
        position.z += (dz / remaining) * step;
        walker.pedestrian.root.rotation.y = Math.atan2(dx, dz);
        const ground = this.options.ground.heightAt(position.x, position.z, position.y);
        if (ground !== undefined) position.y = ground;
        budget -= step;
      }
      if (walker.leg >= walker.path.length) {
        walker.arrived = true;
        walker.pedestrian.setLocomotion(0);
        walker.pedestrian.setPose('stand');
      } else {
        walker.pedestrian.setLocomotion(walker.speed);
      }
      walker.pedestrian.update(dt);
    }
  }

  private board(): void {
    const stop = this.activeStop;
    if (!stop || !this.options.getCar()) {
      this.abort();
      return;
    }
    // Seat positions are computed in world space instead of parenting to the car
    // wrapper, which carries a non-uniform fixture scale from the room appearance.
    const cos = Math.cos(this.car.yaw);
    const sin = Math.sin(this.car.yaw);
    for (const walker of this.walkers) {
      const seat = SEAT_OFFSETS[walker.guest.seat] ?? SEAT_OFFSETS.passenger;
      const root = walker.pedestrian.root;
      root.position.set(
        this.car.x + seat.x * cos + seat.z * sin,
        this.car.y + seat.y,
        this.car.z - seat.x * sin + seat.z * cos
      );
      root.rotation.set(0, this.car.yaw, 0);
      walker.pedestrian.setLocomotion(0);
      walker.pedestrian.setPose('sit');
    }

    // The privacy filter only starts once everybody is seated inside the car.
    this.notifySeats(this.walkers.map((walker) => walker.guest));
    this.phase = 'private';
    this.privateTimer = Math.max(0.5, stop.privateDurationMs / 1000);
    try {
      void this.options.onCensor(stop.privateDurationMs).catch(error =>
        console.error('[VehicleEscortService] Censorship overlay failed.', error)
      );
    } catch (error) {
      console.error('[VehicleEscortService] Censorship overlay failed.', error);
    }
  }

  private dismiss(): void {
    const stop = this.activeStop;
    if (!stop) {
      this.abort();
      return;
    }
    const forwardX = Math.sin(this.car.yaw);
    const forwardZ = Math.cos(this.car.yaw);
    this.walkers.forEach((walker, index) => {
      walker.pedestrian.root.position.set(
        this.car.x - forwardX * 0.35 * index,
        this.car.y,
        this.car.z - forwardZ * 0.35 * index
      );
      const ground = this.options.ground.heightAt(
        walker.pedestrian.root.position.x,
        walker.pedestrian.root.position.z,
        this.car.y
      );
      if (ground !== undefined) walker.pedestrian.root.position.y = ground;
      walker.pedestrian.setPose('walk');
      walker.pedestrian.setLocomotion(WALK_SPEED);
      walker.path = [
        new Vector3(stop.curb.x, stop.curb.y, stop.curb.z),
        new Vector3(stop.exit.x, stop.exit.y, stop.exit.z)
      ];
      walker.leg = 0;
      walker.arrived = false;
      walker.speed = WALK_SPEED;
    });
    this.notifySeats([]);
    this.phase = 'walking-out';
  }

  private finish(): void {
    const stop = this.activeStop;
    this.clearWalkers();
    this.phase = 'idle';
    this.activeStop = undefined;
    if (!stop) return;
    this.spent.add(stop.id);
    try {
      this.options.onCompleted?.(stop);
    } catch (error) {
      console.error('[VehicleEscortService] Completion handler failed.', error);
    }
  }

  private abort(): void {
    this.clearWalkers();
    this.notifySeats([]);
    this.phase = 'idle';
    this.activeStop = undefined;
    this.privateTimer = 0;
  }

  /** Guests that just sat down or stepped out; empty list means the car is empty. */
  private notifySeats(guests: readonly EscortGuestDefinition[]): void {
    try {
      this.options.onSeatsChanged?.(guests);
    } catch (error) {
      console.error('[VehicleEscortService] Seat notification failed.', error);
    }
  }

  private clearWalkers(): void {
    for (const walker of this.walkers) {
      try {
        walker.pedestrian.dispose();
      } catch (error) {
        console.error('[VehicleEscortService] Could not dispose pedestrian.', error);
      }
    }
    this.walkers = [];
  }
}
