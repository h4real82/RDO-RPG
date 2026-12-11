import {chromium} from 'playwright';
import {writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const phase=process.argv[2]??'before';
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900}}),cdp=await page.context().newCDPSession(page);
const errors=[],report={phase,timestamp:new Date().toISOString(),errors,phases:[]};
page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
const dir=new URL(`./${phase}/`,import.meta.url);await mkdir(dir,{recursive:true});
try{
 await page.goto('http://127.0.0.1:4178/',{waitUntil:'networkidle'});await page.locator('[data-game-ready=true]').waitFor({timeout:120000});
 report.gpu=await page.evaluate(()=>{const c=document.querySelector('canvas'),gl=c.getContext('webgl2')??c.getContext('webgl');const ext=gl.getExtension('WEBGL_debug_renderer_info');return {renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),width:c.width,height:c.height,dpr:devicePixelRatio};});
 await cdp.send('Profiler.enable');await cdp.send('Profiler.setSamplingInterval',{interval:1000});
 for(const name of ['idle','approach-saloon']){
  const before=await page.evaluate(()=>window.__rdoPreview.getState());
  await page.evaluate(()=>{window.__profileFrames=[];window.__profileStop=false;let previous;const tick=t=>{if(previous!==undefined)window.__profileFrames.push(t-previous);previous=t;if(!window.__profileStop)requestAnimationFrame(tick);};requestAnimationFrame(tick);});
  await cdp.send('Profiler.start');if(name==='approach-saloon')await page.keyboard.down('w');
  await page.waitForTimeout(5000);await page.keyboard.up('w');const {profile}=await cdp.send('Profiler.stop');
  const after=await page.evaluate(()=>{window.__profileStop=true;return {...window.__rdoPreview.getState(),block:window.__rdoPreview.getRecoveryState().lastBlock,frames:window.__profileFrames};});
  const nodes=new Map(profile.nodes.map(n=>[n.id,n])),weights=new Map();
  for(let i=0;i<profile.samples.length;i++){const id=profile.samples[i];weights.set(id,(weights.get(id)??0)+(profile.timeDeltas?.[i]??1000));}
  const hot=[...weights].map(([id,us])=>({function:nodes.get(id).callFrame.functionName,url:nodes.get(id).callFrame.url,line:nodes.get(id).callFrame.lineNumber+1,ms:us/1000})).sort((a,b)=>b.ms-a.ms).slice(0,20);
  const frames=after.frames.sort((a,b)=>a-b);delete after.frames;
  report.phases.push({name,before,after,frameIntervals:frames.length,p50:frames[Math.floor(frames.length*.5)],p95:frames[Math.floor(frames.length*.95)],hot});
  await writeFile(new URL(`${name}.cpuprofile`,dir),JSON.stringify(profile));
  await page.screenshot({path:fileURLToPath(new URL(`${name}.png`,dir))});console.log(JSON.stringify(report.phases.at(-1)));
 }
}catch(e){report.failure=String(e);process.exitCode=1;}
finally{await writeFile(new URL('report.json',dir),JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify({phase,gpu:report.gpu,failure:report.failure,errors}));
