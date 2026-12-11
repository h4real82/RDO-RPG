import { expect, it } from 'vitest';
import { BUILDINGS, createBuildingRegistry } from './BuildingRegistry';

it('loads all catalog records but only actual floor files become runtime interiors',()=>{
  expect(BUILDINGS.all).toHaveLength(39);
  expect(BUILDINGS.playable.map(b=>b.id).sort()).toEqual([
    "bank",
    "church",
    "doctor",
    "doctor-yard-map-shed",
    "general-store",
    "gunsmith",
    "hotel",
    "law-office",
    "main-street-map-house",
    "northwest-farm-map-shed",
    "second-saloon",
    "sheriff-house",
    "shipping-stand",
    "smithfields-saloon",
    "smithy",
    "station",
    "store-yard-map-shed",
    "val-01-aucbarns-barn2",
    "val-01-aucbarns-barn3",
    "val-01-aucyard-barn",
    "val-01-aucyard-chkcoop",
    "val-01-aucyard-shed",
    "val-01-aucyard-stable2",
    "val-01-aucyard-stables",
    "val-03-jail-ext",
    "val-03-stable-ext",
    "val-05-pigpen-a",
    "val-05-res-a",
    "val-05-res-c",
    "val-05-res-d",
    "val-05-res-e",
    "val-06-auchouseb-ext",
    "val-07-magic-ticketbooth",
    "val-07-magiclantern-ext",
    "val-07-resf-ext",
    "val-auchouse-ext",
    "val-freightstn"
]);
  expect(BUILDINGS.byId.get('bank')?.floors[0].layout.floorY).toBe(117.77);
  expect(BUILDINGS.byId.get('hotel')?.floors).toHaveLength(2);
  expect(BUILDINGS.byId.get('hotel')?.floors[0].layout.floorY).toBe(117.1);
  expect(BUILDINGS.byId.get('hotel')?.floors[1].layout.floorY).toBe(120.6);
  // The fabricated station upper floor was removed from the registered building.
  expect(BUILDINGS.byId.get('station')?.floors.map(floor=>floor.id)).toEqual(['ground']);
  expect(BUILDINGS.byId.get('val-01-aucbarns-barn2')?.floors).toHaveLength(2);
  expect(BUILDINGS.byId.get('val-01-aucbarns-barn3')?.floors).toHaveLength(2);
  expect(BUILDINGS.byId.get('general-store')?.floors[0].layout.floorY).toBe(116.9);
  expect(BUILDINGS.byId.get('gunsmith')?.floors[0].layout.floorY).toBe(118.5);
  expect(BUILDINGS.byId.get('doctor')?.floors[0].layout.floorY).toBe(118.42);
  expect(BUILDINGS.byId.get('val-03-jail-ext')?.floors[0].layout.floorY).toBe(118.4);
  expect(BUILDINGS.byId.get('station')?.floors[0].layout.floorY).toBe(112.95);
  expect(BUILDINGS.byId.get('second-saloon')?.floors[0].layout.floorY).toBe(117);
  expect(BUILDINGS.byId.get('church')?.floors[0].layout.floorY).toBe(123.7);
  expect(BUILDINGS.byId.get('smithy')?.floors[0].layout.floorY).toBe(115.6);
  expect(BUILDINGS.byId.get('val-05-res-a')?.floors[0].layout.floorY).toBe(120.25);
  expect(BUILDINGS.byId.get('val-05-res-c')?.floors[0].layout.floorY).toBe(122.45);
  expect(BUILDINGS.byId.get('val-05-res-d')?.floors[0].layout.floorY).toBe(137.5);
  expect(BUILDINGS.byId.get('val-05-res-e')?.floors[0].layout.floorY).toBe(127.2);
  // Measured source candidates are planning records until their own floor files
  // and entrance routes have been implemented; never count them as playable.
  for(const id of ['val-03-default-jail','val-butcher-collapsed'])expect(BUILDINGS.byId.get(id)?.floors,id).toEqual([]);
});

it('rejects duplicate identities, broken floor references and invalid access policies',()=>{
  const bank=BUILDINGS.byId.get('bank')!;
  expect(()=>createBuildingRegistry([bank,bank])).toThrow(/Duplicate/);
  expect(()=>createBuildingRegistry([{...bank,floors:[{...bank.floors[0],layout:{...bank.floors[0].layout,width:-1}}]}])).toThrow(/layout/);
  expect(()=>createBuildingRegistry([{...bank,interiorPolicy:'recognizable-adaptation'}])).toThrow(/policy/);
});

