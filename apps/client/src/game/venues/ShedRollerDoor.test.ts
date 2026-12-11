import { describe, expect, it } from 'vitest';
import { Box3, Mesh, Vector3 } from 'three';
import { ShedRollerDoor } from './ShedRollerDoor';

const options = {
  width: 3.2,
  height: 2.4,
  frontLocalZ: 3.3,
  floorY: 118.67,
  roomX: -297.48,
  roomZ: -821.73,
  roomYaw: 0.1745,
};

function slats(door: ShedRollerDoor): Mesh[] {
  const curtain = door.group.getObjectByName('garage-roller-door-curtain');
  return (curtain?.children ?? []).filter((child): child is Mesh => child instanceof Mesh);
}

describe('ShedRollerDoor', () => {
  it('builds a slatted curtain inside a drum housing that spans the whole opening', () => {
    const door = new ShedRollerDoor(options);
    expect(slats(door)).toHaveLength(12);
    expect(door.group.getObjectByName('garage-roller-door-housing')).toBeDefined();

    const size = new Box3().setFromObject(door.group).getSize(new Vector3());
    // Guides and housing sit slightly outside the clear opening.
    expect(size.x).toBeGreaterThanOrEqual(options.width);
    expect(size.y).toBeGreaterThanOrEqual(options.height);
    door.dispose();
  });

  it('covers the closed opening with a world-space collision proxy', () => {
    const door = new ShedRollerDoor(options);
    const collider = door.collider.children[0] as Mesh;
    // Yaw-invariant: read the authored local scale/position, not a rotated AABB.
    expect(collider.scale.x).toBeCloseTo(options.width, 5);
    expect(collider.scale.y).toBeCloseTo(options.height, 5);
    expect(collider.position.y).toBeCloseTo(options.floorY + options.height / 2, 5);
    expect(collider.position.z).toBeCloseTo(options.frontLocalZ, 5);
    // The proxy sits on the room's world transform so walk collision lines up.
    expect(door.collider.position.x).toBeCloseTo(options.roomX, 5);
    expect(door.collider.position.z).toBeCloseTo(options.roomZ, 5);
    expect(door.collider.rotation.y).toBeCloseTo(options.roomYaw, 5);
    // Invisible to the renderer but still visible to Object3D traversal, so the
    // walk collision can register it.
    expect(collider.visible).toBe(true);
    expect((collider.material as { visible: boolean }).visible).toBe(false);
    door.dispose();
  });

  it('rolls the curtain up out of the opening and back down again', () => {
    const door = new ShedRollerDoor(options);
    const curtain = door.group.getObjectByName('garage-roller-door-curtain')!;
    const closedScale = curtain.scale.y;
    const closedCount = slats(door).length;

    door.setOpen(true);
    expect(door.isOpen).toBe(true);
    for (let step = 0; step < 40; step += 1) door.update(0.1);
    expect(curtain.scale.y).toBeLessThan(closedScale * 0.1);
    // The slats are coiled, not deleted: they stay part of the door.
    expect(slats(door)).toHaveLength(closedCount);

    door.setOpen(false);
    for (let step = 0; step < 40; step += 1) door.update(0.1);
    expect(curtain.scale.y).toBeCloseTo(1, 5);
    expect(curtain.visible).toBe(true);
    door.dispose();
  });
});
