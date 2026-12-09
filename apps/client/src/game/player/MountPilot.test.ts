import { describe, expect, it } from 'vitest';
import { MountPilot, mountGaitAtSpeed } from './MountPilot';

describe('mount pilot', () => {
  it('calls the standing horse along a safe route and stops within mounting range', () => {
    const rider = { x: 0, y: 0, z: 8 };
    let blocked = true;
    const mount = new MountPilot({ x: 0, y: 0, z: 0 }, 0, .8, {
      prepareSide: (_from, to) => to,
      move: (_from, to) => blocked ? undefined : to,
    });
    const tick = () => mount.update(.05, { forward: 0, right: 0 }, false, rider);
    expect(mount.call(rider)).toBe(true);
    tick();
    expect(mount.position.z).toBe(0);
    expect(mount.calling).toBe(false);
    blocked = false;
    expect(mount.call(rider)).toBe(true);
    for (let i = 0; i < 120; i++) tick();
    expect(mount.state).toBe('standing');
    expect(mount.calling).toBe(false);
    expect(mount.position.z).toBeGreaterThan(5);
    expect(mount.canInteract(rider)).toBe(true);
    expect(mount.interact(rider)).toBe('mounting');
    expect(mount.call(rider)).toBe(false);
  });

  it('drains stamina only while sprinting, caps exhaustion at canter, and recovers', () => {
    const mount = new MountPilot({ x: 0, y: 0, z: 0 }, 0, .8, {
      prepareSide: (_from, to) => to,
      move: (_from, to) => to,
    });
    mount.interact({ x: 1, y: 0, z: 0 });
    const advance = (frames: number, sprint: boolean, forward = -1) => {
      for (let i = 0; i < frames; i++) mount.update(.05, { forward, right: 0 }, sprint);
    };
    advance(130, true);
    expect(mount.gait.name).toBe('gallop');
    expect(mount.stamina).toBeLessThan(1);
    advance(400, true);
    expect(mount.gait.name).toBe('canter');
    advance(300, false, 0);
    expect(mount.stamina).toBe(1);
    advance(130, true);
    expect(mount.gait.name).toBe('gallop');
  });

  it('follows step, trot, canter and gallop as actual speed increases', () => {
    expect([0, 2, 4, 6.5, 10].map(speed => mountGaitAtSpeed(speed).name))
      .toEqual(['stand', 'walk', 'trot', 'canter', 'gallop']);
  });

  it('keeps the rider mounted when both dismount sides are blocked, then uses the right side if left is blocked', () => {
    let blocks = false;
    let rightOnly = false;
    const mount = new MountPilot({ x: 0, y: 0, z: 0 }, 0, .45, {
      prepareSide: (_mount, point) => blocks || rightOnly && point.x > 0 ? undefined : point,
      move: (_from, to) => to,
    });
    const rider = { x: -.9, y: 0, z: 0 };
    expect(mount.interact(rider)).toBe('mounting');
    for (let i = 0; i < 30; i++) mount.update(.05, { forward: 0, right: 0 }, false);
    expect(mount.state).toBe('riding');

    blocks = true;
    expect(mount.interact(rider)).toBe('blocked');
    expect(mount.state).toBe('riding');
    blocks = false;
    rightOnly = true;
    expect(mount.interact(rider)).toBe('dismounting');
    for (let i = 0; i < 30; i++) mount.update(.05, { forward: 0, right: 0 }, false);
    expect(mount.riderGround.x).toBeLessThan(0);
    expect(mount.position).toEqual({ x: 0, y: 0, z: 0 });
    expect(mount.state).toBe('standing');
  });

  it('advances the gait phase from traveled distance and stops when movement is blocked', () => {
    let blocked = false;
    const mount = new MountPilot({ x: 0, y: 0, z: 0 }, 0, .45, {
      prepareSide: (_from, to) => to,
      move: (_from, to) => blocked ? undefined : to,
    });
    mount.interact({ x: -.9, y: 0, z: 0 });
    const gaits = new Set<string>();
    for (let i = 0; i < 130; i++) {
      mount.update(.05, { forward: -1, right: 0 }, true);
      gaits.add(mount.gait.name);
    }
    expect([...gaits]).toEqual(['stand', 'walk', 'trot', 'canter', 'gallop']);
    const stoppedAt = { ...mount.position }, phase = mount.phase;
    blocked = true;
    mount.update(.05, { forward: -1, right: 0 }, true);
    expect(mount.position).toEqual(stoppedAt);
    expect(mount.phase).toBe(phase);
    expect(mount.speed).toBe(0);
  });
});
