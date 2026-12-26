import {AmbientLight,AnimationMixer,Box3,Color,DirectionalLight,Group,PerspectiveCamera,Scene,SkinnedMesh,Vector3,WebGLRenderer} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinnedObject } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {disposeObjectResources} from '../game/world/ResourceDisposer';
import {modelRoster,modelRotation,type ModelKind} from './ModelRoster';

/** Two shared renderers (one per roster), never one WebGL context per tile. */
export function mountModelSelectors(root:HTMLElement,reducedMotion:()=>boolean):()=>void {
 const stops:Array<()=>void>=[];
 for(const grid of Array.from(root.querySelectorAll<HTMLElement>('[data-model-kind]'))) {
  const kind=grid.dataset.modelKind as ModelKind;
  const slots=modelRoster.filter(slot=>slot.kind===kind);
  let disposed=false,frame=0,previous=0,renderer:WebGLRenderer|undefined;
  const models=new Map<string,{object:Group;scene:Scene;camera:PerspectiveCamera;button:HTMLButtonElement}>();
  const pendingModels=new Map<string,Promise<void>>();
  let rotationOverride:boolean|undefined;
  const motionButton=root.querySelector<HTMLButtonElement>(`[data-model-motion="${kind}"]`);
  const motionStatus=root.querySelector<HTMLElement>(`[data-model-motion-status="${kind}"]`);
  const rotationEnabled=()=>rotationOverride??!reducedMotion();
  const updateMotion=()=>{
   const enabled=rotationEnabled();
   if(motionButton){motionButton.textContent=enabled?'Modelldrehung pausieren':'Modelldrehung starten';motionButton.setAttribute('aria-pressed',String(enabled));}
   if(motionStatus)motionStatus.textContent=enabled?'Nur die Auswahl dreht sich.':rotationOverride===undefined&&reducedMotion()?'Pausiert · reduzierte Bewegung ist aktiviert.':'Modelldrehung pausiert.';
  };
  const ownsControl=(control:HTMLElement|null)=>!disposed&&root.isConnected&&grid.isConnected&&root.contains(grid)&&Boolean(control?.isConnected&&root.contains(control));
  const toggleMotion=(event:Event)=>{try{if(event&&ownsControl(motionButton)&&event.currentTarget===motionButton){rotationOverride=!rotationEnabled();updateMotion();}}catch{/* Keep selection input usable. */}};
  motionButton?.addEventListener('click',toggleMotion);stops.push(()=>motionButton?.removeEventListener('click',toggleMotion));updateMotion();
  let selected='';
  let visible=true;
  const observer=new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);});observer.observe(grid);
  const label=(button:HTMLButtonElement,value:string)=>{const status=button.querySelector('[data-model-status]');if(status)status.textContent=value;};
  const turntableHost=root.querySelector<HTMLElement>(`[data-model-turntable="${kind}"]`);
  let ttRenderer:WebGLRenderer|undefined;
  let ttScene:Scene|undefined;
  let ttCamera:PerspectiveCamera|undefined;
  let ttObject:Group|undefined;
  const removeTurntableModel=()=>{
   if(!ttObject)return;
   ttScene?.remove(ttObject);
   ttObject.traverse(node=>{if(node instanceof SkinnedMesh)node.skeleton.dispose();});
   ttObject=undefined;
   ttObjectId='';
   ttRenderer?.clear();
  };
  let ttLoadedId='';
  let ttObjectId='';
  let ttPendingId='';
  const loadModel=(id:string):Promise<void>=>{
   if(models.has(id))return Promise.resolve();
   const existing=pendingModels.get(id);if(existing)return existing;
   const slot=slots.find(s=>s.id===id),button=grid.querySelector<HTMLButtonElement>(`[data-model-id="${id}"]`);
   if(!slot||!button||disposed)return Promise.resolve();
   label(button,'3D-Vorschau wird geladen …');
   const pending=(async()=>{
    let object:Group|undefined;
    try{
     const gltf=await new GLTFLoader().loadAsync(slot.url);object=gltf.scene;
     if(disposed){disposeObjectResources(object);return;}
     // Freeze the authored first pose; a source containing only a T-pose stays in that pose.
     if(gltf.animations[0]){const pose=new AnimationMixer(object);pose.clipAction(gltf.animations[0]).play();pose.setTime(0);object.updateMatrixWorld(true);}
     const bounds=new Box3().setFromObject(object),size=bounds.getSize(new Vector3()),center=bounds.getCenter(new Vector3());
     const largest=Math.max(size.x,size.y,size.z);
     if(!Number.isFinite(largest)||largest<=0)throw new Error('Empty model');
     object.position.sub(center);const wrapper=new Group();wrapper.add(object);wrapper.scale.setScalar(1.75/largest);
     if(kind==='horses')wrapper.rotation.y=Math.PI/3;
     const scene=new Scene();scene.add(wrapper,new AmbientLight(0xffe4c0,2.2));
     const light=new DirectionalLight(0xffffff,3);light.position.set(3,5,4);scene.add(light);
     const camera=new PerspectiveCamera(36,1,.01,100);camera.position.set(0,.15,3.4);camera.lookAt(0,0,0);
     if(!renderer){renderer=new WebGLRenderer({alpha:true,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setClearColor(new Color(0),0);renderer.domElement.className='app-model-canvas';renderer.domElement.setAttribute('aria-hidden','true');grid.append(renderer.domElement);frame=requestAnimationFrame(tick);}
     models.set(id,{object:wrapper,scene,camera,button});button.dataset.available='true';if(id===selected)label(button,'Vorschau bereit');

    }catch{
     if(object&&!models.has(id))disposeObjectResources(object);
     if(!disposed&&id===selected)label(button,'Vorschau nicht verfügbar · erneut wählen');
     pendingModels.delete(id);
    }
   })();
   pendingModels.set(id,pending);
   return pending;
  };
  const loadTurntable=(id:string)=>{
   if(!turntableHost||disposed)return;
   if(ttLoadedId===id&&(ttObjectId===id||ttPendingId===id))return;
   ttLoadedId=id;
   ttPendingId=id;
   void loadModel(id).then(()=>{
    if(disposed||ttLoadedId!==id)return;
    ttPendingId='';
    const source=models.get(id);if(!source)return;
    if(!ttRenderer){
     ttRenderer=new WebGLRenderer({alpha:true,antialias:true});
     ttRenderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
     ttRenderer.setClearColor(new Color(0),0);
     turntableHost.replaceChildren(ttRenderer.domElement);
    }
    if(!ttScene){
     ttScene=new Scene();
     ttScene.add(new AmbientLight(0xffe4c0,2.3));
     const keyLight=new DirectionalLight(0xffffff,3.1);keyLight.position.set(3,5,4);ttScene.add(keyLight);
     const rimLight=new DirectionalLight(0xe5a94e,1.4);rimLight.position.set(-3,2,-4);ttScene.add(rimLight);
     ttCamera=new PerspectiveCamera(34,1,.01,100);ttCamera.position.set(0,.12,3.7);ttCamera.lookAt(0,0,0);
    }
    removeTurntableModel();
    const object=cloneSkinnedObject(source.object) as Group;
    object.scale.multiplyScalar(2.05/1.75);
    ttObject=object;ttObjectId=id;ttScene.add(object);
   }).catch(()=>{if(ttLoadedId===id)ttPendingId='';});
  };
  const choose=(id:string)=>{
   if(!slots.some(slot=>slot.id===id))return;
   if(selected!==id)removeTurntableModel();
   selected=id;
   for(const slot of slots){
    const candidate=grid.querySelector<HTMLButtonElement>(`[data-model-id="${slot.id}"]`);
    candidate?.setAttribute('aria-pressed',String(slot.id===id));
    if(candidate&&slot.id!==id){
     delete candidate.dataset.livePreview;
     label(candidate,'');
    }
   }
   const button=grid.querySelector<HTMLButtonElement>(`[data-model-id="${id}"]`);
   if(button){button.setAttribute('aria-pressed','true');void loadModel(id);}
   loadTurntable(id);
  };
  const pressedInit=grid.querySelector<HTMLButtonElement>('[data-model-id][aria-pressed="true"]')?.dataset.modelId??'';
  if(!selected&&pressedInit)selected=pressedInit;
  if(selected){void loadModel(selected);loadTurntable(selected);}
  const tick=(time:number)=>{
   if(disposed)return;
   try{
    const delta=previous?Math.min((time-previous)/1000,.05):0;previous=time;
    if(renderer&&visible&&!document.hidden&&root.isConnected){
     updateMotion();
     const rect=grid.getBoundingClientRect();const width=Math.max(1,Math.round(rect.width)),height=Math.max(1,Math.round(rect.height));
     if(renderer.domElement.style.width!==`${width}px`||renderer.domElement.style.height!==`${height}px`){renderer.setSize(width,height);}renderer.setScissorTest(false);renderer.clear();renderer.setScissorTest(true);
     const entry=models.get(selected);
     if(entry){
      entry.object.rotation.y=modelRotation(entry.object.rotation.y,delta,true,!rotationEnabled());
      entry.button.dataset.rotation=entry.object.rotation.y.toFixed(6);
      const preview=entry.button.querySelector<HTMLElement>('.app-model-preview');if(preview){
      const box=preview.getBoundingClientRect();if(box.width&&box.height){
      const x=box.left-rect.left,y=rect.bottom-box.bottom;
      entry.camera.aspect=box.width/box.height;entry.camera.updateProjectionMatrix();
      renderer.setViewport(x,y,box.width,box.height);renderer.setScissor(x,y,box.width,box.height);renderer.render(entry.scene,entry.camera);
      entry.button.dataset.livePreview='true';
      }
      }
     }
    }
    if(!document.hidden&&root.isConnected&&turntableHost&&ttRenderer&&ttScene&&ttCamera&&ttObject){
     ttObject.rotation.y=modelRotation(ttObject.rotation.y,delta,true,!rotationEnabled());
     const box=turntableHost.getBoundingClientRect();
     if(box.width&&box.height&&box.bottom>0&&box.top<window.innerHeight){
     const tw=Math.max(1,Math.round(box.width)),th=Math.max(1,Math.round(box.height));
     if(ttRenderer.domElement.style.width!==`${tw}px`||ttRenderer.domElement.style.height!==`${th}px`){
      ttRenderer.setSize(tw,th);ttCamera.aspect=tw/th;ttCamera.updateProjectionMatrix();
     }
     ttRenderer.clear();ttRenderer.render(ttScene,ttCamera);
     }
    }
   }catch{/* WebGL failure cannot escape into the input/simulation loop. */}
   frame=requestAnimationFrame(tick);
  };
  for(const slot of slots){
   const button=grid.querySelector<HTMLButtonElement>(`[data-model-id="${slot.id}"]`);if(!button)continue;
   const click=(event:Event)=>{try{if(event&&ownsControl(button)&&grid.contains(button)&&event.currentTarget===button&&!button.disabled)choose(slot.id);}catch{/* Isolate UI events. */}};
   button.addEventListener('click',click);stops.push(()=>button.removeEventListener('click',click));
  }
  stops.push(()=>{disposed=true;cancelAnimationFrame(frame);observer.disconnect();removeTurntableModel();for(const entry of models.values())disposeObjectResources(entry.object);models.clear();pendingModels.clear();renderer?.dispose();renderer?.forceContextLoss();renderer?.domElement.remove();ttRenderer?.dispose();ttRenderer?.forceContextLoss();ttRenderer?.domElement.remove();});
 }
 return ()=>{for(const stop of stops.splice(0))try{stop();}catch{/* Continue cleaning the other roster. */}};
}
