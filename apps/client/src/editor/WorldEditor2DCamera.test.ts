import { describe, expect, it } from 'vitest';
import { WorldEditor2DCamera } from './WorldEditor2DCamera';

describe('WorldEditor2DCamera (WED-02)', () => {
  it('pans cleanly via WASD and middle-mouse drag', () => {
    const cam = new WorldEditor2DCamera();
    cam.keyDown('d', false);
    expect(cam.updateKeys(0.05, 10)).toBe(true);
    expect(cam.centerX).toBeGreaterThan(0);
    cam.keyUp('d');

    const beforeX = cam.centerX;
    cam.startPan(100, 100);
    cam.movePan(140, 100, 20);
    cam.endPan();
    expect(cam.centerX).toBeLessThan(beforeX);
  });

  it('zooms anchored to cursor so world point under cursor stays fixed', () => {
    const cam = new WorldEditor2DCamera();
    const baseScale = 20;
    const offsetX = 120;
    const offsetY = -80;

    const worldXBefore = cam.centerX + offsetX / (baseScale * cam.zoom);
    const worldZBefore = cam.centerZ + offsetY / (baseScale * cam.zoom);

    cam.zoomAtOffset(offsetX, offsetY, -300, baseScale);

    const worldXAfter = cam.centerX + offsetX / (baseScale * cam.zoom);
    const worldZAfter = cam.centerZ + offsetY / (baseScale * cam.zoom);

    expect(worldXAfter).toBeCloseTo(worldXBefore, 5);
    expect(worldZAfter).toBeCloseTo(worldZBefore, 5);
    expect(cam.zoom).toBeGreaterThan(1);
  });
});
