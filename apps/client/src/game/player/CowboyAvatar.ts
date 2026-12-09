import{Bone,Box3,BoxGeometry,CircleGeometry,CylinderGeometry,Group,MathUtils,Mesh,MeshBasicMaterial,MeshStandardMaterial,Quaternion,Vector3,type Vector3Like}from'three';
import{disposeObjectResources}from'../world/ResourceDisposer';
import type{PlayerPosition}from'./PlayerController';
import { ArmReach } from './ArmReach';
import { MOUNT_PILOT_MODELS } from './MountPilot';
import { resolvePlayerPair, type MountAnimationProfile } from '@rdo-rpg/shared';
import type { IdleActionFrame, RiderIdleAction } from './IdleActionLoop';
import type { SmokingProps } from './SmokingProps';

const defaultCharacter=resolvePlayerPair({}).character;
export const DEFAULT_COWBOY_ASSET=defaultCharacter.url;
export const COWBOY_CREDIT=`${defaultCharacter.label} · Meshy-Runtime-Rig. Eigene Posen und Laufbewegungen.`;
export const COWBOY_SOURCE=defaultCharacter.source;
type Motion={bone:Bone;rest:Quaternion;axis:Vector3;role:string;side:number};

export interface BedSeatPose {
 position: PlayerPosition;
 yaw: number;
 weight: number;
 recline: number;
 /** 0 = seated pose, 1 = kneeling on the mattress (knees down, shins back). */
 kneel?: number;
}

export interface MountedRiderPose {
 contacts?: MountAnimationProfile;
 ground: PlayerPosition;
 saddle: Vector3;
 yaw: number;
 weight: number;
 rise: number;
 lean: number;
 bounce: number;
 halfWidth: number;
}

