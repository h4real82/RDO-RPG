import { describe, expect, it } from 'vitest';
import { Raycaster, Vector3 } from 'three';
import { TransformGizmo } from './TransformGizmo';
import type { RoomFixture } from './RoomDraft';

describe('TransformGizmo', () => {
  const sampleFixture: RoomFixture = {
    id: 'test-bed',
    kind: 'bed',
    position: { x: 10, y: 0, z: 20 },
    size: { x: 2, y: 1, z: 2 },
    yaw: 0,
    color: '#ffffff',
    collision: true
  };

  it('starts in transform mode and toggles to rotate mode with spheres', () => {
    const gizmo = new TransformGizmo();
    expect(gizmo.getMode()).toBe('transform');

    gizmo.attachFixture(sampleFixture);
    expect(gizmo.visible).toBe(true);

    // Toggle mode
    const newMode = gizmo.toggleMode();
    expect(newMode).toBe('rotate');
    expect(gizmo.getMode()).toBe('rotate');

    // Toggle back
    gizmo.toggleMode();
    expect(gizmo.getMode()).toBe('transform');

    gizmo.dispose();
  });

  it('calculates yaw rotation when dragging a rotate handle', () => {
    const gizmo = new TransformGizmo();
    gizmo.setMode('rotate');
    gizmo.attachFixture(sampleFixture);

    const raycaster = new Raycaster();
    raycaster.ray.origin.set(11, 5, 20);
    raycaster.ray.direction.set(0, -1, 0);

    const hit = gizmo.intersectRay(raycaster);
    // Even if no direct ray hit with mock raycaster, startDrag and updateDrag test rotation
    const cameraPos = new Vector3(10, 10, 30);
    const dragState = gizmo.startDrag('rotate-0', raycaster, cameraPos);
    expect(dragState).toBeTruthy();
    expect(dragState?.handleType).toBe('rotate-0');

    // Simulate ray moving to 90 degrees
    raycaster.ray.origin.set(10, 5, 21);
    const change = gizmo.updateDrag(dragState!, raycaster, true);
    expect(change).toHaveProperty('yaw');
    expect(typeof change?.yaw).toBe('number');

    gizmo.endDrag();
    gizmo.dispose();
  });
});
