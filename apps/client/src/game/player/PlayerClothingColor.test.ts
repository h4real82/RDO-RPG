import { describe, expect, it } from 'vitest';
import {
  Bone, BufferGeometry, Float32BufferAttribute, Group, MeshStandardMaterial, Skeleton, SkinnedMesh, Uint16BufferAttribute,
} from 'three';
import { applyPlayerClothingColor } from './PlayerClothingColor';

describe('session clothing colors', () => {
  it('masks the lower garment in posed coordinates without coloring skin at the top', () => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute([0, 0, 0, 0, 1.8, 0], 3));
    geometry.setAttribute('skinIndex', new Uint16BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0], 4));
    geometry.setAttribute('skinWeight', new Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0], 4));
    const mesh = new SkinnedMesh(geometry, new MeshStandardMaterial());
    const bone = new Bone();
    mesh.add(bone);
    mesh.bind(new Skeleton([bone]));
    bone.position.y = 3;
    const source = new Group();
    source.add(mesh);
    applyPlayerClothingColor(source, '#309c97');
    const mask = geometry.getAttribute('rdoClothingMask');
    expect([mask.getX(0), mask.getX(1)]).toEqual([1, 0]);
  });
});
