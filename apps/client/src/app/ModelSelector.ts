import {AmbientLight,AnimationMixer,Box3,Color,DirectionalLight,Group,PerspectiveCamera,Scene,Vector3,WebGLRenderer} from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {disposeObjectResources} from '../game/world/ResourceDisposer';
import {modelRoster,modelRotation,type ModelKind} from './ModelRoster';

/** Two shared renderers (one per roster), never one WebGL context per tile. */
export function mountModelSelectors(root:HTMLElement,scope:string,reducedMotion:()=>boolean):()=>void {
 const stops:Array<()=>void>=[];
 for(const grid of Array.from(root.querySelectorAll<HTMLElement>('[data-model-kind]'))) {
  const kind=grid.dataset.modelKind as ModelKind;
  const slots=modelRoster.filter(slot=>slot.kind===kind);
  const abort=new AbortController();let disposed=false,frame=0,previous=0,renderer:WebGLRenderer|undefined;
  const models=new Map<string,{object:Group;scene:Scene;camera:PerspectiveCamera;button:HTMLButtonElement}>();
  let rotationOverride:boolean|undefined,referenceSize:number|undefined;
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
  const key=`rdo-rpg:model-preview:${scope}:${kind}`;let selected='';
  try{selected=localStorage.getItem(key)??'';}catch{/* Selection remains session-local. */}
  let visible=true;
  const observer=new IntersectionObserver(entries=>{visible=entries.some(e=>e.isIntersecting);});observer.observe(grid);
  const label=(button:HTMLButtonElement,value:string)=>{const status=button.querySelector('[data-model-status]');if(status)status.textContent=value;};
  const choose=(id:string)=>{
   if(!models.has(id))return;
   selected=id;
   try{localStorage.setItem(key,id);}catch{/* A blocked store must not stop preview selection. */}
   for(const [modelId,entry] of models)entry.button.setAttribute('aria-pressed',String(modelId===id));
  };
  const tick=(time:number)=>{
   if(disposed)return;
   try{
    const delta=previous?(time-previous)/1000:0;previous=time;
    if(renderer&&visible&&!document.hidden&&root.isConnected){
     updateMotion();
     const rect=grid.getBoundingClientRect();const width=Math.max(1,Math.round(rect.width)),height=Math.max(1,Math.round(rect.height));
     if(renderer.domElement.style.width!==`${width}px`||renderer.domElement.style.height!==`${height}px`){renderer.setSize(width,height);}renderer.setScissorTest(false);renderer.clear();renderer.setScissorTest(true);
     for(const [id,entry] of models){
      entry.object.rotation.y=modelRotation(entry.object.rotation.y,delta,id===selected,!rotationEnabled());
      entry.button.dataset.rotation=entry.object.rotation.y.toFixed(6);
      const preview=entry.button.querySelector<HTMLElement>('.app-model-preview');if(!preview)continue;
      const box=preview.getBoundingClientRect();if(!box.width||!box.height)continue;
      const x=box.left-rect.left,y=rect.bottom-box.bottom;
      entry.camera.aspect=box.width/box.height;entry.camera.updateProjectionMatrix();
      renderer.setViewport(x,y,box.width,box.height);renderer.setScissor(x,y,box.width,box.height);renderer.render(entry.scene,entry.camera);
     }
    }
   }catch{/* WebGL failure cannot escape into the input/simulation loop. */}
   frame=requestAnimationFrame(tick);
  };
  for(const slot of slots){
   const button=grid.querySelector<HTMLButtonElement>(`[data-model-id="${slot.id}"]`);if(!button)continue;
   const click=(event:Event)=>{try{if(event&&ownsControl(button)&&grid.contains(button)&&event.currentTarget===button&&!button.disabled)choose(slot.id);}catch{/* Isolate UI events. */}};
   button.addEventListener('click',click);stops.push(()=>button.removeEventListener('click',click));
   void (async()=>{
    let object:Group|undefined;
    try{
     const response=await fetch(slot.url,{method:'HEAD',signal:abort.signal});
     if(!response.ok){label(button,'Modell fehlt');return;}
     if(disposed)return;
     label(button,'Wird geladen …');
     const gltf=await new GLTFLoader().loadAsync(slot.url);object=gltf.scene;
     if(disposed){disposeObjectResources(object);return;}
     // Freeze the authored first pose; a source containing only a T-pose stays in that pose.
     if(gltf.animations[0]){const pose=new AnimationMixer(object);pose.clipAction(gltf.animations[0]).play();pose.setTime(0);object.updateMatrixWorld(true);}
     const bounds=new Box3().setFromObject(object),size=bounds.getSize(new Vector3()),center=bounds.getCenter(new Vector3());
     const largest=Math.max(size.x,size.y,size.z);
     if(!Number.isFinite(largest)||largest<=0)throw new Error('Empty model');
     if(slot.id===slots[0].id){referenceSize=largest;for(const entry of models.values())entry.object.scale.setScalar(1.8/largest);}
     const scale=1.8/(referenceSize??largest);object.position.sub(center);const wrapper=new Group();wrapper.add(object);wrapper.scale.setScalar(scale);
     const scene=new Scene();scene.add(wrapper,new AmbientLight(0xffe4c0,2));
     const light=new DirectionalLight(0xffffff,3);light.position.set(3,5,4);scene.add(light);
     const camera=new PerspectiveCamera(38,1,.01,100);camera.position.set(0,.2,3.6);camera.lookAt(0,0,0);
     if(!renderer){renderer=new WebGLRenderer({alpha:true,antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.setClearColor(new Color(0),0);renderer.domElement.className='app-model-canvas';renderer.domElement.setAttribute('aria-hidden','true');grid.append(renderer.domElement);frame=requestAnimationFrame(tick);}
     models.set(slot.id,{object:wrapper,scene,camera,button});button.disabled=false;button.dataset.available='true';label(button,'Auswählen');
     if(!selected||selected===slot.id)choose(slot.id);else button.setAttribute('aria-pressed','false');
    }catch{
     if(object&&!models.has(slot.id))disposeObjectResources(object);
     if(!disposed)label(button,'Vorschau nicht verfügbar');
    }
   })();
  }
  stops.push(()=>{disposed=true;abort.abort();cancelAnimationFrame(frame);observer.disconnect();for(const entry of models.values())disposeObjectResources(entry.object);models.clear();renderer?.dispose();renderer?.forceContextLoss();renderer?.domElement.remove();});
 }
 return ()=>{for(const stop of stops.splice(0))try{stop();}catch{/* Continue cleaning the other roster. */}};
}
