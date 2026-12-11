/** Preserve supplied albedo bytes; bind them to authored room UVs, not original MLO geometry. */
import{readFile,writeFile,mkdir,copyFile}from'node:fs/promises';import{resolve,dirname}from'node:path';import{createHash}from'node:crypto';
const sourceRoot='D:/Projects/RDO-RPG',out='data/runtime/valentine/access-2026-10-29/interior-materials',live='data/runtime/valentine/verified-scene',base='data/reference/valentine/buildings/';await mkdir(out,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex'),donors=new Map(),entry=(name,repeat,offset)=>({url:'interiors/material-reference/textures/'+name+'.png',...(repeat?{repeat}:{}),...(offset?{offset}:{})});
const recipes={
 doctor:c=>({floor:entry('val_doc_floor01_ab',[c.width/3,c.depth/1.2]),wallpaper:entry('val_doc_wall_plank03_ab'),wood:entry('val_doc_floor02_ab',[1,1]),furnitureWood:entry('val_doc_floor02_ab',[1,1]),counterWood:entry('val_doc_counter01_ab',[.5,1],[0,0]),counterTop:entry('val_doc_counter01_ab',[.5,1],[0,0])}),
 'general-store':c=>({floor:entry('val_doc_floor02_ab',[c.width/3,c.depth/1.2]),wallpaper:entry('val_genstore_counter_01_ab'),wood:entry('val_genstore_counter_01_ab'),furnitureWood:entry('val_genstore_counter_01_ab'),counterWood:entry('val_genstore_counter_02_ab'),counterTop:entry('val_genstore_counter_top01_ab')}),
 station:c=>({floor:entry('val_depot_fl_lino02_ab',[c.width/3,c.depth/3]),wallpaper:entry('val_depot_iw_panel05_ab'),wood:entry('val_depot_iw_planks01_ab'),furnitureWood:entry('val_depot_iw_planks01_ab'),counterWood:entry('val_depot_cs_counter03_ab'),counterTop:entry('val_depot_cs_counter04_ab')}),
};
const report={classification:'source-texture-reuse-on-authored-geometry',scope:'Photo-guided material character; own UV bindings/repeats and simplifications, no original MLO layout/UV or archive path claim. Store floor borrows doctor boards; store wall borrows counter wood. Doctor counter uses the left wood portion of its supplied atlas, avoiding the marble area.',rooms:[],donors:[]};
for(const[id,recipe]of Object.entries(recipes)){
 const file=base+id+'/floors/ground.json',bytes=await readFile(file),d=JSON.parse(bytes),c=d.layout;await writeFile(out+'/'+id+'-before.json',bytes,{flag:'wx'}).catch(e=>{if(e.code!=='EEXIST')throw e;});
 const original=JSON.parse(await readFile(out+'/'+id+'-before.json')),geometry=x=>JSON.stringify(Object.fromEntries(Object.entries(x).filter(([k])=>k!=='appearance')));if(geometry(c)!==geometry(original.layout))throw new Error('Gameplay geometry changed: '+id);
 const reference=JSON.parse(await readFile(base+id+'/interior-photo-evidence-2026-10-24.json')),photos=reference.images.filter(i=>i.path.toLowerCase().endsWith('.jpg')).slice(0,2);for(const photo of photos)if(sha(await readFile(resolve(sourceRoot,photo.path)))!==photo.sha256)throw new Error('Photo changed: '+photo.path);
 const bindings=recipe(c),gains=id==='doctor'?{wood:1.6,furnitureWood:1.6,counterWood:2.2,counterTop:2.2}:id==='general-store'?{floor:1.3,wallpaper:2,wood:2,furnitureWood:2,counterWood:2.5,counterTop:3}:{wallpaper:1.4,wood:1.4,furnitureWood:1.4,counterWood:3,counterTop:2};
 for(const[role,gain]of Object.entries(gains))bindings[role].gain=gain;
 for(const t of Object.values(bindings)){
  const name=t.url.split('/').at(-1),src=resolve(sourceRoot,'data/raw/textures',name),target=resolve(live,t.url),b=await readFile(src);await mkdir(dirname(target),{recursive:true});await copyFile(src,target);donors.set(name,{sourcePath:src,runtimeUrl:t.url,bytes:b.length,sha256:sha(b)});
 }
 Object.assign(c.appearance.textures,bindings);d.materialAdaptation={classification:report.classification,generator:'scripts/repair-interior-materials.mjs',sourceRegister:'data/reference/valentine/buildings/interior-materials-source.json',note:'Supplied PNG albedos on own simplified room/furniture UVs with explicit authored linear diffuse gain for readable dark donors. Material character follows supplied photos; geometry and collision unchanged. Texture file basenames are local evidence, not claimed OpenIV archive paths.'};
 await writeFile(file,JSON.stringify(d,null,2)+'\n');report.rooms.push({id,file,photos:photos.map(p=>({path:p.path,sha256:p.sha256})),geometryUnchanged:true,bindings});
}
report.donors=[...donors.values()];await writeFile('data/reference/valentine/buildings/interior-materials-source.json',JSON.stringify(report,null,2)+'\n');await writeFile(out+'/repair-report.json',JSON.stringify(report,null,2));console.log(JSON.stringify({rooms:report.rooms.length,donors:report.donors.length,bytes:report.donors.reduce((s,d)=>s+d.bytes,0)}));
