import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
const base=process.argv[2]??'http://127.0.0.1:4178/?view=app-concept',phase=process.argv[3]??'green';
const out=new URL('../data/runtime/valentine/test-artifacts/frontier-feedback/',import.meta.url);await mkdir(out,{recursive:true});
const report={timestamp:new Date().toISOString(),phase,errors:[],scope:'User-selected menu atmosphere/header, no new provider or gameplay acceptance'};
const browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1440,height:1000}});
page.on('pageerror',e=>report.errors.push(e.message));page.on('response',r=>{if(r.status()>=400)report.errors.push(`${r.status()} ${r.url()}`);});
const shot=async name=>page.screenshot({path:fileURLToPath(new URL(`${phase}-${name}.png`,out))});
const running=()=>page.evaluate(()=>document.getAnimations().filter(a=>a instanceof CSSAnimation&&['frontier-embers','frontier-lantern'].includes(a.animationName)&&a.playState==='running').length);
try {
 await page.goto(base,{waitUntil:'networkidle'});await page.evaluate(()=>document.fonts.ready);
 const header=await page.locator('.app-ledger-header').textContent();assert.ok(header.includes('The Valentine Chronicles'));assert.ok(header.includes('RDO RPG'));assert.ok(header.includes('Troublemakers OUTLAW Web-Based Experience'),'Exact approved subtitle');
 assert.ok(await running()>=2,'Atmosphere has actual running CSS animations');
 const glass=await page.locator('.app-page').evaluate(el=>({blur:getComputedStyle(el).backdropFilter,background:getComputedStyle(el).backgroundColor}));
 assert.notEqual(glass.blur,'none');report.glass=glass;
 assert.equal(await page.locator('.app-atmosphere').evaluate(el=>getComputedStyle(el).pointerEvents),'none');
 await shot('desktop');
 await page.locator('[data-action=settings]').click();await page.locator('[data-setting=reducedMotion]').check();
 await page.locator('[data-action=back]').click();assert.equal(await running(),0,'Reduced motion stops decorative animations');
 await page.locator('[data-action=settings]').click();await page.locator('[data-setting=uiScale]').fill('150');await page.locator('[data-setting=uiScale]').dispatchEvent('change');await page.locator('[data-action=back]').click();
 await page.setViewportSize({width:390,height:844});assert.equal(await page.locator('.app-overlay').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
 await shot('mobile-150');report.reducedMotion=true;report.mobileNoOverflow=true;
 const reduced=await browser.newContext({reducedMotion:'reduce'}),other=await reduced.newPage();await other.goto(base,{waitUntil:'networkidle'});
 assert.equal(await other.locator('.app-concept').getAttribute('data-reduced-motion'),'true');
 assert.equal(await other.evaluate(()=>document.getAnimations().filter(a=>a instanceof CSSAnimation&&['frontier-embers','frontier-lantern'].includes(a.animationName)&&a.playState==='running').length),0);await reduced.close();
 report.systemReducedMotion=true;report.passed=report.errors.length===0;
}catch(error){report.passed=false;report.failure=String(error);await shot('failure');}
finally {await writeFile(new URL(`${phase}-report.json`,out),JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify(report));if(!report.passed)process.exitCode=1;
