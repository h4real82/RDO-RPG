import { describe, expect, it } from 'vitest';
import {
  CLUBS,
  SURFACES,
  VALENTINE_HOLES,
  calculateLaunchVelocity,
  stepBallPhysics,
  checkHoleCup,
  getScoreName,
  type BallState,
  type WindState,
} from './GolfRules';

describe('GolfRules (Valentine Cross Golf)', () => {
  it('calculates driver launch with high horizontal speed and realistic launch angle', () => {
    const launch = calculateLaunchVelocity('driver', 100, 0, 0, 'tee');
    expect(launch.vz).toBeGreaterThan(35);
    expect(launch.vy).toBeGreaterThan(6);
    expect(launch.effectiveYaw).toBeCloseTo(0);
  });

  it('adjusts flight vector based on slice / hook snap accuracy', () => {
    const straight = calculateLaunchVelocity('iron7', 100, 0, 0);
    const slice = calculateLaunchVelocity('iron7', 100, 0, 1.0); // full slice right
    const hook = calculateLaunchVelocity('iron7', 100, 0, -1.0); // full hook left

    expect(slice.vx).toBeGreaterThan(0); // curved right
    expect(hook.vx).toBeLessThan(0); // curved left
    expect(straight.vx).toBeCloseTo(0);
  });

  it('reduces power when shooting from mud compared to tee or fairway', () => {
    const teeShot = calculateLaunchVelocity('iron5', 100, 0, 0, 'tee');
    const mudShot = calculateLaunchVelocity('iron5', 100, 0, 0, 'mud');

    expect(mudShot.speed).toBeLessThan(teeShot.speed * 0.7);
  });

  it('simulates ball physics trajectory in air, wind drift, ground bounce, and rolling friction', () => {
    const ball: BallState = {
      x: 0,
      y: 1.0,
      z: 0,
      vx: 0,
      vy: 10,
      vz: 20,
      inMotion: true,
      lieSurface: 'fairway',
    };
    const wind: WindState = {
      speedMph: 15,
      directionRad: Math.PI / 2, // blowing East (+x)
    };

    // Step in air
    const step1 = stepBallPhysics({ ...ball }, wind, 0, 0.1);
    expect(step1.ball.x).toBeGreaterThan(0); // drifted East
    expect(step1.ball.vy).toBeLessThan(10); // gravity pulled down

    // Advance to ground impact
    let current = { ...ball };
    let bounced = false;
    for (let i = 0; i < 60; i++) {
      const res = stepBallPhysics(current, wind, 0, 0.05);
      current = res.ball;
      if (res.bounced) bounced = true;
    }
    expect(bounced).toBe(true);
  });

  it('detects ball in cup within threshold radius', () => {
    expect(checkHoleCup({ x: 10, z: 20 }, { x: 10.2, z: 20.1 }, 0.55)).toBe(true);
    expect(checkHoleCup({ x: 10, z: 20 }, { x: 12.0, z: 20.0 }, 0.55)).toBe(false);
  });

  it('computes correct golf score names', () => {
    expect(getScoreName(1, 4)).toContain('Hole-in-One');
    expect(getScoreName(2, 4)).toContain('Eagle');
    expect(getScoreName(3, 4)).toContain('Birdie');
    expect(getScoreName(4, 4)).toContain('Par');
    expect(getScoreName(5, 4)).toContain('Bogey');
    expect(getScoreName(6, 4)).toContain('Double Bogey');
  });

  it('contains 3 defined Valentine course holes', () => {
    expect(VALENTINE_HOLES).toHaveLength(3);
    expect(VALENTINE_HOLES[0].name).toBe('Main St. Drive');
    expect(VALENTINE_HOLES[1].name).toBe('Corral Pitch');
    expect(VALENTINE_HOLES[2].name).toBe('Gallows Long Drive');
  });
});
