import { describe, expect, it } from 'vitest';
import { Box3, BoxGeometry, Group, Mesh } from 'three';
import { groundAndScaleModel } from './GroundedModel';

function prop(size: { x: number; y: number; z: number }, offsetY: number): Group {
  const group = new Group();
  const mesh = new Mesh(new BoxGeometry(size.x, size.y, size.z));
  mesh.position.y = offsetY;
  group.add(mesh);
  return group;
}

describe('groundAndScaleModel', () => {
  it('lifts a centre-origin prop onto the ground and normalizes its height', () => {
    const model = prop({ x: 5.59, y: 5.07, z: 1.99 }, 0);

    const grounded = groundAndScaleModel(model, 2.1);
    grounded.position.set(10, 118, -20);
    grounded.updateMatrixWorld(true);

    const bounds = new Box3().setFromObject(grounded);
    expect(bounds.min.y).toBeCloseTo(118, 4);
    expect(bounds.max.y - bounds.min.y).toBeCloseTo(2.1, 4);
    // Horizontal centre stays on the requested anchor.
    expect((bounds.min.x + bounds.max.x) / 2).toBeCloseTo(10, 4);
    expect((bounds.min.z + bounds.max.z) / 2).toBeCloseTo(-20, 4);
  });

  it('leaves unmeasurable geometry untouched instead of dividing by zero', () => {
    const empty = new Group();
    expect(groundAndScaleModel(empty, 2)).toBe(empty);
  });
});
