import index from '../../../../../data/reference/valentine/buildings/registry.json';
import type { BuildingDefinition, BuildingVehicleEscort, FloorDefinition, RoomLayout } from './BuildingTypes';
import {containsRoomPoint,toRoom,toWorld} from './RoomTransform';

const base='../../../../../data/reference/valentine/buildings/';
const buildingFiles=import.meta.glob('../../../../../data/reference/valentine/buildings/*/building.json',{eager:true,import:'default'});
const floorFiles=import.meta.glob('../../../../../data/reference/valentine/buildings/*/floors/*.json',{eager:true,import:'default'});
const policies={ 'confirmed-open':'recognizable-adaptation','confirmed-closed':'blank-wood',unknown:'provisional-wood' };

function check(value:unknown,message:string):asserts value {if(!value)throw new Error(message);}
function object(value:unknown):Record<string,unknown> {check(value && typeof value==='object' && !Array.isArray(value),'Expected definition object');return value as Record<string,unknown>;}
function path(value:unknown):string {check(typeof value==='string' && /^[a-z0-9-]+(?:\/[a-z0-9.-]+)*\.json$/.test(value) && !value.includes('..'),'Invalid catalog path');return value;}

export function createBuildingRegistry(definitions:BuildingDefinition[]) {
  const byId=new Map<string,BuildingDefinition>(),byPlacement=new Map<string,BuildingDefinition>();
  for(const b of definitions){
    check(typeof b.id==='string' && b.id.length>0 && !byId.has(b.id),`Duplicate/invalid building ID: ${b.id}`);
    check(policies[b.originalAccess.status]===b.interiorPolicy,`Invalid interior policy: ${b.id}`);
    check(b.originalAccess.status==='unknown' || b.originalAccess.evidenceRefs.length>0,`Original access lacks evidence: ${b.id}`);
    check(b.originalAccess.status!=='confirmed-open' || b.recognitionFeatures.length>0,`Original room lacks recognition: ${b.id}`);
    const floors=new Set<string>();
    for(const floor of b.floors){
      const c=floor.layout;
      check(floor.id && !floors.has(floor.id),`Duplicate floor: ${b.id}`);floors.add(floor.id);
      check([c.x,c.z,c.width,c.depth,c.floorY,c.front,c.doorX,c.doorWidth,c.rampStart,c.rampLow].every(Number.isFinite)
        && c.width>0 && c.depth>0 && c.doorWidth>0 && c.doorWidth<c.width && [1,-1].includes(c.frontDirection),`Invalid room layout: ${b.id}`);
      check(Math.abs(c.front-(c.z+c.frontDirection*c.depth/2))<.02 && (c.rampStart-c.front)*c.frontDirection>0,`Invalid entrance layout: ${b.id}`);
      check(c.doorX-c.doorWidth/2>=c.x-c.width/2 && c.doorX+c.doorWidth/2<=c.x+c.width/2,`Door outside layout: ${b.id}`);
      const windowIds = new Set<string>();
      for (const window of c.windows ?? []) {
        const side = window.wall === 'west-wall' || window.wall === 'east-wall';
        const axis = side ? c.z : c.x, half = (side ? c.depth : c.width) / 2;
        check(!c.footprint && !c.openPerimeter && (side || window.wall === 'rear-wall')
          && !windowIds.has(window.id) && [window.center, window.width, window.sill, window.height].every(Number.isFinite)
          && window.width > .2 && window.height > .2 && window.sill >= .86 && window.sill + window.height <= 2.84
          && Math.abs(window.center - axis) + window.width / 2 < half, `Invalid window: ${b.id}/${window.id}`);
        windowIds.add(window.id);
      }
      if(c.appearance){
        const safe=(url:unknown)=>typeof url==='string'&&/^[a-zA-Z0-9_./-]+$/.test(url)&&!url.startsWith('/')&&!url.split('/').some(part=>!part||part==='.'||part==='..');
        for(const entry of Object.values(c.appearance.textures??{}))check(entry&&safe(entry.url)&&[entry.repeat,entry.offset].every(pair=>pair===undefined||Array.isArray(pair)&&pair.length===2&&pair.every(Number.isFinite)),`Invalid appearance texture: ${b.id}`);
        check(c.appearance.models===undefined||Array.isArray(c.appearance.models),`Invalid appearance models: ${b.id}`);
        for(const model of c.appearance.models??[])check(model&&safe(model.url)&&model.position&&model.size
          &&[model.position.x,model.position.y,model.position.z,model.size.x,model.size.y,model.size.z,model.yaw??0].every(Number.isFinite)
          &&model.size.x>0&&model.size.y>0&&model.size.z>0&&Array.isArray(model.replaces)
          &&(model.replaces.length>0||typeof model.id==='string'&&/^[a-z0-9-]+$/.test(model.id))
          &&model.replaces.every(id=>c.fixtures?.some(fixture=>fixture.id===id))
          &&(!model.patrol || (model.patrol.end && [model.patrol.end.x,model.patrol.end.z,model.patrol.speed,model.patrol.clipSpeed].every(Number.isFinite)
            && model.patrol.speed>0 && model.patrol.clipSpeed>0)),`Invalid appearance model: ${b.id}`);
      }
    }
    for(const floor of b.floors){
      const ids=new Set<string>();
      for(const stair of floor.layout.stairs??[]){
        const target=b.floors.find(f=>f.id===stair.toFloorId);
        check(stair.id && !ids.has(stair.id) && target && target!==floor,`Invalid stair destination: ${b.id}/${floor.id}`);ids.add(stair.id);
        check([stair.width,stair.from?.x,stair.from?.y,stair.from?.z,stair.to?.x,stair.to?.y,stair.to?.z].every(Number.isFinite)
          && stair.width>=.8 && Math.hypot(stair.to.x-stair.from.x,stair.to.z-stair.from.z)>1
          && Math.abs(stair.from.y-floor.layout.floorY)<.05 && Math.abs(stair.to.y-target.layout.floorY)<.05,`Invalid stair dimensions: ${b.id}/${floor.id}`);
        const end=toRoom(target.layout,toWorld(floor.layout,stair.to));
        check(containsRoomPoint(floor.layout,stair.from,.25) && containsRoomPoint(target.layout,end,.25),`Stair misses floor landing: ${b.id}/${floor.id}`);
      }
    }
    for(const action of b.actions) {
      if(action.floorId)check(floors.has(action.floorId),`Unknown action floor: ${b.id}/${action.id}`);
      if (action.interactionFixture) {
        const floor = b.floors.find(floor => floor.id === action.floorId);
        check(floor?.layout.fixtures?.some(fixture => fixture.id === action.interactionFixture),
          `Unknown interaction fixture: ${b.id}/${action.id}`);
      }
      if(action.camera) {
        const {visibleHeight,yaw,pitch}=action.camera;
        check(Number.isFinite(visibleHeight)&&visibleHeight>=3&&visibleHeight<=15
          &&(yaw===undefined||Number.isFinite(yaw))
          &&(pitch===undefined||Number.isFinite(pitch)&&pitch>=.45&&pitch<=1.35),
          `Invalid action camera: ${b.id}/${action.id}`);
      }
    }
    for(const source of b.sourcePlacementIds){check(!byPlacement.has(source),`Duplicate placement: ${source}`);byPlacement.set(source,b);}
    byId.set(b.id,b);
  }
  return {all:definitions,playable:definitions.filter(b=>b.floors.length>0),byId,byPlacement};
}

