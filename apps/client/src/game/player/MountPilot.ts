import type { PlayerMovement, PlayerPosition } from './PlayerController';
import { mountAnimationProfiles, type PlayerMountState } from '@rdo-rpg/shared';

export const MOUNT_PILOT_MODELS = {
  characterId: 'cowboy-01',
  horseId: 'horse-01',
  // Authored contact positions relative to the imported saddle marker in metres.
  ...mountAnimationProfiles['horse-01'],
} as const;

const gaits = [
  { name: 'stand', speed: 0, stride: 1.3, duty: .9, lift: 0, riderLean: 0, riderBounce: 0, offsets: [0, .5, .25, .75] },
  { name: 'walk', speed: 2, stride: 1.5, duty: .72, lift: .09, riderLean: .035, riderBounce: .018, offsets: [0, .5, .25, .75] },
  { name: 'trot', speed: 4, stride: 2.1, duty: .54, lift: .16, riderLean: .09, riderBounce: .09, offsets: [0, .5, .5, 0] },
  { name: 'canter', speed: 6.5, stride: 2.7, duty: .49, lift: .23, riderLean: .19, riderBounce: .12, offsets: [0, .31, .48, .10] },
  { name: 'gallop', speed: 10, stride: 3.3, duty: .41, lift: .30, riderLean: .31, riderBounce: .14, offsets: [0, .18, .49, .32] },
] as const;

export function mountGaitAtSpeed(speed: number) {
  return gaits.reduce((best, gait) => Math.abs(gait.speed - speed) < Math.abs(best.speed - speed) ? gait : best);
}

export function mountGaitBlend(speed: number) {
  const upper = gaits.findIndex(gait => speed < gait.speed);
  if (upper < 1) return { lower: gaits[4], upper: gaits[4], blend: 0 };
  const from = gaits[upper - 1], to = gaits[upper];
  return { lower: from, upper: to, blend: Math.max(0, (speed - from.speed) / (to.speed - from.speed)) };
}

export type MountState = PlayerMountState;
export const mountApproachFraction = .24;
export function mountSeatBlend(progress: number): number {
  return Math.max(0, Math.min(1, (progress - mountApproachFraction) / (1 - mountApproachFraction)));
}

export type MountRigPose = Pick<MountPilot, 'position' | 'yaw' | 'speed' | 'phase' | 'state' | 'progress'> & {
  seatBlend?: number;
};
type Interaction = 'mounting' | 'dismounting' | 'stopping' | 'blocked' | 'none';

interface MountTerrain {
  prepareSide(from: PlayerPosition, to: PlayerPosition): PlayerPosition | undefined;
  move(from: PlayerPosition, to: PlayerPosition, yaw: number): PlayerPosition | undefined;
}

const transferSeconds = 1.3;
const callDistance = 1.65;
const callSpeed = 2;
const staminaDrain = .10;
const staminaRecovery = .12;
const lerp = (from: number, to: number, alpha: number) => from + (to - from) * alpha;
const signedAngle = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
const blendedStride = (speed: number) => {
  const { lower, upper, blend } = mountGaitBlend(speed);
  return lerp(lower.stride, upper.stride, blend);
};

/** Ground and collision constrain the simulation. The model consumes its pose and phase separately. */
export class MountPilot {
  readonly position: PlayerPosition;
  riderGround: PlayerPosition;
  transferStart: PlayerPosition;
  state: MountState = 'standing';
  speed = 0;
  phase = 0;
  progress = 0;
  side: -1 | 1 = 1;
  notice = '';
  private velocity = 0;
  private dismountRequested = false;
  private called = false;
  private endurance = 1;
  private exhausted = false;

  constructor(position: PlayerPosition, public yaw: number, private readonly sideClearance: number,
    private readonly terrain: MountTerrain, private readonly strideAtSpeed = blendedStride) {
    this.position = { ...position };
    this.riderGround = { ...position };
    this.transferStart = { ...position };
  }

  get active(): boolean { return this.state !== 'standing'; }
  get calling(): boolean { return this.called; }
  get stamina(): number { return this.endurance; }
  get gait() { return mountGaitAtSpeed(this.speed); }

  call(rider: PlayerPosition): boolean {
    if (this.active) return false;
    this.called = Math.hypot(rider.x - this.position.x, rider.z - this.position.z) > callDistance + .01;
    this.notice = this.called ? 'Dein Pferd kommt.' : '';
    return true;
  }

  cancelCall(notice = ''): void {
    if (!this.called) return;
    this.called = false;
    this.notice = notice;
    this.speed = 0;
  }

  canInteract(rider: PlayerPosition): boolean {
    return this.active || (Math.abs(rider.y - this.position.y) <= .45
      && Math.hypot(rider.x - this.position.x, rider.z - this.position.z) <= 2.7);
  }

