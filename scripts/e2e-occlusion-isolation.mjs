import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const base=process.argv[2]??'http://127.0.0.1:4178',phase=process.argv[3]??'green';
const out=new URL('../data/runtime/valentine/test-artifacts/occlusion-isolation/',import.meta.url);
await mkdir(out,{recursive:true});
const traces=JSON.parse(await readFile(new URL('../data/runtime/valentine/local-preview/ground-truth-traces.json',import.meta.url),'utf8'));
const points=traces.traces.filter(t=>t.kind==='road').flatMap(t=>t.points.map((p,index)=>({...p,traceId:t.id,pointIndex:index})));
const report={timestamp:new Date().toISOString(),phase,errors:[],cases:[],scope:'Real source-mesh fade/restore and material isolation; diagnostic reference cameras, no interior/storey or whole-route acceptance'};
const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:1440,height:900}});
page.on('pageerror',e=>report.errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
page.on('response',r=>{if(r.status()>=400)report.errors.push(`${r.status()} ${r.url()}`);});
const state=()=>page.evaluate(()=>window.__rdoPreview.getOcclusionState());
const shot=name=>page.screenshot({path:fileURLToPath(new URL(`${phase}-${name}.png`,out))});
try {
  await page.goto(base,{waitUntil:'networkidle'});
  await page.locator('[data-game-ready=true]').waitFor({timeout:120000});
  const spawn=await page.evaluate(()=>window.__rdoPreview.getState().player);
  await page.evaluate(p=>window.__rdoPreview.setReferenceCamera({x:p.x,y:p.y+70,z:p.z},p,72),spawn);
  await page.waitForFunction(()=>window.__rdoPreview.getOcclusionState().every(o=>o.materials.every(m=>!m.active)),{},{timeout:15000});
  const initial=await state(),materials=initial.flatMap(o=>o.materials),original=new Map(materials.map(m=>[m.materialId,{...m}]));
  assert.equal(new Set(materials.map(m=>m.materialId)).size,materials.length,'Each runtime mesh/material slot has independent opacity');
  report.materialSlots=materials.length;report.materialAliases=0;
  for(const model of ['val_03_saloon_ext','val_01_trainstn_ext','val_05_church_ext']) {
    const object=(await state()).find(o=>o.asset.endsWith(`/${model}.glb`));assert.ok(object,`Loaded source model ${model}`);
    const {min,max}=object.bounds,centre={x:(min.x+max.x)/2,z:(min.z+max.z)/2};
    const nearby=points.filter(p=>p.x<min.x-1||p.x>max.x+1||p.z<min.z-1||p.z>max.z+1)
      .sort((a,b)=>Math.hypot(a.x-centre.x,a.z-centre.z)-Math.hypot(b.x-centre.x,b.z-centre.z)).slice(0,100);
    const target=await page.evaluate(candidates=>{
      const api=window.__rdoPreview;
      for(const p of candidates){const y=api.sampleGround(p.x,p.z);if(y!==undefined)return {...p,y};}
    },nearby);assert.ok(target,'Use a literal source-road point with actual terrain');
    await page.evaluate(p=>window.__rdoPreview.teleport(p),target);await page.evaluate(()=>window.__rdoPreview.waitForChunks());
    const placement=await page.evaluate(id=>window.__rdoPreview.getSceneState().placements.find(p=>p.id===id),object.placementId);
    const sourcePoint=await page.evaluate(async placement=>{
      const {GLTFLoader}=await import('/node_modules/three/examples/jsm/loaders/GLTFLoader.js');
      const {selectHighestDrawableLod}=await import('/src/game/world/DrawableLod.ts');
      const {applyPlacementTransform}=await import('/src/game/ValentineRuntime.ts');
      const {disposeObjectResources}=await import('/src/game/world/ResourceDisposer.ts');
      const {scene}=await new GLTFLoader().loadAsync('/runtime/valentine/verified-scene/'+placement.asset);
      try {
        selectHighestDrawableLod(scene);applyPlacementTransform(scene,placement);scene.updateWorldMatrix(true,true);
        const candidates=[];
        scene.traverseVisible(mesh=>{
          if(!mesh.isMesh)return;
          const pos=mesh.geometry.getAttribute('position'),indices=mesh.geometry.index;if(!pos)return;
          for(let offset=0;offset+2<(indices?.count??pos.count);offset+=3){
            const a=mesh.localToWorld(mesh.position.clone().fromBufferAttribute(pos,indices?indices.getX(offset):offset));
            const b=mesh.localToWorld(mesh.position.clone().fromBufferAttribute(pos,indices?indices.getX(offset+1):offset+1));
            const c=mesh.localToWorld(mesh.position.clone().fromBufferAttribute(pos,indices?indices.getX(offset+2):offset+2));
            const cross=b.clone().sub(a).cross(c.clone().sub(a));if(cross.length()<.4||cross.normalize().y<.65)continue;
            const centre=a.add(b).add(c).multiplyScalar(1/3);candidates.push({x:centre.x,y:centre.y,z:centre.z,mesh:mesh.name,triangle:offset/3});
          }
        });
        return candidates.sort((a,b)=>b.y-a.y)[0];
      } finally {disposeObjectResources(scene);}
    },placement);assert.ok(sourcePoint,'Camera probe uses an actual upward HD source triangle');
    await page.evaluate(({sourcePoint:p,target:t})=>window.__rdoPreview.setReferenceCamera(
      {x:p.x+2*(p.x-t.x),y:p.y+2*(p.y-(t.y+.4)),z:p.z+2*(p.z-t.z)},t,72),{sourcePoint,target});
    await page.waitForFunction(asset=>window.__rdoPreview.getOcclusionState().find(o=>o.asset===asset)?.materials.some(m=>m.active&&m.opacity<.151),object.asset,{timeout:15000});
    const faded=(await state()).find(o=>o.asset===object.asset),active=faded.materials.filter(m=>m.active);
    assert.ok(active.length>0);assert.ok(active.every(m=>Math.abs(m.opacity-.15)<.002&&!m.depthWrite));
    const unchanged=faded.materials.filter(m=>!m.active);
    assert.ok(unchanged.length>0,'Untargeted source parts retain their state');
    for(const m of unchanged){const before=original.get(m.materialId);assert.ok(before,'Original slot exists in independent pre-fade snapshot');
      for(const field of ['opacity','transparent','depthWrite','alphaTest'])assert.equal(m[field],before[field]);}
    await shot(`${model}-faded`);
    await page.evaluate(p=>window.__rdoPreview.setReferenceCamera({x:p.x,y:p.y+70,z:p.z},p,72),target);
    await page.waitForFunction(asset=>window.__rdoPreview.getOcclusionState().find(o=>o.asset===asset)?.materials.every(m=>!m.active),object.asset,{timeout:15000});
    const restored=(await state()).find(o=>o.asset===object.asset);
    for(const m of restored.materials){const before=original.get(m.materialId);assert.ok(before);
      for(const field of ['opacity','transparent','depthWrite','alphaTest'])assert.equal(m[field],before[field]);}
    await shot(`${model}-restored`);
    report.cases.push({model,asset:object.asset,placementId:object.placementId,target,sourcePoint,active,unchangedSlots:unchanged.length,restored:true,passed:true});
    console.log(`${model}: fade/restore PASS`);
  }
  report.passed=report.errors.length===0;
}catch(error){report.passed=false;report.failure=String(error);await shot('failure');}
finally{await writeFile(new URL(`${phase}-report.json`,out),JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify({passed:report.passed,cases:report.cases.length,errors:report.errors,failure:report.failure}));if(!report.passed)process.exitCode=1;
