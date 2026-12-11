import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
const c=JSON.parse(await readFile('data/reference/valentine/buildings/bank/floors/ground.json','utf8')).layout;
const world=p=>{const x=p.x-c.x,z=p.z-c.z;return {x:c.x+x*Math.cos(c.yaw)+z*Math.sin(c.yaw),y:p.y,z:c.z-x*Math.sin(c.yaw)+z*Math.cos(c.yaw)};};
const out='data/runtime/valentine/test-artifacts/bank-context';await mkdir(out,{recursive:true});const report={at:new Date().toISOString(),errors:[]};
const browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1440,height:900}});
page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
const state=()=>page.evaluate(()=>window.__rdoPreview.getState());
const click=async p=>{const point=await page.evaluate(p=>window.__rdoPreview.project(p),p);await page.mouse.click(point.x,point.y);};
try{
 await page.goto('http://127.0.0.1:4178/?view=app-concept');await page.getByRole('button',{name:'Solo-Vorschau starten',exact:true}).click();await page.locator('[data-game-ready=true]').waitFor({timeout:120000});
 const stair=c.porch.stairs.find(s=>s.id==='front'),from=world(stair.from),top=world({...stair.to,z:stair.to.z+.25});
 const probe=await page.evaluate(({from,top})=>window.__rdoPreview.probeMove(from,top),{from,top});assert.equal(probe.allowed,true);report.frontProbe=probe;
 await page.evaluate(p=>window.__rdoPreview.teleport(p),from);await page.waitForTimeout(1500);await click(top);
 await page.waitForFunction(p=>Math.hypot(window.__rdoPreview.getState().player.x-p.x,window.__rdoPreview.getState().player.z-p.z)<.3,top,{timeout:12000});
 assert.ok(Math.abs((await state()).player.y-c.floorY)<.12);
 await page.waitForTimeout(1200);const door=world({x:c.doorX,y:c.floorY+1.2,z:c.front});await click(door);await page.waitForFunction(()=>window.__rdoPreview.getState().context.mode==='indoor');
 report.inside=await state();assert.equal(report.inside.context.buildingId,'bank');assert.equal(report.inside.visibleSources,0);assert.equal(report.inside.speed,6);
 await page.screenshot({path:out+'/inside.png'});
 await page.getByRole('button',{name:'Gebäude verlassen',exact:true}).click();await page.waitForFunction(()=>window.__rdoPreview.getState().context.mode!=='indoor');
 report.outside=await state();assert.ok(report.outside.visibleSources>0);report.mouseExit=true;report.passed=report.errors.length===0;
}catch(error){report.failure=String(error);report.state=await state().catch(()=>null);report.passed=false;await page.screenshot({path:out+'/failure.png'});}finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify(report));if(!report.passed)process.exitCode=1;
