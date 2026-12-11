export interface Waypoint { x: number; z: number }

export interface PatrolProgress {
  segment: number;
  distance: number;
  idleSeconds: number;
  direction?: 1 | -1;
}

export function updatePatrolProgress(
  route: readonly Waypoint[],
  progress: PatrolProgress,
  distance: number,
  repeatAfterSeconds?: number,
  deltaSeconds = distance,
): Waypoint & { moving: boolean; heading?: number } {
  let direction = progress.direction ?? 1;
  let end = direction === 1 ? route.length - 1 : 0;
  if (progress.segment === end) {
    progress.idleSeconds += deltaSeconds;
    if (repeatAfterSeconds === undefined || progress.idleSeconds < repeatAfterSeconds) {
      return { ...route[end], moving: false };
    }
    direction = direction === 1 ? -1 : 1;
    progress.direction = direction;
    progress.idleSeconds = 0;
    end = direction === 1 ? route.length - 1 : 0;
  }
  while (progress.segment !== end) {
    const from = route[progress.segment], to = route[progress.segment + direction];
    const dx = to.x - from.x, dz = to.z - from.z;
    const length = Math.hypot(dx, dz);
    const travelled = Math.min(distance, length - progress.distance);
    progress.distance += travelled;
    distance -= travelled;
    if (progress.distance < length) {
      const t = progress.distance / length;
      return { x: from.x + dx * t, z: from.z + dz * t, moving: travelled > 0, heading: Math.atan2(dx, dz) };
    }
    progress.segment += direction;
    progress.distance = 0;
  }
  return { ...route[end], moving: false };
}