  interact(rider: PlayerPosition): Interaction {
    if (!this.canInteract(rider)) return 'none';
    if (this.state === 'riding') {
      this.notice = '';
      if (this.speed > .08) { this.dismountRequested = true; return 'stopping'; }
      return this.beginDismount();
    }
    if (this.state !== 'standing') return 'none';
    const side = (rider.x - this.position.x) * Math.cos(this.yaw) - (rider.z - this.position.z) * Math.sin(this.yaw) < 0 ? -1 : 1;
    const contact = this.terrain.prepareSide(rider, this.sidePoint(side));
    if (!contact) { this.notice = 'Auf dieser Seite fehlt ein freier Standplatz.'; return 'blocked'; }
    this.cancelCall();
    this.notice = '';
    this.riderGround = contact;
    this.transferStart = { ...rider };
    this.side = side;
    this.state = 'mounting';
    this.progress = 0;
    return 'mounting';
  }

  update(delta: number, movement: PlayerMovement, sprint: boolean, callRider?: PlayerPosition): void {
    const dt = Math.max(0, Math.min(.05, delta));
    if (!Number.isFinite(dt) || dt === 0) return;
    if (this.state === 'standing') {
      this.recoverStamina(dt, false);
      if (this.called && callRider) this.approach(callRider, dt);
      else this.cancelCall('Hierhin kann dein Pferd nicht folgen.');
      return;
    }
    if (this.state === 'mounting' || this.state === 'dismounting') {
      this.progress = Math.min(1, this.progress + dt / transferSeconds);
      if (this.progress === 1) this.state = this.state === 'mounting' ? 'riding' : 'standing';
      return;
    }
    const magnitude = this.dismountRequested ? 0 : Math.min(1, Math.hypot(movement.forward, movement.right));
    const sprinting = sprint && !this.exhausted && magnitude > .65;
    const desiredSpeed = magnitude * (sprinting ? 10 : 6.5);
    if (magnitude > .01) {
      const desiredYaw = Math.atan2(movement.right, -movement.forward);
      const change = signedAngle(desiredYaw - this.yaw);
      const turn = dt * lerp(2.8, 1.45, Math.min(1, this.speed / 10));
      const yaw = this.yaw + Math.max(-turn, Math.min(turn, change));
      if (this.terrain.move(this.position, this.position, yaw)) this.yaw = yaw;
    }
    const acceleration = dt * (desiredSpeed > this.velocity ? 2.4 : 5.5);
    this.velocity += Math.max(-acceleration, Math.min(acceleration, desiredSpeed - this.velocity));
    const distance = this.velocity * dt;
    const candidate = {
      x: this.position.x + Math.sin(this.yaw) * distance, y: this.position.y,
      z: this.position.z + Math.cos(this.yaw) * distance,
    };
    const next = distance > 0 ? this.terrain.move(this.position, candidate, this.yaw) : undefined;
    if (next) {
      this.speed = Math.hypot(next.x - this.position.x, next.z - this.position.z) / dt;
      Object.assign(this.position, next);
    } else {
      this.speed = 0;
      this.velocity = 0;
    }
    if (sprinting && this.speed > 6.55) {
      this.endurance = Math.max(0, this.endurance - dt * staminaDrain);
      if (this.endurance === 0) this.exhausted = true;
    } else {
      this.recoverStamina(dt, sprint);
    }
    this.advancePhase(dt);
    if (this.dismountRequested && this.speed <= .08) this.beginDismount();
  }

  private recoverStamina(dt: number, sprint: boolean): void {
    this.endurance = Math.min(1, this.endurance + dt * staminaRecovery);
    if (!sprint && this.endurance >= .30) this.exhausted = false;
  }

  private approach(rider: PlayerPosition, dt: number): void {
    const dx = rider.x - this.position.x, dz = rider.z - this.position.z;
    const remaining = Math.hypot(dx, dz) - callDistance;
    if (remaining <= .01) { this.cancelCall(); return; }
    const yaw = Math.atan2(dx, dz);
    const distance = Math.min(remaining, callSpeed * dt);
    const next = this.terrain.move(this.position, {
      x: this.position.x + Math.sin(yaw) * distance,
      y: this.position.y,
      z: this.position.z + Math.cos(yaw) * distance,
    }, yaw);
    if (!next || Math.hypot(next.x - this.position.x, next.z - this.position.z) < .001) {
      this.cancelCall('Der Weg für dein Pferd ist versperrt.');
      return;
    }
    this.yaw = yaw;
    this.speed = Math.hypot(next.x - this.position.x, next.z - this.position.z) / dt;
    Object.assign(this.position, next);
    this.advancePhase(dt);
  }

  private advancePhase(dt: number): void {
    this.phase = (this.phase + this.speed * dt / this.strideAtSpeed(this.speed)) % 1;
  }

  private sidePoint(side: -1 | 1): PlayerPosition {
    return {
      x: this.position.x + side * this.sideClearance * Math.cos(this.yaw),
      y: this.position.y,
      z: this.position.z - side * this.sideClearance * Math.sin(this.yaw),
    };
  }

  private beginDismount(): Interaction {
    this.dismountRequested = false;
    this.velocity = 0;
    this.speed = 0;
    for (const side of [1, -1] as const) {
      const contact = this.terrain.prepareSide(this.position, this.sidePoint(side));
      if (!contact) continue;
      this.side = side;
      this.riderGround = contact;
      this.state = 'dismounting';
      this.progress = 0;
      return 'dismounting';
    }
    this.notice = 'Kein freier Abstieg. Reite ein Stück weiter.';
    return 'blocked';
  }
}
