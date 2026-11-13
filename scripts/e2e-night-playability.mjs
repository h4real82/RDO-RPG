import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const out='data/runtime/valentine/test-artifacts/night-playability';await mkdir(out,{recursive:true});
const report={at:new Date().toISOString(),errors:[]};
const browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1440,height:900}});
page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
const state=()=>page.evaluate(()=>window.__rdoPreview.getState());
const shot=name=>page.screenshot({path:out+'/'+name+'.png'});
try{
 await page.goto('http://127.0.0.1:4178');await page.locator('[data-game-ready=true]').waitFor({timeout:120000});
 const spawn=(await state()).player;report.spawn=spawn;
 const before=await state();await page.keyboard.down('e');await page.waitForTimeout(1200);await page.keyboard.up('e');report.rotated=await state();assert.ok(Math.abs(report.rotated.cameraPosition.x-before.cameraPosition.x)>1);
 await page.keyboard.press('0');await page.waitForTimeout(400);
 const clickTarget={...spawn,x:spawn.x+2.5};const screen=await page.evaluate(p=>window.__rdoPreview.project(p),clickTarget);await page.mouse.click(screen.x,screen.y);await page.waitForTimeout(1600);report.clicked=await state();assert.ok(report.clicked.player.x>spawn.x+1,'left click walked');
 await page.mouse.click(720,480,{button:'right'});assert.equal(await page.locator('.rdo-context').count(),1);await page.getByRole('button',{name:'Schließen',exact:true}).click();assert.equal(await page.locator('.rdo-context').count(),0);
 const b=await state();await page.mouse.move(720,450);await page.mouse.down({button:'right'});await page.mouse.move(840,450,{steps:6});await page.mouse.up({button:'right'});assert.equal(await page.locator('.rdo-context').count(),0);report.dragged=await state();assert.ok(Math.abs(report.dragged.cameraPosition.x-b.cameraPosition.x)>1);await page.keyboard.press('0');
 const bank=await page.evaluate(()=>{const a=window.__rdoPreview;let p={x:-302.4235,y:116.8,z:-785.18};p.y=a.sampleGround(p.x,p.z,p.y);const stages=[];for(let z=-784.9;z<=-773;z+=.2){const r=a.probeMove(p,{...p,z});stages.push(r);if(!r.allowed)break;p=r.position;}return {stages,end:p};});report.bank=bank;assert.ok(bank.end.z>-774,`bank entry failed ${JSON.stringify(bank.stages.at(-1))}`);assert.ok(bank.end.y>117.8);
 const returnTrip=await page.evaluate(p=>{const a=window.__rdoPreview;const r=a.probeMove(p,{...p,z:-785.18});a.teleport(p);return r;},bank.end);report.bankExit=returnTrip;assert.equal(returnTrip.allowed,true);
 await page.waitForTimeout(1500);await shot('bank-interior');
 await page.evaluate(()=>window.__rdoPreview.teleport({x:-302.4235,y:116.77,z:-785.18}));await page.waitForTimeout(500);
 const bankTarget=await page.evaluate(()=>window.__rdoPreview.project({x:-302.4235,y:117.82,z:-777}));await page.mouse.click(bankTarget.x,bankTarget.y);
 await page.waitForTimeout(3200);report.bankClicked=await state();assert.ok(report.bankClicked.player.z>-778,'click climbs bank ramp');
 await page.keyboard.down('w');await page.waitForTimeout(2300);await page.keyboard.up('w');report.bankWalkExit=await state();assert.ok(report.bankWalkExit.player.z<-784,'keyboard exits bank');
 await page.evaluate(()=>window.__rdoPreview.teleport({x:-309.1668,y:116.8,z:-791.5}));await page.waitForTimeout(800);await page.keyboard.press('f');await page.getByRole('dialog',{name:'Valentine Saloon – Darts-Übung'}).waitFor();await shot('darts-desktop');
 const desktopBoard=await page.locator('.saloon-darts__board').boundingBox();assert.ok(desktopBoard.width>=300,'desktop target remains usable');
 const frozen=(await state()).player;await page.keyboard.down('w');await page.waitForTimeout(450);await page.keyboard.up('w');assert.deepEqual((await state()).player,frozen,'darts captures movement');
 for(let i=0;i<6;i++){await page.keyboard.press('Space');await page.waitForTimeout(400);}
 assert.equal(await page.locator('.saloon-darts__throw--done').count(),6);assert.equal(await page.locator('.saloon-darts [data-action=throw]').isDisabled(),true);report.dartsTotal=await page.locator('.saloon-darts__total').textContent();await shot('darts-results');
 await page.getByRole('button',{name:'Neue Runde',exact:true}).click();assert.equal(await page.locator('.saloon-darts__throw--done').count(),0);
 await page.setViewportSize({width:390,height:844});await shot('darts-mobile');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 const mobileDialog=await page.locator('.saloon-darts').boundingBox(),mobileBoard=await page.locator('.saloon-darts__board').boundingBox();assert.ok(mobileDialog.width>=389 && mobileDialog.x===0);assert.ok(mobileBoard.width>=240);
 await page.keyboard.press('Escape');assert.equal(await page.locator('.saloon-darts').count(),0);await page.keyboard.press('f');assert.equal(await page.locator('.saloon-darts').count(),1);await page.keyboard.press('Escape');
 report.passed=report.errors.length===0;
}catch(e){report.failure=String(e);report.passed=false;await shot('failure');}finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify({passed:report.passed,failure:report.failure,errors:report.errors}));if(!report.passed)process.exitCode=1;
