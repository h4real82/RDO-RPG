import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { createPlayableBoundary,VALENTINE_BOUNDARY } from '../packages/world-contracts/dist/index.js';

const output=new URL('../data/runtime/valentine/test-artifacts/boundary/',import.meta.url);
await mkdir(output,{recursive:true});
const base=process.argv[2]??'http://127.0.0.1:4178';
const boundary=createPlayableBoundary(VALENTINE_BOUNDARY.polygon,.25);
const polygon=VALENTINE_BOUNDARY.polygon;
const report={timestamp:new Date().toISOString(),errors:[],scope:'Registered outline, loaded source bounds, mesh-ground samples and boundary rejection; no full route acceptance'};
const browser=await chromium.launch({headless:true});
try {
  const page=await browser.newPage({viewport:{width:1440,height:1000}});
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
  page.on('response',r=>{if(r.status()>=400)report.errors.push(`${r.status()} ${r.url()}`);});
  await page.goto(`${base}/?view=inspector`,{waitUntil:'networkidle'});
  await page.waitForFunction(()=>document.querySelector('[data-map-ready="true"]'));
  const inspector=await page.evaluate(()=>window.__rdoMapInspector.state());
  assert.deepEqual(inspector.boundary,VALENTINE_BOUNDARY);
  report.entities=inspector.entities;
  report.inspectorErrors=inspector.errors;
  await page.locator('[data-action=top]').click();
  await page.locator('[data-action=boundary]').click();
  for(const layer of ['Bounds','Collision','Labels','Grid']) await page.locator(`[data-layer=${layer}]`).click();
  await page.screenshot({path:new URL('whole-boundary.png',output).pathname.replace(/^\/(\w:)/,'$1')});
  const minX=Math.min(...polygon.map(p=>p[0])),maxX=Math.max(...polygon.map(p=>p[0]));
  const minZ=Math.min(...polygon.map(p=>p[1])),maxZ=Math.max(...polygon.map(p=>p[1]));
  const grid=[];
  for(let x=Math.ceil(minX/10)*10;x<=maxX;x+=10) for(let z=Math.ceil(minZ/10)*10;z<=maxZ;z+=10) {
    if(boundary.contains({x,z}))grid.push({x,z});
  }
  report.meshGroundSamples=await page.evaluate(points=>points.map(p=>({...p,height:window.__rdoMapInspector.sampleGround(p.x,p.z)??null})),grid);
  report.sampleSpacingMetres=10;
  report.meshGroundHits=report.meshGroundSamples.filter(p=>p.height!==null).length;
  report.meshGroundMissing=grid.length-report.meshGroundHits;
  const nonTerrain=inspector.entities.filter(e=>!e.model.startsWith('l_09__hd'));
  report.boundsOutside=nonTerrain.filter(e=> {
    const b=e.bounds;
    const corners=[{x:b.min[0],z:b.min[2]},{x:b.max[0],z:b.min[2]},{x:b.max[0],z:b.max[2]},{x:b.min[0],z:b.max[2]}];
    return corners.some((p,i)=>!boundary.allowsMove(p,corners[(i+1)%4]));
  }).map(e=>({id:e.id,model:e.model,bounds:e.bounds}));
  await page.goto(base,{waitUntil:'networkidle'});
  await page.waitForFunction(()=>document.querySelector('[data-game-ready="true"]'));
  await page.evaluate(()=>window.__rdoPreview.waitForChunks());
  const state=await page.evaluate(()=>window.__rdoPreview.getSceneState());
  assert.deepEqual(state.boundary,VALENTINE_BOUNDARY); assert.equal(state.placements.length,inspector.entities.length);
  report.edgeProbes=[];
  for(let i=0;i<polygon.length;i++) {
    const a=polygon[i],b=polygon[(i+1)%polygon.length],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    const mid={x:(a[0]+b[0])/2,z:(a[1]+b[1])/2};
    const p={x:mid.x+(b[1]-a[1])/length,y:120,z:mid.z-(b[0]-a[0])/length};
    const q={x:mid.x-(b[1]-a[1])/length,y:120,z:mid.z+(b[0]-a[0])/length};
    const probes=await page.evaluate(({p,q})=>[window.__rdoPreview.probeMove(p,q),window.__rdoPreview.probeMove(q,p)],{p,q});
    assert.ok(probes.every(p=>!p.allowed&&p.reason==='boundary'));
    report.edgeProbes.push({edge:i,bothDirectionsBlocked:true});
  }
  const originalScene=state.placements.map(p=>p.id);
  report.renderPlacementsRetained=originalScene.length;
  assert.equal(report.errors.length,0); assert.equal(inspector.errors.length,0);
  report.passed=true;
} finally {await browser.close();}
await writeFile(new URL('browser-report.json',output),JSON.stringify(report,null,2));
console.log(JSON.stringify({passed:report.passed,entities:report.entities.length,edgeProbes:report.edgeProbes.length,
  meshGroundHits:report.meshGroundHits,meshGroundMissing:report.meshGroundMissing,boundsOutside:report.boundsOutside.length,errors:report.errors}));
