import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const base=process.argv[2]??'http://127.0.0.1:4178';
const phase=process.argv[3]??'green';
const out=new URL('../data/runtime/valentine/test-artifacts/frontier-layout/',import.meta.url);
await mkdir(out,{recursive:true});
const report={timestamp:new Date().toISOString(),sourceScreen:'3685448016174192a49f29d4d05186f2',errors:[],viewports:[]};
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1440,height:1000}});
page.on('pageerror',e=>report.errors.push(e.message));
page.on('response',r=>{if(r.status()>=400)report.errors.push(`${r.status()} ${r.url()}`);});
try {
  await page.goto(`${base}/?view=app-concept`,{waitUntil:'networkidle'});
  await page.evaluate(()=>document.fonts.ready);
  assert.equal(await page.locator('[data-mode]').count(),3,'Selected Stitch screen shows modes directly beside navigation');
  const rect=selector=>page.locator(selector).evaluate(el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom};});
  const header=await rect('.app-ledger-header'),nav=await rect('.app-ledger-nav'),main=await rect('.app-ledger-main');
  assert.ok(header.bottom<=nav.y+1,'Compact branding remains above directory');
  assert.ok(nav.right<=main.x+1,'Desktop navigation is left of session cards');
  assert.ok(header.height<150,'Desktop logo does not become a separate hero');
  assert.equal(await page.locator('[data-mode] button:disabled').count(),2);
  await page.screenshot({path:new URL(`${phase}-desktop.png`,out).pathname.replace(/^\/([A-Za-z]:)/,'$1')});
  await page.locator('[data-action=modes]').click();
  assert.equal(await page.locator('[data-mode]').count(),3);
  await page.locator('[data-action=settings]').click();
  await page.locator('[data-setting=uiScale]').fill('150');
  await page.locator('[data-setting=uiScale]').dispatchEvent('change');
  await page.locator('[data-action=back]').click();
  for(const width of [1024,390]) {
    await page.setViewportSize({width,height:844});
    await page.locator('[data-action=modes]').click();
    await page.waitForFunction(()=>document.activeElement?.getAttribute('data-action')==='start',{},{timeout:2000});
    assert.equal(await page.locator('[data-action=start]').evaluate(el=>{const r=el.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;}),true,'Play brings the solo action into the mobile viewport');
    assert.equal(await page.locator('.app-overlay').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
    const undersized=await page.locator('.app-overlay button:not(:disabled)').evaluateAll(elements=>elements.filter(el=>el.getBoundingClientRect().height<44).map(el=>el.textContent));
    assert.deepEqual(undersized,[]);
    assert.equal(await page.locator('[data-mode]').count(),3);
    await page.screenshot({path:new URL(`${phase}-${width}-150.png`,out).pathname.replace(/^\/([A-Za-z]:)/,'$1'),fullPage:true});
    report.viewports.push({width,textScale:150,noHorizontalOverflow:true,playFocusesVisibleSolo:true});
  }
  report.passed=report.errors.length===0;
} catch(error) {report.passed=false;report.failure=String(error);}
finally {await writeFile(new URL(`${phase}-report.json`,out),JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify(report));if(!report.passed)process.exitCode=1;
