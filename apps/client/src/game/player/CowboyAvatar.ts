import{Bone,Box3,BoxGeometry,CircleGeometry,CylinderGeometry,Group,Mesh,MeshBasicMaterial,MeshStandardMaterial,Quaternion,Vector3}from'three';
import{disposeObjectResources}from'../world/ResourceDisposer';
import type{PlayerPosition}from'./PlayerController';

export const COWBOY_ASSET='/runtime/player-models/characters/cowboy-01/model.glb';
export const COWBOY_CREDIT='Western Cowboy (Rigged) · human being (stevedaman) · CC BY 4.0. Eigene Ruhepose und prozedurale Laufbewegung.';
export const COWBOY_SOURCE='https://sketchfab.com/3d-models/western-cowboy-rigged-160bf043b71c458984c81c717b7483c9';
type Motion={bone:Bone;rest:Quaternion;axis:Vector3;role:string;side:number};

/** Visual only. Source rig/UVs stay local and unchanged; no collision ownership. */
export class CowboyAvatar{
 readonly root=new Group();readonly ready:Promise<void>;
 private readonly visual=new Group();private readonly motions:Motion[]=[];
 private readonly turn=new Quaternion();private disposed=false;private loaded=false;private error?:string;
 private phase=0;private blend=0;private previous?:{x:number;z:number};
 constructor(load:(url:string)=>Promise<Group>){
  this.root.name='cowboy-player';this.root.userData.provenance='source-model-with-authored-gameplay-pose';this.root.add(this.visual);
  this.visual.add(this.fallback());
  const shadow=new Mesh(new CircleGeometry(.32,20),new MeshBasicMaterial({color:'#20170e',transparent:true,opacity:.22,depthWrite:false}));shadow.name='cowboy-ground-shadow';shadow.rotation.x=-Math.PI/2;shadow.position.y=.012;this.root.add(shadow);
  this.ready=load(COWBOY_ASSET).then(source=>{
   if(this.disposed){disposeObjectResources(source);return;}
   try{this.install(source);this.loaded=true;}catch(e){disposeObjectResources(source);this.error=String(e);}
  }).catch(e=>{if(!this.disposed)this.error=String(e);});
 }
 get state(){return{sourceLoaded:this.loaded,disposed:this.disposed,asset:COWBOY_ASSET,error:this.error,motion:this.blend>.08?'walk':'idle',animation:'authored-procedural',heading:this.root.rotation.y,height:1.8};}
 setPosition(p:PlayerPosition){this.root.position.set(p.x,p.y,p.z);this.previous={x:p.x,z:p.z};}
 update(p:PlayerPosition,seconds:number){
  if(this.disposed)return;const dt=Number.isFinite(seconds)?Math.max(0,Math.min(.1,seconds)):0;
  const dx=this.previous?p.x-this.previous.x:0,dz=this.previous?p.z-this.previous.z:0,distance=Math.hypot(dx,dz),moving=distance>.0001&&distance<2;
  this.root.position.set(p.x,p.y,p.z);if(this.previous){this.previous.x=p.x;this.previous.z=p.z;}else this.previous={x:p.x,z:p.z};
  if(moving){const target=Math.atan2(dx,dz),difference=Math.atan2(Math.sin(target-this.root.rotation.y),Math.cos(target-this.root.rotation.y));this.root.rotation.y+=difference*(1-Math.exp(-16*dt));}
  this.blend+=((moving?1:0)-this.blend)*(1-Math.exp(-12*dt));const speed=moving&&dt>0?distance/dt:0;
  this.phase+=dt*Math.PI*2*Math.min(2.4,.8+speed*.18);const swing=Math.sin(this.phase)*.36*this.blend;
  for(const m of this.motions){let angle=0;
   if(m.role==='arm')angle=swing*m.side*.7;
   else if(m.role==='thigh')angle=-swing*m.side;
   else if(m.role==='knee')angle=Math.max(0,-Math.sin(this.phase)*m.side)*.42*this.blend;
   m.bone.quaternion.copy(this.turn.setFromAxisAngle(m.axis,angle)).multiply(m.rest);
  }
  this.visual.position.y=.012*this.blend*Math.abs(Math.sin(this.phase*2));
 }
 dispose(){if(this.disposed)return;this.disposed=true;disposeObjectResources(this.root);this.root.clear();this.root.removeFromParent();this.motions.length=0;}
 private install(source:Group){
  source.updateMatrixWorld(true);const bounds=new Box3().setFromObject(source),size=bounds.getSize(new Vector3()),centre=bounds.getCenter(new Vector3());
  if(!Number.isFinite(size.y)||size.y<=0)throw new Error('Cowboy model has no finite height');
  const wrapper=new Group();wrapper.name='cowboy-source-model';source.position.add(new Vector3(-centre.x,-bounds.min.y,-centre.z));wrapper.scale.setScalar(1.8/size.y);wrapper.add(source);wrapper.updateMatrixWorld(true);
  const bones:Bone[]=[];source.traverse(o=>{if(o instanceof Bone)bones.push(o);if(o instanceof Mesh){o.castShadow=true;o.frustumCulled=false;}});
  const find=(name:string)=>bones.find(b=>b.name.includes(name));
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
   for(const[name,role]of[[side+'Arm','arm'],[side+'UpLeg','thigh'],[side+'Leg','knee']]){
    const bone=find(name);if(!bone?.parent)continue;
    this.motions.push({bone,role,side:sign,rest:bone.quaternion.clone(),axis:new Vector3(1,0,0).applyQuaternion(bone.parent.getWorldQuaternion(new Quaternion()).invert()).normalize()});
   }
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
