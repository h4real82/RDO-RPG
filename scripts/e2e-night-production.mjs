// Production menu regression; interior Darts route is covered by e2e-porch-revision.mjs.
import assert from 'node:assert/strict';import {chromium} from 'playwright';import {mkdir,writeFile} from 'node:fs/promises';
const out='data/runtime/valentine/test-artifacts/porch-menu-production';await mkdir(out,{recursive:true});
const report={at:new Date().toISOString(),errors:[],checks:[]};const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900}});page.on('pageerror',e=>report.errors.push(e.message));page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
const nativeBlocked=async locator=>locator.evaluate(el=>{const event=new MouseEvent('contextmenu',{bubbles:true,cancelable:true,button:2});el.dispatchEvent(event);return event.defaultPrevented;});
try{
 await page.goto('http://127.0.0.1:4180/');await page.getByRole('button',{name:'Solo-Vorschau starten',exact:true}).click();await page.locator('[data-game-ready=true]').waitFor({timeout:120000});
 assert.equal(await page.evaluate(()=>typeof window.__rdoPreview),'undefined');report.checks.push('production without DEV API');
 await page.keyboard.press('f');assert.equal(await page.locator('.saloon-darts').count(),0);assert.equal(await page.getByRole('button',{name:'Saloon-Darts spielen',exact:true}).isVisible(),false);report.checks.push('no street Darts');
 assert.equal(await nativeBlocked(page.locator('canvas').first()),true);report.checks.push('native context blocked on world');
 await page.keyboard.press('Escape');await page.getByRole('button',{name:'Fortsetzen',exact:true}).waitFor();
 const canvas=page.locator('canvas').first();assert.equal(await nativeBlocked(canvas),true);
 assert.equal(await nativeBlocked(page.getByRole('button',{name:'Fortsetzen',exact:true})),true);
 await page.keyboard.press('w');await page.getByRole('button',{name:'Fortsetzen',exact:true}).waitFor();report.checks.push('native context blocked on paused world and menu');
 await page.screenshot({path:out+'/desktop-menu.png'});
 await page.getByRole('button',{name:'Fortsetzen',exact:true}).click();await page.keyboard.press('Escape');await page.getByRole('button',{name:'Fortsetzen',exact:true}).waitFor();
 await page.setViewportSize({width:390,height:844});assert.equal(await nativeBlocked(page.getByRole('button',{name:'Fortsetzen',exact:true})),true);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.screenshot({path:out+'/mobile-menu.png'});report.checks.push('resume and mobile menu');report.passed=!report.errors.length;
}catch(e){report.failure=String(e);report.passed=false;await page.screenshot({path:out+'/failure.png'});}finally{await writeFile(out+'/report.json',JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify(report));if(!report.passed)process.exitCode=1;
