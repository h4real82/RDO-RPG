import { describe, expect, it } from 'vitest';
import { Group, Mesh, MeshStandardMaterial, Texture } from 'three';
import { prepareDrawableMaterialPreview } from './DrawableMaterialPreview';

describe('prepareDrawableMaterialPreview', () => {
  it('brightens dark porch wood and roof shingle materials to authentic warm western tones', () => {
    const group = new Group();
    const porchTex = new Texture();
    porchTex.name = 'val_cs_woodporch_1_ab';
    const porchMat = new MeshStandardMaterial({ map: porchTex, color: 0xffffff });
    const porchMesh = new Mesh(undefined, porchMat);

    const roofTex = new Texture();
    roofTex.name = 'nbx_roofs_shingle11_ab';
    const roofMat = new MeshStandardMaterial({ map: roofTex, color: 0xffffff });
    const roofMesh = new Mesh(undefined, roofMat);

    group.add(porchMesh, roofMesh);
    prepareDrawableMaterialPreview(group);

    expect(porchMat.userData.rdo_charred_wood_repaired).toBe(true);
    expect(porchMat.color.r).toBeGreaterThan(2.0);
    expect(porchMat.color.g).toBeGreaterThan(1.8);

    expect(roofMat.userData.rdo_charred_wood_repaired).toBe(true);
    expect(roofMat.color.r).toBeGreaterThan(1.5);
  });

  it('also lifts the boardwalk and beam plank families that share the charred look', () => {
    const group = new Group();
    const names = ['str_fl_woodplank03_ab', 'val_ew_woodplank03_ab', 'nbx_wall_woodplankoverlap_01_ab', 'nbx_ann_gen_woodbeam03_ab'];
    const materials = names.map((name) => {
      const texture = new Texture();
      texture.name = name;
      const material = new MeshStandardMaterial({ map: texture, color: 0xffffff });
      group.add(new Mesh(undefined, material));
      return material;
    });

    prepareDrawableMaterialPreview(group);

    for (const material of materials) {
      expect(material.userData.rdo_charred_wood_repaired).toBe(true);
      expect(material.color.r).toBeGreaterThan(2.0);
      expect(material.color.b).toBeGreaterThan(1.5);
      expect(material.roughness).toBeGreaterThanOrEqual(0.85);
    }
  });
});

