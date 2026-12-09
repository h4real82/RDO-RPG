import type { ArenaActorState, ArenaJumpPad, Vec3 } from '../types';

export interface MovementInput {
  forward: number; // -1..1
  right: number;   // -1..1
  jump: boolean;
  yaw: number;
}

export interface MoveCollisionResult {
  position: Vec3;
  velocity: Vec3;
  grounded: boolean;
  hitWall: boolean;
}

export interface ArenaCollider {
  moveActor(position: Vec3, velocity: Vec3, deltaSec: number, grounded: boolean): MoveCollisionResult;
}

export const QUAKE_PHYSICS = {
  baseSpeed: 11.5,       // ~320 ups in Q3 scaled to Valentine meters
  groundAccel: 10.5,
  airAccel: 2.8,
  airStrafeAccel: 4.6,   // Extra air control for pure A/D air-strafing
  airWishCap: 1.75,      // Kept for pure lateral air-strafe reference
  groundFriction: 6.5,
  stopSpeed: 2.5,
  jumpVelocity: 8.6,
  gravity: 22.0,
  maxHorizontalSpeed: 34.0,
  eyeHeight: 1.62,
  playerRadius: 0.42,
  playerHeight: 1.85,
} as const;

function applyFriction(vel: Vec3, grounded: boolean, dt: number): void {
  if (!grounded) return;
  const speed = Math.hypot(vel.x, vel.z);
  if (speed < 0.001) {
    vel.x = 0;
    vel.z = 0;
    return;
  }
  const control = speed < QUAKE_PHYSICS.stopSpeed ? QUAKE_PHYSICS.stopSpeed : speed;
  const drop = control * QUAKE_PHYSICS.groundFriction * dt;
  let newSpeed = speed - drop;
  if (newSpeed < 0) newSpeed = 0;
  const scale = newSpeed / speed;
  vel.x *= scale;
  vel.z *= scale;
}

function accelerate(vel: Vec3, wishX: number, wishZ: number, wishSpeed: number, accel: number, dt: number): void {
  const currentSpeed = vel.x * wishX + vel.z * wishZ;
  const addSpeed = wishSpeed - currentSpeed;
  if (addSpeed <= 0) return;
  let accelSpeed = accel * wishSpeed * dt;
  if (accelSpeed > addSpeed) accelSpeed = addSpeed;
  vel.x += accelSpeed * wishX;
  vel.z += accelSpeed * wishZ;
}

function airAccelerate(vel: Vec3, wishX: number, wishZ: number, wishSpeed: number, accel: number, dt: number): void {
  const currentSpeed = vel.x * wishX + vel.z * wishZ;
  const addSpeed = wishSpeed - currentSpeed;
  if (addSpeed <= 0) return;
  let accelSpeed = accel * wishSpeed * dt;
  if (accelSpeed > addSpeed) accelSpeed = addSpeed;
  vel.x += accelSpeed * wishX;
  vel.z += accelSpeed * wishZ;
}

/**
 * Pure Quake-3 style movement step with strafe-jump air control, zero fall damage,
 * and external impulse support (jump pads & rocket jumps).
 */
