import { describe, expect, it } from 'vitest';
import { Mesh } from 'three';
import { HIP_HEIGHT, WalkingPedestrian } from './WalkingPedestrian';

function legAngle(pedestrian: WalkingPedestrian): number {
  const hip = pedestrian.root.getObjectByName('pedestrian-hip-left');
  return hip?.rotation.x ?? 0;
}

describe('WalkingPedestrian', () => {
  it('builds a standing figure with real limbs instead of the seated source pose', () => {
    const pedestrian = new WalkingPedestrian({ style: 'dress' });
    const names = new Set<string>();
    pedestrian.root.traverse(node => names.add(node.name));

    expect(names.has('pedestrian-thigh')).toBe(true);
    expect(names.has('pedestrian-shin')).toBe(true);
    expect(names.has('pedestrian-upper-arm')).toBe(true);
    expect(names.has('pedestrian-head-mesh')).toBe(true);
    expect(pedestrian.state.provenance).toBe('authored-gameplay');
    expect(pedestrian.root.userData.sourceSeatedModel).toContain('hotel-lobby-woman');
    pedestrian.dispose();
  });

  it('swings hips, knees and arms in a walk cycle', () => {
    const pedestrian = new WalkingPedestrian();
    pedestrian.setPose('walk');
    pedestrian.setLocomotion(1.4);

    const angles: number[] = [];
    for (let step = 0; step < 140; step += 1) {
      pedestrian.update(0.05);
      angles.push(legAngle(pedestrian));
    }

    expect(pedestrian.state.gait).toBeGreaterThan(0.8);
    expect(pedestrian.state.phase).toBeGreaterThan(0);
    const spread = Math.max(...angles) - Math.min(...angles);
    expect(spread).toBeGreaterThan(0.25);
    expect(angles.some(angle => angle > 0.05)).toBe(true);
    expect(angles.some(angle => angle < -0.05)).toBe(true);
    pedestrian.dispose();
  });

  it('folds the legs and lowers the hips for the sitting pose inside the car', () => {
    const pedestrian = new WalkingPedestrian();
    pedestrian.setPose('sit');
    pedestrian.setLocomotion(0);
    for (let step = 0; step < 40; step += 1) pedestrian.update(0.05);

    const hips = pedestrian.root.getObjectByName('pedestrian-hips');
    expect(pedestrian.sitBlend).toBeGreaterThan(0.8);
    expect(hips?.position.y ?? HIP_HEIGHT).toBeLessThan(HIP_HEIGHT - 0.25);
    expect(legAngle(pedestrian)).toBeLessThan(-1);
    pedestrian.dispose();
  });

  it('disposes every authored mesh resource', () => {
    const pedestrian = new WalkingPedestrian({ style: 'prisoner' });
    const meshes: Mesh[] = [];
    pedestrian.root.traverse(node => {
      if (node instanceof Mesh) meshes.push(node);
    });
    expect(meshes.length).toBeGreaterThan(10);

    pedestrian.dispose();
    expect(pedestrian.root.children.length).toBe(0);
  });
});
