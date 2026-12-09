export interface PatrolWaypoint { x: number; z: number }

export interface NpcPatrolRoute {
  id: string;
  version: number;
  npcId: string;
  speed: number;
  idleMs: number;
  waypoints: readonly PatrolWaypoint[];
}

export interface NpcTrack {
  npcId: string;
  action: 'patrol' | 'idle';
  pose: PatrolWaypoint & { heading: number };
  serverTimeMs: number;
  startedAtMs: number;
  routeId: string;
  routeVersion: number;
  segmentIndex?: number;
  progress?: number;
  expiresAtMs: number;
}

function route(npcId: string, speed: number, waypoints: PatrolWaypoint[]): NpcPatrolRoute {
  return { id: npcId + ':patrol', version: 1, npcId, speed, idleMs: 5_000, waypoints };
}

// Authored gameplay routes in Three world coordinates.
export const OFFICER_PATROLS = [
  route('officer-miller', 1, [{ x: -196, z: -646 }, { x: -192.5, z: -642 }, { x: -190, z: -639 }]),
  route('officer-malloy-sr', 1.1, [{ x: -277, z: -794.5 }, { x: -280, z: -794.1 }, { x: -285, z: -793.5 }]),
  route('officer-cooper', 1.15, [{ x: -303, z: -792.8 }, { x: -299, z: -793.4 }, { x: -294, z: -794 }]),
  route('officer-barnes', 1.05, [{ x: -318, z: -790.9 }, { x: -314, z: -791.5 }, { x: -310, z: -792 }]),
];

export const TACTICAL_NPC_PATROLS = OFFICER_PATROLS.slice(0, 2);
const LEASE_MS = 6_000;

export function sampleNpcPatrol(route: NpcPatrolRoute, startedAtMs: number, serverTimeMs: number): NpcTrack {
  const { waypoints, speed, idleMs } = route;
  const lengths = waypoints.slice(1).map((to, i) => Math.hypot(to.x - waypoints[i].x, to.z - waypoints[i].z));
  const travelMs = lengths.reduce((sum, length) => sum + length, 0) * 1000 / speed;
  const legMs = travelMs + idleMs;
  const phase = Math.max(0, serverTimeMs - startedAtMs) % (2 * legMs);
  const outbound = phase < legMs;
  const elapsed = phase % legMs;
  const track = {
    npcId: route.npcId, routeId: route.id, routeVersion: route.version, startedAtMs, serverTimeMs,
    expiresAtMs: serverTimeMs + LEASE_MS,
  };
  const last = waypoints.length - 1;
  if (elapsed >= travelMs) {
    const from = waypoints[outbound ? last - 1 : 1], to = waypoints[outbound ? last : 0];
    return { ...track, action: 'idle', pose: { ...to, heading: Math.atan2(to.x - from.x, to.z - from.z) } };
  }
  // Progress is measured along the definition's forward segment in both directions.
  let distance = elapsed * speed / 1000;
  for (let i = 0; i < last; i++) {
    const segmentIndex = outbound ? i : last - 1 - i;
    const length = lengths[segmentIndex];
    if (distance > length && i < last - 1) {
      distance -= length;
      continue;
    }
    const from = waypoints[segmentIndex], to = waypoints[segmentIndex + 1];
    const progress = outbound ? distance / length : 1 - distance / length;
    const dx = to.x - from.x, dz = to.z - from.z;
    return { ...track, action: 'patrol', segmentIndex, progress, pose: {
      x: from.x + dx * progress, z: from.z + dz * progress,
      heading: outbound ? Math.atan2(dx, dz) : Math.atan2(-dx, -dz),
    } };
  }
  throw new Error('NPC patrol requires at least two waypoints.');
}

export function projectNpcTrack(track: NpcTrack, route: NpcPatrolRoute, now: number): NpcTrack | undefined {
  if (track.npcId !== route.npcId || track.routeId !== route.id || track.routeVersion !== route.version
    || now >= track.expiresAtMs) return undefined;
  const projected = sampleNpcPatrol(route, track.startedAtMs, Math.max(track.serverTimeMs, now));
  return { ...projected, expiresAtMs: track.expiresAtMs };
}
