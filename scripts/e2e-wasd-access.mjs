import{walkKeys}from'./lib/wasd-input-driver.mjs';
import{chromium}from'playwright';import{mkdir,readFile,writeFile}from'node:fs/promises';import{stableMapPreview}from'./lib/stable-map-preview.mjs';
const filterPrefix=process.env.RDO_ACCESS_PREFIX??'',out=process.env.RDO_ACCESS_OUTPUT??('data/runtime/valentine/access-2026-10-29/wasd-centerline'+(filterPrefix?'-'+filterPrefix.replace(/[^a-z0-9-]/gi,'-'):process.argv.length>2?'-'+process.argv.slice(2).join('-'):'')+(process.env.RDO_ACCESS_FLIGHT?'-'+process.env.RDO_ACCESS_FLIGHT:''));await mkdir(out,{recursive:true});
const ids=process.argv.slice(2),registry=JSON.parse(await readFile('data/reference/valentine/buildings/registry.json','utf8')),cases=[];
const world=(c,p)=>{const dx=p.x-c.x,dz=p.z-c.z,co=Math.cos(c.yaw??0),si=Math.sin(c.yaw??0);return{x:c.x+dx*co+dz*si,y:p.y,z:c.z-dx*si+dz*co};};
for(const ref of registry.buildings){if(ids.length&&!ids.includes(ref.id)||filterPrefix&&!ref.id.startsWith(filterPrefix))continue;const b=JSON.parse(await readFile('data/reference/valentine/buildings/'+ref.file,'utf8'));for(const f of b.interior.floorDefinitions){const c=JSON.parse(await readFile('data/reference/valentine/buildings/'+ref.id+'/'+f.file,'utf8')).layout;if(c.exteriorEntrance===false)continue;
 const flights=c.porch?.stairs??[{id:'main',from:{x:c.doorX,y:c.rampLow,z:c.rampStart},to:{x:c.doorX,y:c.floorY,z:c.front}}];
 for(const stair of flights){if(process.env.RDO_ACCESS_FLIGHT&&process.env.RDO_ACCESS_FLIGHT!==stair.id)continue;const dx=stair.to.x-stair.from.x,dz=stair.to.z-stair.from.z,l=Math.hypot(dx,dz),align=c.porch&&(c.porch.z-c.front)*c.frontDirection>.85?[{x:c.doorX,y:c.floorY,z:c.porch.z}]:[];cases.push({id:ref.id,stair:stair.id,floorY:c.floorY,points:[{...stair.from,x:stair.from.x-dx/l*2,z:stair.from.z-dz/l*2},stair.from,{...stair.to,x:stair.to.x+dx/l*.25,z:stair.to.z+dz/l*.25},...align,{x:c.doorX,y:c.floorY,z:c.front+c.frontDirection*.85},{x:c.doorX,y:c.floorY,z:c.front-c.frontDirection*1.1}].map(p=>world(c,p))});}
}}
const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:640,height:480}}),report={at:new Date().toISOString(),errors:[],cases:[],scope:'One initial relocation per flight to actual terrain 2m before stairs; guarded browser WASD events through flight, porch, door and reverse, with frame-side key release at the goal. No movement/height/context mutation afterwards.'};await stableMapPreview(page);page.on('pageerror',e=>report.errors.push(e.message));
// Dispatch through the normal guarded window input listeners atomically. Slow
// CDP round trips otherwise leave stale keys down for several rendered frames.
let held=new Set();async function keys(next){await page.evaluate(({previous,next})=>{for(const key of previous)if(!next.includes(key))window.dispatchEvent(new KeyboardEvent('keyup',{key,code:'Key'+key.toUpperCase(),bubbles:true}));for(const key of next)if(!previous.includes(key))window.dispatchEvent(new KeyboardEvent('keydown',{key,code:'Key'+key.toUpperCase(),bubbles:true}));},{previous:[...held],next:[...next]});held=next;}
const walk=target=>walkKeys(page,target);

try{
 await page.goto(process.env.RDO_TEST_URL??'http://127.0.0.1:4178/map-preview.html');await page.locator('[data-game-ready=true]').waitFor({timeout:90000});
 for(const test of cases){const result={id:test.id,stair:test.stair,points:test.points};report.cases.push(result);
  try{
   await keys(new Set());await page.evaluate(async test=>{const a=window.__rdoPreview,p=test.points[0];a.teleport({...p,y:a.sampleGround(p.x,p.z)});await a.waitForChunks();},test);await page.keyboard.press('0');await page.waitForTimeout(500);
   for(const point of test.points.slice(1))await walk(point);await page.waitForTimeout(250);result.inside=await page.evaluate(()=>window.__rdoPreview.getState());
   if(result.inside.context.mode!=='indoor'||result.inside.context.buildingId!==test.id||Math.abs(result.inside.player.y-test.floorY)>.15)throw new Error('Incorrect inside context/support');
   await page.screenshot({path:`${out}/${test.id}-${test.stair}-inside.png`});
   for(const point of [...test.points].reverse().slice(1))await walk(point);await page.waitForTimeout(250);result.outside=await page.evaluate(()=>window.__rdoPreview.getState());if(result.outside.context.mode==='indoor')throw new Error('Did not exit');result.passed=true;
  }catch(error){result.passed=false;result.failure=String(error);await keys(new Set());await page.screenshot({path:`${out}/${test.id}-${test.stair}-failure.png`});}
  await writeFile(out+'/progress.json',JSON.stringify(report,null,2));console.log(JSON.stringify({id:result.id,stair:result.stair,passed:result.passed,failure:result.failure}));
 }
 report.passed=!report.errors.length&&report.cases.every(c=>c.passed);
}catch(error){report.failure=String(error);report.passed=false;}finally{await keys(new Set()).catch(()=>{});await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();}console.log(JSON.stringify({passed:report.passed,cases:report.cases.length,errors:report.errors}));if(!report.passed)process.exitCode=1;
