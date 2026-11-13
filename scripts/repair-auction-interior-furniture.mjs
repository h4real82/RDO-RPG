/** Correct semantic placeholders in existing authored room data; original
 * imports, anchors, heights, source access status and room bounds are retained. */
import{readFile,writeFile,copyFile,mkdir,stat}from'node:fs/promises';import{resolve,dirname}from'node:path';import{createHash}from'node:crypto';
const sourceFlag=process.argv.indexOf('--source-root'),sourceRoot=sourceFlag<0?resolve('.'):resolve(process.argv[sourceFlag+1]),live=resolve('data/runtime/valentine/verified-scene'),sourcePath=JSON.parse(await readFile('data/reference/valentine/map-completion.json')).textureSources.wood,woodUrl='textures/dressing/val_sal2_woodplank03_ab.png',woodSource=resolve(sourceRoot,sourcePath),woodTarget=resolve(live,woodUrl);
// Completion GLBs embed this donor; room URL bindings need their own packaged
// PNG too. Validate every binding before persisting new room configuration.
await mkdir(dirname(woodTarget),{recursive:true});if(woodSource!==woodTarget)await copyFile(woodSource,woodTarget);
const barrelSourcePath=JSON.parse(await readFile('data/reference/valentine/environment-dressing.json')).textures.barrel.source,barrelUrl='textures/dressing/p_barrela_1_ab.png',barrelTarget=resolve(live,barrelUrl);await copyFile(resolve(sourceRoot,barrelSourcePath),barrelTarget);
await writeFile(resolve(live,'auction-interior-textures.json'),JSON.stringify({classification:'source-texture-reuse-on-authored-geometry',textures:await Promise.all([[sourcePath,woodUrl,woodTarget],[barrelSourcePath,barrelUrl,barrelTarget]].map(async([sourcePath,runtimeUrl,file])=>({sourcePath,runtimeUrl,sha256:createHash('sha256').update(await readFile(file)).digest('hex')}))),note:'Existing local PNG donors copied unchanged. No original archive path or model geometry identity inferred.'},null,2));
const ids=['val-01-aucyard-barn','val-01-aucbarns-barn2','val-01-aucbarns-barn3','val-01-aucyard-stables'];
const report=[];
for(const id of ids){const file=`data/reference/valentine/buildings/${id}/floors/ground.json`,data=JSON.parse(await readFile(file)),c=data.layout,changes=[];
 for(const f of c.fixtures??[]){
  if(f.kind==='bar'&&f.id.startsWith('feed-trough')){f.kind='trough';changes.push(f.id+': hollow manger');}
  else if(f.kind==='bar'&&/cattle-pen|horse-stall|auction-gate/.test(f.id)){f.kind='stall-divider';f.size={x:f.size.z,y:f.size.y,z:.16};f.yaw=(f.yaw??0)+Math.PI/2;changes.push(f.id+': thin solid rail');}
  if(f.id==='hay-stack'&&f.kind!=='hay-stack'){f.kind='hay-stack';changes.push(f.id+': grounded bale stack');}
  if(f.id==='water-trough'&&f.kind!=='trough'){f.kind='trough';changes.push(f.id+': open trough');}
  if(f.id==='oat-barrel'&&f.kind!=='feed-barrel'){f.kind='feed-barrel';changes.push(f.id+': feed barrel without chairs');}
 }
 c.appearance??={};c.appearance.textures??={};const t=c.appearance.textures;
 t.furnitureWood={url:woodUrl,repeat:[2,1]};
 if(c.openPerimeter)t.floor={url:'textures/terrain/hea_val_dirt_straw_01_abte.png',repeat:[c.width/2.5,c.depth/2.5]};
 if(c.fixtures.some(f=>f.kind==='hay-stack'))t.hay={url:'textures/terrain/hea_straw_02b_abte.png',repeat:[2,2]};
 if(c.fixtures.some(f=>f.kind==='feed-barrel'))t.barrel={url:'textures/dressing/p_barrela_1_ab.png'};
 c.fixtures=c.fixtures.filter(f=>f.id!=='open-barn-frame');
 data.furnitureRepair={classification:'authored-gameplay',generator:'scripts/repair-auction-interior-furniture.mjs',references:['docs/TEMP/User-Intake/Investigation/18-10-26/P3/RDR2_BG3GP1L6yP.jpg','docs/TEMP/User-Intake/Investigation/18-10-26/P3/RDR2_BXN7KuLD87.jpg'],note:'Own mangers, rails, bales and feed barrel using existing source wood/straw/barrel albedo. Photo-guided material and object vocabulary, not original MLO furniture or surveyed placement. Existing centres and room geometry retained; pen collision narrowed to visible solid rails.'};
 for(const {url} of Object.values(t))if(!(await stat(resolve(live,url)).catch(()=>null))?.isFile())throw new Error('Missing room texture: '+url);
 await writeFile(file,JSON.stringify(data,null,2)+'\n');report.push({id,changes});
}
console.log(JSON.stringify(report));
