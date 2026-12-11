import { DoubleSide, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Raycaster, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { TerrainGround } from './TerrainGround';

it('follows a continuous authored access ramp instead of snapping onto a neighboring higher porch',()=>{
 const ground=new TerrainGround();ground.setAuthoredSourceMask(()=>true);
 for(const [y,priority]of [[.5,2],[.7,1]]){const group=new Group(),mesh=new Mesh(new PlaneGeometry(3,3),new MeshBasicMaterial({side:DoubleSide}));mesh.rotation.x=-Math.PI/2;mesh.position.y=y;mesh.userData.supportPriority=priority;group.userData.provenance='authored-gameplay';group.add(mesh);ground.add(group,'structure');}
 expect(ground.heightAt(0,0,.45)).toBeCloseTo(.5);
});

it('gives an actual authored room floor priority over legacy interior bumps and native ground only in its owned region',()=>{
 const ground=new TerrainGround();for(const[kind,y,asset,own]of[['terrain',.2,'native',false],['structure',.4,'models/valentine/old_int.glb',false],['structure',0,'authored-gameplay/room',true]] as const){const group=new Group(),mesh=new Mesh(new PlaneGeometry(10,10),new MeshBasicMaterial({side:DoubleSide}));mesh.rotation.x=-Math.PI/2;mesh.position.y=y;group.add(mesh);group.userData.sourceAsset=asset;if(own)group.userData.provenance='authored-gameplay';ground.add(group,kind);}
 expect(ground.heightAt(0,0,0)).toBeCloseTo(.4);ground.setAuthoredSourceMask(x=>x<1);expect(ground.heightAt(0,0,0)).toBeCloseTo(0);expect(ground.heightAt(3,0,0)).toBeCloseTo(.4);expect(ground.heightAt(0,0)).toBeCloseTo(.2);
});

it('supports a sub-centimetre terrain seam only with matching real faces on opposite sides',()=>{
 const fixture=(gap:number,rightY=0,both=true)=>{const g=new TerrainGround(),tile=new Group();for(const side of both?[-1,1]:[-1]){const p=new Mesh(new PlaneGeometry(2,2),new MeshBasicMaterial({side:DoubleSide}));p.rotation.x=-Math.PI/2;p.position.set(0,side===1?rightY:0,side*(1+gap/2));tile.add(p);}g.add(tile);return g;};
 expect(fixture(.001).heightAt(0,0,0)).toBeCloseTo(0);
 expect(fixture(.03).heightAt(0,0,0)).toBeUndefined();
 expect(fixture(.001,1).heightAt(0,0,1)).toBeUndefined();
 expect(fixture(.001,0,false).heightAt(0,0,0)).toBeUndefined();
});

it('picks actual floor triangles below a roof and rejects empty screen rays', () => {
  const ground=new TerrainGround(),group=new Group();
  for(const y of [0,5]){const mesh=new Mesh(new PlaneGeometry(4,4),new MeshBasicMaterial({side:DoubleSide}));
    mesh.rotation.x=-Math.PI/2;mesh.position.y=y;group.add(mesh);}
  ground.add(group,'structure');
  expect(ground.pick(new Raycaster(new Vector3(0,10,0),new Vector3(0,-1,0)),0)?.y).toBeCloseTo(0);
  expect(ground.pick(new Raycaster(new Vector3(9,10,0),new Vector3(0,-1,0)),0)).toBeUndefined();
});

it('steps onto a low source floor but never snaps up to its roof', () => {
  const ground = new TerrainGround();
  const terrain = new Group();
  const floor = new Group();
  for (const [parent, height] of [[terrain, 0], [floor, 0.3], [floor, 4]] as const) {
    const mesh = new Mesh(new PlaneGeometry(10, 10), new MeshBasicMaterial({ side: DoubleSide }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = height;
    parent.add(mesh);
  }
  ground.add(terrain);
  ground.add(floor, 'structure');
  expect(ground.heightAt(0, 0)).toBeCloseTo(0);
  expect(ground.heightAt(0, 0, 0)).toBeCloseTo(0.3);
  expect(ground.heightAt(0, 0, 0.3)).toBeCloseTo(0.3);
});

it('rejects upward jumps and never fills missing source terrain', () => {
  const ground = new TerrainGround();
  const structure = new Group();
  const mesh = new Mesh(new PlaneGeometry(2, 2), new MeshBasicMaterial({ side: DoubleSide }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 3;
  structure.add(mesh);
  ground.add(structure, 'structure');
  expect(ground.heightAt(0, 0, 0)).toBeUndefined();
  expect(ground.heightAt(20, 0, 0)).toBeUndefined();
  expect(ground.heightAt(0, 0, 3)).toBeCloseTo(3);
  ground.remove(structure);
  expect(ground.heightAt(0, 0, 3)).toBeUndefined();
});

it('samples transformed terrain rather than an invented flat floor and removes unloaded tiles', () => {
  const tile = new Group();
  const mesh = new Mesh(new PlaneGeometry(10, 10), new MeshBasicMaterial({ side: DoubleSide }));
  mesh.rotation.x = -Math.PI / 2;
  tile.position.set(20, 7, 30);
  tile.add(mesh);
  tile.updateWorldMatrix(true, true);
  const ground = new TerrainGround();
  ground.add(tile);
  expect(ground.heightAt(20, 30)).toBeCloseTo(7);
  expect(ground.heightAt(200, 30)).toBeUndefined();
  ground.remove(tile);
  expect(ground.heightAt(20, 30)).toBeUndefined();
  mesh.geometry.dispose();
  mesh.material.dispose();
});

it('ignores hidden lower LOD meshes and follows a sloping surface', () => {
  const tile = new Group();
  const material = new MeshBasicMaterial({ side: DoubleSide });
  const surface = new Mesh(new PlaneGeometry(10, 10), material);
  surface.rotation.x = -Math.PI / 2;
  tile.rotation.z = Math.PI / 4;
  const hidden = new Mesh(new PlaneGeometry(100, 100), material);
  hidden.rotation.x = -Math.PI / 2;
  hidden.position.y = 100;
  const hiddenParent = new Group();
  hiddenParent.visible = false;
  hiddenParent.add(hidden);
  tile.add(surface, hiddenParent);
  tile.updateWorldMatrix(true, true);
  const ground = new TerrainGround();
  ground.add(tile);
  expect(ground.heightAt(1, 0)).toBeCloseTo(1);
  expect(ground.heightAt(-1, 0)).toBeCloseTo(-1);
  surface.geometry.dispose();
  hidden.geometry.dispose();
  material.dispose();
});

it('keeps the supporting ramp across a segment even when a neighboring deck is closer at its end',()=>{
 const ground=new TerrainGround();ground.setAuthoredSourceMask(()=>true);
 const rampOwner=new Group(),neighborOwner=new Group();for(const owner of [rampOwner,neighborOwner])owner.userData.provenance='authored-gameplay';
 const ramp=new Mesh(new PlaneGeometry(4,4),new MeshBasicMaterial({side:DoubleSide}));ramp.rotation.x=-Math.PI/2+Math.atan(.4);rampOwner.add(ramp);
 const neighbor=new Mesh(new PlaneGeometry(4,4),new MeshBasicMaterial({side:DoubleSide}));neighbor.rotation.x=-Math.PI/2;neighbor.position.y=.1;neighborOwner.add(neighbor);
 ground.add(rampOwner,'structure');ground.add(neighborOwner,'structure');
 expect(ground.heightAt(0,-.5,0)).toBeCloseTo(.1);
 expect(ground.heightAlong({x:0,y:0,z:0},{x:0,z:-.5})).toBeCloseTo(.2);
 for(const mesh of [ramp,neighbor]){mesh.geometry.dispose();mesh.material.dispose();}
});

it('rejects a ramp hidden after registration as a click target but preserves physical support',()=>{
  const ground=new TerrainGround(),support=new Group();
  const ramp=new Mesh(new PlaneGeometry(3,5),new MeshBasicMaterial({side:DoubleSide}));ramp.rotation.x=-Math.PI/2;support.add(ramp);ground.add(support,'structure');
  const ray=new Raycaster(new Vector3(0,10,0),new Vector3(0,-1,0));
  expect(ground.pick(ray,0)?.y).toBeCloseTo(0);ramp.visible=false;
  expect(ground.pick(ray,0)).toBeUndefined();expect(ground.heightAt(0,0,0)).toBeCloseTo(0);
  ramp.visible=true;support.visible=false;expect(ground.pick(ray,0)).toBeUndefined();expect(ground.heightAt(0,0,0)).toBeCloseTo(0);
});

it('allows explicitly authored exterior access support to receive clicks without exposing hidden rooms',()=>{
 const ground=new TerrainGround(),support=new Group();support.userData.provenance='authored-gameplay';
 const mesh=new Mesh(new PlaneGeometry(3,5),new MeshBasicMaterial({side:DoubleSide}));mesh.rotation.x=-Math.PI/2;mesh.visible=false;
 mesh.userData.physicsOnly=true;mesh.userData.exteriorAccess=true;support.add(mesh);ground.add(support,'structure');
 const ray=new Raycaster(new Vector3(0,10,0),new Vector3(0,-1,0));
 expect(ground.pick(ray,0,()=>true)?.y).toBeCloseTo(0);
 mesh.userData.exteriorAccess=false;expect(ground.pick(ray,0,()=>true)).toBeUndefined();
 mesh.userData.exteriorAccess=true;support.visible=false;expect(ground.pick(ray,0,()=>true)).toBeUndefined();
 ground.setPickFilter(group=>group.visible);
 expect(ground.pick(ray,0,()=>true,true)?.y).toBeCloseTo(0);
 mesh.userData.exteriorAccess=false;
 expect(ground.pick(ray,0,()=>true,true)).toBeUndefined();
 mesh.geometry.dispose();mesh.material.dispose();
});