it('rejects unsafe source paths and invalid visual sizes before loading a room',()=>{
 const saloon=BUILDINGS.byId.get('smithfields-saloon')!;
 for(const corrupt of [((b:typeof saloon)=>{b.floors[0].layout.appearance!.models![0].url='../raw/model.glb';}),((b:typeof saloon)=>{b.floors[0].layout.appearance!.models![0].size.x=-1;})]){
  const copy=structuredClone(saloon);corrupt(copy);expect(()=>createBuildingRegistry([copy])).toThrow(/appearance/i);
 }
});

it('rejects stairs with missing destination floors or inconsistent landing heights',()=>{
 const hotel=BUILDINGS.byId.get('hotel')!;
 for(const corrupt of [((b:typeof hotel)=>{b.floors[0].layout.stairs![0].toFloorId='missing';}),((b:typeof hotel)=>{b.floors[0].layout.stairs![0].to.y+=1;}),((b:typeof hotel)=>{b.floors[0].layout.stairs![0].width=0;})]){
  const copy=structuredClone(hotel);corrupt(copy);expect(()=>createBuildingRegistry([copy])).toThrow(/stair/i);
 }
});
it('gives the hotel a bed and bath instead of relabelled dining tables',()=>{
 const fixtures=BUILDINGS.byId.get('hotel')!.floors.find(f=>f.id==='upper')!.layout.fixtures!;
 expect(fixtures.find(f=>f.id==='deluxe-bed')?.kind).toBe('bed');
 expect(fixtures.find(f=>f.id==='hotel-whirlpool')?.kind).toBe('hotel-whirlpool');
});

it('keeps every registered porch ramp below the physical support slope limit',()=>{
 for(const b of BUILDINGS.playable)for(const f of b.floors)for(const stair of f.layout.porch?.stairs??[]){
  const length=Math.hypot(stair.to.x-stair.from.x,stair.to.z-stair.from.z),rise=Math.abs(stair.to.y-stair.from.y);
  expect(length/Math.hypot(length,rise),`${b.id}/${stair.id}`).toBeGreaterThanOrEqual(.65);
 }
});

it('keeps the new Law Office and Sheriff-House pilots explicit about unknown original access',()=>{
 for(const id of ['law-office','sheriff-house']){
  const b=BUILDINGS.byId.get(id)!;expect(b.originalAccess.status).toBe('unknown');
  expect(b.floors).toHaveLength(1);expect(b.floors[0].layout.appearance?.textures?.floor.url).toBeTruthy();
  expect(b.floors[0].layout.fixtures).toEqual([]);
 }
});

it('registers the next three measured ground-floor pilots without inventing original access',()=>{
 for(const id of ['val-07-resf-ext','val-freightstn','val-auchouse-ext']){
  const b=BUILDINGS.byId.get(id)!;expect(b.originalAccess.status).toBe('unknown');
  expect(b.floors.map(f=>f.id)).toEqual(['ground']);
  expect(b.floors[0].layout.appearance?.textures?.floor.url).toBeTruthy();
 }
});

it('gives the freight depot a timber interior with a plank floor and no furnishings', () => {
  const layout = BUILDINGS.byId.get('val-freightstn')!.floors[0].layout;
  const textures = layout.appearance?.textures;
  const depotPlanks = 'interiors/material-reference/textures/val_depot_iw_planks01_ab.png';
  expect(textures?.wood?.url).toBe(depotPlanks);
  expect(textures?.wallpaper?.url).toBe(depotPlanks);
  expect(textures?.floor?.url).toMatch(/wood/);
  expect(layout.fixtures).toEqual([]);
});


it('attaches the smithy to the stable side without overlapping their playable floors',()=>{
 const smithy=BUILDINGS.byId.get('smithy')!.floors[0].layout,stable=BUILDINGS.byId.get('val-03-stable-ext')!.floors[0].layout;
 const dx=smithy.x-stable.x,dz=smithy.z-stable.z,yaw=stable.yaw??0;
 expect(smithy.yaw).toBe(stable.yaw);
 expect(dx*Math.cos(yaw)-dz*Math.sin(yaw)).toBeCloseTo((stable.width+smithy.width)/2,6);
 expect(dx*Math.sin(yaw)+dz*Math.cos(yaw)).toBeCloseTo(0,6);
 expect(smithy.floorY).toBe(stable.floorY);
});

