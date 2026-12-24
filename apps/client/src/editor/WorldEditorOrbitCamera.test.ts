import { describe, expect, it } from 'vitest';
import { WorldEditorOrbitCamera } from './WorldEditorOrbitCamera';

describe('WorldEditorOrbitCamera (WED-02)', () => {
  it('WASD moves pivot on ground plane relative to yaw without resetting camera', () => {
    const cam = new WorldEditorOrbitCamera();
    cam.pivot.set(10, 5, 20);
    cam.yaw = 0;
    cam.distance = 30;
    const initialDist = cam.distance;

    cam.keyDown('w', false);
    cam.update(0.05, 20);
    expect(cam.pivot.z).toBeLessThan(20);
    expect(cam.pivot.x).toBeCloseTo(10, 5);
    expect(cam.distance).toBe(initialDist);
    cam.keyUp('w');
  });

  it('ignores WASD when typing in an editable target', () => {
    const cam = new WorldEditorOrbitCamera();
    cam.pivot.set(0, 0, 0);
    cam.keyDown('w', true);
    cam.update(0.05, 20);
    expect(cam.pivot.length()).toBe(0);
  });

  it('right-drag orbits yaw and clamps pitch safely inside 0.22..1.52', () => {
    const cam = new WorldEditorOrbitCamera();
    const startYaw = cam.yaw;
    cam.orbit(100, 0);
    expect(cam.yaw).toBeLessThan(startYaw);

    cam.orbit(0, 10000);
    expect(cam.pitch).toBe(cam.maxPitch);
    cam.orbit(0, -10000);
    expect(cam.pitch).toBe(cam.minPitch);
  });

  it('mouse wheel zooms distance exponentially and clamps bounds', () => {
    const cam = new WorldEditorOrbitCamera();
    const before = cam.distance;
    cam.zoom(-200);
    expect(cam.distance).toBeLessThan(before);
    cam.zoom(-50000);
    expect(cam.distance).toBe(cam.minDistance);
    cam.zoom(50000);
    expect(cam.distance).toBe(cam.maxDistance);
  });

  it('captureState / restoreState restores exact exterior camera', () => {
    const cam = new WorldEditorOrbitCamera();
    cam.pivot.set(-310.5, 118.2, -789.1);
    cam.yaw = 1.23;
    cam.pitch = 0.88;
    cam.distance = 52;
    const snap = cam.captureState();

    cam.pivot.set(0, 0, 0);
    cam.yaw = 0;
    cam.distance = 14;
    cam.restoreState(snap);

    expect(cam.pivot.x).toBeCloseTo(-310.5, 5);
    expect(cam.pivot.y).toBeCloseTo(118.2, 5);
    expect(cam.pivot.z).toBeCloseTo(-789.1, 5);
    expect(cam.yaw).toBeCloseTo(1.23, 5);
    expect(cam.pitch).toBeCloseTo(0.88, 5);
    expect(cam.distance).toBeCloseTo(52, 5);
  });

  it('gizmoAxes projects Z blue UP when camera looks from horizon', () => {
    const cam = new WorldEditorOrbitCamera();
    cam.yaw = 0;
    cam.pitch = 0.4;
    const axes = cam.gizmoAxes(20);
    const zAxis = axes.find(a => a.label === 'Z')!;
    expect(zAxis.color).toBe('#2563EB');
    expect(zAxis.y).toBeLessThan(32); // pointing upward in SVG coordinates
  });
});
