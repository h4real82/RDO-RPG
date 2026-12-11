import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
const base=process.argv[2]??'http://127.0.0.1:4178',phase=process.argv[3]??'green';
const out=new URL('../data/runtime/valentine/test-artifacts/road-recovery/',import.meta.url);await mkdir(out,{recursive:true});
const report={timestamp:new Date().toISOString(),phase,errors:[],cases:[],scope:'Local recovery, no general stuck-cause, whole route, server or multiplayer acceptance'};
const browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1440,height:1000}});
page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
page.on('response',r=>{if(r.status()>=400)report.errors.push(`${r.status()} ${r.url()}`);});
const shot=name=>page.screenshot({path:fileURLToPath(new URL(`${phase}-${name}.png`,out))});
try {
 await page.goto(`${base}/?view=app-concept`,{waitUntil:'networkidle'});
 await page.locator('[data-action=modes]').click();await page.locator('[data-action=start]').click();await page.locator('[data-action=launch-solo]').click();
 await page.locator('[data-game-ready=true]').waitFor({timeout:120000});
 const start=await page.evaluate(()=>window.__rdoPreview.getState().player);
 await page.keyboard.press('Escape');
 assert.equal(await page.getByRole('button',{name:'Zur Straße zurücksetzen',exact:true}).count(),1,'System menu offers a visible recovery action');
 await shot('system-before');
 // Deliberately unsupported position: deterministic recovery exercise, not a claimed user-bug reproduction.
 await page.evaluate(()=>window.__rdoPreview.teleport({x:10000,y:500,z:10000}));
 await page.getByRole('button',{name:'Fortsetzen',exact:true}).click();await page.keyboard.down('w');await page.waitForTimeout(150);
 report.controlledBlock=await page.evaluate(()=>window.__rdoPreview.getRecoveryState().lastBlock);
 assert.equal(report.controlledBlock?.reason,'boundary','A rejected move has source-position and block-reason diagnostics');
 await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'Zur Straße zurücksetzen',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('[data-recovery-status]')?.textContent.includes('geprüften Straßenpunkt'),{},{timeout:120000});
 const after=await page.evaluate(()=>({player:window.__rdoPreview.getState().player,recovery:window.__rdoPreview.getRecoveryState(),scene:window.__rdoPreview.getSceneState()}));
 assert.ok(Math.hypot(after.player.x-start.x,after.player.z-start.z)<1e-5);assert.ok(after.player.y>100);
 assert.equal(after.recovery.result.status,'recovered');assert.equal(after.recovery.result.target.source.traceId,'valentine:road:0059');
 assert.equal(after.recovery.result.target.source.pointIndex,18);
 report.cases.push({name:'Unsupported location returns to freshly validated source road point',passed:true,after});await shot('reset');
 await page.getByRole('button',{name:'Fortsetzen',exact:true}).click();
 await page.waitForTimeout(200);assert.deepEqual(await page.evaluate(()=>window.__rdoPreview.getState().player),after.player,'Old held input stays cleared after reset');await page.keyboard.up('w');
 await page.keyboard.down('w');await page.waitForTimeout(400);await page.keyboard.up('w');
 const moved=await page.evaluate(()=>window.__rdoPreview.getState().player);
 assert.ok(Math.hypot(moved.x-after.player.x,moved.z-after.player.z)>.3,'Can walk again with collision enabled');
 report.cases.push({name:'Recovery resumes real walking',passed:true,moved});await shot('walking');
 await page.keyboard.press('Escape');await page.locator('[data-action=recover]').click();
 await page.waitForFunction(()=>!window.__rdoAppConcept.getState().recovering,{},{timeout:120000});
 await page.keyboard.press('Escape');const still=await page.evaluate(()=>window.__rdoPreview.getState().player);
 await page.waitForTimeout(250);assert.deepEqual(await page.evaluate(()=>window.__rdoPreview.getState().player),still,'No stale movement after recovery');
 await page.keyboard.press('Escape');await page.locator('[data-action=leave]').click();assert.equal(await page.locator('canvas').count(),0);
 report.passed=report.errors.length===0;
}catch(error){report.passed=false;report.failure=String(error);await shot('failure');}
finally {await writeFile(new URL(`${phase}-report.json`,out),JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify({passed:report.passed,cases:report.cases.length,errors:report.errors,failure:report.failure}));if(!report.passed)process.exitCode=1;
