import {chromium} from 'playwright';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
const out='data/runtime/valentine/dressing-candidate-2026-10-24';
const bytes=await readFile(`${out}/models/authored/valentine-dressing.glb`);
const browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
page.on('pageerror',e=>errors.push(e.message));let requested=0;
await page.route('**/models/authored/valentine-dressing.glb*',r=>{requested++;return r.fulfill({status:200,contentType:'model/gltf-binary',body:bytes});});
try{
 await page.goto('http://127.0.0.1:4178/');await page.locator('[data-game-ready=true]').waitFor({timeout:60000});
 const cases=[];
 for(const [name,x,z]of [['church-tree',-214,-794],['stable-trees',-392,-786],['town-shoulders',-310,-788]]){
 await page.evaluate(p=>window.__rdoPreview.teleport(p),{x,y:120,z});await page.evaluate(()=>window.__rdoPreview.waitForChunks());await page.waitForTimeout(1800);await page.screenshot({path:`${out}/${name}.png`});cases.push({name,state:await page.evaluate(()=>window.__rdoPreview.getState())});}
 await writeFile(`${out}/browser-report.json`,JSON.stringify({at:new Date().toISOString(),requested,errors,cases,candidateOnly:true},null,2));console.log(JSON.stringify({requested,errors,cases:cases.map(c=>({name:c.name,player:c.state.player}))}));if(!requested||errors.length)process.exitCode=1;
}finally{await browser.close();}
