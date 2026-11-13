/** Correct registered authored loft roles without changing playable walls or fixture hulls. */
import{readFile,writeFile,mkdir}from'node:fs/promises';import{resolve}from'node:path';import{createHash}from'node:crypto';
const out='data/runtime/valentine/access-2026-10-29/interior-role-audit',live='data/runtime/valentine/verified-scene';await mkdir(out,{recursive:true});
const definitions={'val-01-aucbarns-barn2':{'hay-bales-row-1':'hay-stack','hay-bales-row-2':'hay-stack','loft-hatch':'floor-hatch'},'val-01-aucbarns-barn3':{'straw-bale-cluster':'hay-stack','saddle-rack':'saddle-rack'}};
const sha=b=>createHash('sha256').update(b).digest('hex'),hull=f=>({position:f.position,collision:f.collision,height:f.size.y,x:Math.abs(f.size.x*Math.cos(f.yaw??0))+Math.abs(f.size.z*Math.sin(f.yaw??0)),z:Math.abs(f.size.x*Math.sin(f.yaw??0))+Math.abs(f.size.z*Math.cos(f.yaw??0))});
const report={classification:'authored-gameplay',note:'Existing own loft fixture intentions corrected. Source photos guide ground-floor materials only; no original upper-floor layout, furniture model or source archive identity claimed.',rooms:[],textures:[]};
for(const[id,kinds]of Object.entries(definitions)){
 const file=`data/reference/valentine/buildings/${id}/floors/upper.json`,bytes=await readFile(file),d=JSON.parse(bytes),c=d.layout;await writeFile(`${out}/${id}-upper-before.json`,bytes,{flag:'wx'}).catch(e=>{if(e.code!=='EEXIST')throw e;});
 const b=JSON.parse(await readFile(`data/reference/valentine/buildings/${id}/building.json`));if(!b.interior.floorDefinitions.some(f=>f.file==='floors/upper.json'))throw new Error('Upper floor is not registered: '+id);
 const original=JSON.parse(await readFile(`${out}/${id}-upper-before.json`)),geometry=x=>JSON.stringify(Object.fromEntries(Object.entries(x).filter(([key])=>!['fixtures','appearance'].includes(key))));if(geometry(c)!==geometry(original.layout))throw new Error('Room geometry changed: '+id);
 for(const[fixtureId,kind]of Object.entries(kinds)){
  const f=c.fixtures.find(f=>f.id===fixtureId),old=original.layout.fixtures.find(f=>f.id===fixtureId);if(!f||!old)throw new Error('Missing fixture '+fixtureId);f.kind=kind;
  if(kind==='document-shelf'&&f.size.x<f.size.z){[f.size.x,f.size.z]=[f.size.z,f.size.x];f.yaw=Math.PI/2;}
  if(kind==='floor-hatch')f.size.y=.04;
  const a=hull(old),b=hull(f);if(f.collision&&(JSON.stringify(a.position)!==JSON.stringify(b.position)||a.height!==b.height||Math.abs(a.x-b.x)>1e-8||Math.abs(a.z-b.z)>1e-8))throw new Error('Solid fixture changed: '+fixtureId);
 }
 c.appearance??={};c.appearance.textures??={};const t=c.appearance.textures;
 if(id!=='station'){
  const timber='interiors/authored-reference/textures/val_sal2_woodplank03_ab.png';t.wood={url:timber,repeat:[2,1]};t.furnitureWood={url:timber,repeat:[2,1]};t.wallpaper={url:timber,repeat:[3,1]};t.hay={url:'textures/terrain/hea_straw_02b_abte.png',repeat:[2,2]};
 }
 for(const[url]of new Map(Object.values(t).map(x=>[x.url,true]))){const b=await readFile(resolve(live,url));if(!report.textures.some(x=>x.url===url))report.textures.push({url,sha256:sha(b)});}
 d.furnitureRepair={classification:'authored-gameplay',generator:'scripts/repair-loft-storage.mjs',note:'Correct existing authored storage roles; original upper-floor arrangement and furniture are unverified. Existing room, stairs, floor holes and four solid fixture hulls retained. Closed noninteractive hatch is shallow decoration, not a new opening.'};
 await writeFile(file,JSON.stringify(d,null,2)+'\n');report.rooms.push({id,file,fixtures:Object.keys(kinds),roomGeometryUnchanged:true,solidFixtureHullsUnchanged:c.fixtures.filter(f=>f.collision).length});
}
await writeFile(out+'/repair-report.json',JSON.stringify(report,null,2));console.log(JSON.stringify({rooms:report.rooms.length,fixtures:report.rooms.reduce((n,r)=>n+r.fixtures.length,0),solidHulls:report.rooms.reduce((n,r)=>n+r.solidFixtureHullsUnchanged,0),textures:report.textures.length}));