it('exposes discoverable escort stops in world space for hotel and sheriff office',()=>{
 for(const id of ['hotel','val-03-jail-ext']){
  const building=BUILDINGS.byId.get(id)!;
  const escort=building.vehicleEscort;
  expect(escort,'escort stop for '+id).toBeTruthy();
  expect(escort!.classification).toBe('authored-gameplay');
  expect(escort!.invite.length).toBeGreaterThan(10);
  expect(escort!.radius).toBeGreaterThan(2);
  expect(escort!.guests.length).toBeGreaterThan(0);
  expect(escort!.guests.every(guest=>['passenger','back-left','back-right'].includes(guest.seat))).toBe(true);

  // The parking spot must sit outside the room, in front of the doorway, so the
  // player actually has to drive up to the building instead of standing inside.
  const layout=building.floors[0].layout;
  const outside=(escort!.stop.z-layout.front)*layout.frontDirection;
  expect(outside).toBeGreaterThan(0);
  expect(Math.abs(escort!.stop.x-layout.doorX)).toBeLessThan(layout.width);
  expect(Math.hypot(escort!.stop.x-escort!.exit.x,escort!.stop.z-escort!.exit.z)).toBeGreaterThan(3);
 }
 expect(BUILDINGS.byId.get('smithfields-saloon')!.vehicleEscort).toBeUndefined();
});

it('keeps the horse dealer and Valentine Kart as separate livery actions',()=>{
  const stable=BUILDINGS.byId.get('val-03-stable-ext')!;
  const games=stable.actions.filter(action=>action.kind==='game');
  expect(games).toHaveLength(2);
  expect(games.find(action=>action.id==='horse-dealer')).toMatchObject({gameId:'horse-race',variantId:'stable-menu'});
  expect(games.find(action=>action.id==='valentine-kart')).toMatchObject({gameId:'valentine-kart',variantId:'valentine-routes',label:'Valentine Kart'});
  // The cross-golf board moved to the cattle-market barn instead of the stable.
  const barn=BUILDINGS.byId.get('val-01-aucyard-barn')!;
  expect(barn.actions.some(action=>action.gameId==='mini-golf')).toBe(true);
});


it('installs animated NPC character models at the counters, cells and lobby',()=>{
  const expectModel=(buildingId:string,url:string,fixture:string)=>{
    const models=BUILDINGS.byId.get(buildingId)!.floors[0].layout.appearance?.models??[];
    const entry=models.find(model=>model.url===url && model.replaces.includes(fixture));
    expect(entry,`${buildingId}: ${url}`).toBeDefined();
    expect(entry!.replaces).toContain(fixture);
    // Characters are scaled uniformly by height, never box-stretched.
    expect(entry!.uniformScale).toBe(true);
    expect(entry!.size!.y).toBeGreaterThan(1.5);
    // Older NPCs use baked clips; the Smart Mesh rigs are driven in the runtime.
    expect(entry!.animation,`${buildingId} animation`).toBe(url.includes('smart-mesh-') ? undefined : 'Idle');
  };
  const idle='interiors/npcs/female-character-idle.glb';
  expectModel('smithfields-saloon','interiors/npcs/smart-mesh-bartender.glb','bartender-npc');
  expectModel('second-saloon','interiors/npcs/valentine-fashion-npc.glb','bartender-npc');
  expectModel('bank',idle,'bank-clerk-npc');
  expectModel('hotel','interiors/npcs/smart-mesh-hotel-guest.glb','lobby-lady-seated');
  expectModel('val-03-jail-ext','interiors/npcs/meshy-prisoner-ruby.glb','prisoner-left-dummy');
  expectModel('val-03-jail-ext','interiors/npcs/meshy-prisoner-belle.glb','prisoner-right-dummy');
  expectModel('val-03-jail-ext','interiors/npcs/smart-mesh-sheriff.glb','sheriff-npc');

  const lobby=BUILDINGS.byId.get('hotel')!.floors[0].layout;
  const lady=(lobby.appearance?.models??[]).find(model=>model.url.includes('smart-mesh-hotel-guest'))!;
  expect(lady.size!.y).toBeGreaterThan(1.6);
  const sofa=lobby.fixtures?.find(fixture=>fixture.id==='lobby-sofa')!;
  expect(sofa.yaw).toBeCloseTo(Math.PI / 2);
  expect(sofa.position.x-sofa.size.z/2).toBeCloseTo(lobby.x-lobby.width/2,1);
  expect(Math.hypot(lady.position.x-(sofa.position.x-lobby.x),lady.position.z-(sofa.position.z-lobby.z))).toBeLessThan(sofa.size.z / 2);
  expect(lady.position.y).toBe(0);
});

