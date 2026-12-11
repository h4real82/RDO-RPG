import{readFile,mkdir,writeFile}from'node:fs/promises';import{chromium}from'playwright';
import{stableMapPreview}from'./lib/stable-map-preview.mjs';
const stage=process.argv[2]??'before',out='data/runtime/valentine/access-2026-10-29';await mkdir(out,{recursive:true});
const registry=JSON.parse(await readFile('data/reference/valentine/buildings/registry.json','utf8')),cases=[];
const world=(c,p)=>{const dx=p.x-c.x,dz=p.z-c.z,co=Math.cos(c.yaw??0),si=Math.sin(c.yaw??0);return{x:c.x+dx*co+dz*si,y:p.y,z:c.z-dx*si+dz*co};};
for(const ref of registry.buildings){const b=JSON.parse(await readFile('data/reference/valentine/buildings/'+ref.file,'utf8'));for(const f of b.interior.floorDefinitions){const c=JSON.parse(await readFile('data/reference/valentine/buildings/'+ref.id+'/'+f.file,'utf8')).layout;if(c.exteriorEntrance===false)continue;
 const stairs=c.porch?.stairs??[{id:'main',width:c.doorWidth,from:{x:c.doorX,y:c.rampLow,z:c.rampStart},to:{x:c.doorX,y:c.floorY,z:c.front}}];
 for(const stair of stairs)for(const lateral of [-.8,-.4,0,.4,.8]){
  const dx=stair.to.x-stair.from.x,dz=stair.to.z-stair.from.z,l=Math.hypot(dx,dz),offset=Math.min(stair.width/2-.3,.8)*lateral/.8;
  const shift=(p,along=0)=>({...p,x:p.x-dz/l*offset+dx/l*along,z:p.z+dx/l*offset+dz/l*along});
  const points=[shift(stair.from,-2),shift(stair.from),shift(stair.to,.25),{x:c.doorX,y:c.floorY,z:c.front+c.frontDirection*.3},{x:c.doorX,y:c.floorY,z:c.front-c.frontDirection*.9}].map(p=>world(c,p));
  cases.push({building:ref.id,floor:f.id,stair:stair.id,lateral,points});
 }
}}
const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:1200,height:850}}),report={stage,cases:[],errors:[],scope:'0.08m continuous movement probes from actual terrain 2m before every access flight at five lateral positions, through porch and doorway. No height relocation onto ramp.'};page.on('pageerror',e=>report.errors.push(e.message));
await stableMapPreview(page);
try{
 await page.goto('http://127.0.0.1:4178/map-preview.html');await page.locator('[data-game-ready=true]').waitFor({timeout:90000});await page.evaluate(()=>window.__rdoPreview.waitForChunks());
 if(stage==='before'){await page.mouse.wheel(0,10000);await page.waitForTimeout(1500);await page.screenshot({path:out+'/zoom-before.png'});await page.keyboard.press('0');}
 report.cases=await page.evaluate(cases=>{
  const a=window.__rdoPreview;
  return cases.map(test=>{
   let from={...test.points[0],y:a.sampleGround(test.points[0].x,test.points[0].z)},failure;const initial={...from},landings=[];
   if(!Number.isFinite(from.y))return{...test,passed:false,failure:{reason:'initial terrain absent',from}};
   for(let leg=1;leg<test.points.length&&!failure;leg++){
    const target=test.points[leg],start={...from},steps=Math.ceil(Math.hypot(target.x-start.x,target.z-start.z)/.08);
    for(let step=1;step<=steps;step++){
     const p={x:start.x+(target.x-start.x)*step/steps,y:from.y,z:start.z+(target.z-start.z)*step/steps},probe=a.probeMove(from,p);
     if(!probe.allowed){failure={leg,step,from,to:p,probe,unrestrictedHeight:a.sampleGround(p.x,p.z)};break;}
     from=probe.position;
    }
    landings.push({...from});
   }
   return{...test,passed:!failure&&Math.abs(from.y-test.points.at(-1).y)<.15,initial,landings,arrived:from,failure};
  });
 },cases);
 report.passed=!report.errors.length&&report.cases.every(c=>c.passed);
}catch(error){report.failure=String(error);report.passed=false;}
finally{await writeFile(out+'/'+stage+'.json',JSON.stringify(report,null,2));await browser.close();}
const failed=report.cases.filter(c=>!c.passed);console.log(JSON.stringify({stage,passed:report.passed,cases:report.cases.length,failed:failed.length,buildings:[...new Set(failed.map(c=>c.building))],failure:report.failure,examples:failed.slice(0,8).map(c=>({building:c.building,stair:c.stair,lateral:c.lateral,failure:c.failure}))}));if(!report.passed)process.exitCode=1;
