import {chromium} from 'playwright';
import {writeFile} from 'node:fs/promises';
import {walkKeys} from '../scripts/lib/wasd-input-driver.mjs';
const dir='data/runtime/valentine/test-artifacts/h4r-142';
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:880,height:640}});
const report={steps:[],errors:[]};
await page.routeWebSocket(url=>url.port==='4196', ws=>{const server=ws.connectToServer();server.onMessage(message=>{
  try { if (['update','full-reload','prune'].includes(JSON.parse(String(message)).type)) return; } catch {}
  ws.send(message);
});});
page.on('pageerror',e=>report.errors.push(e.message));
try {
 await page.goto('http://127.0.0.1:4196/map-preview.html');
 await page.locator('[data-game-ready=true]').waitFor({timeout:90000});
 await page.evaluate(()=>window.__rdoPreview.teleport({x:-326.85,y:117.1,z:-761.2}));
 const guest=()=>window.__rdoPreview.getActorProbe().find(x=>x.name.includes('lobby-lady'));
 await page.getByRole('button',{name:'Mit der Hotelbesucherin reden',exact:true}).waitFor({timeout:25000});
 await page.waitForFunction(guest);
 const start=await page.evaluate(guest);
 await walkKeys(page,{x:start.x+.58,z:start.z+.12,tolerance:.15});
 await page.screenshot({path:dir+'/final-npc-near.png'});
 report.steps.push('npc-near');
 await page.waitForFunction(()=>window.__rdoPreview.getActorProbe().some(x=>x.name.includes('lobby-lady')&&x.gesture==='smoking'),null,{timeout:70000});
 await page.waitForTimeout(850);
 await page.screenshot({path:dir+'/final-npc-smoke.png'});
 report.steps.push('smoke');
 await page.evaluate(async()=>{const a=window.__rdoPreview,x=-303.5,z=-785.45;a.teleport({x,z,y:a.sampleGround(x,z)});await a.waitForChunks();});
 await walkKeys(page,{x:-303.12,z:-785.65,tolerance:.17});
 for(let i=0;i<5;i++)await page.keyboard.press('+');
 await page.waitForTimeout(1200);
 await page.screenshot({path:dir+'/final-horse-near.png'});
 report.steps.push('horse-near');
 report.passed=true;
} catch(e) {report.failure=String(e);process.exitCode=1;}
finally { await writeFile(dir+'/final-visibility.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));await browser.close(); }
