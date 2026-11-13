import{chromium}from'playwright';import{mkdir,readFile,writeFile}from'node:fs/promises';import assert from'node:assert/strict';import{stableMapPreview}from'./lib/stable-map-preview.mjs';
const out='data/runtime/valentine/access-2026-10-29/cinema';await mkdir(out,{recursive:true});const video=await readFile('data/runtime/valentine/access-2026-10-29/projection-test.webm');
const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:1200,height:850}}),report={errors:[],scope:'Own generated test video decoded by real HTMLVideoElement and projected on the actual cloth; dialog close/reopen preserves playback; room exit releases media. Does not claim external YouTube/Discord playback.'};await stableMapPreview(page);page.on('pageerror',e=>report.errors.push(e.message));
try{
 await page.route('https://media.example.test/projection.webm',route=>route.fulfill({contentType:'video/webm',body:video}));
 await page.goto('http://127.0.0.1:4178/map-preview.html');await page.locator('[data-game-ready=true]').waitFor({timeout:90000});
 await page.evaluate(async()=>{const a=window.__rdoPreview,b=a.getBuildingLayouts().find(b=>b.id==='val-07-magiclantern-ext'),c=b.floors[0].layout,p=b.actions[0].interactionPosition,dx=p.x-c.x,dz=p.z-c.z;a.teleport({x:c.x+dx*Math.cos(c.yaw)+dz*Math.sin(c.yaw),y:c.floorY,z:c.z-dx*Math.sin(c.yaw)+dz*Math.cos(c.yaw)});await a.waitForChunks();});
 await page.keyboard.press('f');await page.getByRole('dialog',{name:'Wanderkino · Magic Lantern',exact:true}).waitFor({timeout:10000});
 await page.getByLabel('Video-Webadresse (HTTPS):',{exact:true}).fill('https://media.example.test/projection.webm');await page.getByRole('button',{name:'Video auf die Leinwand projizieren',exact:false}).click();
 await page.waitForFunction(()=>{const v=document.querySelector('video');return v&&v.readyState>=2&&v.currentTime>.3;},undefined,{timeout:30000});
 const handle=await page.locator('video').elementHandle();report.dialogTime=await handle.evaluate(v=>v.currentTime);
 await page.getByRole('button',{name:'Zurück zum Raum',exact:true}).click();
 await page.waitForFunction(()=>{const p=document.querySelector('[data-cinema-projection]');return p&&!p.hidden&&p.style.transform.startsWith('matrix(');});await page.waitForTimeout(1800);
 report.projected=await page.locator('[data-cinema-projection]').evaluate(el=>({rect:el.getBoundingClientRect().toJSON(),transform:el.style.transform,hidden:el.hidden}));
 report.roomTime=await handle.evaluate(v=>v.currentTime);assert.ok(report.roomTime>report.dialogTime,'Video must keep playing after selection closes.');assert.equal(report.projected.hidden,false);assert.ok(report.projected.rect.height>=199);await page.screenshot({path:out+'/playing-on-screen.png'});
 await page.keyboard.press('f');await page.getByRole('dialog',{name:'Wanderkino · Magic Lantern',exact:true}).waitFor({timeout:10000});assert.equal(await handle.evaluate(v=>v===document.querySelector('video')),true,'Selection must keep the same media element.');await page.keyboard.press('Escape');await page.getByRole('dialog',{name:'Wanderkino · Magic Lantern',exact:true}).waitFor({state:'hidden'});assert.equal(await handle.evaluate(v=>v===document.querySelector('video')&&!v.paused),true,'Escape must close selection while retaining the playing film.');report.escapePreservesPlayback=true;
 await page.evaluate(()=>{const a=window.__rdoPreview,p={x:-353,z:-714};a.teleport({...p,y:a.sampleGround(p.x,p.z)});});await page.waitForFunction(()=>document.querySelector('video')===null);
 report.releasedOnExit=true;assert.deepEqual(report.errors,[]);report.passed=true;
}catch(error){report.failure=String(error);report.passed=false;await page.screenshot({path:out+'/failure.png'}).catch(()=>{});}
finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();}console.log(JSON.stringify(report));if(!report.passed)process.exitCode=1;
