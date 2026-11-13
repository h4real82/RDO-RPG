import { expect, it } from 'vitest';
import { createAuthoredBank, createAuthoredRoom, BANK_GAMEPLAY } from './AuthoredBank';
import { TerrainGround } from './TerrainGround';
import { VisibleMeshCollision } from './VisibleMeshCollision';
import { SourceTraversal } from './SourceTraversal';
import {toWorld} from '../buildings/RoomTransform';
import { Raycaster, Vector3,Group,Mesh,PlaneGeometry,MeshBasicMaterial,DoubleSide } from 'three';
import {BUILDINGS} from '../buildings/BuildingRegistry';
import {SpatialContextResolver} from '../interiors/SpatialContext';

it('descends both hotel side flights without dropping from an overlapping full-height porch',()=>{
 const c=BUILDINGS.byId.get('hotel')!.floors[0].layout,room=createAuthoredRoom(c),ground=new TerrainGround();ground.setAuthoredSourceMask(()=>true);ground.add(room.support,'structure');
 const terrain=new Group(),plane=new Mesh(new PlaneGeometry(100,100),new MeshBasicMaterial({side:DoubleSide}));plane.rotation.x=-Math.PI/2;plane.position.set(c.x,Math.min(...c.porch!.stairs.map(s=>s.from.y))-.02,c.z);terrain.add(plane);ground.add(terrain);
 const collision=new VisibleMeshCollision();collision.add(room.walls);const traversal=new SourceTraversal(ground,collision);
 // Only these flights meet outdoor terrain. The threshold and deck connector start on a landing.
 const sideFlights = c.porch!.stairs.filter(stair => stair.id === 'east' || stair.id === 'lower-west');
 expect(sideFlights).toHaveLength(2);
 for(const stair of sideFlights){
  plane.position.y=stair.from.y+.02;ground.add(terrain);
  let from=toWorld(c,stair.to);
  const steps=Math.ceil(Math.hypot(stair.to.x-stair.from.x,stair.to.z-stair.from.z)/.15);
  for(let i=1;i<=steps;i++){const t=i/steps,p=toWorld(c,{x:stair.to.x+(stair.from.x-stair.to.x)*t,y:from.y,z:stair.to.z+(stair.from.z-stair.to.z)*t});
   expect(traversal.resolve(from,p),`${stair.id} descent ${t}: ${traversal.blockedReason}`).toBe(true);expect(Math.abs(p.y-from.y)).toBeLessThanOrEqual(ground.maxStep);from=p;
  }
  expect(Math.abs(from.y-stair.from.y), `${stair.id} foot height`).toBeLessThan(.03);
 }
 room.dispose();plane.geometry.dispose();plane.material.dispose();
});

it('uses the structural porch level rather than the decorative planks above it',()=>{
 const c=BANK_GAMEPLAY,room=createAuthoredRoom(c),ground=new TerrainGround();ground.add(room.support,'structure');const p=toWorld(c,{x:c.doorX,y:c.floorY,z:c.porch!.z});
 expect(ground.heightAt(p.x,p.z,p.y)).toBeCloseTo(c.floorY,5);room.dispose();
});

it('retains porch support when the player foot overlaps an edge by its body radius',()=>{
 const c=BANK_GAMEPLAY,room=createAuthoredRoom(c),ground=new TerrainGround();ground.add(room.support,'structure');
 const p=toWorld(c,{x:c.porch!.x-c.porch!.width/2-.2,y:c.floorY,z:c.porch!.z});
 expect(ground.heightAt(p.x,p.z,p.y),'A small keyboard sidestep must not drop a still-supported body beneath the deck').toBeCloseTo(c.floorY,1);
 const outside=toWorld(c,{x:c.porch!.x-c.porch!.width/2-.8,y:c.floorY,z:c.porch!.z+c.porch!.depth/2+.8});
 expect(ground.heightAt(outside.x,outside.z,outside.y)).toBeUndefined();room.dispose();
});

it('ascends the bank side stairs from low terrain and keeps porch support until entering the door',()=>{
 const c=BANK_GAMEPLAY,room=createAuthoredRoom(c),ground=new TerrainGround(),collision=new VisibleMeshCollision();
 const tile=new Group(),mesh=new Mesh(new PlaneGeometry(100,100),new MeshBasicMaterial({side:DoubleSide}));mesh.rotation.x=-Math.PI/2;mesh.position.set(c.x,c.rampLow,c.z);tile.add(mesh);ground.add(tile);
 ground.add(room.support,'structure');collision.add(room.walls);const traversal=new SourceTraversal(ground,collision);
 const stair=c.porch!.stairs.find(s=>s.id==='west')!;
 let from=toWorld(c,{...stair.from,x:stair.from.x-.5});
 for(const target of [{...stair.to,x:stair.to.x+.25},{x:c.doorX,y:c.floorY,z:c.front+c.frontDirection*.3},{x:c.doorX,y:c.floorY,z:c.front-c.frontDirection*.9}].map(p=>toWorld(c,p))){
  const start={...from},count=Math.ceil(Math.hypot(target.x-from.x,target.z-from.z)/.08);
  for(let i=1;i<=count;i++){
   const next={x:start.x+(target.x-start.x)*i/count,y:from.y,z:start.z+(target.z-start.z)*i/count};
   expect(traversal.resolve(from,next),JSON.stringify({from,next,reason:traversal.blockedReason,hit:collision.lastHit})).toBe(true);from=next;
  }
 }
 expect(from.y).toBeCloseTo(c.floorY,1);room.dispose();mesh.geometry.dispose();mesh.material.dispose();
});

