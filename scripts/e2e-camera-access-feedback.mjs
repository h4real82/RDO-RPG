import{chromium}from'playwright';import{mkdir,writeFile}from'node:fs/promises';
import{stableMapPreview}from'./lib/stable-map-preview.mjs';
const out='data/runtime/valentine/access-2026-10-29',browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:1200,height:850}}),report={errors:[],captures:[]};await mkdir(out,{recursive:true});page.on('pageerror',e=>report.errors.push(e.message));
await stableMapPreview(page);
try{
 await page.goto('http://127.0.0.1:4178/map-preview.html');await page.locator('[data-game-ready=true]').waitFor({timeout:90000});
 for(const c of[{id:'auction',x:-260,z:-660,y:113,height:115},{id:'drug-yard',x:-291,z:-818,y:119,height:65},{id:'bank',x:-308,z:-780,y:118,height:48}]){
  await page.evaluate(async c=>{const a=window.__rdoPreview;a.teleport({x:c.x,z:c.z,y:a.sampleGround(c.x,c.z)});await a.waitForChunks();a.setReferenceCamera({x:c.x+12,y:c.y+100,z:c.z+85},{x:c.x,y:c.y,z:c.z},c.height);},c);await page.waitForTimeout(800);await page.screenshot({path:out+'/'+c.id+'.png'});report.captures.push(c.id);
 }
 // Reload clears the diagnostic camera. Exercise production mouse zoom/orbit.
 await page.reload();await page.locator('[data-game-ready=true]').waitFor({timeout:90000});await page.mouse.move(600,425);await page.mouse.wheel(0,10000);await page.waitForTimeout(1500);report.zoom=await page.evaluate(()=>window.__rdoPreview.getState());await page.screenshot({path:out+'/zoom-after.png'});
 await page.mouse.down({button:'right'});await page.mouse.move(850,550,{steps:30});await page.mouse.up({button:'right'});await page.waitForTimeout(700);report.orbit=await page.evaluate(()=>window.__rdoPreview.getState());await page.screenshot({path:out+'/orbit-after.png'});
 report.passed=report.errors.length===0;
}catch(error){report.failure=String(error);report.passed=false;}finally{await writeFile(out+'/camera-report.json',JSON.stringify(report,null,2));await browser.close();}console.log(JSON.stringify(report));if(!report.passed)process.exitCode=1;
