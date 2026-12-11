import assert from 'node:assert/strict';
import { mkdir,writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const base=process.argv[2]??'http://127.0.0.1:4178';
const output=new URL('../data/runtime/valentine/test-artifacts/app-concept/',import.meta.url);
await mkdir(output,{recursive:true});
const report={timestamp:new Date().toISOString(),errors:[],expectedFailures:[],cycles:[],scope:'DEV concept; local solo only, no network or activity implementation acceptance'};
const browser=await chromium.launch({headless:true});
let expectedFailure=false;
try {
  const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:2});
  page.on('pageerror',e=>report.errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')(expectedFailure?report.expectedFailures:report.errors).push(m.text());});
  page.on('response',r=>{if(r.status()>=400)(expectedFailure?report.expectedFailures:report.errors).push(`${r.status()} ${r.url()}`);});
  const appState=()=>page.evaluate(()=>window.__rdoAppConcept.getState());
  const worldState=()=>page.evaluate(()=>window.__rdoPreview.getState());
  const screen=async name=>{await page.screenshot({path:fileURLToPath(new URL(name,output))});};
  const action=name=>page.locator(`.app-concept [data-action="${name}"]`);
  const ready=async()=>{await page.waitForFunction(()=>window.__rdoAppConcept?.getState().sessionState==='playing',{},{timeout:120000});};
  const start=async()=>{await action('modes').click();await action('start').click();await ready();};
  const leave=async()=>{await page.keyboard.press('Escape');await action('leave').click();assert.equal((await appState()).screen,'directory');assert.equal(await page.locator('canvas').count(),0);};

  await page.goto(`${base}/?view=app-concept`,{waitUntil:'networkidle'});
  await page.waitForSelector('.app-concept[data-screen=directory]');
  await screen('directory-desktop.png');
  await action('settings').click();
  await page.locator('[data-setting=uiScale]').fill('125');await page.locator('[data-setting=uiScale]').dispatchEvent('change');
  await page.locator('[data-setting=reducedMotion]').check();
  assert.equal((await appState()).settings.uiScale,125);
  assert.equal(await page.locator('.app-concept').evaluate(el=>getComputedStyle(el).fontSize),'20px');
  assert.equal(await page.locator('.app-concept').getAttribute('data-reduced-motion'),'true');
  await page.reload({waitUntil:'networkidle'});
  assert.equal((await appState()).settings.uiScale,125);
  await action('settings').click();await action('reset-settings').click();await action('back').click();
  await action('modes').click();await screen('modes-desktop.png');await action('start').click();await ready();
  report.initial=await worldState();assert.ok(report.initial.player.y>100);assert.equal(await page.locator('canvas').count(),1);
  await screen('solo-gameplay.png');
  const spawn=report.initial.player;
  const poi=await page.evaluate(async()=> (await (await fetch('/runtime/valentine/pois.json')).json())[0]);
  assert.ok(poi?.position,'The test requires an existing source POI');
  await page.evaluate(position=>window.__rdoPreview.teleport(position),poi.position);
  await page.keyboard.press('f');
  const poiDialog=page.getByRole('dialog',{name:'POI-Interaktion'});
  await poiDialog.waitFor();
  const closePoi=poiDialog.getByRole('button',{name:'Schließen'});
  assert.equal(await closePoi.evaluate(el=>document.activeElement===el),true);
  await page.keyboard.press('Tab');assert.equal(await closePoi.evaluate(el=>document.activeElement===el),true);
  await page.keyboard.press('Shift+Tab');assert.equal(await closePoi.evaluate(el=>document.activeElement===el),true);
  await page.keyboard.press('Escape');assert.equal(await poiDialog.count(),0);
  assert.equal((await appState()).screen,'game');
  assert.equal(await page.locator('canvas').evaluate(el=>document.activeElement===el),true);
  // Escape also respects the world modal if focus was moved away by another surface.
  await page.keyboard.press('f');await poiDialog.waitFor();await page.locator('canvas').focus();
  await page.keyboard.press('Escape');assert.equal(await poiDialog.count(),0);assert.equal((await appState()).screen,'game');
  await page.keyboard.press('f');await poiDialog.waitFor();await page.keyboard.press('Enter');
  assert.equal(await poiDialog.count(),0);assert.equal((await appState()).screen,'game');
  await page.keyboard.press('f');await poiDialog.waitFor();await action('system').click();
  assert.equal(await poiDialog.count(),0);assert.equal((await appState()).screen,'system');
  await action('resume').click();await page.evaluate(position=>window.__rdoPreview.teleport(position),spawn);
  report.poiModal={sourcePoi:poi.id,tabFocus:true,escapeTopLayer:true,enterClose:true,systemButtonClosesWorldModal:true};
  const before=await worldState();await page.keyboard.down('d');await page.waitForTimeout(700);const moved=await worldState();
  assert.ok(Math.hypot(moved.player.x-before.player.x,moved.player.z-before.player.z)>.5);
  await page.keyboard.press('Escape');const paused=await worldState();await page.waitForTimeout(500);const still=await worldState();
  assert.deepEqual(still.player,paused.player);assert.equal((await appState()).inputCaptured,true);
  await page.mouse.move(800,500);await page.mouse.wheel(0,600);await page.waitForTimeout(100);
  assert.equal((await worldState()).viewHeight,paused.viewHeight);
  await screen('system-menu.png');
  await action('settings').click();
  const full=await page.locator('canvas').evaluate(c=>({width:c.width,clientWidth:c.clientWidth}));
  await page.locator('[data-setting=pixelRatioCap]').selectOption('1');await page.waitForTimeout(150);
  const reduced=await page.locator('canvas').evaluate(c=>({width:c.width,clientWidth:c.clientWidth}));
  assert.ok(full.width>=reduced.width*1.9);assert.equal(reduced.width,reduced.clientWidth);
  report.effectiveSettings={full,reduced};await screen('settings-desktop.png');
  await action('back').click();
  assert.equal(await page.evaluate(()=>document.activeElement?.getAttribute('data-action')),'settings');
  await page.keyboard.press('Escape');const resumed=await worldState();await page.waitForTimeout(300);
  assert.deepEqual((await worldState()).player,resumed.player);await page.keyboard.up('d');
  report.movement={before:before.player,moved:moved.player,paused:paused.player,still:still.player,staleKeysCleared:true,wheelCaptured:true};
  await leave();report.cycles.push('initial start/leave');console.log('Real solo, menu/input capture and effective settings passed.');

  // Keep the first old manifest request pending; cancel, then start a newer session.
  let releaseOld,oldRequestSeen;const seen=new Promise(resolve=>{oldRequestSeen=resolve;});
  const gate=new Promise(resolve=>{releaseOld=resolve;});let intercepted=0;
  const manifestPattern='**/verified-scene/rdo_world_manifest.json';
  await page.route(manifestPattern,async route=>{if(++intercepted===1){oldRequestSeen();await gate;}await route.continue();});
  await action('modes').click();await action('start').click();await seen;
  await action('leave').click();await start();
  const newer=await worldState();releaseOld();await page.waitForTimeout(400);
  assert.equal((await appState()).sessionState,'playing');assert.equal(await page.locator('canvas').count(),1);
  assert.deepEqual((await worldState()).player,newer.player);
  await page.unroute(manifestPattern);await leave();report.cycles.push('cancel pending old load, start new');
  console.log('Late-load cancellation did not revive or dispose the newer session.');

  expectedFailure=true;
  await page.route(manifestPattern,route=>route.fulfill({status:503,body:'intentional source failure'}));
  await action('modes').click();await action('start').click();await page.waitForSelector('.app-concept[data-screen=error]');
  assert.equal(await page.locator('canvas').count(),0);await screen('startup-error.png');
  await page.unroute(manifestPattern);expectedFailure=false;
  await action('start').click();await ready();await leave();report.cycles.push('failure/retry');

  for(let i=0;i<7;i++){await start();assert.equal(await page.locator('canvas').count(),1);await leave();report.cycles.push(`repeat-${i+1}`);console.log(`Lifecycle cycle ${report.cycles.length}/10 passed.`);}
  await page.setViewportSize({width:390,height:844});await screen('directory-mobile.png');
  await action('settings').click();await page.locator('[data-setting=uiScale]').fill('150');await page.locator('[data-setting=uiScale]').dispatchEvent('change');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);await screen('settings-mobile.png');
  await action('back').click();await action('activities').click();await screen('activities-mobile.png');
  await page.evaluate(()=>window.__rdoAppConcept.showScreen('unknown-test'));
  assert.ok(await action('back').isVisible());await action('back').click();
  assert.equal((await appState()).screen,'directory');
  report.final=await appState();assert.equal(report.errors.length,0);report.passed=true;
} catch(error){report.failure=String(error);throw error;}
finally {await writeFile(new URL('report.json',output),JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify({passed:report.passed,cycles:report.cycles.length,errors:report.errors,effectiveSettings:report.effectiveSettings}));
