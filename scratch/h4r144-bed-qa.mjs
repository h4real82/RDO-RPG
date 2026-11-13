import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { walkKeys } from '../scripts/lib/wasd-input-driver.mjs';
const mode = process.argv[2] ?? 'room';
const dir = 'data/runtime/valentine/test-artifacts/h4r-144';
const { layout } = JSON.parse(await readFile('data/reference/valentine/buildings/hotel/floors/ground.json'));
const { layout: upper } = JSON.parse(await readFile('data/reference/valentine/buildings/hotel/floors/upper.json'));
const world = (c, p) => ({ x: c.x + (p.x-c.x)*Math.cos(c.yaw)+(p.z-c.z)*Math.sin(c.yaw), y:p.y,
 z: c.z - (p.x-c.x)*Math.sin(c.yaw)+(p.z-c.z)*Math.cos(c.yaw) });
const west = layout.porch.stairs.find(s=>s.id==='lower-west');
const threshold = layout.porch.stairs.find(s=>s.id==='lobby-threshold');
const stair = layout.stairs[0];
const bed = upper.fixtures.find(f=>f.id==='deluxe-bed');
const floor = (x,z,y=layout.floorY)=>world(y===upper.floorY?upper:layout,{x,y,z});
await mkdir(dir,{recursive:true});
const browser = await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page = await browser.newPage({viewport:{width:880,height:640}});
const report = { mode, steps: [], errors: [] };
page.on('pageerror', error=>report.errors.push(error.message));
await page.routeWebSocket(url=>url.port==='4196', ws=>{const server=ws.connectToServer();server.onMessage(message=>{
  try { if (['update','full-reload','prune'].includes(JSON.parse(String(message)).type)) return; } catch {}
  ws.send(message);
});});
const snap = async name => { await page.screenshot({path:dir+'/final-'+mode+'-'+name+'.png'}); report.steps.push(name); console.log(name); };
const prompt = page.getByRole('button',{name:'Mit der Hotelbesucherin reden',exact:true});
const action = label=>page.getByRole('button',{name:label,exact:true});
const state = ()=>page.evaluate(()=>window.__rdoPreview.getState());
const go = async (...targets)=>{for(const target of targets) await walkKeys(page,{...target,tolerance:.24});};
const open = async label=>{await prompt.click({timeout:45000});await action(label).click();};
const awaitFloor = async (id,floor)=>page.waitForFunction(({id,floor})=>{
  const c=window.__rdoPreview.getState().context; return c.mode==='indoor'&&c.buildingId===id&&c.floorId===floor;
},{id,floor},{timeout:105000});
const privacy=page.locator('.rdo-hotel-privacy');
const where=async p=>page.evaluate(async p=>{const a=window.__rdoPreview;a.teleport({...p,y:a.sampleGround(p.x,p.z)??p.y}); await a.waitForChunks();},p);
try {
 await page.goto('http://127.0.0.1:4196/map-preview.html');
 await page.locator('[data-game-ready=true]').waitFor({timeout:90000});
 if(mode==='road') {
   const street = floor(west.from.x,west.from.z-1.4,west.from.y);
   await where(street);
   await go(world(layout,west.from),world(layout,west.to),world(layout,threshold.from),world(layout,threshold.to),
     floor(layout.doorX,-776.1));
   await awaitFloor('hotel','ground');
   await snap('entered-from-street');
   await go(floor(-322.5,-775),floor(-322.0,-771),floor(-322.0,-765.6),floor(-326.4,-762.9));
 } else {
   await page.evaluate(()=>window.__rdoPreview.teleport({x:-326.85,y:117.1,z:-761.2}));
 }
 await prompt.waitFor({timeout:45000});
 await snap('lobby');
 if(mode==='room'||mode==='road') {
   await open('Gemeinsam aufs Zimmer gehen');
   await awaitFloor('hotel','upper');
   await snap('upstairs');
   await privacy.waitFor({state:'visible',timeout:100000});
   const started = Date.now();
   const pixels = await privacy.evaluate(canvas => {
     const {width,height}=canvas;
     const rgba=canvas.getContext('2d').getImageData(0,0,width,height).data;
     const colors=new Set();
     let covered=0;
     for(let i=0;i<rgba.length;i+=4) {
       if(rgba[i+3]===255) covered++;
       colors.add(rgba[i]+','+rgba[i+1]+','+rgba[i+2]);
     }
     return {width,height,covered,colors:colors.size,cssWidth:canvas.getBoundingClientRect().width,
       cssHeight:canvas.getBoundingClientRect().height, rendering:getComputedStyle(canvas).imageRendering};
   });
   report.pixels=pixels;
   assert.ok(pixels.cssWidth<850 && pixels.cssWidth/pixels.width>17 && pixels.cssHeight/pixels.height>17);
   assert.equal(pixels.covered,pixels.width*pixels.height);
   assert.ok(pixels.colors>12, JSON.stringify(pixels));
   assert.equal(pixels.rendering,'pixelated');
   await page.waitForFunction(()=>window.__rdoPreview.getAvatarState().motion==='sit');
   await snap('seated-mosaic');
   await page.waitForFunction(()=>window.__rdoPreview.getAvatarState().motion==='lie');
   await snap('lying-mosaic');
   await page.getByText('Etwas später …',{exact:true}).waitFor({timeout:18000});
   await snap('time-cut');
   await privacy.waitFor({state:'detached',timeout:45000});
   report.durationMs=Date.now()-started;
   assert.ok(report.durationMs>10000, JSON.stringify(report));
   assert.notEqual((await page.evaluate(()=>window.__rdoPreview.getAvatarState())).motion,'lie');
   const bedPrompt = action('In das Bett steigen');
   await bedPrompt.waitFor({timeout:14000});
   await snap('bed-choice');
   await bedPrompt.click();
   await privacy.waitFor({state:'visible',timeout:18000});
   await page.waitForFunction(()=>window.__rdoPreview.getAvatarState().motion==='sit');
   await page.waitForFunction(()=>window.__rdoPreview.getAvatarState().motion==='lie');
   await page.keyboard.press('Escape');
   await privacy.waitFor({state:'detached',timeout:10000});
   await page.waitForFunction(()=>window.__rdoPreview.getAvatarState().motion==='idle');
   await snap('escape-restores-input');
   await go(floor(-324.05,-762.49,upper.floorY));
   await snap('movement-restored');
   /* const foot= floor(bed.position.x,bed.position.z+bed.size.z/2+.66,upper.floorY);
   await go(floor(-324.05,-762.49,upper.floorY),floor(-317,-762.48,upper.floorY),world(layout,stair.to),
     world(layout,stair.from),floor(-317,-773.45));
   await awaitFloor('hotel','ground');
   await snap('downstairs');
   if(mode==='road') {
     await go(floor(-322,-774.8),floor(layout.doorX,-776.1),world(layout,threshold.to),
       world(layout,threshold.from),world(layout,west.to),world(layout,west.from),floor(west.from.x,west.from.z-1.4,west.from.y));
     assert.notEqual((await state()).context.mode,'indoor');
     await snap('back-on-street');
   }
   */
 } else if(mode==='robbery'||mode==='holdup-visual') {
   const balance=await page.locator('[class*="wallet"]').first().textContent();
   await open('Hotel überfallen');
   await page.locator('.rdo-hotel-caption').filter({hasText:'Hände hoch'}).waitFor({timeout:55000});
   await page.waitForTimeout(700);
   await snap('holdup');
   await page.locator('.rdo-hotel-caption').filter({hasText:'+25 Coins'}).waitFor({timeout:20000});
   await snap('credited');
   assert.notEqual(await page.locator('[class*="wallet"]').first().textContent(),balance);
   if(mode==='robbery') {
   await go({x:-322.7,z:-769.6},{x:-321.7,z:-765.1},{x:-326.85,z:-761.2});
   await prompt.waitFor({timeout:45000});
   await open('Hotel überfallen');
   await page.getByText('Das geht gerade nicht.',{exact:true}).waitFor({timeout:5000});
   await snap('repeat-blocked');
   }
 } else if(mode==='saloon'||mode==='return') {
   await open('Etwas trinken gehen');
   await awaitFloor('smithfields-saloon','ground');
   await snap('saloon-door');
   await page.locator('.rdo-hotel-caption').filter({hasText:'Auf dich, Cowboy'}).waitFor({timeout:65000});
   await snap('bar');
   if(mode==='return') {
     await page.locator('.rdo-hotel-caption').waitFor({state:'detached',timeout:45000});
     await page.evaluate(()=>window.__rdoPreview.teleport({x:-326.85,y:117.1,z:-761.2}));
     await prompt.waitFor({timeout:150000});
     await snap('guest-back-in-lobby');
   }
 }
 assert.deepEqual(report.errors,[]);
 report.passed=true;
} catch (error) {report.failure=String(error);console.error(report.failure);await snap('failed');process.exitCode=1;}
finally {
 try { report.final=await state(); } catch {}
 await writeFile(dir+'/final-'+mode+'.json',JSON.stringify(report,null,2));
 await browser.close();
}
