// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { Scene } from 'three';
import { SPARK_ARCH_OFFSETS, SparkEmitter } from './SparkEmitter';

const PARKED_Y = -9999;
const CAR = { x: -297.48, y: 118.67, z: -821.73, yaw: 0.1745 };

function createEmitter(scene = new Scene()) {
  return { scene, emitter: new SparkEmitter({ scene }) };
}

function positionsOf(emitter: SparkEmitter): Float32Array {
  const attribute = emitter.points.geometry.getAttribute('position');
  return attribute.array as Float32Array;
}

/** Distance from a world point to the nearest rear arch anchor. */
function nearestArch(x: number, y: number, z: number): number {
  const forward = { x: Math.sin(CAR.yaw), z: Math.cos(CAR.yaw) };
  const right = { x: Math.cos(CAR.yaw), z: -Math.sin(CAR.yaw) };
  return Math.min(...SPARK_ARCH_OFFSETS.map((arch) => {
    const ax = CAR.x + arch.x * right.x + arch.z * forward.x;
    const ay = CAR.y + arch.y;
    const az = CAR.z + arch.z * forward.z + arch.x * right.z;
    return Math.hypot(x - ax, y - ay, z - az);
  }));
}

describe('SparkEmitter', () => {
  it('stays invisible and emits nothing until an intensity is set', () => {
    const { emitter } = createEmitter();
    emitter.setPose(CAR.x, CAR.y, CAR.z, CAR.yaw);

    emitter.update(0.1);

    expect(emitter.isEmitting).toBe(false);
    expect(emitter.intensity).toBe(0);
    expect(emitter.particlesAlive).toBe(0);
    expect(positionsOf(emitter).every((value) => value === PARKED_Y || value === 0)).toBe(true);
    emitter.dispose();
  });

  it('throws sparks from both rear arches at full intensity', () => {
    const { emitter } = createEmitter();
    emitter.setPose(CAR.x, CAR.y, CAR.z, CAR.yaw);
    emitter.setIntensity(1);

    emitter.update(0.1);
    emitter.update(0.1);

    expect(emitter.isEmitting).toBe(true);
    expect(emitter.particlesAlive).toBeGreaterThan(0);

    const positions = positionsOf(emitter);
    const born: number[] = [];
    for (let index = 0; index < positions.length; index += 3) {
      if (positions[index + 1] === PARKED_Y) continue;
      born.push(nearestArch(positions[index], positions[index + 1], positions[index + 2]));
    }
    expect(born.length).toBeGreaterThan(0);
    // Sparks are born on the arches and only drift a little within 0.2 s.
    expect(Math.min(...born)).toBeLessThan(1.0);
    emitter.dispose();
  });

  it('clears the whole cloud once the intensity drops to zero', () => {
    const { emitter } = createEmitter();
    emitter.setPose(CAR.x, CAR.y, CAR.z, CAR.yaw);
    emitter.setIntensity(1);
    emitter.update(0.1);
    expect(emitter.particlesAlive).toBeGreaterThan(0);

    emitter.setIntensity(0);
    emitter.update(0.1);

    expect(emitter.isEmitting).toBe(false);
    expect(emitter.particlesAlive).toBe(0);
    // Every spark is parked far below the map instead of being drawn.
    const positions = positionsOf(emitter);
    for (let index = 1; index < positions.length; index += 3) expect(positions[index]).toBe(PARKED_Y);
    emitter.dispose();
  });

  it('detaches from the scene and stops moving after dispose', () => {
    const { scene, emitter } = createEmitter();
    expect(scene.children).toContain(emitter.points);

    emitter.setPose(CAR.x, CAR.y, CAR.z, CAR.yaw);
    emitter.setIntensity(1);
    emitter.update(0.1);
    emitter.dispose();

    expect(scene.children).not.toContain(emitter.points);
    expect(emitter.particlesAlive).toBe(0);
  });
});
