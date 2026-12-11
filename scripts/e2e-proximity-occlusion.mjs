import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
const base=process.argv[2]??'http://127.0.0.1:4178',phase=process.argv[3]??'green';
const out=new URL('../data/runtime/valentine/test-artifacts/proximity-occlusion/',import.meta.url);await mkdir(out,{recursive:true});
const measured=JSON.parse(await readFile(new URL('../.superpowers/diagnostics/feedback-2026-10-18/before/report.json',import.meta.url),'utf8'));
const block=measured.phases.find(p=>p.name==='approach-saloon').after.block;
const report={timestamp:new Date().toISOString(),phase,errors:[],scope:'Measured Saloon approach, source occlusion retained and authored entrance accessible; no whole-route acceptance'};
const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:1440,height:900}});
page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
page.on('response',r=>{if(r.status()>=400)report.errors.push(`${r.status()} ${r.url()}`);});
const shot=name=>page.screenshot({path:fileURLToPath(new URL(`${phase}-${name}.png`,out))});
try{
 await page.goto(base,{waitUntil:'networkidle'});await page.locator('[data-game-ready=true]').waitFor({timeout:120000});
 const spawn=await page.evaluate(()=>window.__rdoPreview.getState().player);
 // Diagnostic actor position, one metre back along the measured approach; no asset is placed/moved.
 const near=await page.evaluate(p=>({...p,y:window.__rdoPreview.sampleGround(p.x,p.z)}),{x:block.from.x,z:block.from.z+1});assert.equal(typeof near.y,'number');
 await page.evaluate(p=>window.__rdoPreview.teleport(p),near);
 await page.waitForFunction(({asset,mesh})=>window.__rdoPreview.getOcclusionState().find(o=>o.asset===asset)?.materials.some(m=>m.mesh===mesh&&m.opacity<=.151),block.hit,{timeout:15000});
 const early=await page.evaluate(({near,asset})=>({player:window.__rdoPreview.getState().player,
   closer:window.__rdoPreview.probeMove(near,{...near,z:near.z-.1}),materials:window.__rdoPreview.getOcclusionState().find(o=>o.asset===asset).materials}),{near,asset:block.hit.asset});
 assert.equal(early.closer.allowed,true,'Can still approach while nearby material is already transparent');report.early=early;await shot('before-contact');
 await page.keyboard.down('w');await page.waitForTimeout(2200);await page.keyboard.up('w');
 const after=await page.evaluate(()=>({player:window.__rdoPreview.getState().player,block:window.__rdoPreview.getRecoveryState().lastBlock}));
 assert.ok(after.player.z<-796,'Simplified saloon entrance remains accessible after source fade');
 assert.ok(Math.abs(after.player.y-117.35)<.03,'Authored ground-floor supports the player');report.entered=after;await shot('entrance-accessible');
 await page.evaluate(p=>window.__rdoPreview.teleport(p),spawn);
 await page.waitForFunction(asset=>window.__rdoPreview.getOcclusionState().find(o=>o.asset===asset)?.materials.every(m=>!m.active),block.hit.asset,{timeout:15000});
 report.restored=true;report.passed=!report.errors.length;await shot('clear');
}catch(e){report.failure=String(e);report.passed=false;await shot('failure');}
finally{await writeFile(new URL(`${phase}-report.json`,out),JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify({passed:report.passed,errors:report.errors,failure:report.failure}));if(!report.passed)process.exitCode=1;
