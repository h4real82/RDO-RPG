import {expect,it} from 'vitest';
import {Box3,Mesh,MeshStandardMaterial,Vector3} from 'three';
import {createSaloonFurniture} from './SaloonFurniture';

it('faces the saloon seats toward the table and gives UNO its own colored cards', () => {
  for (const kind of ['table-poker', 'table-blackjack', 'table-maexchen', 'table-uno']) {
    const table = createSaloonFurniture(kind, 1.8, 1.4);
    const chairs = table.children.filter(child => child.name === 'saloon-chair');
    expect(chairs.length, kind).toBeGreaterThanOrEqual(3);
    for (const chair of chairs) {
      const forward = new Vector3(Math.sin(chair.rotation.y), 0, Math.cos(chair.rotation.y));
      expect(forward.dot(chair.position), kind).toBeLessThan(0);
      for (const other of chairs) if (other !== chair) {
        expect(chair.position.distanceTo(other.position), kind).toBeGreaterThanOrEqual(.56);
      }
    }
    if (kind === 'table-uno') expect(table.children.filter(child => child.name === 'uno-card')).toHaveLength(4);
  }
});

it('provides recognizable furniture with original-texture roles rather than empty placeholders',()=>{
 for(const kind of ['shelf','bed','bench','desk']){
  const furniture=createSaloonFurniture(kind,1.8,kind==='bed'?2.2:.7);
  const bounds=new Box3().setFromObject(furniture).getSize(new Vector3());
  expect(bounds.x,kind).toBeGreaterThan(1.5);expect(bounds.y,kind).toBeGreaterThan(.4);
  const roles:string[]=[];furniture.traverse(object=>{if(object instanceof Mesh && object.material instanceof MeshStandardMaterial && object.material.userData.interiorRole)roles.push(object.material.userData.interiorRole);});
  expect(roles.some(role=>role==='wood'||role==='furnitureWood'),kind).toBe(true);
  if(kind==='bed')expect(roles).toContain('rug');
 }
});

it('makes a hollow bath with rim and feet inside its collision footprint',()=>{
 const bath=createSaloonFurniture('bathtub',1.2,2);
 expect(bath.getObjectByName('bath-shell')).toBeDefined();
 expect(bath.getObjectByName('table-top')).toBeUndefined();
 expect(bath.getObjectByName('bath-rim')).toBeDefined();
 const size=new Box3().setFromObject(bath).getSize(new Vector3());
 expect(size.x).toBeCloseTo(1.2,1);expect(size.z).toBeCloseTo(2,1);
});

it('builds a grounded straw bale stack inside the declared collision envelope',()=>{
 const hay=createSaloonFurniture('hay-stack',2.4,2.4,1.4),bounds=new Box3().setFromObject(hay);
 expect(hay.getObjectByName('hay-bale')).toBeDefined();expect(bounds.min.y).toBeCloseTo(0,5);
 expect(bounds.max.y).toBeGreaterThan(1.3);expect(bounds.max.y).toBeLessThanOrEqual(1.4);
 expect(bounds.getSize(new Vector3()).x).toBeLessThanOrEqual(2.4);expect(bounds.getSize(new Vector3()).z).toBeLessThanOrEqual(2.4);
 const roles:string[]=[];hay.traverse(o=>{if(o instanceof Mesh&&o.material instanceof MeshStandardMaterial)roles.push(o.material.userData.interiorRole);});expect(roles).toContain('hay');
});

it('uses a closed hooped feed barrel without table chairs or projecting furniture',()=>{
 const barrel=createSaloonFurniture('feed-barrel',1.2,1.2,.9),bounds=new Box3().setFromObject(barrel),size=bounds.getSize(new Vector3());
 expect(barrel.getObjectByName('barrel-staves')).toBeDefined();expect(barrel.getObjectByName('barrel-hoop')).toBeDefined();expect(barrel.getObjectByName('barrel-lid')).toBeDefined();expect(barrel.getObjectByName('chair-seat')).toBeUndefined();
 expect(bounds.min.y).toBeGreaterThanOrEqual(-1e-5);expect(size.x).toBeLessThanOrEqual(1.2);expect(size.z).toBeLessThanOrEqual(1.2);expect(size.y).toBeCloseTo(.9,2);
});
