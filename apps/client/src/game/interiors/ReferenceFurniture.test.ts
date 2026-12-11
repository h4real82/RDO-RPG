import {Box3,Mesh,MeshStandardMaterial,Raycaster,Vector3} from 'three';
import {expect,it} from 'vitest';
import {createReferenceFurniture,REFERENCE_FURNITURE_KINDS} from './ReferenceFurniture';

it.each(REFERENCE_FURNITURE_KINDS)('builds bounded textured-role geometry for %s',kind=>{
 const group=createReferenceFurniture(kind,2,1,1.5)!;group.updateWorldMatrix(true,true);
 expect(group.userData.provenance).toBe('authored-gameplay');
 const size=new Box3().setFromObject(group).getSize(new Vector3());
 expect(size.x).toBeGreaterThan(.1);expect(size.x).toBeLessThanOrEqual(2.21);
 expect(size.y).toBeGreaterThan(.1);expect(size.y).toBeLessThanOrEqual(1.66);
 expect(size.z).toBeGreaterThan(.1);expect(size.z).toBeLessThanOrEqual(1.11);
 let wood=0,triangles=0;
 group.traverse(o=>{if(o instanceof Mesh){expect(o.geometry.getAttribute('uv')).toBeDefined();
  expect(Array.from(o.geometry.getAttribute('position').array).every(Number.isFinite)).toBe(true);
  triangles+=(o.geometry.index?.count??o.geometry.getAttribute('position').count)/3;
  if(o.material instanceof MeshStandardMaterial&&['wood','furnitureWood','hay','barrel'].includes(o.material.userData.interiorRole))wood++;
 }});
 expect(wood).toBeGreaterThan(0);expect(triangles).toBeLessThan(5000);
 group.traverse(o=>{if(o instanceof Mesh){o.geometry.dispose();for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose();}});
});
it('leaves unrelated factory kinds unchanged',()=>expect(createReferenceFurniture('table',2,1,1)).toBeUndefined());
it('gives a chapel pew a seated height and a full back inside its existing hull',()=>{
 const root=createReferenceFurniture('church-pew',2.4,.8,.85);expect(root).toBeDefined();
 root!.updateMatrixWorld(true);const b=new Box3().setFromObject(root!);
 expect(b.min.y).toBeGreaterThanOrEqual(-1e-6);expect(b.max.y).toBeLessThanOrEqual(.851);
 const seat=new Raycaster(new Vector3(.8,2,.1),new Vector3(0,-1,0)).intersectObject(root!,true)[0];
 expect(seat.point.y).toBeGreaterThan(.38);expect(seat.point.y).toBeLessThan(.49);
 const back=new Raycaster(new Vector3(0,.75,1),new Vector3(0,0,-1)).intersectObject(root!,true)[0];
 expect(back.point.z).toBeLessThan(-.2);
 expect(root!.getObjectByName('chair-leg')).toBeUndefined();
});
it('keeps the chapel cross silhouette open beside its upright above the crossbeam',()=>{
 const root=createReferenceFurniture('church-cross',.8,.3,2.8);expect(root).toBeDefined();root!.updateMatrixWorld(true);
 const hit=(x:number,y:number)=>new Raycaster(new Vector3(x,y,1),new Vector3(0,0,-1)).intersectObject(root!,true);
 expect(hit(0,2.5).length).toBeGreaterThan(0);expect(hit(.3,2.016).length).toBeGreaterThan(0);
 expect(hit(.3,2.5)).toHaveLength(0);expect(new Box3().setFromObject(root!).max.y).toBeLessThanOrEqual(2.801);
});
it('provides a horizontal serving cask with a tap and timber support',()=>{
 const root=createReferenceFurniture('serving-cask',1,.85,.85);expect(root).toBeDefined();
 for(const name of ['horizontal-cask','cask-tap','cask-stand'])expect(root!.getObjectByName(name)).toBeDefined();
 expect(root!.getObjectByName('chair-leg')).toBeUndefined();
 const shell=root!.getObjectByName('horizontal-cask') as Mesh;
 expect((shell.material as MeshStandardMaterial).userData.interiorRole).toBe('barrel');
 root!.updateMatrixWorld(true);const b=new Box3().setFromObject(root!);
 expect(b.min.y).toBeGreaterThanOrEqual(-1e-6);expect(b.max.y).toBeLessThanOrEqual(.85);
});
it('keeps loft storage free of dining chairs and shows its intended purpose',()=>{
 for(const [kind,part] of [['saddle-rack','saddle-support'],['floor-hatch','hatch-panel']] as const){
  const root=createReferenceFurniture(kind,1,1,1);expect(root).toBeDefined();
  expect(root!.getObjectByName(part)).toBeDefined();expect(root!.getObjectByName('chair-leg')).toBeUndefined();
 }
 const hatch=createReferenceFurniture('floor-hatch',1.6,1.6,.04)!;hatch.updateMatrixWorld(true);
 expect(new Box3().setFromObject(hatch).max.y).toBeLessThanOrEqual(.045);
});
it('keeps a fireplace open below its lintel with a masonry texture role',()=>{
 const root=createReferenceFurniture('fireplace',1.8,1.4,1.5);expect(root).toBeDefined();
 expect(root!.getObjectByName('fireplace-left-jamb')).toBeDefined();expect(root!.getObjectByName('fireplace-right-jamb')).toBeDefined();
 const lintel=root!.getObjectByName('fireplace-lintel') as Mesh;expect(lintel.position.y).toBeGreaterThan(.7);
 expect((lintel.material as MeshStandardMaterial).userData.interiorRole).toBe('masonry');
 expect(root!.getObjectByName('bar-top')).toBeUndefined();expect(root!.getObjectByName('table-top')).toBeUndefined();
 root!.updateMatrixWorld(true);const hit=new Raycaster(new Vector3(0,.6,3),new Vector3(0,0,-1)).intersectObject(root!,true)[0];
 expect(hit.object.name).toBe('fireplace-dark-back');
});
