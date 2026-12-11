import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {prepareDrawableMaterialPreview} from '../../game/world/DrawableMaterialPreview';
import {prepareSourceAppearance} from '../../game/world/SourceAppearance';
import {selectHighestDrawableLod} from '../../game/world/DrawableLod';
import {prepareSourceRaycasts} from '../../game/world/SourceRaycasts';
import {TerrainGround} from '../../game/world/TerrainGround';
import {OcclusionController} from '../../game/player/OcclusionController';
import {loadValentineManifest} from '../../game/world/ManifestLoader';
import {sceneAssetUrl,sceneManifestUrl} from '../../game/world/SceneSource';
import {prepareTerrainFourLayerPreview} from '../../game/ValentineRuntime';
import {boostPlaneRotation,crossesFinish,insideLoop,insideTrack,slideTrack} from './CourseGeometry';
import {gridHeight,type HeightGrid} from './HeightGrid';

const origin={x:-300,y:120,z:-780};
async function load(scene:THREE.Scene,progress:(message:string)=>void) {
  const manifest=await loadValentineManifest(sceneManifestUrl());
  const terrain=new TerrainGround(),world=new THREE.Group(),occluders:THREE.Object3D[]=[];
  scene.add(world);
  const assets=manifest.placements.filter(p=>!p.tags?.includes('terrain:authored-replaced'));
  const loader=new GLTFLoader(),textures=new THREE.TextureLoader(),cache=new Map<string,Promise<THREE.Group>>();
  const collisionMeshes:THREE.Mesh[]=[],failures:string[]=[];
  let loaded=0,cursor=0,hasTerrain=false;
  async function worker(){
    while(cursor<assets.length){
      const p=assets[cursor++];
      try{
        let promise=cache.get(p.asset);
        if(!promise){promise=loader.loadAsync(sceneAssetUrl(p.asset)).then(async gltf=>{
          prepareDrawableMaterialPreview(gltf.scene);
          await prepareSourceAppearance(gltf.scene,{asset:p.asset,loadTexture:url=>textures.loadAsync(url)});
          selectHighestDrawableLod(gltf.scene);return gltf.scene;
        });cache.set(p.asset,promise);}
        const root=(await promise).clone(true);
        // Occlusion changes must not affect another placement sharing its source material.
        root.traverse(object=>{if(object instanceof THREE.Mesh){object.material=Array.isArray(object.material)?object.material.map(m=>m.clone()):object.material.clone();object.castShadow=false;object.receiveShadow=true;}});
        root.position.set(p.position.x-origin.x,p.position.y-origin.y,p.position.z-origin.z);
        root.rotation.set(p.rotation.x,p.rotation.y,p.rotation.z);root.scale.set(p.scale.x,p.scale.y,p.scale.z);
        world.add(root);root.updateWorldMatrix(true,true);prepareSourceRaycasts(root);
        const ground=p.layer==='terrain';
        if(ground){await prepareTerrainFourLayerPreview(root,url=>textures.loadAsync(url));terrain.add(root,'terrain');hasTerrain=true;}
        else {
          occluders.push(root);
          if(!p.tags?.includes('collision:none')) root.traverseVisible(object=>{if(object instanceof THREE.Mesh && !object.name.includes('decal'))collisionMeshes.push(object);});
        }
      }catch(error){failures.push(p.asset);console.warn('Valentine minigame asset unavailable',p.asset,error);}
      progress(`Valentine laden · ${++loaded} / ${assets.length}`);
    }
  }
  await Promise.all([worker(),worker(),worker(),worker()]);
  if(!hasTerrain) throw new Error('Das Projektgelände ist nicht verfügbar. Keine Ersatzkarte gestartet.');
  // Course annotations extend across holes in the promoted mesh. Fill only those holes
  // using the existing project's canonical authored height/grass sampler, never flat guesses.
  progress('Valentine · vorhandenes Gelände an den Strecken ergänzen');
  const supportResponse=await fetch('/minigames/gemini/terrain-support.json');
  if(!supportResponse.ok)throw new Error('Die Valentine-Geländeergänzung fehlt.');
  const support=await supportResponse.json() as HeightGrid & {mapBoundary:{x:number;z:number}[]};
  let groundMaterial:THREE.Material|undefined;
  world.traverse(object=>{if(object instanceof THREE.Mesh){const materials=Array.isArray(object.material)?object.material:[object.material];for(const material of materials)if(material.userData.rdo_material_status==='terrain-four-layer-preview')groundMaterial=material;}});
  if(!groundMaterial)throw new Error('Das kanonische Valentine-Bodenmaterial fehlt.');
  const positions:number[]=[],uv:number[]=[],colors:number[]=[],indices:number[]=[];
  for(let row=0;row<support.rows;row++)for(let col=0;col<support.columns;col++){
    const i=row*support.columns+col,x=support.origin.x+col*support.step,z=support.origin.z+row*support.step;
    positions.push(x-origin.x,support.heights[i]-origin.y-.035,z-origin.z);uv.push(x/3,z/3);colors.push(support.grassWeights?.[i]??1,0,0,1);
  }
  for(let row=0;row<support.rows-1;row++)for(let col=0;col<support.columns-1;col++){
    const x=support.origin.x+(col+.5)*support.step,z=support.origin.z+(row+.5)*support.step;
    if(!insideLoop({x,z},support.mapBoundary))continue;
    if(terrain.heightAt(x-origin.x,z-origin.z)!==undefined)continue;
    const a=row*support.columns+col,b=a+1,c=a+support.columns,d=c+1;
    indices.push(a,c,b,b,c,d);
  }
  if(indices.length){
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,4));geometry.setIndex(indices);geometry.computeVertexNormals();
    const patches=new THREE.Group(),mesh=new THREE.Mesh(geometry,groundMaterial);patches.userData.provenance='authored-gameplay';patches.name='canonical-valentine-course-gapfill';patches.add(mesh);world.add(patches);patches.updateWorldMatrix(true,true);prepareSourceRaycasts(patches);terrain.add(patches,'terrain');
  }
  const heightCache=new Map<string,number>(),cast=new THREE.Raycaster(),normal=new THREE.Vector3(),matrix=new THREE.Matrix3();
  const occlusion=new OcclusionController(occluders),viewRay=new THREE.Raycaster();
  const heightAt=(x:number,z:number)=>{
    const u=Math.round(x*2)/2,v=Math.round(z*2)/2,key=u+':'+v;
    let value=heightCache.get(key);
    if(value===undefined){value=terrain.heightAt(u,v);if(value===undefined){const sampled=gridHeight(support,u+origin.x,v+origin.z);if(sampled!==undefined&&insideLoop({x:u+origin.x,z:v+origin.z},support.mapBoundary))value=sampled-origin.y-.035;}if(value===undefined)throw new Error(`Projektgelände fehlt bei ${u+origin.x}, ${v+origin.z}`);heightCache.set(key,value);}
    return value;
  };
  return {
    origin,failures,loaded:assets.length-failures.length,
    point:(p:{x:number;z:number})=>new THREE.Vector3(p.x-origin.x,0,p.z-origin.z),heightAt,
    insideTrack,slideTrack,crossesFinish,boostPlaneRotation,
    collideBall(from:THREE.Vector3,to:THREE.Vector3,velocity:THREE.Vector3,radius:number){
      const delta=to.clone().sub(from),length=delta.length();if(length<.00001)return false;
      cast.set(from,delta.normalize());cast.far=length+radius;
      const hit=cast.intersectObjects(collisionMeshes,false).find(h=>h.face && h.distance>=.001);
      if(!hit?.face)return false;
      matrix.getNormalMatrix(hit.object.matrixWorld);normal.copy(hit.face.normal).applyMatrix3(matrix).normalize();
      if(normal.dot(delta)>0)normal.negate();
      to.copy(hit.point).addScaledVector(normal,radius+.015);velocity.reflect(normal).multiplyScalar(.58);return true;
    },
    occlude(camera:THREE.Camera,target:THREE.Vector3,dt:number){
      viewRay.set(camera.position,target.clone().sub(camera.position).normalize());viewRay.far=camera.position.distanceTo(target)-.2;
      occlusion.update(viewRay,target,dt);
    },
  };
}

// The import keeps its original public Three API while sharing the project's renderer/loaders.
Object.assign(window,{THREE:{...THREE,sRGBEncoding:3001},RDOValentine:{load,origin,insideLoop}});
