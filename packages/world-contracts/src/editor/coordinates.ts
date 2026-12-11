import { z } from 'zod';
import { vector3Schema } from '../manifest.js';

export { vector3Schema };
export type Vector3 = z.infer<typeof vector3Schema>;

export const vector2Schema = z.object({
  x: z.number().finite(),
  z: z.number().finite(),
}).strict();

export type Vector2 = z.infer<typeof vector2Schema>;

export const coordinateFrameSchema = z.object({
  origin: vector3Schema,
  yaw: z.number().finite().default(0),
  bounds: z.object({
    min: vector3Schema,
    max: vector3Schema,
  }).strict(),
}).strict();

export type CoordinateFrame = z.infer<typeof coordinateFrameSchema>;

/**
 * Normalizes an angle in radians into the interval [-PI, PI].
 */
export function normalizeYaw(yaw: number): number {
  if (!Number.isFinite(yaw)) return 0;
  let angle = yaw % (2 * Math.PI);
  if (angle > Math.PI) angle -= 2 * Math.PI;
  if (angle < -Math.PI) angle += 2 * Math.PI;
  return angle === 0 ? 0 : angle;
}

/**
 * Transforms game coordinates (gameX, gameY, elevation) to Three.js world coordinates:
 * X = gameX, Y = elevation (Höhe), Z = -gameY
 */
export function gameToWorldCoordinates(coords: { gameX: number; gameY: number; elevation?: number }): Vector3 {
  const z = coords.gameY === 0 ? 0 : -coords.gameY;
  return {
    x: coords.gameX,
    y: coords.elevation ?? 0,
    z,
  };
}

/**
 * Transforms Three.js world coordinates (X, Y, Z) to game coordinates:
 * gameX = X, gameY = -Z, elevation = Y
 */
export function worldToGameCoordinates(coords: Vector3): { gameX: number; gameY: number; elevation: number } {
  const gameY = coords.z === 0 ? 0 : -coords.z;
  return {
    gameX: coords.x,
    gameY,
    elevation: coords.y,
  };
}

/**
 * Transforms a point from local room/target coordinate space to Three.js world coordinates.
 * Invariant: Y is preserved (world Y = local Y).
 *
 * Matrix formula (matching RoomTransform.toWorld):
 * x_world = c.x + (x_local - c.x) * cos(yaw) + (z_local - c.z) * sin(yaw)
 * z_world = c.z - (x_local - c.x) * sin(yaw) + (z_local - c.z) * cos(yaw)
 */
export function localToWorld(
  local: Vector3,
  frame: CoordinateFrame | { origin: Vector3; yaw?: number },
): Vector3 {
  const cx = frame.origin.x;
  const cz = frame.origin.z;
  const yaw = frame.yaw ?? 0;
  const co = Math.cos(yaw);
  const si = Math.sin(yaw);
  const dx = local.x - cx;
  const dz = local.z - cz;

  return {
    x: cx + dx * co + dz * si,
    y: local.y,
    z: cz - dx * si + dz * co,
  };
}

/**
 * Transforms a point from Three.js world coordinates to local room/target coordinate space.
 * Invariant: Y is preserved (local Y = world Y).
 *
 * Inverse matrix formula (matching RoomTransform.toRoom):
 * x_local = c.x + (x_world - c.x) * cos(yaw) - (z_world - c.z) * sin(yaw)
 * z_local = c.z + (x_world - c.x) * sin(yaw) + (z_world - c.z) * cos(yaw)
 */
export function worldToLocal(
  world: Vector3,
  frame: CoordinateFrame | { origin: Vector3; yaw?: number },
): Vector3 {
  const cx = frame.origin.x;
  const cz = frame.origin.z;
  const yaw = frame.yaw ?? 0;
  const co = Math.cos(yaw);
  const si = Math.sin(yaw);
  const dx = world.x - cx;
  const dz = world.z - cz;

  return {
    x: cx + dx * co - dz * si,
    y: world.y,
    z: cz + dx * si + dz * co,
  };
}

/**
 * Transforms a local rotation around the Y-axis into world rotation.
 */
export function localYawToWorld(localYaw: number, frameYaw: number): number {
  return normalizeYaw(localYaw + frameYaw);
}

/**
 * Transforms a world rotation around the Y-axis into local target rotation.
 */
export function worldYawToLocal(worldYaw: number, frameYaw: number): number {
  return normalizeYaw(worldYaw - frameYaw);
}
