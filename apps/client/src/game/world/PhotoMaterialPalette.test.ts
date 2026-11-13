import {expect,it} from 'vitest';
import {Group,Mesh,MeshStandardMaterial,PlaneGeometry,Texture} from 'three';
import {applyPhotoMaterialPalette} from './PhotoMaterialPalette';
const asset='models/valentine/val_01_aucyard_barn.glb';
it('tints only registered incomplete wood material, preserving texture, source status and clone appearance',()=>{
 const root=new Group(),map=new Texture();map.name='val_ew_woodplank61bw_ab';
 const material=new MeshStandardMaterial({map});material.userData={rdo_shader_hash:'0x77d8ab27',rdo_material_status:'source-layer0-only-preview'};
 root.add(new Mesh(new PlaneGeometry(),material));
 expect(applyPhotoMaterialPalette(root,'models/other.glb')).toBe(0);
 expect(applyPhotoMaterialPalette(root,asset)).toBe(1);expect(material.map).toBe(map);
 expect(material.userData.rdo_material_status).toBe('source-layer0-only-preview');expect(material.color.getHexString()).toBe('b65b46');
 expect(material.clone().color.equals(material.color)).toBe(true);expect(applyPhotoMaterialPalette(root,asset)).toBe(0);
});
it('colors authored CPV replacement walls while retaining roof and decal materials',()=>{
 const root=new Group(),roof=new MeshStandardMaterial({map:new Texture()}),wall=roof.clone(),decal=roof.clone();
 for(const m of [roof,wall])m.userData.rdo_appearance_preview='white-cpv-same-model-planar-albedo';
 decal.userData.rdo_draw_bucket=2;
 root.add(new Mesh(new PlaneGeometry(),[roof,wall]),new Mesh(new PlaneGeometry(),decal));
 expect(applyPhotoMaterialPalette(root,asset)).toBe(1);
 expect(roof.color.getHexString()).toBe('ffffff');expect(decal.color.getHexString()).toBe('ffffff');expect(wall.color.getHexString()).toBe('b65b46');
});

it('lifts only the measured porch slot while retaining its original texture', () => {
  const root = new Group();
  const map = new Texture();
  map.name = 'val_be_wood01b_ab';
  const porch = new MeshStandardMaterial({ map });
  porch.name = 'shader_13_0xa477380d';
  const wall = porch.clone();
  wall.name = 'shader_1_0x512937b5';
  root.add(new Mesh(new PlaneGeometry(), porch), new Mesh(new PlaneGeometry(), wall));
  expect(applyPhotoMaterialPalette(root, 'models/other.glb')).toBe(0);
  expect(applyPhotoMaterialPalette(root, 'models/valentine/val_03_saloon_ext.glb')).toBe(1);
  expect(porch.map).toBe(map);
  expect(porch.color.r).toBeGreaterThan(porch.color.b);
  expect(porch.color.r).toBeGreaterThan(4);
  expect(wall.color.getHexString()).toBe('ffffff');
  expect(applyPhotoMaterialPalette(root, 'models/valentine/val_03_saloon_ext.glb')).toBe(0);
});

it('reduces only the identified General Store porch dirt overlay', () => {
  const root = new Group();
  const map = new Texture();
  map.name = 'val_dr_mud_floor_1_abal';
  const overlay = new MeshStandardMaterial({ map, transparent: true, depthWrite: false });
  overlay.name = 'shader_4_0xe0b4c573';
  root.add(new Mesh(new PlaneGeometry(), overlay));
  expect(applyPhotoMaterialPalette(root, 'models/valentine/val_genstore_dcl.glb')).toBe(1);
  expect(overlay.opacity).toBe(0.3);
  expect(overlay.map).toBe(map);
  expect(overlay.transparent).toBe(true);
  expect(overlay.depthWrite).toBe(false);
});
