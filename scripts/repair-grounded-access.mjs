import{readFile,writeFile,mkdir}from'node:fs/promises';import{chromium}from'playwright';
import{stableMapPreview}from'./lib/stable-map-preview.mjs';
const base='data/reference/valentine/buildings/',registry=JSON.parse(await readFile(base+'registry.json','utf8'));
const browser=await chromium.launch({headless:true}),page=await browser.newPage(),changes=[],pending=[];
await stableMapPreview(page);
const world=(c,p)=>{const dx=p.x-c.x,dz=p.z-c.z,co=Math.cos(c.yaw??0),si=Math.sin(c.yaw??0);return{x:c.x+dx*co+dz*si,z:c.z-dx*si+dz*co};};
const sample=async(c,p)=>page.evaluate(p=>window.__rdoPreview.sampleGround(p.x,p.z),world(c,p));
try{
 await page.goto('http://127.0.0.1:4178/map-preview.html');await page.locator('[data-game-ready=true]').waitFor({timeout:90000});await page.evaluate(()=>window.__rdoPreview.waitForChunks());
 for(const ref of registry.buildings){const b=JSON.parse(await readFile(base+ref.file,'utf8'));for(const floor of b.interior.floorDefinitions){const path=base+ref.id+'/'+floor.file,data=JSON.parse(await readFile(path,'utf8')),c=data.layout;if(c.exteriorEntrance===false)continue;
  if(ref.id==='station'){c.doorWidth=Math.max(c.doorWidth,3.2);if(c.porch.depth<3.2){const p=c.porch,oldZ=p.z;p.depth=3.2;p.z=c.front+c.frontDirection*p.depth/2;for(const s of p.stairs){if(s.id==='front')s.to.z=c.front+c.frontDirection*p.depth;else{s.from.z+=p.z-oldZ;s.to.z=p.z;}}}}
  if(ref.id==='smithfields-saloon'){const p=c.porch,s=p.stairs.find(s=>s.id==='west'),minX=p.x-p.width/2+s.width/2+.25;if(s.to.x<minX){const shift=minX-s.to.x;s.to.x+=shift;s.from.x+=shift;}}
  if(ref.id==='bank'){const p=c.porch,s=p.stairs.find(s=>s.id==='west');s.to.x=p.x-p.width/2+s.width/2+.25;s.to.z=p.z;s.from.x=s.to.x;s.from.z=s.to.z+c.frontDirection*3.5;}
  if(ref.id==='hotel'){const p=c.porch;for(const s of p.stairs){if(s.id==='west')s.to.x=p.x-p.width/2+.25;if(s.id==='east')s.to.x=p.x+p.width/2-.25;}}
  const stairs=c.porch?.stairs??[{id:'main',width:c.doorWidth,from:{x:c.doorX,y:c.rampLow,z:c.rampStart},to:{x:c.doorX,y:c.floorY,z:c.front}}];
  for(const stair of stairs){const before={...stair.from},dx=stair.from.x-stair.to.x,dz=stair.from.z-stair.to.z,length=Math.hypot(dx,dz);let solved=false;
   for(let extra=0;extra<=6;extra+=.5){const from={...stair.from,x:stair.to.x+dx/length*(length+extra),z:stair.to.z+dz/length*(length+extra)},y=await sample(c,from);if(!Number.isFinite(y))continue;if(Math.abs(stair.to.y-y)/(length+extra)>.6)continue;
    // Measure each flight at its own actual terrain contact, never reuse the
    // central/front stair's height for side stairs on a sloping street.
    from.y=y-.02;stair.from=from;solved=true;break;
   }
   if(!solved)throw new Error('Cannot ground access: '+ref.id+'/'+stair.id);
   if(!c.porch||stair.id==='front'){c.rampLow=stair.from.y;c.rampStart=stair.from.z;}
   changes.push({building:ref.id,stair:stair.id,before,after:stair.from,worldFoot:world(c,stair.from)});
  }
  data.accessGrounding={...data.accessGrounding,classification:'authored-gameplay',generator:'scripts/repair-grounded-access.mjs',date:new Date().toISOString().slice(0,10),source:'actual promoted terrain triangles sampled independently per flight; max grade0.6'};pending.push([path,data]);
 }}
 // Avoid HMR/navigation while measurements are still running.
 for(const[path,data]of pending)await writeFile(path,JSON.stringify(data,null,2)+'\n');
 await mkdir('data/runtime/valentine/access-2026-10-29',{recursive:true});await writeFile('data/runtime/valentine/access-2026-10-29/grounding.json',JSON.stringify({classification:'authored-gameplay',changes},null,2));
 console.log(JSON.stringify({flights:changes.length,changed:changes.filter(c=>Math.hypot(c.before.x-c.after.x,c.before.z-c.after.z)>.01||Math.abs(c.before.y-c.after.y)>.05)}));
}finally{await browser.close();}
