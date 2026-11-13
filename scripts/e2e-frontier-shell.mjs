import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const dev=process.argv[2]??'http://127.0.0.1:4178';
const production=process.argv[3]??'http://127.0.0.1:4180';
const phase=process.argv[4]??'green';
const out=new URL('../data/runtime/valentine/test-artifacts/frontier-shell/',import.meta.url);
await mkdir(out,{recursive:true});
const report={timestamp:new Date().toISOString(),phase,cases:[],errors:[],scope:'Current Stitch artwork and responsive DOM shell; real local production build, no deployment/network/media acceptance'};
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1440,height:1000}});
page.on('pageerror',e=>report.errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
page.on('response',r=>{if(r.status()>=400)report.errors.push(`${r.status()} ${r.url()}`);});
async function check(name,run){try{await run();report.cases.push({name,passed:true});}catch(error){report.cases.push({name,passed:false,error:String(error)});}console.log(name,report.cases.at(-1).passed?'PASS':'FAIL');}
const shot=async name=>page.screenshot({path:fileURLToPath(new URL(`${phase}-${name}.png`,out))});
const screen=name=>page.locator(`.app-concept[data-screen="${name}"]`).waitFor({timeout:6000});
async function noOverflow(){assert.equal(await page.locator('.app-overlay').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true,'No horizontal menu overflow');}
try {
  await check('DEV shell uses original project artwork and three honest modes',async()=>{
    await page.goto(`${dev}/?view=app-concept`,{waitUntil:'networkidle'});await screen('directory');
    assert.equal(await page.locator('canvas').count(),0,'World starts only after explicit choice');
    assert.equal(await page.locator('img.app-portrait').count(),1,'User-selected Stitch artwork is present');
    await page.evaluate(()=>document.fonts.ready);
    const style=await page.locator('.app-concept').evaluate(el=>({red:getComputedStyle(el).getPropertyValue('--red').trim(),font:document.fonts.check('16px Rye'),images:[...el.querySelectorAll('img')].every(i=>i.complete&&i.naturalWidth>0)}));
    assert.equal(style.red.toLowerCase(),'#a61c1c');assert.equal(style.font,true);assert.equal(style.images,true);
    await shot('directory-desktop');
    await page.locator('[data-action=modes]').click();await screen('modes');
    assert.equal(await page.locator('[data-mode]').count(),3);
    assert.equal(await page.locator('[data-mode] button:disabled').count(),2,'Unavailable modes stay explicitly unavailable');
    await shot('modes');
  });
  await check('production build starts menu and excludes DEV controls',async()=>{
    await page.goto(production,{waitUntil:'networkidle'});await screen('directory');
    assert.equal(await page.locator('canvas').count(),0);
    assert.equal(await page.evaluate(()=>typeof window.__rdoAppConcept),'undefined');
    await page.locator('[data-action=modes]').click();await page.locator('[data-action=start]').click();await page.locator('[data-action=launch-solo]').click();
    await page.locator('[data-game-ready=true]').waitFor({timeout:90000});await screen('game');
    assert.equal(await page.locator('canvas').count(),1);
    assert.equal(await page.evaluate(()=>typeof window.__rdoPreview),'undefined','Teleport/debug API stays DEV-only');
    assert.equal(await page.locator('.app-world>aside').evaluate(el=>el.textContent.includes('Quellinventur')),false,'Production HUD excludes source-inventory diagnostics');
    assert.equal(await page.locator('.app-concept-tag').isVisible(),false,'Gameplay keeps the HUD clear of the menu brand');
    await page.keyboard.press('Escape');await screen('system');
    assert.equal(await page.locator('.app-world>aside').isVisible(),false,'Paused menu hides the world HUD');
    await shot('system-desktop');
    await page.locator('[data-action=recover]').click();
    await page.waitForFunction(()=>document.querySelector('[data-recovery-status]')?.textContent.includes('geprüften Straßenpunkt'),{},{timeout:120000});
    assert.equal(await page.locator('canvas').count(),1);report.productionRecovery=true;
    await page.locator('[data-action=settings]').click();await screen('settings');
    await page.locator('#app-text-scale').fill('150');await page.locator('#app-text-scale').dispatchEvent('input');
    await page.setViewportSize({width:390,height:844});await noOverflow();await shot('settings-mobile-150');
    const smallButtons=await page.locator('.app-overlay button:not(:disabled)').evaluateAll(buttons=>buttons.filter(b=>b.getBoundingClientRect().height<44).map(b=>b.textContent));
    assert.deepEqual(smallButtons,[],'Menu controls have touch-sized targets');
    await page.keyboard.press('Escape');await screen('system');await page.locator('[data-action=leave]').click();await screen('directory');
    await noOverflow();await page.evaluate(()=>document.fonts.ready);await shot('directory-mobile-150');
    assert.equal(await page.locator('canvas').count(),0);
    await page.setViewportSize({width:1440,height:1000});
    for(let cycle=0;cycle<2;cycle++){
      await page.locator('[data-action=modes]').click();await page.locator('[data-action=start]').click();await page.locator('[data-action=launch-solo]').click();
      await page.locator('[data-game-ready=true]').waitFor({timeout:90000});await screen('game');
      assert.equal(await page.locator('canvas').count(),1);
      await page.keyboard.press('Escape');await screen('system');await page.locator('[data-action=leave]').click();await screen('directory');
      assert.equal(await page.locator('canvas').count(),0);
    }
    report.productionCycles=3;
  });
  report.passed=report.cases.every(c=>c.passed)&&!report.errors.length;
} finally {await shot('final');await writeFile(new URL(`${phase}-report.json`,out),JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify(report));if(!report.passed)process.exitCode=1;