it('connects registered hotel and barn floors with real support in both directions',()=>{
 for(const id of ['hotel','val-01-aucbarns-barn2','val-01-aucbarns-barn3']){
  const building=BUILDINGS.byId.get(id)!,lower=building.floors.find(f=>f.id==='ground')!,upper=building.floors.find(f=>f.id==='upper')!;
  expect(lower.layout.stairs?.length??0,`${id} requires a connected staircase`).toBeGreaterThan(0);
  expect(upper.layout.exteriorEntrance).toBe(false);
  const stair=lower.layout.stairs![0],rooms=building.floors.map(f=>createAuthoredRoom(f.layout));
  const ground=new TerrainGround(),collision=new VisibleMeshCollision();
  for(const room of rooms){ground.add(room.support,'structure');collision.add(room.walls);}
  const traversal=new SourceTraversal(ground,collision),context=new SpatialContextResolver([building]);
  let previous=toWorld(lower.layout,stair.from);context.reset(previous);
  for(const t of [...Array.from({length:40},(_,i)=>(i+1)/40),...Array.from({length:40},(_,i)=>(39-i)/40)]){
   const candidate=toWorld(lower.layout,{x:stair.from.x+(stair.to.x-stair.from.x)*t,y:previous.y,z:stair.from.z+(stair.to.z-stair.from.z)*t});
   expect(traversal.resolve(previous,candidate),`${id} stair progress ${t}: ${traversal.blockedReason}`).toBe(true);
   // The final quarter metre joins the level landing with a small, legal step.
   expect(Math.abs(candidate.y-(stair.from.y+(stair.to.y-stair.from.y)*t))).toBeLessThan(.12);
   context.update(previous,candidate,.1);expect(context.current.mode).toBe('indoor');previous=candidate;
   if(t===1)expect(context.current.floor?.id).toBe('upper');
  }
  expect(context.current.floor?.id).toBe('ground');rooms.forEach(room=>room.dispose());
 }
});

it('keeps hidden authored access ramps physically walkable before and after a visibility change',()=>{
 const c={...BANK_GAMEPLAY,x:0,z:0,yaw:0,width:10,depth:10,front:-5,doorX:0,frontDirection:-1 as const,
  floorY:1,rampStart:-8,rampLow:0,porch:undefined,key:'ramp-support-test'};
 const room=createAuthoredRoom(c),ground=new TerrainGround();
 const ramp=room.support.children.find(child=>child.userData.physicsOnly)!;
 expect(ramp.visible).toBe(false);
 for(const visible of [true,false]){
  room.support.visible=visible;ground.add(room.support,'structure');
  expect(ground.heightAt(0,-6.5,.5)).toBeCloseTo(.5,3);
 }
 ground.remove(room.support);room.dispose();
});

it('replaces the threshold with a continuous ramp and permits entry and exit while retaining side walls', () => {
  const bank = createAuthoredBank();
  const ground = new TerrainGround(); ground.add(bank.support, 'structure');
  const collision = new VisibleMeshCollision(); collision.add(bank.walls);
  const traversal = new SourceTraversal(ground, collision);
  const outside=toWorld(BANK_GAMEPLAY,{x:BANK_GAMEPLAY.doorX,y:BANK_GAMEPLAY.rampLow,z:BANK_GAMEPLAY.rampStart+.01});
  outside.y=ground.heightAt(outside.x,outside.z,outside.y)??outside.y;
  const inside=toWorld(BANK_GAMEPLAY,{x:BANK_GAMEPLAY.doorX,y:BANK_GAMEPLAY.rampLow,z:BANK_GAMEPLAY.front+2});
  expect(traversal.resolve(outside, inside)).toBe(true);
  expect(inside.y).toBeCloseTo(BANK_GAMEPLAY.floorY);
  const back = { ...outside }; expect(traversal.resolve(inside, back)).toBe(true);
  expect(back.y).toBeCloseTo(outside.y, 2);
  const throughWall=toWorld(BANK_GAMEPLAY,{x:BANK_GAMEPLAY.x-BANK_GAMEPLAY.width/2-1,y:inside.y,z:BANK_GAMEPLAY.front+2});
  expect(traversal.resolve(inside, throughWall)).toBe(false);
  expect(traversal.blockedReason).toBe('obstacle');
  expect(collision.overlapsBody(inside)).toBe(false);
  const uphillClick=ground.pick(new Raycaster(new Vector3(inside.x,130,inside.z),new Vector3(0,-1,0)),outside.y,hit=>{
    const end={...hit};return traversal.resolve(outside,end) && Math.abs(end.y-hit.y)<0.08;
  });
  expect(uphillClick?.y).toBeCloseTo(BANK_GAMEPLAY.floorY,2);
  bank.dispose();
});
