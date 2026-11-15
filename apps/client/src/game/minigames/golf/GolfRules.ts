export type ClubType =
  | 'driver'
  | 'wood3'
  | 'iron5'
  | 'iron7'
  | 'iron9'
  | 'wedge_pitch'
  | 'wedge_sand'
  | 'putter';

export interface ClubConfig {
  id: ClubType;
  name: string;
  shortName: string;
  maxPower: number; // m/s
  launchAngleDeg: number;
  spinFactor: number;
  typicalYards: number;
}

export const CLUBS: Record<ClubType, ClubConfig> = {
  driver: {
    id: 'driver',
    name: '1-Wood Driver',
    shortName: '1W',
    maxPower: 42,
    launchAngleDeg: 12,
    spinFactor: 0.2,
    typicalYards: 240,
  },
  wood3: {
    id: 'wood3',
    name: '3-Wood Fairway',
    shortName: '3W',
    maxPower: 36,
    launchAngleDeg: 16,
    spinFactor: 0.35,
    typicalYards: 215,
  },
  iron5: {
    id: 'iron5',
    name: '5-Iron',
    shortName: '5I',
    maxPower: 30,
    launchAngleDeg: 24,
    spinFactor: 0.5,
    typicalYards: 180,
  },
  iron7: {
    id: 'iron7',
    name: '7-Iron',
    shortName: '7I',
    maxPower: 25,
    launchAngleDeg: 32,
    spinFactor: 0.65,
    typicalYards: 155,
  },
  iron9: {
    id: 'iron9',
    name: '9-Iron',
    shortName: '9I',
    maxPower: 20,
    launchAngleDeg: 40,
    spinFactor: 0.8,
    typicalYards: 130,
  },
  wedge_pitch: {
    id: 'wedge_pitch',
    name: 'Pitching Wedge',
    shortName: 'PW',
    maxPower: 16,
    launchAngleDeg: 48,
    spinFactor: 0.9,
    typicalYards: 105,
  },
  wedge_sand: {
    id: 'wedge_sand',
    name: 'Sand Wedge',
    shortName: 'SW',
    maxPower: 12,
    launchAngleDeg: 56,
    spinFactor: 1.0,
    typicalYards: 75,
  },
  putter: {
    id: 'putter',
    name: 'Western Putter',
    shortName: 'PT',
    maxPower: 8,
    launchAngleDeg: 0,
    spinFactor: 0.05,
    typicalYards: 25,
  },
};

export type SurfaceType = 'tee' | 'fairway' | 'rough' | 'mud' | 'wood_roof';

export interface SurfaceProperties {
  name: string;
  powerMultiplier: number;
  bounceRestitution: number;
  rollFriction: number;
}

export const SURFACES: Record<SurfaceType, SurfaceProperties> = {
  tee: {
    name: 'Tee Box',
    powerMultiplier: 1.0,
    bounceRestitution: 0.45,
    rollFriction: 0.92,
  },
  fairway: {
    name: 'Fairway / Hauptstraße',
    powerMultiplier: 1.0,
    bounceRestitution: 0.48,
    rollFriction: 0.90,
  },
  rough: {
    name: 'Rough / Grasland',
    powerMultiplier: 0.85,
    bounceRestitution: 0.25,
    rollFriction: 0.78,
  },
  mud: {
    name: 'Schlamm & Pferdemist',
    powerMultiplier: 0.65,
    bounceRestitution: 0.10,
    rollFriction: 0.55,
  },
  wood_roof: {
    name: 'Holzdach / Veranda',
    powerMultiplier: 0.95,
    bounceRestitution: 0.75,
    rollFriction: 0.94,
  },
};

export interface HoleDefinition {
  id: string;
  number: number;
  name: string;
  subname: string;
  par: number;
  teePos: { x: number; y: number; z: number };
  pinPos: { x: number; y: number; z: number };
  distanceYards: number;
  greenRadius: number;
}

export const VALENTINE_HOLES: HoleDefinition[] = [
  {
    id: 'hole-1-main-st',
    number: 1,
    name: 'Main St. Drive',
    subname: 'Vom Bahnhof zum General Store',
    par: 4,
    teePos: { x: -360, y: 115.5, z: -780 },
    pinPos: { x: -215, y: 115.5, z: -770 },
    distanceYards: 164,
    greenRadius: 4.5,
  },
  {
    id: 'hole-2-corral',
    number: 2,
    name: 'Corral Pitch',
    subname: 'Über die Schafpferche zum Stall',
    par: 3,
    teePos: { x: -330, y: 115.5, z: -740 },
    pinPos: { x: -230, y: 116.0, z: -720 },
    distanceYards: 115,
    greenRadius: 4.0,
  },
  {
    id: 'hole-3-barn-gallows',
    number: 3,
    name: 'Gallows Long Drive',
    subname: 'Quer durch Valentine zum Galgenhügel',
    par: 5,
    teePos: { x: -200, y: 115.5, z: -750 },
    pinPos: { x: 25, y: 118.0, z: -630 },
    distanceYards: 235,
    greenRadius: 5.5,
  },
];