function loadDefinitions():BuildingDefinition[] {
  return index.buildings.map(reference=>{
    const file=path(reference.file),raw=object(buildingFiles[base+file]);
    check(raw.schemaVersion===1 && raw.id===reference.id,'Catalog definition mismatch');
    const interior=object(raw.interior);
    const refs=interior.floorDefinitions as {id:string;file:string}[];check(Array.isArray(refs),'Missing floor list');
    const floors:FloorDefinition[]=refs.map(ref=>{
      const floor=object(floorFiles[base+file.replace('building.json','')+path(ref.file)]);
      check(floor.schemaVersion===1 && floor.id===ref.id,'Floor definition mismatch');
      return {id:ref.id,label:String(floor.label),layout:{...object(floor.layout),key:`${reference.id}-${ref.id}`,placementId:(raw.sourcePlacementIds as string[])[0]} as unknown as RoomLayout};
    });
    return {id:reference.id,name:String(raw.name),sourcePlacementIds:raw.sourcePlacementIds,
      originalAccess:raw.originalAccess,interiorPolicy:interior.policy,recognitionFeatures:interior.recognitionFeatures,
      floors,actions:raw.actions,vehicleEscort:loadEscort(reference.id,raw.vehicleEscort,floors)} as BuildingDefinition;
  });
}

const ESCORT_SEATS=['passenger','back-left','back-right'];
const isPoint=(value:unknown):value is {x:number;y:number;z:number}=>{
  const point=value as {x?:unknown;y?:unknown;z?:unknown}|undefined;
  return Boolean(point)&&[point!.x,point!.y,point!.z].every(Number.isFinite);
};

/** Rotates the authored room-frame escort stop into world space and validates it. */
function loadEscort(id:string,value:unknown,floors:FloorDefinition[]):BuildingVehicleEscort|undefined {
  if(value===undefined)return undefined;
  const raw=object(value),ground=floors[0]?.layout;
  check(ground,`Escort stop without ground floor: ${id}`);
  check(typeof raw.invite==='string'&&raw.invite.length>0,`Escort stop lacks an invitation: ${id}`);
  check(isPoint(raw.stop)&&isPoint(raw.exit)&&isPoint(raw.curb),`Escort stop has invalid points: ${id}`);
  check(Number.isFinite(raw.radius)&&(raw.radius as number)>0,`Escort stop has invalid radius: ${id}`);
  check(Number.isFinite(raw.honks)&&(raw.honks as number)>=0,`Escort stop has invalid honks: ${id}`);
  check(Number.isFinite(raw.privateDurationMs)&&(raw.privateDurationMs as number)>0,`Escort stop has invalid duration: ${id}`);
  const guests=raw.guests as {name?:unknown;seat?:unknown;style?:unknown}[]|undefined;
  check(Array.isArray(guests)&&guests.length>0&&guests.length<=3,`Escort stop has invalid guests: ${id}`);
  check(guests!.every(guest=>typeof guest.name==='string'&&(guest.name as string).length>0&&ESCORT_SEATS.includes(String(guest.seat))
    &&(guest.style===undefined||guest.style==='dress'||guest.style==='prisoner')),`Escort guest is invalid: ${id}`);
  return {
    classification:'authored-gameplay',
    invite:raw.invite,
    stop:toWorld(ground,raw.stop as {x:number;y:number;z:number}),
    radius:raw.radius as number,
    exit:toWorld(ground,raw.exit as {x:number;y:number;z:number}),
    curb:toWorld(ground,raw.curb as {x:number;y:number;z:number}),
    honks:raw.honks as number,
    privateDurationMs:raw.privateDurationMs as number,
    guests:guests!.map(guest=>({name:String(guest.name),seat:guest.seat as 'passenger'|'back-left'|'back-right',
      style:guest.style as 'dress'|'prisoner'|undefined}))
  };
}

export const BUILDINGS=createBuildingRegistry(loadDefinitions());