/** Visual only. Source rig/UVs stay local and unchanged; no collision ownership. */
export class CowboyAvatar{
 readonly root=new Group();readonly ready:Promise<void>;readonly assetUrl:string;
 private readonly visual=new Group();private readonly motions:Motion[]=[];
 private readonly turn=new Quaternion();private disposed=false;private loaded=false;private error?:string;
 private rightArm?: ArmReach;
 private riderRig?: {
  hips: Bone; head: Bone; rightHand: Bone; leftHand: Bone; leftArm: ArmReach; leftLeg: ArmReach; rightLeg: ArmReach;
 };
 private riderRest: { bone: Bone; rotation: Quaternion }[]=[];
 private limbPoseApplied=false;
 private readonly hipPoint=new Vector3();
 private readonly limbPoint=new Vector3();
 private readonly limbBend=new Vector3();
 private readonly cigarettePoint=new Vector3();
 private readonly matchPoint=new Vector3();
 private readonly noseContact=new Vector3();
 private readonly gripAxis=new Vector3();
 private readonly gripRotation=new Quaternion();
 private readonly gripParent=new Quaternion();
 private readonly mountedHandContacts={left:new Vector3(),right:new Vector3()};
 private readonly shadow: Mesh;
 private breath?: { chest: Bone; rest: Vector3; time: number };
 private seatWeight=0;
 private reclineWeight=0;
 private phase=0;private blend=0;private previous?:{x:number;z:number};
 constructor(load:(url:string)=>Promise<Group>,assetUrl=DEFAULT_COWBOY_ASSET,private readonly breathe=false){
  this.assetUrl=assetUrl;
  this.root.name='cowboy-player';this.root.userData.provenance='source-model-with-authored-gameplay-pose';this.root.add(this.visual);
  this.visual.add(this.fallback());
  this.shadow=new Mesh(new CircleGeometry(.32,20),new MeshBasicMaterial({color:'#20170e',transparent:true,opacity:.22,depthWrite:false}));this.shadow.name='cowboy-ground-shadow';this.shadow.rotation.x=-Math.PI/2;this.shadow.position.y=.012;this.root.add(this.shadow);
  this.ready=load(assetUrl).then(source=>{
   if(this.disposed){disposeObjectResources(source);return;}
   try{this.install(source);this.loaded=true;}catch(e){disposeObjectResources(source);this.error=String(e);}
  }).catch(e=>{if(!this.disposed)this.error=String(e);});
 }
 get state(){return{sourceLoaded:this.loaded,disposed:this.disposed,asset:this.assetUrl,error:this.error,motion:this.reclineWeight>.8?'lie':this.seatWeight>.1?'sit':this.blend>.08?'walk':'idle',animation:'authored-procedural',heading:this.root.rotation.y,height:1.8};}
 setPosition(p:PlayerPosition){this.root.position.set(p.x,p.y,p.z);this.previous={x:p.x,z:p.z};}
 update(p:PlayerPosition,seconds:number,flirt?:{target:Vector3Like;greeting:number;reach?:number;reachTarget?:Vector3}, heldHand?:Vector3, bedSeat?:BedSeatPose){
  if(this.disposed)return;const dt=Number.isFinite(seconds)?Math.max(0,Math.min(.1,seconds)):0;
  if(this.limbPoseApplied){
   for(const pose of this.riderRest)pose.bone.quaternion.copy(pose.rotation);
   this.shadow.visible=true;
   this.limbPoseApplied=false;
  }
  if(this.breath){
   this.breath.time+=dt;
   const breath=Math.sin(this.breath.time*Math.PI*.56);
   this.breath.chest.scale.copy(this.breath.rest);
   this.breath.chest.scale.x*=1+breath*.012;
   this.breath.chest.scale.z*=1+breath*.021;
  }
  const dx=this.previous?p.x-this.previous.x:0,dz=this.previous?p.z-this.previous.z:0,distance=Math.hypot(dx,dz),moving=distance>.0001&&distance<2;
  this.root.position.set(p.x,p.y,p.z);if(this.previous){this.previous.x=p.x;this.previous.z=p.z;}else this.previous={x:p.x,z:p.z};
  const seated=bedSeat?.weight??0;
  const recline=(bedSeat?.recline??0)*seated;
  const kneelMix=Math.max(0,Math.min(1,bedSeat?.kneel??0));
  const kneel=kneelMix*seated;
  this.seatWeight=seated;
  this.reclineWeight=recline;
  if(bedSeat){
   this.root.position.x+=(bedSeat.position.x-p.x)*seated;
   this.root.position.y+=(bedSeat.position.y-p.y)*seated;
   this.root.position.z+=(bedSeat.position.z-p.z)*seated;
  }
  if(moving||flirt||bedSeat){
   const heading=bedSeat?bedSeat.yaw:flirt?Math.atan2(flirt.target.x-p.x,flirt.target.z-p.z):Math.atan2(dx,dz);
   const difference=Math.atan2(Math.sin(heading-this.root.rotation.y),Math.cos(heading-this.root.rotation.y));
   this.root.rotation.y+=difference*(1-Math.exp(-(flirt?9:16)*dt));
  }
  this.blend+=((moving?1:0)-this.blend)*(1-Math.exp(-12*dt));const speed=moving&&dt>0?distance/dt:0;
  this.phase+=dt*Math.PI*2*Math.min(2.4,.8+speed*.18);const swing=Math.sin(this.phase)*.36*this.blend;
  const greeting=flirt?.greeting??0;
  for(const m of this.motions){let angle=0;
   if(m.role==='arm')angle=swing*m.side*.7-(m.side===-1?.85*greeting:0);
   else if(m.role==='thigh')angle=-swing*m.side;
   else if(m.role==='knee')angle=Math.max(0,-Math.sin(this.phase)*m.side)*.42*this.blend;
   else if(m.role==='elbow')angle=-1.42*greeting;
   else if(m.role==='head')angle=.15*greeting;
   const sittingAngle=m.role==='thigh'?-1.45:m.role==='knee'?1.42:m.role==='head'?.09:0;
   // Kneeling on the mattress: thighs nearly vertical, shins folded back on the bed.
   const kneelingAngle=m.role==='thigh'?-.08:m.role==='knee'?1.56:m.role==='head'?-.12:0;
   const targetAngle=sittingAngle*(1-recline)*(1-kneelMix)+kneelingAngle*kneelMix;
   angle+=(targetAngle-angle)*seated;
   m.bone.quaternion.copy(this.turn.setFromAxisAngle(m.axis,angle)).multiply(m.rest);
  }
  this.visual.position.y=.012*this.blend*Math.abs(Math.sin(this.phase*2))*(1-seated)-.43*seated+1.05*recline*(1-kneel);
  const reach = flirt?.reach ?? 0;
  this.visual.position.z = reach * .65;
  this.visual.rotation.x = reach * .40 + seated * .10 * (1-recline) * (1-kneel) - Math.PI / 2 * recline;
  if (heldHand) this.rightArm?.update(heldHand, .9);
  if (flirt?.reachTarget && reach > 0) return (this.rightArm?.update(flirt.reachTarget, reach) ?? Infinity) < .16;
 }
 applyMountedPose(pose: MountedRiderPose): void {
  if (!this.riderRig || this.disposed) return;
  const { hips, leftArm, leftLeg, rightLeg } = this.riderRig;
  const { ground, saddle, yaw, weight } = pose;
  this.limbPoseApplied=true;
  this.shadow.visible=weight<.2;
  this.root.position.set(ground.x,ground.y,ground.z);
  this.root.rotation.y=yaw;
  this.visual.rotation.x=pose.lean*weight;
  hips.getWorldPosition(this.hipPoint);
  this.root.position.x+=(saddle.x-this.hipPoint.x)*weight;
  this.root.position.y+=(saddle.y+.13+pose.bounce-this.hipPoint.y)*weight+pose.rise;
  this.root.position.z+=(saddle.z-this.hipPoint.z)*weight;
  const sine=Math.sin(yaw),cosine=Math.cos(yaw);
  const contact=(side: number, height: number, forward: number, spread: number)=>{
   const sideways=side*spread;
   this.limbPoint.set(saddle.x+sideways*cosine+forward*sine,saddle.y+height,saddle.z-sideways*sine+forward*cosine);
  };
  const { stirrups, reins } = pose.contacts ?? MOUNT_PILOT_MODELS;
  for(const [side,leg,arm] of [[1,leftLeg,leftArm],[-1,rightLeg,this.rightArm]] as const){
   contact(side,-stirrups.down,stirrups.forward,pose.halfWidth+stirrups.extraWidth);
   this.limbBend.set(sine+side*cosine*.45,0,cosine-side*sine*.45);
   leg.update(this.limbPoint,weight,this.limbBend);
   contact(side,reins.up,reins.forward,reins.halfWidth);
   arm?.update(this.limbPoint,MathUtils.smoothstep(weight,.12,.9));
  }
 }
 getMountedHandContacts(): Readonly<{left:Vector3;right:Vector3}> | undefined {
  const rig=this.riderRig;
  if(!rig||this.disposed)return undefined;
  rig.leftHand.getWorldPosition(this.mountedHandContacts.left);
  rig.rightHand.getWorldPosition(this.mountedHandContacts.right);
  return this.mountedHandContacts;
 }
 applyIdleAction(frame: IdleActionFrame<RiderIdleAction> | undefined, props?: SmokingProps): void {
  const rig=this.riderRig;
  if (!rig || !this.rightArm || this.disposed || !frame) { props?.hide(); return; }
  this.limbPoseApplied=true;
  const progress=frame.progress;
  const rotation=this.root.rotation.y;
  const sine=Math.sin(rotation),cosine=Math.cos(rotation);
  const forward=(point: Vector3, distance: number)=>{point.x+=sine*distance;point.z+=cosine*distance;};
  const sideways=(point: Vector3, distance: number)=>{point.x+=cosine*distance;point.z-=sine*distance;};
  const reach=MathUtils.smoothstep(progress,0,.25)*(1-MathUtils.smoothstep(progress,.77,1))*frame.influence;
  if(frame.action==='scratch'){
   rig.hips.getWorldPosition(this.limbPoint);
   forward(this.limbPoint,.19);
   this.limbPoint.y-=.12+Math.sin(progress*Math.PI*12)*.025;
   this.rightArm.update(this.limbPoint,reach);
  }else{
   rig.head.getWorldPosition(this.limbPoint);
   forward(this.limbPoint,frame.action==='nose'?.12:.14);
   sideways(this.limbPoint,-.035);
   this.limbPoint.y+=frame.action==='nose'?.015+Math.sin(progress*Math.PI*10)*.015:-.055;
   if(frame.action==='nose'){
    this.noseContact.copy(this.limbPoint);
    this.limbPoint.y-=.085;
    forward(this.limbPoint,.048);
   }
   const smokeReach=MathUtils.smoothstep(progress,.08,.22)*(1-MathUtils.smoothstep(progress,.63,1))*frame.influence;
   this.rightArm.update(this.limbPoint,frame.action==='nose'?reach:smokeReach);
   if(frame.action==='nose'&&rig.rightHand.parent){
    rig.rightHand.getWorldPosition(this.limbPoint);
    rig.rightHand.getWorldQuaternion(this.gripParent);
    this.limbBend.copy(this.gripAxis).applyQuaternion(this.gripParent);
    this.noseContact.sub(this.limbPoint).normalize();
    this.gripRotation.setFromUnitVectors(this.limbBend,this.noseContact).multiply(this.gripParent);
    rig.rightHand.parent.getWorldQuaternion(this.gripParent).invert();
    rig.rightHand.quaternion.slerp(this.gripParent.multiply(this.gripRotation),reach);
   }
   if(frame.action==='smoke'&&props&&frame.influence===1){
    this.matchPoint.copy(this.limbPoint);
    sideways(this.matchPoint,.09);
    forward(this.matchPoint,.06);
    this.matchPoint.y-=.035;
    const strike=MathUtils.smoothstep(progress,.16,.27)*(1-MathUtils.smoothstep(progress,.33,.43));
    rig.leftArm.update(this.matchPoint,strike);
    rig.rightHand.getWorldPosition(this.cigarettePoint);
    forward(this.cigarettePoint,.04);
    this.cigarettePoint.y-=.009;
    rig.leftHand.getWorldPosition(this.matchPoint);
    forward(this.matchPoint,.035);
    props.update(progress,this.cigarettePoint,this.matchPoint,rotation);
    return;
   }
  }
  props?.hide();
 }
 applyWasteCleanup(target: PlayerPosition, contact: Vector3, progress: number): void {
  if (this.disposed) return;
  const envelope=Math.sin(Math.min(1,progress)*Math.PI);
  this.root.rotation.y=Math.atan2(target.x-this.root.position.x,target.z-this.root.position.z);
  this.visual.rotation.x=.40*envelope;
  this.rightArm?.update(contact,.42+.58*envelope);
 }
 dispose(){if(this.disposed)return;this.disposed=true;disposeObjectResources(this.root);this.root.clear();this.root.removeFromParent();this.motions.length=0;}
 private install(source:Group){
  source.updateMatrixWorld(true);const bounds=new Box3().setFromObject(source),size=bounds.getSize(new Vector3()),centre=bounds.getCenter(new Vector3());
  if(!Number.isFinite(size.y)||size.y<=0)throw new Error('Cowboy model has no finite height');
  const wrapper=new Group();wrapper.name='cowboy-source-model';source.position.add(new Vector3(-centre.x,-bounds.min.y,-centre.z));wrapper.scale.setScalar(1.8/size.y);wrapper.add(source);wrapper.updateMatrixWorld(true);
  const bones:Bone[]=[];source.traverse(o=>{if(o instanceof Bone)bones.push(o);if(o instanceof Mesh){o.castShadow=true;o.frustumCulled=false;}});
  const find=(name:string)=>bones.find(b=>b.name.includes(name));
  const rightUpper = find('RightArm'), rightLower = find('RightForeArm'), rightHand = find('RightHand');
  if (rightUpper && rightLower && rightHand) this.rightArm = new ArmReach(rightUpper, rightLower, rightHand);
  const toe=find('LeftToeBase'),foot=find('LeftFoot');
  if(toe&&foot){const forward=toe.getWorldPosition(new Vector3()).sub(foot.getWorldPosition(new Vector3()));if(Math.hypot(forward.x,forward.z)>.0001)wrapper.rotation.y=-Math.atan2(forward.x,forward.z);}
  wrapper.updateMatrixWorld(true);
  const aim=(bone:Bone|undefined,child:Bone|undefined,desired:Vector3)=>{
   if(!bone||!child||!bone.parent)return;
   wrapper.updateMatrixWorld(true);const from=child.getWorldPosition(new Vector3()).sub(bone.getWorldPosition(new Vector3())).normalize();
   const world=new Quaternion().setFromUnitVectors(from,desired.normalize()).multiply(bone.getWorldQuaternion(new Quaternion()));
   bone.quaternion.copy(bone.parent.getWorldQuaternion(new Quaternion()).invert().multiply(world));wrapper.updateMatrixWorld(true);
  };
  for(const[side,sign]of[['Left',1],['Right',-1]]as const){
   aim(find(side+'Arm'),find(side+'ForeArm'),new Vector3(sign*.09,-1,.04));
   aim(find(side+'ForeArm'),find(side+'Hand'),new Vector3(sign*.04,-1,.18));
   const animated=[[side+'Arm','arm'],[side+'UpLeg','thigh'],[side+'Leg','knee']];
   if(side==='Right')animated.push(['RightForeArm','elbow'],['Head','head']);
   for(const[name,role]of animated){
    const bone=find(name);if(!bone?.parent)continue;
    this.motions.push({bone,role,side:sign,rest:bone.quaternion.clone(),axis:new Vector3(1,0,0).applyQuaternion(bone.parent.getWorldQuaternion(new Quaternion()).invert()).normalize()});
   }
  }
  if(this.breathe){
   const chest=find('Spine');
   if(chest)this.breath={chest,rest:chest.scale.clone(),time:0};
   const hips=find('Hips');
   const head=find('Head');
   const chain=(names:string[])=>{
    const joints=names.map(find);
    if(!joints.every((joint):joint is Bone=>Boolean(joint)))return undefined;
    const [upper,lower,end]=joints;
    this.riderRest.push({bone:upper,rotation:upper.quaternion.clone()},{bone:lower,rotation:lower.quaternion.clone()});
    return new ArmReach(upper,lower,end);
   };
   const leftArm=chain(['LeftArm','LeftForeArm','LeftHand']);
   const leftHand=find('LeftHand');
   const leftLeg=chain(['LeftUpLeg','LeftLeg','LeftFoot']);
   const rightLeg=chain(['RightUpLeg','RightLeg','RightFoot']);
   if(rightUpper&&rightLower)this.riderRest.push(
    {bone:rightUpper,rotation:rightUpper.quaternion.clone()},{bone:rightLower,rotation:rightLower.quaternion.clone()});
   if(rightHand&&rightLower){
    this.riderRest.push({bone:rightHand,rotation:rightHand.quaternion.clone()});
    rightHand.getWorldPosition(this.gripAxis).sub(rightLower.getWorldPosition(this.limbPoint)).normalize();
    this.gripAxis.applyQuaternion(rightHand.getWorldQuaternion(this.gripParent).invert());
   }
   if(hips&&head&&rightHand&&leftHand&&leftArm&&leftLeg&&rightLeg)this.riderRig={hips,head,rightHand,leftHand,leftArm,leftLeg,rightLeg};
  }
  for(const child of [...this.visual.children]){this.visual.remove(child);disposeObjectResources(child);}this.visual.add(wrapper);
 }
 private fallback(){
  const g=new Group(),coat=new MeshStandardMaterial({color:'#5c3e2b',roughness:.9}),pants=new MeshStandardMaterial({color:'#303a45',roughness:.9}),skin=new MeshStandardMaterial({color:'#ba9873',roughness:.9});
  const box=(name:string,x:number,y:number,z:number,w:number,h:number,d:number,m=coat)=>{const mesh=new Mesh(new BoxGeometry(w,h,d),m);mesh.name=name;mesh.position.set(x,y,z);g.add(mesh);};
  for(const x of[-.13,.13]){box('cowboy-leg',x,.46,0,.18,.78,.2,pants);box('cowboy-boot',x,.08,.06,.2,.16,.32);box('cowboy-arm',x*2.6,1.17,0,.15,.55,.18);}
  box('cowboy-coat',0,1.19,0,.49,.6,.26);box('cowboy-head',0,1.62,0,.26,.29,.25,skin);
  const hat=new Mesh(new CylinderGeometry(.25,.31,.045,12),coat);hat.name='cowboy-hat';hat.position.y=1.77;g.add(hat);
  const crown=new Mesh(new CylinderGeometry(.17,.19,.16,12),coat);crown.name='cowboy-hat-crown';crown.position.y=1.86;g.add(crown);g.scale.setScalar(1.8/1.94);return g;
 }
}
