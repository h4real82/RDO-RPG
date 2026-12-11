import { Euler } from 'three';
import { describe, expect, it } from 'vitest';
import { EditorFlyCameraController } from './EditorFlyCameraController';

describe('EditorFlyCameraController', () => {
  it('moves on all requested axes and normalizes diagonal motion', () => {
    const camera = new EditorFlyCameraController();
    camera.keyDown('w', false);
    camera.keyDown('d', false);
    camera.keyDown('e', false);
    camera.update(0.05);
    expect(camera.position.x).toBeCloseTo(12 / Math.sqrt(2) * 0.05);
    expect(camera.position.y).toBeCloseTo(12 + 0.6);
    expect(camera.position.z).toBeCloseTo(24 - 12 / Math.sqrt(2) * 0.05);
  });

  it('rotates from drag and clamps pitch without roll', () => {
    const camera = new EditorFlyCameraController();
    camera.setRightDragging(true);
    camera.rotate(100, 100000);
    expect(camera.yaw).toBeCloseTo(-0.3);
    expect(camera.pitch).toBeLessThan(Math.PI / 2);
    const rotation = new Euler();
    camera.applyRotation(rotation);
    expect(rotation.order).toBe('YXZ');
    expect(rotation.z).toBe(0);
  });

  it('clears movement and drag after focus is lost', () => {
    const camera = new EditorFlyCameraController();
    camera.keyDown('w', false);
    camera.setRightDragging(true);
    camera.clearInput();
    camera.update(0.05);
    expect(camera.position.z).toBe(24);
    expect(camera.isRightDragging).toBe(false);
  });
});
