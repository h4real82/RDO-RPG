import assert from 'node:assert/strict';import {chromium} from 'playwright';import {mkdir,writeFile} from 'node:fs/promises';
const out='data/runtime/valentine/test-artifacts/interior-originals-lifecycle';await mkdir(out,{recursive:true});const report={at:new Date().toISOString(),errors:[]};
const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:1280,height:900}});page.on('pageerror',e=>report.errors.push(e.message));
let release,requested;const gate=new Promise(r=>release=r),seen=new Promise(r=>requested=r);let delay=true;
try{
 await page.route('**/interiors/smithfields-saloon/bar-v3.glb',async route=>{if(delay){delay=false;requested();await gate;}await route.continue().catch(()=>{});});
 await page.goto('http://127.0.0.1:4178/?view=app-concept');await page.getByRole('button',{name:'Solo-Vorschau starten',exact:true}).click();await seen;
 await page.getByRole('button',{name:'Laden abbrechen',exact:true}).click();await page.getByRole('button',{name:'Solo-Vorschau starten',exact:true}).click();
 // Three.js coalesces in-flight file requests by URL across loaders. Release the shared response after the newer session starts.
 await page.locator('.app-concept[data-screen=loading]').waitFor();release();
 await page.locator('[data-game-ready=true]').waitFor({timeout:120000});assert.equal(await page.locator('canvas').count(),1);
 await page.waitForTimeout(1500);assert.equal(await page.locator('canvas').count(),1);assert.equal(await page.locator('[data-game-ready=true]').count(),1);
 const visuals=await page.evaluate(()=>window.__rdoPreview.getInteriorVisuals());report.visuals=visuals;assert.equal(visuals.find(r=>r.room==='smithfields-saloon/ground').models.length,1);
 await page.keyboard.press('Escape');await page.getByRole('button',{name:'Solo-Vorschau beenden',exact:true}).click();assert.equal(await page.locator('canvas').count(),0);
 report.cancelAndRetry=true;report.passed=!report.errors.length;
}catch(e){report.failure=String(e);report.passed=false;await page.screenshot({path:out+'/failure.png'});}finally{release();await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify(report));if(!report.passed)process.exitCode=1;
