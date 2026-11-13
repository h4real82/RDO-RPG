import {mkdir,readFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
let available=0;
for(const kind of ['characters','horses'])for(let i=1;i<=8;i++){
 const id=`${kind==='characters'?'cowboy':'horse'}-${String(i).padStart(2,'0')}`;
 for(const base of ['data/raw/player-models','data/runtime/player-models'])await mkdir(resolve(root,base,kind,id),{recursive:true});
 try{const data=await readFile(resolve(root,'data/runtime/player-models',kind,id,'model.glb'));if(data.length>=20&&data.readUInt32LE(0)===0x46546c67&&data.readUInt32LE(4)===2&&data.readUInt32LE(8)===data.length){available++;console.log(`${kind}/${id}: GLB2 header valid; render/material/quality review still required`);}else console.log(`${kind}/${id}: invalid GLB header`);}catch(error){if(error.code!=='ENOENT')throw error;}
}
console.log(`Local folders ready. ${available}/16 GLB2 files found. No models generated, uploaded or replaced.`);
