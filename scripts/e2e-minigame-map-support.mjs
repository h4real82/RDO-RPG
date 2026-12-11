import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const base=process.argv[2]??'http://127.0.0.1:4189';
const out='data/runtime/valentine/feedback-2026-10-28/minigame-map-support';
const courses=JSON.parse(await readFile('apps/client/src/minigames/valentine-courses/courses.json','utf8'));
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1200,height:850}});
page.setDefaultTimeout(90000);
const report={at:new Date().toISOString(),base,errors:[],assetFailures:[],checks:[]};
page.on('pageerror',error=>report.errors.push(error.message));
page.on('response',response=>{if(response.status()>=400)report.assetFailures.push({url:response.url(),status:response.status()});});
try{
 // A same-origin blank document tests the shipped bridge, not a mocked sampler.
 await page.route('**/__terrain-probe',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Terrain probe</title>'}));
 await page.goto(base+'/__terrain-probe');
 await page.addScriptTag({url:base+'/minigames/gemini/valentine-map-bridge.js'});
 report.support=await page.evaluate(async courses=>{
  const {THREE,RDOValentine}=window,scene=new THREE.Scene();
  const world=await RDOValentine.load(scene,()=>{}),missing=[];
  let samples=0;
  const check=(point,label)=>{
   samples++;
   try{const y=world.heightAt(point.x-world.origin.x,point.z-world.origin.z);if(!Number.isFinite(y))throw new Error('Nonfinite height');}
   catch(error){missing.push({label,point,error:String(error)});}
  };
  check({x:-368.5,z:-581},'user screenshot regression');
  for(const track of courses.tracks){
   for(const [name,points] of [['centerline',track.centerline],...track.boundaryLoops.map((loop,i)=>['boundary '+i,loop])]){
    for(let i=0;i<points.length-1;i++){
     const a=points[i],b=points[i+1],steps=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.5);
     for(let step=0;step<=steps;step++)check({x:a.x+(b.x-a.x)*step/steps,z:a.z+(b.z-a.z)*step/steps},track.id+' '+name);
    }
   }
   for(const point of [...track.pickups,...track.boosts,...track.checkpoints,track.start])check(point,track.id+' prop');
  }
  for(const hole of courses.holes){check(hole.tee,hole.id+' tee');check(hole.cup,hole.id+' cup');}
  return {samples,missing,assetFailures:world.failures};
 },courses);
 assert.deepEqual(report.support.assetFailures,[],'All shared map assets must load.');
 assert.deepEqual(report.support.missing,[],'Every traced course and hole must have real project height support.');
 for(let course=1;course<=5;course++){
  await page.goto(base+'/minigames/gemini/kart.html?course='+course);
  await page.getByLabel('Valentine Rundkurs',{exact:true}).waitFor();
  assert.equal(await page.getByLabel('Valentine Rundkurs',{exact:true}).inputValue(),String(course));
  await page.getByRole('button',{name:'RENNEN IN VALENTINE STARTEN',exact:false}).click();
  await page.waitForTimeout(600);
  assert.equal(await page.getByText('Valentine konnte nicht geladen werden:',{exact:false}).count(),0);
  await page.screenshot({path:`${out}/kart-${course}.png`});
  report.checks.push({course,started:true});
 }
 await page.goto(base+'/minigames/gemini/golf.html');
 await page.waitForFunction(()=>typeof rdoWorld!=='undefined'&&rdoWorld&&document.querySelector('#rdo-hole-select')&&!document.body.innerText.includes('Valentine Golf-Karte laden'));
 for(let hole=0;hole<19;hole++){
  await page.getByLabel('Valentine Golf Loch',{exact:true}).selectOption(String(hole));
  assert.equal(await page.getByText('Valentine konnte nicht geladen werden:',{exact:false}).count(),0);
 }
 await page.screenshot({path:`${out}/golf-19.png`});
 report.checks.push({golfHoles:19,loaded:true});
 assert.deepEqual(report.errors,[]);assert.deepEqual(report.assetFailures,[]);report.passed=true;
}catch(error){report.passed=false;report.failure=String(error);await page.screenshot({path:out+'/failure.png'}).catch(()=>{});}
finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify({passed:report.passed,failure:report.failure,samples:report.support?.samples,missing:report.support?.missing?.length,checks:report.checks,errors:report.errors,assetFailures:report.assetFailures}));
if(!report.passed)process.exitCode=1;