export interface BallState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  inMotion: boolean;
  lieSurface: SurfaceType;
}

export interface WindState {
  speedMph: number;
  directionRad: number; // 0 = north (+z), pi/2 = east (+x)
}

export interface SwingInput {
  club: ClubType;
  powerPercent: number; // 0..100
  snapAccuracy: number; // -1.0 (hard hook/left) to +1.0 (hard slice/right), 0 is perfect sweetspot
  yawRad: number; // Aim angle
}

export function calculateLaunchVelocity(
  club: ClubType,
  powerPercent: number,
  yawRad: number,
  snapAccuracy: number = 0,
  surface: SurfaceType = 'fairway'
) {
  const cfg = CLUBS[club];
  const surf = SURFACES[surface];
  const p = Math.max(0.1, Math.min(1.0, powerPercent / 100)) * surf.powerMultiplier;
  const speed = cfg.maxPower * p;

  // Snap accuracy shifts the effective launch angle horizontally
  // -1 (hook left by ~12 deg), +1 (slice right by ~12 deg)
  const angleSlice = (snapAccuracy * 12 * Math.PI) / 180;
  const effectiveYaw = yawRad + angleSlice;

  const radPitch = (cfg.launchAngleDeg * Math.PI) / 180;
  const horizontalSpeed = speed * Math.cos(radPitch);
  const vy = speed * Math.sin(radPitch);
  const vx = horizontalSpeed * Math.sin(effectiveYaw);
  const vz = horizontalSpeed * Math.cos(effectiveYaw);

  return { vx, vy, vz, speed, effectiveYaw };
}

export function stepBallPhysics(
  ball: BallState,
  wind: WindState,
  groundY: number,
  dt: number = 0.016
): { ball: BallState; bounced: boolean; stopped: boolean } {
  let bounced = false;
  let stopped = false;

  if (!ball.inMotion) {
    return { ball, bounced, stopped: true };
  }

  const gravity = 9.81;
  const airDrag = 0.0035;

  // Air physics
  if (ball.y > groundY + 0.01) {
    // Wind force
    const windVx = Math.sin(wind.directionRad) * (wind.speedMph * 0.447) * 0.12;
    const windVz = Math.cos(wind.directionRad) * (wind.speedMph * 0.447) * 0.12;

    ball.vx += (windVx - ball.vx * airDrag) * dt;
    ball.vz += (windVz - ball.vz * airDrag) * dt;
    ball.vy -= gravity * dt;

    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.z += ball.vz * dt;

    // Check ground collision
    if (ball.y <= groundY) {
      ball.y = groundY;
      const surf = SURFACES[ball.lieSurface];
      ball.vy = -ball.vy * surf.bounceRestitution;
      ball.vx *= surf.rollFriction;
      ball.vz *= surf.rollFriction;
      bounced = true;

      // If vertical bounce is very small, switch to rolling
      if (Math.abs(ball.vy) < 0.6) {
        ball.vy = 0;
      }
    }
  } else {
    // Rolling on ground
    ball.y = groundY;
    const surf = SURFACES[ball.lieSurface];
    const rollDecel = 1 - (1 - surf.rollFriction) * (dt * 60);
    ball.vx *= rollDecel;
    ball.vz *= rollDecel;
    ball.vy = 0;

    ball.x += ball.vx * dt;
    ball.z += ball.vz * dt;

    const horizSpeed = Math.hypot(ball.vx, ball.vz);
    if (horizSpeed < 0.08) {
      ball.vx = 0;
      ball.vz = 0;
      ball.inMotion = false;
      stopped = true;
    }
  }

  return { ball, bounced, stopped };
}

export function checkHoleCup(
  ballPos: { x: number; z: number },
  pinPos: { x: number; z: number },
  radius: number = 0.55
): boolean {
  const dx = ballPos.x - pinPos.x;
  const dz = ballPos.z - pinPos.z;
  return Math.hypot(dx, dz) <= radius;
}

export function getScoreName(strokes: number, par: number): string {
  const diff = strokes - par;
  if (strokes === 1) return 'Hole-in-One! 🏆';
  if (diff <= -3) return 'Albatross! 🦅';
  if (diff === -2) return 'Eagle! 🦅';
  if (diff === -1) return 'Birdie! 🐤';
  if (diff === 0) return 'Par ⛳';
  if (diff === 1) return 'Bogey 😐';
  if (diff === 2) return 'Double Bogey 😢';
  return `+${diff} Strokes`;
}
