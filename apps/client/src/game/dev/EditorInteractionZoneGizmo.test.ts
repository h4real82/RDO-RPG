import { describe, expect, it } from 'vitest';
import { Raycaster } from 'three';
import { EditorInteractionZoneGizmo } from './EditorInteractionZoneGizmo';
import type { RoomFixture } from './RoomDraft';

describe('EditorInteractionZoneGizmo', () => {
  const sampleFixture: RoomFixture = {
    id: 'test-bed',
    kind: 'bed',
    position: { x: 5, y: 120.6, z: 10 },
    size: { x: 2, y: 1, z: 2 },
    yaw: 0,
    color: '#ffffff',
    collision: true
  };

  it('attaches to fixture and sets default radius based on dimensions', () => {
    const gizmo = new EditorInteractionZoneGizmo();
    expect(gizmo.visible).toBe(false);

    gizmo.attachFixture(sampleFixture, 120.6);
    expect(gizmo.visible).toBe(true);
    const data = gizmo.getZoneData();
    expect(data.radius).toBeGreaterThanOrEqual(1.0);
    expect(data.yaw).toBe(0);

    gizmo.detach();
    expect(gizmo.visible).toBe(false);
    gizmo.dispose();
  });

  it('handles radius drag and clamps between bounds', () => {
    const gizmo = new EditorInteractionZoneGizmo();
    gizmo.attachFixture(sampleFixture, 120.6, { radius: 1.0 });

    const raycaster = new Raycaster();
    raycaster.ray.origin.set(7, 125, 10);
    raycaster.ray.direction.set(0, -1, 0);

    const dragState = gizmo.startDrag('zone-radius', raycaster);
    expect(dragState).toBeTruthy();
    expect(dragState?.handleType).toBe('zone-radius');

    // Simulate mouse move to radius 2.0
    raycaster.ray.origin.set(7.0, 125, 10);
    const change = gizmo.updateDrag(dragState!, raycaster, true);
    expect(change).toHaveProperty('radius');
    expect(change?.radius).toBeCloseTo(2.0, 1);

    gizmo.endDrag();
    gizmo.dispose();
  });
});
