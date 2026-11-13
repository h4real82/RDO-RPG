import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const out='data/runtime/valentine/test-artifacts/context-interiors';await mkdir(out,{recursive:true});
const report={at:new Date().toISOString(),errors:[],checks:[]};
const browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1440,height:900}});
page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
const state=()=>page.evaluate(()=>window.__rdoPreview.getState());
const wait=fn=>page.waitForFunction(fn,{},{timeout:30000});
try {
  await page.goto('http://127.0.0.1:4178');await page.locator('[data-game-ready=true]').waitFor({timeout:120000});
  await wait(()=>window.__rdoPreview.getState().viewHeight>41);report.outside=await state();
  await page.keyboard.down('Shift');await page.keyboard.down('w');await page.waitForTimeout(120);assert.equal((await state()).speed,9);
  const approach=await page.waitForFunction(()=>{const s=window.__rdoPreview.getState();return s.context.mode==='approach'?s:false;});report.approach=await approach.jsonValue();assert.ok(report.approach.viewHeight<42);
  await wait(()=>window.__rdoPreview.getState().player.z<-800);await page.keyboard.up('w');
  await wait(()=>window.__rdoPreview.getState().context.mode==='indoor');report.inside=await state();assert.equal(report.inside.speed,6);assert.equal(report.inside.visibleSources,0);
  assert.equal(report.inside.context.floorId,'ground');report.checks.push('Shift outside 9m/s; doorway/inside 6m/s; active floor hides scenery');
  const target={x:-306.8,y:117.35,z:-801.5};const point=await page.evaluate(p=>window.__rdoPreview.project(p),target);await page.mouse.click(point.x,point.y);
  await wait(()=>Math.hypot(window.__rdoPreview.getState().player.x+306.8,window.__rdoPreview.getState().player.z+801.5)<.2);
  assert.equal(await page.locator('.saloon-darts').count(),0);await page.getByRole('button',{name:'Saloon-Darts spielen',exact:true}).click();await page.locator('.saloon-darts').waitFor();
  const frozen=(await state()).player;await page.keyboard.down('w');await page.waitForTimeout(200);await page.keyboard.up('w');assert.deepEqual((await state()).player,frozen);
  await page.keyboard.press('Space');assert.equal(await page.locator('.saloon-darts__throw--done').count(),1);await page.keyboard.press('Escape');await page.keyboard.up('Shift');
  report.checks.push('floor click moves; lazy registry Darts opens, captures input, scores, closes');
  // Return to the clear doorway axis with a real click before walking out.
  const door={x:-310.3668,y:117.35,z:-798.4};const dp=await page.evaluate(p=>window.__rdoPreview.project(p),door);await page.mouse.click(dp.x,dp.y);
  await wait(()=>Math.hypot(window.__rdoPreview.getState().player.x+310.3668,window.__rdoPreview.getState().player.z+798.4)<.2);
  const exit=page.getByRole('status').filter({hasText:'Draußen'});await exit.waitFor({state:'visible'});const exitRect=await exit.boundingBox();assert.ok(exitRect.y>=0 && exitRect.y+exitRect.height<=900,'exit hint must be within the visible playfield');await page.screenshot({path:out+'/saloon-exit.png'});
  await page.keyboard.down('s');await wait(()=>window.__rdoPreview.getState().player.z>-789);await page.keyboard.up('s');
  await wait(()=>window.__rdoPreview.getState().viewHeight>41);report.returned=await state();assert.ok(report.returned.visibleSources>0);assert.equal(report.returned.context.mode,'outdoor');
  report.checks.push('nearby exit hint; physical exit; scenery and wide camera restored');
  const dest={...report.returned.player,z:report.returned.player.z+1.2};const cp=await page.evaluate(p=>window.__rdoPreview.project(p),dest);await page.mouse.click(cp.x,cp.y,{button:'right'});
  await page.getByRole('button',{name:'RENNEN',exact:true}).click();await page.waitForTimeout(80);assert.equal((await state()).travelMode,'run');await page.waitForTimeout(500);
  report.checks.push('outdoor context menu offers LAUFEN/RENNEN and applies run mode');
  await page.evaluate(()=>window.__rdoPreview.teleport({x:-310.3668,y:117.35,z:-800}));
  await page.setViewportSize({width:430,height:900});await page.keyboard.press('e');await page.keyboard.press('0');await page.waitForTimeout(500);
  report.portrait=await state();assert.equal(report.portrait.context.mode,'indoor');assert.ok(report.portrait.viewHeight>30);
  await page.screenshot({path:out+'/saloon-portrait.png'});report.checks.push('portrait active-floor fit');
  await page.keyboard.down('s');await page.waitForTimeout(150);await page.keyboard.up('s');await page.keyboard.press('Escape');
  report.passed=report.errors.length===0;
} catch(error){report.failure=String(error);report.state=await state().catch(()=>null);report.passed=false;await page.screenshot({path:out+'/failure.png'});}
finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify(report));if(!report.passed)process.exitCode=1;
