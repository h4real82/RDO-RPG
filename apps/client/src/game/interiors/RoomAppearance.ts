import {AnimationMixer,Box3,Color,Group,MathUtils,Mesh,MeshStandardMaterial,RepeatWrapping,SRGBColorSpace,Texture,Vector3} from 'three';
import type {RoomAppearance} from '../buildings/BuildingTypes';
import {batchAuthoredFurniture} from './FurnitureBatch';
type Lease={instance:Group;animations:import('three').AnimationClip[];dispose():void};

/** Decoration has no collision authority. Missing originals leave the playable fallback in place. */
export async function installRoomAppearance(room:{support:Group;interior:Group;floorY?:number;x?:number;z?:number},appearance:RoomAppearance,
 loadModel:(url:string,index:number)=>Promise<Lease>,loadTexture:(url:string)=>Promise<Texture>) {
 const missing:string[]=[],undo:(()=>void)[]=[],materials=new Set<MeshStandardMaterial>(),textures=new Set<Texture>();
 const materialCache=new Map<MeshStandardMaterial,Map<string,MeshStandardMaterial>>(),mapCache=new Map<string,Texture>();
 const textureEntries=Object.entries(appearance.textures??{});
 const loaded=await Promise.allSettled(textureEntries.map(([,entry])=>loadTexture(entry.url)));
 const byRole=new Map<string,{texture:Texture;repeat?:[number,number];offset?:[number,number];gain?:number}>();
 loaded.forEach((result,index)=>{
  const [role,entry]=textureEntries[index];
  if(result.status==='fulfilled'){
   const texture=result.value;textures.add(texture);texture.colorSpace=SRGBColorSpace;texture.wrapS=texture.wrapT=RepeatWrapping;texture.anisotropy=4;
   byRole.set(role,{texture,repeat:entry.repeat,offset:entry.offset,gain:entry.gain});
  }else missing.push(entry.url);
 });
 // Existing room files predate the more specific furniture material role.
 // Their verified wood donor remains the fallback; explicit furniture maps win.
 if(!byRole.has('furnitureWood')&&byRole.has('wood'))byRole.set('furnitureWood',byRole.get('wood')!);
 for(const root of [room.support,room.interior])root.traverse(object=>{
  if(!(object instanceof Mesh))return;
  if((object.name==='plank-seam' && byRole.has('floor') || object.name==='picture-hills' && byRole.has('art')) && object.material instanceof MeshStandardMaterial){
   const base=object.material,replacement=base.clone();replacement.visible=false;materials.add(replacement);object.material=replacement;undo.push(()=>{object.material=base;});return;
  }
  const base=object.material,items=Array.isArray(base)?base:[base];let changed=false;
  const replacements=items.map(material=>{
   if(!(material instanceof MeshStandardMaterial))return material;
   let role=material.userData.interiorRole;
   // Explicit atlas bindings affect only our named counter parts. Other rooms
   // retain their existing wood/furniture mappings and original model UVs.
   if(byRole.has('counterWood')&&['bar-body','paneled-counter','counter-panel'].includes(object.name))role='counterWood';
   if(byRole.has('counterTop')&&['bar-top','counter-lip'].includes(object.name))role='counterTop';
   const entry=byRole.get(role);if(!entry)return material;
   let repeat=entry.repeat;
   if(role==='wallpaper'){
    object.geometry.computeBoundingBox();const extent=object.geometry.boundingBox?.getSize(new Vector3());
    if(extent)repeat=[Math.max(extent.x,extent.z)/1.8,extent.y/1.8];
   }
   if(role==='art'){
    const own=object.userData.ownArtwork,source=object.userData.sourceArtwork;object.userData.ownArtwork=false;object.userData.sourceArtwork=appearance.textures?.art.url;
    undo.push(()=>{object.userData.ownArtwork=own;object.userData.sourceArtwork=source;});
   }
   const gain=typeof entry.gain==='number'&&Number.isFinite(entry.gain)?Math.max(.25,Math.min(4,entry.gain)):1;
   const binding=JSON.stringify([role,repeat,entry.offset,gain]);
   let map=mapCache.get(binding);
   if(!map){map=entry.texture.clone();if(repeat)map.repeat.set(...repeat);if(entry.offset)map.offset.set(...entry.offset);mapCache.set(binding,map);textures.add(map);}
   let variants=materialCache.get(material);if(!variants){variants=new Map();materialCache.set(material,variants);}
   let replacement=variants.get(binding);
   if(!replacement){replacement=material.clone();replacement.map=map;replacement.color.setRGB(gain,gain,gain);replacement.roughness=.82;replacement.needsUpdate=true;variants.set(binding,replacement);materials.add(replacement);}
   changed=true;return replacement;
  });
  if(changed){object.material=Array.isArray(base)?replacements:replacements[0];undo.push(()=>{object.material=base;});}
 });
 const models=appearance.models??[];
 const leases=await Promise.allSettled(models.map((model,index)=>loadModel(model.url,index)));
 const mixers:AnimationMixer[]=[];
 const patrols:((delta:number,actionId?:string)=>void)[]=[];
 leases.forEach((result,index)=>{
  const definition=models[index];if(result.status!=='fulfilled'){missing.push(definition.url);return;}
  const lease=result.value,object=lease.instance;
  const bounds=new Box3().setFromObject(object),extent=bounds.getSize(new Vector3());
  if(![extent.x,extent.y,extent.z].every(value=>Number.isFinite(value)&&value>1e-5)){lease.dispose();missing.push(definition.url);return;}
  const center=bounds.getCenter(new Vector3()),wrapper=new Group();
  const isTripoDrink = definition.url.startsWith('interiors/smithfields-saloon/shelf-props/');
  wrapper.name = isTripoDrink && definition.id ? definition.id : `original-${definition.replaces[0]??definition.id??'fixture'}`;
  wrapper.userData.provenance=isTripoDrink?'tripo-gameplay-decoration':'source-derived-gameplay-variant';
  wrapper.userData.sourceAsset=definition.url;
  object.position.sub(new Vector3(center.x,bounds.min.y,center.z));wrapper.add(object);
  const isChar = /character|girl|prisoner|woman|npc|sheriff|avatar/i.test(definition.url);
  wrapper.userData.keepOpaque=definition.keepOpaque===true || isChar;
  if (isChar || (definition).uniformScale) {
    const s = definition.size.y / extent.y;
    wrapper.scale.set(s, s, s);
  } else {
    wrapper.scale.set(definition.size.x/extent.x,definition.size.y/extent.y,definition.size.z/extent.z);
  }
  // definition.position is authored in room-local space relative to the floor center.
  // Since wrapper is added directly to room.interior (which is already positioned at room.x/z),
  // adding room.x/z would double the offset and displace models hundreds of meters outside the map.
  // If absolute coordinates (> 100m) were passed with room.x/z, defensively offset back to local space.
  const localX = Math.abs(definition.position.x) > 100 && room.x !== undefined
    ? definition.position.x - room.x
    : definition.position.x;
  const localZ = Math.abs(definition.position.z) > 100 && room.z !== undefined
    ? definition.position.z - room.z
    : definition.position.z;
  wrapper.position.set(
    localX,
    (room.floorY ?? 0) + definition.position.y,
    localZ
  );
  wrapper.rotation.y = definition.yaw ?? 0;
  const hidden=room.interior.children.filter(child=>definition.replaces.includes(child.name)).map(child=>({child,visible:child.visible}));
  hidden.forEach(({child})=>{child.visible=false;});room.interior.add(wrapper);
  // One rigged character can stand in for several people through a light tint.
  if(definition.tint){
   const target=new Color(definition.tint);
   object.traverse(node=>{
    if(!(node instanceof Mesh))return;
    for(const material of (Array.isArray(node.material)?node.material:[node.material])){
     if(material instanceof MeshStandardMaterial)material.color.lerp(target,0.55);
    }
   });
  }
  // Characters ship a looping idle clip; play it on this instance only. The glTF
  // track paths are relative to the model root, so the mixer must sit on it.
  if(lease.animations.length){
   try{
    const mixer=new AnimationMixer(object);
    const clip=lease.animations.find(candidate=>candidate.name===definition.animation)??lease.animations[0];
    const idle=mixer.clipAction(clip).play();
    const patrol=definition.patrol,walkClip=lease.animations.find(candidate=>candidate.name==='Walking');
    if(patrol&&walkClip&&walkClip!==clip){
     wrapper.userData.bakedPatrol=true;
     const start=wrapper.position.clone(),end=new Vector3(patrol.end.x,start.y,patrol.end.z);
     const walk=mixer.clipAction(walkClip).play();
     walk.setEffectiveWeight(0).setEffectiveTimeScale(0);
     const serviceYaw=wrapper.rotation.y;
     let target=end,wait=.55,weight=0;
     patrols.push((delta,actionId)=>{
      const dt=Math.min(delta,.08);
      const serving=patrol.serviceActionId!==undefined&&patrol.serviceActionId===actionId;
      const destination=serving?start:target;
      const dx=destination.x-wrapper.position.x,dz=destination.z-wrapper.position.z;
      const remaining=Math.hypot(dx,dz);
      let distance=0;
      if(remaining<.001&&!serving){
       target=target===end?start:end;
       wait=.55;
      }else{
       const yaw=remaining<.001?serviceYaw:Math.atan2(dx,dz);
       const turn=Math.atan2(Math.sin(yaw-wrapper.rotation.y),Math.cos(yaw-wrapper.rotation.y));
       wrapper.rotation.y+=MathUtils.clamp(turn,-3.8*dt,3.8*dt);
       wait=Math.max(0,wait-dt);
       if(remaining>=.001&&wait===0&&Math.abs(turn)<.24){
        distance=Math.min(remaining,patrol.speed*dt);
        wrapper.position.x+=dx*distance/remaining;
        wrapper.position.z+=dz*distance/remaining;
       }
      }
      weight=MathUtils.damp(weight,Number(distance>0),14,dt);
      wrapper.userData.actorGesture=distance>0?'walking':'standing';
      idle.setEffectiveWeight(1-weight);
      walk.setEffectiveWeight(weight).setEffectiveTimeScale(distance/(delta*patrol.clipSpeed));
     });
    }
    mixers.push(mixer);
   }catch(error){console.error('Could not start interior actor clip.',error);}
  }
  undo.push(()=>{wrapper.removeFromParent();wrapper.remove(object);lease.dispose();hidden.forEach(({child,visible})=>{child.visible=visible;});});
 });
 const batch=batchAuthoredFurniture(room.interior),stairs=batchAuthoredFurniture(room.support);
 undo.push(()=>{stairs.dispose();batch.dispose();});
 let disposed=false;
 return {missing,update(deltaSeconds:number,actionId?:string){if(disposed||!Number.isFinite(deltaSeconds)||deltaSeconds<=0)return;
  if(room.interior.visible)for(const patrol of patrols)patrol(deltaSeconds,actionId);
  for(const mixer of mixers)mixer.update(deltaSeconds);},
  dispose(){if(disposed)return;disposed=true;for(const mixer of mixers)mixer.stopAllAction();mixers.length=0;
   for(const release of undo.reverse())release();materials.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());}};
}