export function stepQuakeMovement(
  actor: Pick<ArenaActorState, 'position' | 'velocity' | 'grounded' | 'alive'>,
  input: MovementInput,
  dt: number,
  collider: ArenaCollider
): void {
  if (!actor.alive || dt <= 0) return;
  const clampedDt = Math.min(dt, 0.05);

  // Forward direction in Three.js (-Z when yaw = 0)
  const sinY = Math.sin(input.yaw);
  const cosY = Math.cos(input.yaw);
  const fwdX = -sinY;
  const fwdZ = -cosY;
  const rightX = cosY;
  const rightZ = -sinY;

  let wishX = fwdX * input.forward + rightX * input.right;
  let wishZ = fwdZ * input.forward + rightZ * input.right;
  const wishMag = Math.hypot(wishX, wishZ);
  if (wishMag > 0.0001) {
    wishX /= wishMag;
    wishZ /= wishMag;
  } else {
    wishX = 0;
    wishZ = 0;
  }

  const wishSpeed = wishMag > 0.0001 ? QUAKE_PHYSICS.baseSpeed : 0;

  if (actor.grounded && input.jump) {
    actor.velocity.y = QUAKE_PHYSICS.jumpVelocity;
    actor.grounded = false;
  }

  if (actor.grounded) {
    applyFriction(actor.velocity, true, clampedDt);
    accelerate(actor.velocity, wishX, wishZ, wishSpeed, QUAKE_PHYSICS.groundAccel, clampedDt);
    actor.velocity.y = 0;
  } else {
    const pureLateral = Math.abs(input.forward) < 0.05 && Math.abs(input.right) > 0.05;
    airAccelerate(
      actor.velocity,
      wishX,
      wishZ,
      wishSpeed,
      pureLateral ? QUAKE_PHYSICS.airStrafeAccel : QUAKE_PHYSICS.airAccel,
      clampedDt
    );
    actor.velocity.y -= QUAKE_PHYSICS.gravity * clampedDt;
  }

  // Clamp extreme speed spikes
  const horizSpeed = Math.hypot(actor.velocity.x, actor.velocity.z);
  if (horizSpeed > QUAKE_PHYSICS.maxHorizontalSpeed) {
    const scale = QUAKE_PHYSICS.maxHorizontalSpeed / horizSpeed;
    actor.velocity.x *= scale;
    actor.velocity.z *= scale;
  }

  const moved = collider.moveActor(actor.position, actor.velocity, clampedDt, actor.grounded);
  actor.position.x = moved.position.x;
  actor.position.y = moved.position.y;
  actor.position.z = moved.position.z;
  actor.velocity.x = moved.velocity.x;
  actor.velocity.y = moved.velocity.y;
  actor.velocity.z = moved.velocity.z;
  actor.grounded = moved.grounded;
}

export function applyJumpPadImpulse(
  actor: Pick<ArenaActorState, 'position' | 'velocity' | 'grounded' | 'alive'>,
  pad: ArenaJumpPad
): boolean {
  if (!actor.alive) return false;
  const dx = actor.position.x - pad.position.x;
  const dz = actor.position.z - pad.position.z;
  const dy = Math.abs(actor.position.y - pad.position.y);
  if (dx * dx + dz * dz > pad.radius * pad.radius || dy > 1.8) return false;
  actor.velocity.x = pad.velocity.x;
  actor.velocity.y = pad.velocity.y;
  actor.velocity.z = pad.velocity.z;
  actor.grounded = false;
  return true;
}

export function applyKnockbackImpulse(
  actor: Pick<ArenaActorState, 'velocity' | 'grounded'>,
  dirX: number,
  dirY: number,
  dirZ: number,
  force: number
): void {
  const len = Math.hypot(dirX, dirY, dirZ);
  if (len < 1e-6) return;
  const nx = dirX / len;
  const ny = dirY / len;
  const nz = dirZ / len;
  actor.velocity.x += nx * force;
  actor.velocity.y += ny * force;
  actor.velocity.z += nz * force;
  if (ny * force > 1.0) {
    actor.grounded = false;
  }
}

/** Deterministic flat ground collider for unit tests. */
export class FlatGroundCollider implements ArenaCollider {
  constructor(private readonly floorY = 0) { }

  moveActor(position: Vec3, velocity: Vec3, dt: number, _grounded: boolean): MoveCollisionResult {
    const nx = position.x + velocity.x * dt;
    let ny = position.y + velocity.y * dt;
    const nz = position.z + velocity.z * dt;
    let grounded = false;
    let vy = velocity.y;
    if (ny <= this.floorY) {
      ny = this.floorY;
      vy = 0;
      grounded = true;
    }
    return {
      position: { x: nx, y: ny, z: nz },
      velocity: { x: velocity.x, y: vy, z: velocity.z },
      grounded,
      hitWall: false,
    };
  }
}
