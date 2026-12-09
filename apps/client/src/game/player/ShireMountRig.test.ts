import { AnimationClip, Group, Object3D, VectorKeyframeTrack } from 'three';
import { describe, expect, it } from 'vitest';
import { createPlayerMountRig } from './MountPilotRig';

const clips = ['Idle', 'Walk', 'Trot', 'Canter', 'Gallop', 'Mount', 'Dismount', 'Paw', 'Tail', 'Waste'];

function fixture() {
  const root = new Group();
  const seat = new Object3D();
  seat.name = 'mount_seat';
  root.add(seat);
  for (const [name, x] of [['rein_left', .1], ['rein_right', -.1]] as const) {
    const bit = new Object3D();
    bit.name = name;
    bit.position.set(x, 1.4, .9);
    root.add(bit);
  }
  const animations = clips.map((name, index) => new AnimationClip(name, 1, [
    new VectorKeyframeTrack('mount_seat.position', [0, .5, 1], [0, 1.5, 0, 0, 1.5 + index, 0, 0, 1.5, 0]),
  ]));
  return { root, animations };
}

describe('Shire Rigify mount', () => {
  it('uses distance phase for gaits, transfer progress for mounting and authored world contacts', () => {
    const { root, animations } = fixture();
    const rig = createPlayerMountRig(root, 'horse-04', animations);
    const pose = { position: { x: 10, y: 100, z: 20 }, yaw: Math.PI / 2, speed: 3, phase: .5,
      state: 'riding' as const, progress: 1 };

    rig.update(pose, .1);
    expect(rig.saddleWorld.toArray()).toEqual([10, 102.5, 20]);
    expect(rig.animation).toBe('Walk');
    expect(rig.strideAtSpeed?.(3)).toBe(1.5);
    rig.update({ ...pose, speed: 4 }, 0);
    expect(rig.saddleWorld.y).toBe(103.5);
    expect(rig.reinOrigins.left.x).toBeCloseTo(10.9);
    expect(rig.reinOrigins.left.z).toBeCloseTo(19.9);
    expect(rig.reinOrigins.right.z).toBeCloseTo(20.1);

    rig.update({ ...pose, state: 'mounting', speed: 0, phase: 0, progress: .62 }, 0);
    expect(rig.saddleWorld.y).toBeCloseTo(106.5);
    rig.update({ ...pose, state: 'dismounting', speed: 0, phase: 0, progress: .38 }, 0);
    expect(rig.saddleWorld.y).toBeCloseTo(107.5);
    rig.update({ ...pose, state: 'dismounting', speed: 0, phase: 0, progress: .5, seatBlend: .5 }, 0);
    expect(rig.saddleWorld.y).toBeCloseTo(107.5);
    rig.dispose?.();
  });

  it('requires the complete Shire clip set', () => {
    const { root, animations } = fixture();
    expect(() => createPlayerMountRig(root, 'horse-04', animations.slice(0, -1))).toThrow(/Waste/);
  });
});
