// Synthetic triangle prism only tests the GLB renderer; never a delivered player/horse asset.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const positions=new Float32Array([-.4,-1,0,.4,-1,0,0,1,0,0,0,.5]);
const indices=new Uint16Array([0,1,2,0,3,1,1,3,2,2,3,0]);
const bin=Buffer.concat([Buffer.from(positions.buffer),Buffer.from(indices.buffer)]);
const json=Buffer.from(JSON.stringify({asset:{version:'2.0'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],meshes:[{primitives:[{attributes:{POSITION:0},indices:1,material:0}]}],materials:[{pbrMetallicRoughness:{baseColorFactor:[.5,.25,.1,1],metallicFactor:0,roughnessFactor:.7},doubleSided:true}],buffers:[{byteLength:bin.length}],bufferViews:[{buffer:0,byteOffset:0,byteLength:positions.byteLength,target:34962},{buffer:0,byteOffset:positions.byteLength,byteLength:indices.byteLength,target:34963}],accessors:[{bufferView:0,componentType:5126,count:4,type:'VEC3',min:[-.4,-1,0],max:[.4,1,.5]},{bufferView:1,componentType:5123,count:12,type:'SCALAR'}]}));
const padded=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]),header=Buffer.alloc(20),binHeader=Buffer.alloc(8);
header.writeUInt32LE(0x46546c67);header.writeUInt32LE(2,4);header.writeUInt32LE(28+padded.length+bin.length,8);header.writeUInt32LE(padded.length,12);header.writeUInt32LE(0x4e4f534a,16);binHeader.writeUInt32LE(bin.length);binHeader.writeUInt32LE(0x004e4942,4);
const glb=Buffer.concat([header,padded,binHeader,bin]);
const browser=await chromium.launch();
try{
 const page=await browser.newPage({viewport:{width:1440,height:1050},reducedMotion:'no-preference'});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',r=>r.fulfill({status:r.request().url().includes('capabilities')?200:401,contentType:'application/json',body:r.request().url().includes('capabilities')?'{}':'{"error":"sign_in_required"}'}));
 await page.route('**/runtime/player-models/**',r=>r.fulfill(/(cowboy|horse)-0[12]\/model.glb$/.test(r.request().url())?{status:200,contentType:'model/gltf-binary',body:glb}:{status:404,body:'Missing fixture'}));
 await page.goto(process.env.ACCOUNT_UI_URL??'http://127.0.0.1:4180/');await page.evaluate(()=>localStorage.clear());await page.reload();
 await page.locator('[data-action=character]').first().click();
 const first=page.locator('[data-model-id=cowboy-01]'),second=page.locator('[data-model-id=cowboy-02]');
 await page.waitForFunction(()=>document.querySelector('[data-model-id=cowboy-02]')?.dataset.available==='true');
 await first.click();await first.scrollIntoViewIfNeeded();
 await page.waitForFunction(()=>document.querySelector('[data-model-id=cowboy-01]')?.dataset.rotation!==undefined);
 assert.ok(await first.locator('.app-model-preview').evaluate(e=>e.clientWidth>30&&e.clientHeight>30),'the preview must have a real drawable area');
 const firstAngle=await first.getAttribute('data-rotation'),staticAngle=await second.getAttribute('data-rotation');await page.waitForTimeout(400);
 assert.notEqual(await first.getAttribute('data-rotation'),firstAngle);assert.equal(await second.getAttribute('data-rotation'),staticAngle);
 await second.click();const stopped=await first.getAttribute('data-rotation');await page.waitForTimeout(400);assert.equal(await first.getAttribute('data-rotation'),stopped);
 assert.equal(await second.getAttribute('aria-pressed'),'true');assert.equal(await first.getAttribute('aria-pressed'),'false');assert.equal(await second.evaluate(e=>getComputedStyle(e).borderTopColor),'rgb(166, 28, 28)');
 assert.equal(await page.locator('[data-model-id=cowboy-03]').isDisabled(),true);
 await page.emulateMedia({reducedMotion:'reduce'});await page.reload();await page.locator('[data-action=character]').first().click();
 await page.waitForFunction(()=>document.querySelector('[data-model-id=cowboy-02]')?.dataset.rotation!==undefined);
 const still=await second.getAttribute('data-rotation');await page.waitForTimeout(300);assert.equal(await second.getAttribute('data-rotation'),still);assert.equal(await second.getAttribute('aria-pressed'),'true');
 const motion=page.locator('[data-model-motion=characters]');
 assert.equal(await motion.getAttribute('aria-pressed'),'false');await motion.click();await second.scrollIntoViewIfNeeded();
 const restarted=await second.getAttribute('data-rotation');await page.waitForTimeout(400);assert.notEqual(await second.getAttribute('data-rotation'),restarted,'explicit preview start works even with reduced motion');
 await motion.click();const paused=await second.getAttribute('data-rotation');await page.waitForTimeout(300);assert.equal(await second.getAttribute('data-rotation'),paused);
 await page.locator('[data-action=modes]').first().click();assert.equal(await page.locator('.app-model-canvas').count(),0);assert.deepEqual(errors,[]);
 console.log('Real GLB loader with synthetic fixture: selection red; only selected rotates; missing disabled; preference restored; reduced motion; teardown: PASS');
}finally{await browser.close();}
