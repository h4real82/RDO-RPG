import {assert,expect,it} from 'vitest';import {Raycaster,Vector3} from 'three';import {BUILDINGS} from '../buildings/BuildingRegistry';import {toWorld} from '../buildings/RoomTransform';import {pickEntrance} from './EntrancePicking';
it('accepts a street door click only when a complete approach route is available',()=>{
 const b=BUILDINGS.byId.get('val-03-jail-ext')!,c=b.floors[0].layout,p=toWorld(c,{x:c.doorX+3,y:c.rampLow,z:c.rampStart+1}),door=toWorld(c,{x:c.doorX,y:c.floorY+1,z:c.front});
 const origin=new Vector3(door.x,c.floorY+5,door.z+8),ray=new Raycaster(origin,new Vector3(door.x,door.y,door.z).sub(origin).normalize());
 expect(pickEntrance(ray,p,[b],()=>false,()=>true)).toBeDefined();
 expect(pickEntrance(ray,p,[b],()=>false,()=>false)).toBeUndefined();
 expect(pickEntrance(ray,p,[b],()=>true)).toBeUndefined();
});
it('accepts the registered doorway from the raised porch, but not street height or a back wall',()=>{
 const b=BUILDINGS.byId.get('smithfields-saloon')!,c=b.floors[0].layout,p=toWorld(c,{x:c.doorX,y:c.floorY,z:c.front+.6});
 const target=toWorld(c,{x:c.doorX,y:c.floorY+1.2,z:c.front}),origin=new Vector3(p.x,c.floorY+3,p.z+4),ray=new Raycaster(origin,new Vector3(target.x,target.y,target.z).sub(origin).normalize());
 expect(pickEntrance(ray,p,[b],()=>true)).toBeDefined();expect(pickEntrance(ray,{...p,y:c.floorY-1},[b],()=>true)).toBeUndefined();expect(pickEntrance(ray,p,[b],()=>false)).toBeUndefined();
});

it('allows a registered exit toward the porch without making invisible arbitrary floors clickable',()=>{
 const b=BUILDINGS.byId.get('smithfields-saloon')!,c=b.floors[0].layout,p=toWorld(c,{x:c.doorX,y:c.floorY,z:c.front-.7}),door=toWorld(c,{x:c.doorX,y:c.floorY+.5,z:c.front});
 const origin=new Vector3(door.x,c.floorY+5,door.z+4),ray=new Raycaster(origin,new Vector3(door.x,door.y,door.z).sub(origin).normalize());
 const destination=pickEntrance(ray,p,[b],()=>true);expect(destination).toBeDefined();
 const expected=toWorld(c,{x:c.doorX,y:c.floorY,z:c.front+.85});expect(destination!.x).toBeCloseTo(expected.x);expect(destination!.z).toBeCloseTo(expected.z);
});

it('selects an explicitly connected doorway from its lower ramp when the complete walk is reachable',()=>{
 const b=BUILDINGS.byId.get('val-01-aucbarns-barn2')!,c=b.floors[0].layout;
 const p=toWorld(c,{x:c.doorX,y:c.rampLow,z:c.rampStart}),door=toWorld(c,{x:c.doorX,y:c.floorY+1,z:c.front});
 const origin=new Vector3(p.x,p.y+8,p.z+10),ray=new Raycaster(origin,new Vector3(door.x,door.y,door.z).sub(origin).normalize());
 expect(pickEntrance(ray,p,[b],()=>true)).toBeDefined();
 expect(pickEntrance(ray,p,[b],()=>false)).toBeUndefined();
 expect(pickEntrance(ray,{...p,y:p.y-2},[b],()=>true)).toBeUndefined();
});
it('recognizes the hotel main veranda and lower west stair at their own heights', () => {
  const hotel = BUILDINGS.byId.get('hotel')!;
  const layout = hotel.floors[0].layout;
  const porch = layout.porch!;
  const stair = porch.stairs.find(stair => stair.id === 'lower-west');
  assert(stair, 'Hotel registry must provide the lower west stair');
  const players = [
    toWorld(layout, { x: porch.x, y: layout.floorY, z: porch.z }),
    toWorld(layout, {
      x: (stair.from.x + stair.to.x) / 2,
      y: (stair.from.y + stair.to.y) / 2,
      z: (stair.from.z + stair.to.z) / 2,
    }),
  ];
  const door = toWorld(layout, { x: layout.doorX, y: layout.floorY + 1, z: layout.front });
  for (const player of players) {
    const origin = new Vector3(player.x, player.y + 7, player.z + 6);
    const ray = new Raycaster(origin, new Vector3(door.x, door.y, door.z).sub(origin).normalize());
    expect(pickEntrance(ray, player, [hotel], () => true)).toBeDefined();
    expect(pickEntrance(ray, { ...player, y: player.y - 2 }, [hotel], () => true)).toBeUndefined();
  }
});
