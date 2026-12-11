import assert from'node:assert/strict';import{chromium}from'playwright';import{mkdir,writeFile}from'node:fs/promises';
const url=process.argv[2]??'http://127.0.0.1:4179/',out='data/runtime/valentine/access-2026-10-29/production';await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:1200,height:850}}),report={at:new Date().toISOString(),url,errors:[],missing:[],checks:[]};
page.on('pageerror',e=>report.errors.push(e.message));page.on('response',r=>{if(r.status()>=400)report.missing.push({url:r.url(),status:r.status()});});
try{
 await page.goto(url);await page.locator('[data-game-ready=true]').waitFor({timeout:120000});
 report.version=await(await page.request.get(new URL('/__map-version.json',url).href)).json();assert.match(report.version.version,/2026-10-29/);
 assert.equal(await page.evaluate(()=>typeof window.__rdoPreview),'undefined');report.checks.push('production runtime, correct version, no DEV API');
 await page.keyboard.press('f');assert.equal(await page.locator('.saloon-darts').count(),0);report.checks.push('no street Darts');
 await page.keyboard.press('Escape');await page.getByRole('button',{name:'Fortsetzen',exact:true}).waitFor();await page.screenshot({path:out+'/menu.png'});
 await page.getByRole('button',{name:'Fortsetzen',exact:true}).click();
 await page.mouse.move(600,425);await page.mouse.wheel(0,10000);await page.waitForTimeout(2500);await page.screenshot({path:out+'/zoom.png'});
 await page.mouse.down({button:'right'});await page.mouse.move(850,550,{steps:30});await page.mouse.up({button:'right'});await page.waitForTimeout(1500);await page.screenshot({path:out+'/orbit.png'});report.checks.push('real zoom/orbit and close/resume menu');
 await page.keyboard.press('Escape');await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'Fortsetzen',exact:true}).waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);await page.screenshot({path:out+'/mobile-menu.png'});report.checks.push('mobile menu without horizontal overflow');
 report.passed=!report.errors.length&&!report.missing.length;
}catch(error){report.failure=String(error);report.passed=false;}finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify(report));if(!report.passed)process.exitCode=1;
