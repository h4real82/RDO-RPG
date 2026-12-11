import assert from 'node:assert/strict';import {chromium} from 'playwright';import {readFile,mkdir,writeFile} from 'node:fs/promises';

const out='data/runtime/valentine/test-artifacts/porch-revision';await mkdir(out,{recursive:true});

const c=JSON.parse(await readFile('data/reference/valentine/buildings/smithfields-saloon/floors/ground.json','utf8')).layout;

const bank=JSON.parse(await readFile('data/reference/valentine/buildings/bank/floors/ground.json','utf8')).layout;

const action=JSON.parse(await readFile('data/reference/valentine/buildings/smithfields-saloon/building.json','utf8')).actions[0];

const world=(p,room=c)=>{const x=p.x-room.x,z=p.z-room.z;return {x:room.x+x*Math.cos(room.yaw)+z*Math.sin(room.yaw),y:p.y,z:room.z-x*Math.sin(room.yaw)+z*Math.cos(room.yaw)};};

const browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1440,height:960}}),report={at:new Date().toISOString(),errors:[],stairs:[]};

page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});const state=()=>page.evaluate(()=>window.__rdoPreview.getState());

const relocate=async p=>{await page.evaluate(p=>window.__rdoPreview.teleport(p),p);await page.waitForTimeout(1500);};

const click=async p=>{const point=await page.evaluate(p=>window.__rdoPreview.project(p),p);await page.mouse.click(point.x,point.y);};

try {

 await page.goto('http://127.0.0.1:4178/?view=app-concept');await page.getByRole('button',{name:'Solo-Vorschau starten',exact:true}).click();await page.locator('[data-game-ready=true]').waitFor({timeout:120000});

 assert.equal(await page.getByRole('button',{name:'Saloon-Darts spielen',exact:true}).isVisible(),false);await page.keyboard.press('f');assert.equal(await page.locator('.saloon-darts').count(),0);

 await page.screenshot({path:out+'/outside-daylight.png'});

 for(const stair of c.porch.stairs){

  const from=world(stair.from),top=world({...stair.to,x:stair.to.x+(stair.to.x-stair.from.x)*.2,z:stair.to.z+(stair.to.z-stair.from.z)*.2});

  const probe=await page.evaluate(({from,top})=>window.__rdoPreview.probeMove(from,top),{from,top});report.stairs.push({id:stair.id,probe});assert.equal(probe.allowed,true,`stair ${stair.id} reaches veranda`);assert.ok(Math.abs(probe.position.y-c.floorY)<.12);

  await relocate(from);report.stairs.at(-1).before=await state();await click(top);report.stairs.at(-1).afterClick=await state();await page.waitForFunction(p=>Math.hypot(window.__rdoPreview.getState().player.x-p.x,window.__rdoPreview.getState().player.z-p.z)<.25,top,{timeout:10000});

  assert.notEqual((await state()).context.mode,'indoor');assert.ok(Math.abs((await state()).player.y-c.floorY)<.12);assert.equal(await page.getByRole('button',{name:'Saloon-Darts spielen',exact:true}).isVisible(),false);

  await page.screenshot({path:out+`/veranda-${stair.id}.png`});

 }

 const porch=world({x:c.doorX,y:c.floorY,z:c.front+.6}),inside=world({x:c.doorX,y:c.floorY,z:c.front-2});

 await relocate(porch);await click(inside);await page.waitForFunction(()=>window.__rdoPreview.getState().context.mode==='indoor');assert.equal(await page.getByRole('button',{name:'Saloon-Darts spielen',exact:true}).isVisible(),false);

 report.visuals=await page.evaluate(()=>window.__rdoPreview.getInteriorVisuals());const visuals=report.visuals.find(room=>room.room==='smithfields-saloon/ground');assert.equal(visuals.models.length,1);assert.ok(visuals.models.some(url=>url.endsWith('bar-v3.glb')));assert.ok(visuals.texturedMeshes>30);assert.deepEqual(visuals.missing,[]);
 await page.screenshot({path:out+'/interior-entry.png'});

 const waypoint=world({x:c.x+4.15,y:c.floorY,z:c.z+5.5});await click(waypoint);await page.waitForFunction(p=>Math.hypot(window.__rdoPreview.getState().player.x-p.x,window.__rdoPreview.getState().player.z-p.z)<.25,waypoint,{timeout:12000});

 const stand=world(action.interactionPosition);await click(stand);await page.waitForFunction(p=>Math.hypot(window.__rdoPreview.getState().player.x-p.x,window.__rdoPreview.getState().player.z-p.z)<.25,stand,{timeout:12000});

 const button=page.getByRole('button',{name:'Saloon-Darts spielen',exact:true});await button.waitFor({state:'visible'});const rect=await button.boundingBox(),board=await page.evaluate(p=>window.__rdoPreview.project(p),world(action.position));

 const hud=await page.locator('aside[data-interior=true]').boundingBox();assert.ok(!hud || rect.y+rect.height<hud.y || rect.x>hud.x+hud.width || rect.x+rect.width<hud.x,'prompt clear of HUD');
 assert.ok(rect.y+rect.height<board.y-10,'prompt above rather than covering board');assert.ok(rect.x>board.x+10 || rect.x+rect.width<board.x-10,'prompt diagonally offset');

 await page.screenshot({path:out+'/interior-darts-near.png'});await button.click();await page.locator('.saloon-darts').waitFor();await page.keyboard.press('Space');assert.equal(await page.locator('.saloon-darts__throw--done').count(),1);await page.keyboard.press('Escape');

 await page.keyboard.down('e');await page.waitForTimeout(800);await page.keyboard.up('e');await page.screenshot({path:out+'/interior-rotated.png'});

 await page.setViewportSize({width:430,height:900});await page.waitForTimeout(450);await page.screenshot({path:out+'/interior-mobile.png'});

 await page.setViewportSize({width:1440,height:960});await page.keyboard.press('0');await page.waitForTimeout(800);

 const exitWaypoint=world({x:c.x+4.15,y:c.floorY,z:c.z+5.5});await click(exitWaypoint);await page.waitForFunction(p=>Math.hypot(window.__rdoPreview.getState().player.x-p.x,window.__rdoPreview.getState().player.z-p.z)<.25,exitWaypoint,{timeout:12000});

 const exitInside=world({x:c.doorX,y:c.floorY,z:c.front-1});await click(exitInside);await page.waitForFunction(p=>Math.hypot(window.__rdoPreview.getState().player.x-p.x,window.__rdoPreview.getState().player.z-p.z)<.25,exitInside,{timeout:12000});

 await page.getByRole('button',{name:'Gebäude verlassen',exact:true}).click();await page.waitForFunction(()=>window.__rdoPreview.getState().context.mode!=='indoor');assert.ok((await state()).visibleSources>0);report.mouseExit=true;

 report.final=await state();report.passed=report.errors.length===0;

}catch(error){report.failure=String(error);report.state=await state().catch(()=>null);report.recovery=await page.evaluate(()=>window.__rdoPreview.getRecoveryState()).catch(()=>null);report.passed=false;await page.screenshot({path:out+'/failure.png'});}finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();}

console.log(JSON.stringify(report));if(!report.passed)process.exitCode=1;

