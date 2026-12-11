import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';
const out='data/runtime/valentine/test-artifacts/h4r-142';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1080,height:800}});
await page.routeWebSocket(url=>url.port==='4196', ws=>{ const server=ws.connectToServer(); server.onMessage(message=>{
 try { if (['update','full-reload','prune'].includes(JSON.parse(String(message)).type)) return; } catch {}
 ws.send(message);
}); });
page.on('pageerror',e=>console.log('PAGEERROR',e.message));
page.on('console',m=>{if(m.type()==='error') console.log('BROWSER',m.text().slice(0,240));});
const state=()=>page.evaluate(()=>window.__rdoPreview.getState());
const probe=()=>page.evaluate(()=>window.__rdoPreview.getActorProbe());
try {
 await page.goto('http://127.0.0.1:4196/map-preview.html');
 await page.locator('[data-game-ready=true]').waitFor({timeout:90000});
 await page.evaluate(()=>{const a=window.__rdoPreview;a.teleport({x:-327.2,y:117.1,z:-764.1});});
 await page.waitForTimeout(750);
 console.log('initial', JSON.stringify(await state()),JSON.stringify(await probe()), await page.locator('.rdo-activity-prompt').allTextContents());
 await page.screenshot({path:out+'/initial.png'});
 const actor=(await probe()).find(x=>x.name.includes('lobby-lady'));
 if(actor) await page.evaluate(a=>window.__rdoPreview.teleport({x:a.x+1.25,y:117.1,z:a.z+.4}),actor);
 const action=process.argv[2]??'room';
 const prompt=page.getByRole('button',{name:'Mit der Hotelbesucherin reden',exact:true});
 await prompt.waitFor({timeout:30000});
 console.log('lobby',JSON.stringify(await state()),JSON.stringify(await probe()));
 await page.screenshot({path:out+'/lobby-'+action+'.png'});
 await prompt.click();
 const labels={room:'Gemeinsam aufs Zimmer gehen',robbery:'Hotel überfallen',saloon:'Etwas trinken gehen'};
 await page.getByRole('button',{name:labels[action],exact:true}).click();
 console.log('immediate',JSON.stringify(await state()),await page.locator('[role=dialog]').count());
 for(let i=0;i<(action==='robbery'?9:52);i++) {
   await page.waitForTimeout(1050);
   const s=await state();const a=await probe();
   console.log(i,s.context,s.player,s.moveTarget,a.filter(x=>x.name.includes('lobby-lady')).map(x=>[x.gesture,x.x,x.y,x.z]),await page.locator('.rdo-hotel-caption,.rdo-hotel-privacy').count());
   if([2,5,11,17,24,29,34,40,45,51].includes(i) || await page.locator('.rdo-hotel-privacy').isVisible()) await page.screenshot({path:out+'/'+action+'-'+i+'.png'});
   if(await page.locator('[role=dialog]').count()) { console.log(await page.locator('[role=dialog]').innerText()); break; }
 }
} finally {await browser.close();}
