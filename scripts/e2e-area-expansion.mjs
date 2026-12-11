import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
import {createPlayableBoundary,VALENTINE_BOUNDARY} from '../packages/world-contracts/dist/index.js';
const stage=process.argv[2]??'final',out=`data/runtime/valentine/test-artifacts/area-expansion/${stage}`;
await mkdir(out,{recursive:true});
const report={at:new Date().toISOString(),stage,errors:[],scope:'Browser plugin not available; existing Playwright. Source overview and playable terrain samples, not full city acceptance.'};
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1440,height:1000}});
await page.routeWebSocket('ws://127.0.0.1:4178/**',ws=>ws.close());
page.on('pageerror',e=>report.errors.push(e.message));
try{
 await page.goto('http://127.0.0.1:4178/?view=inspector');
 await page.locator('[data-map-ready=true]').waitFor({timeout:120000});
 report.inspector=await page.evaluate(()=>window.__rdoMapInspector.state());
 const boundary=createPlayableBoundary(VALENTINE_BOUNDARY.polygon,.25),points=[];
 const polygon=VALENTINE_BOUNDARY.polygon;
 for(let x=Math.ceil(Math.min(...polygon.map(p=>p[0]))/10)*10;x<=Math.max(...polygon.map(p=>p[0]));x+=10)for(let z=Math.ceil(Math.min(...polygon.map(p=>p[1]))/10)*10;z<=Math.max(...polygon.map(p=>p[1]));z+=10)if(boundary.contains({x,z}))points.push({x,z});
 report.ground=await page.evaluate(points=>points.map(p=>({...p,y:window.__rdoMapInspector.sampleGround(p.x,p.z)??null})),points);
 report.groundCoverage={hits:report.ground.filter(p=>p.y!==null).length,total:points.length};
 await page.locator('[data-action=top]').click();
 await page.locator('[data-action=boundary]').click();
 for(const layer of ['Bounds','Collision','Labels','Grid'])await page.locator(`[data-layer=${layer}]`).click();
 await page.screenshot({path:`${out}/source-overview.png`});
 await page.goto('http://127.0.0.1:4178/?view=app-concept');
 await page.getByRole('button',{name:'Solo-Vorschau starten',exact:true}).click();
 await page.locator('[data-game-ready=true]').waitFor({timeout:120000});
 await page.evaluate(()=>window.__rdoPreview.waitForChunks());
 report.initial=await page.evaluate(()=>window.__rdoPreview.getState());
 await page.screenshot({path:`${out}/street.png`});
 const views=[['town',{x:-290,y:125,z:-790},95],['station',{x:-180,y:115,z:-630},85],['church',{x:-230,y:135,z:-940},80]];
 report.views=[];
 for(const [name,p,height]of views){
  await page.evaluate(async({p,height})=>{window.__rdoPreview.teleport(p);await window.__rdoPreview.waitForChunks();window.__rdoPreview.setReferenceCamera({x:p.x+45,y:p.y+75,z:p.z+60},p,height);},{p,height});
  await page.waitForTimeout(350);await page.screenshot({path:`${out}/${name}.png`});
  report.views.push({name,state:await page.evaluate(()=>window.__rdoPreview.getState())});
 }
 report.visuals=await page.evaluate(()=>window.__rdoPreview.getInteriorVisuals());
 assert.equal(await page.locator('vite-error-overlay').count(),0);
 assert.equal(report.errors.length,0);report.passed=true;
}catch(e){report.failure=String(e);report.passed=false;await page.screenshot({path:`${out}/failure.png`});}
finally{await browser.close();await writeFile(`${out}/report.json`,JSON.stringify(report,null,2));}
console.log(JSON.stringify({stage,passed:report.passed,placements:report.inspector?.entities?.length,errors:report.errors,failure:report.failure}));
if(!report.passed)process.exitCode=1;
