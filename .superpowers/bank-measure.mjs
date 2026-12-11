import {chromium} from 'playwright';
import {mkdir,writeFile} from 'node:fs/promises';
const out='data/runtime/valentine/test-artifacts/authored-bank';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1440,height:900}});
try {await page.goto('http://127.0.0.1:4178');await page.locator('[data-game-ready=true]').waitFor({timeout:120000});
const samples=await page.evaluate(()=>{const a=window.__rdoPreview;const points=[];for(let z=-787;z<=-777;z+=1)points.push({x:-306.42,z,ground:a.sampleGround(-306.42,z),at118:a.sampleGround(-306.42,z,118)});a.teleport({x:-306.42,y:118,z:-771});a.setReferenceCamera({x:-306.42,y:158,z:-746},{x:-306.42,y:118,z:-771},42);return points;});
await page.waitForTimeout(1800);await page.screenshot({path:out+'/before.png'});await writeFile(out+'/before.json',JSON.stringify(samples,null,2));console.log(samples);
}finally{await browser.close();}
