import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const base=process.argv[2]??'http://127.0.0.1:4178';
const phase=process.argv[3]??'green';
const out=new URL('../data/runtime/valentine/test-artifacts/input-guards/',import.meta.url);
await mkdir(out,{recursive:true});
const report={timestamp:new Date().toISOString(),phase,cases:[],errors:[],injected:[]};
const browser=await chromium.launch({headless:true});
let injecting=false;
const page=await browser.newPage({viewport:{width:1440,height:900}});
page.on('pageerror',e=>(injecting?report.injected:report.errors).push(e.message));
page.on('console',m=>{if(m.type()==='error')(injecting?report.injected:report.errors).push(m.text());});
page.on('response',r=>{if(r.status()>=400)report.errors.push(`${r.status()} ${r.url()}`);});
const state=()=>page.evaluate(()=>window.__rdoPreview.getState());
async function check(name,run){try{await run();report.cases.push({name,passed:true});}catch(error){report.cases.push({name,passed:false,error:String(error)});}console.log(name,report.cases.at(-1).passed?'PASS':'FAIL');}
async function clearPoi(){await page.keyboard.press('Escape');await page.locator('canvas').first().focus();}
try {
  await page.route('**/runtime/valentine/pois.json',async route=> {
    const response=await route.fetch();const points=await response.json();
    await route.fulfill({response,json:points.map(p=>({...p,category:'unknown-guard-fixture'}))});
  });
  await page.goto(base,{waitUntil:'networkidle'});
  await page.waitForFunction(()=>window.__rdoPreview&&document.querySelector('[data-game-ready=true]'));
  const initial=(await state()).player;
  const poi=await page.evaluate(async()=> (await (await fetch('/runtime/valentine/pois.json')).json())[0]);
  await page.evaluate(p=>window.__rdoPreview.teleport(p),poi.position);
  await check('browser shortcuts and composition do not open POIs',async()=> {
    for(const flags of [{ctrlKey:true},{metaKey:true},{altKey:true},{isComposing:true}]) {
      await page.locator('canvas').dispatchEvent('keydown',{key:'f',bubbles:true,...flags});
      const count=await page.getByRole('dialog',{name:'POI-Interaktion'}).count();await clearPoi();assert.equal(count,0,JSON.stringify(flags));
    }
  });
  await check('editable targets retain F',async()=> {
    try {
      for(const editable of ['', 'true', 'plaintext-only']) {
        await page.evaluate(value=>{const el=document.createElement('div');el.id='guard-editor';el.setAttribute('contenteditable',value);el.style.cssText='position:fixed;top:80px;left:30px;z-index:99;background:white;color:black';el.textContent='Edit';document.body.append(el);el.focus();},editable);
        await page.keyboard.press('f');
        assert.equal(await page.getByRole('dialog',{name:'POI-Interaktion'}).count(),0,`contenteditable=${editable}`);
        await page.locator('#guard-editor').evaluate(el=>el.remove());
      }
    } finally {await page.evaluate(()=>document.getElementById('guard-editor')?.remove());await clearPoi();}
  });
  await check('focused input stops held world movement',async()=> {
    try {
      await page.evaluate(p=>window.__rdoPreview.teleport(p),initial);
      await page.locator('canvas').focus();await page.keyboard.down('d');await page.waitForTimeout(200);
      await page.evaluate(()=>{const el=document.createElement('input');el.id='guard-editor';document.body.append(el);el.focus();});
      await page.waitForTimeout(120);const before=(await state()).player;await page.waitForTimeout(250);
      assert.deepEqual((await state()).player,before,'focused input captures already-held movement');
      await page.evaluate(()=>document.getElementById('guard-editor').remove());await page.locator('canvas').focus();
      await page.locator('canvas').dispatchEvent('keydown',{key:'d',repeat:true,bubbles:true});await page.waitForTimeout(220);
      assert.deepEqual((await state()).player,before,'autorepeat after focus release must not revive the old held key');
      await page.keyboard.up('d');await page.keyboard.down('d');await page.waitForTimeout(200);
      assert.ok((await state()).player.x>before.x+.2,'a fresh press still moves');
    } finally {await page.keyboard.up('d');await page.evaluate(()=>document.getElementById('guard-editor')?.remove());await clearPoi();}
  });
  await check('detached world root rejects invisible interaction',async()=> {
    await page.evaluate(p=>window.__rdoPreview.teleport(p),poi.position);
    try {
      await page.evaluate(()=>{window.__guardRoot=document.getElementById('game-container');window.__guardRoot.remove();window.dispatchEvent(new KeyboardEvent('keydown',{key:'f'}));});
      assert.equal(await page.getByRole('dialog',{name:'POI-Interaktion'}).count(),0);
    } finally {await page.evaluate(()=>{document.body.append(window.__guardRoot);delete window.__guardRoot;});await clearPoi();}
  });
  await check('unknown POI category has keyboard exit',async()=> {
    await page.keyboard.press('f');const dialog=page.getByRole('dialog',{name:'POI-Interaktion'});await dialog.waitFor();
    const close=dialog.getByRole('button',{name:'Schließen'});
    await close.dispatchEvent('keydown',{key:'Escape',ctrlKey:true,bubbles:true,cancelable:true});
    assert.equal(await dialog.count(),1,'modified Escape remains owned by the browser');
    await page.keyboard.press('Tab');assert.equal(await close.evaluate(el=>document.activeElement===el),true);
    await page.keyboard.press('Escape');assert.equal(await dialog.count(),0);
    await page.keyboard.press('f');assert.ok((await state()).frame>0);
  });
  await check('POI close ignores consumed click',async()=> {
    await clearPoi();await page.keyboard.press('f');
    const dialog=page.getByRole('dialog',{name:'POI-Interaktion'});await dialog.waitFor();
    await dialog.getByRole('button',{name:'Schließen'}).evaluate(button=>{
      button.addEventListener('click',event=>event.preventDefault(),{capture:true,once:true});button.click();
    });
    const count=await dialog.count();await clearPoi();assert.equal(count,1);
  });
  await check('one-shot HUD exception does not stop later frames',async()=> {
    injecting=true;
    try {
      await page.evaluate(()=>{
        const hud=document.querySelector('#game-container > aside');
        const native=Object.getOwnPropertyDescriptor(Node.prototype,'textContent');
        window.__guardFaultFrame=undefined;
        Object.defineProperty(hud,'textContent',{configurable:true,get(){return native.get.call(this);},set(value){
          delete this.textContent;window.__guardFaultFrame=window.__rdoPreview.getState().frame;
          throw new Error('guard-test-one-shot-hud');
        }});
      });
      await page.waitForTimeout(600);
      const observed=await page.evaluate(()=>window.__guardFaultFrame);
      assert.equal(typeof observed,'number','the real HUD setter was exercised');
      assert.ok((await state()).frame>observed+1,'frame chain recovers after injected HUD exception');
    } finally {injecting=false;}
  });
  await check('consecutive HUD exceptions recover without flooding logs',async()=> {
    injecting=true;
    try {
      await page.evaluate(()=>{
        const hud=document.querySelector('#game-container > aside');
        const native=Object.getOwnPropertyDescriptor(Node.prototype,'textContent');
        window.__guardPersistentCount=0;
        Object.defineProperty(hud,'textContent',{configurable:true,get(){return native.get.call(this);},set(){
          window.__guardPersistentCount++;window.__guardPersistentFrame=window.__rdoPreview.getState().frame;
          if(window.__guardPersistentCount===3)delete this.textContent;
          throw new Error('guard-test-consecutive-hud');
        }});
      });
      await page.waitForFunction(()=>window.__guardPersistentCount===3&&window.__rdoPreview.getState().frame>window.__guardPersistentFrame+1,{},{timeout:10000});
      assert.equal(report.injected.filter(s=>s.includes('guard-test-consecutive-hud')).length,1);
    } finally {injecting=false;}
  });
  await page.goto(`${base}/?view=inspector`,{waitUntil:'networkidle'});
  await page.waitForFunction(()=>document.querySelector('[data-map-ready=true]'));
  await check('inspector ignores detached click target',async()=> {
    const before=await page.evaluate(()=>window.__rdoMapInspector.state().debug);
    await page.evaluate(()=>{const button=document.querySelector('[data-action=debug]');button.parentElement.addEventListener('click',()=>button.remove(),{capture:true,once:true});button.click();document.querySelector('nav').append(button);});
    assert.equal(await page.evaluate(()=>window.__rdoMapInspector.state().debug),before);
  });
  await check('inspector ignores editable F2',async()=> {
    const before=await page.evaluate(()=>window.__rdoMapInspector.state().debug);
    await page.evaluate(()=>{const el=document.createElement('div');el.id='guard-editor';el.setAttribute('contenteditable','');document.body.append(el);el.focus();});
    try {await page.keyboard.press('F2');assert.equal(await page.evaluate(()=>window.__rdoMapInspector.state().debug),before);}finally{await page.evaluate(()=>document.getElementById('guard-editor')?.remove());}
  });
  await check('inspector wheel preserves shortcuts and editable focus',async()=> {
    const observed=await page.evaluate(()=>{
      const canvas=document.querySelector('canvas');
      const height=()=>window.__rdoMapInspector.state().viewHeight;
      const before=height();
      const modified=new WheelEvent('wheel',{deltaY:100,ctrlKey:true,bubbles:true,cancelable:true});
      canvas.dispatchEvent(modified);
      const afterModified=height();
      const editor=document.createElement('input');document.body.append(editor);editor.focus();
      const editable=new WheelEvent('wheel',{deltaY:100,bubbles:true,cancelable:true});
      canvas.dispatchEvent(editable);
      const afterEditable=height();editor.remove();canvas.focus();
      const normal=new WheelEvent('wheel',{deltaY:100,bubbles:true,cancelable:true});
      canvas.dispatchEvent(normal);
      return {before,afterModified,afterEditable,afterNormal:height(),modifiedConsumed:modified.defaultPrevented,editableConsumed:editable.defaultPrevented,normalConsumed:normal.defaultPrevented};
    });
    assert.equal(typeof observed.before,'number');
    assert.equal(observed.modifiedConsumed,false,'Ctrl+wheel remains available to browser zoom');
    assert.equal(observed.afterModified,observed.before);
    assert.equal(observed.editableConsumed,false);
    assert.equal(observed.afterEditable,observed.before);
    assert.equal(observed.normalConsumed,true);
    assert.notEqual(observed.afterNormal,observed.before,'ordinary inspector zoom still works');
  });
  await page.screenshot({path:fileURLToPath(new URL(`${phase}-inspector.png`,out))});
  await page.goto(`${base}/?view=app-concept`,{waitUntil:'networkidle'});
  await page.waitForFunction(()=>window.__rdoAppConcept);
  await check('app respects consumed click and keeps unknown route closeable',async()=> {
    await page.evaluate(()=>{const button=document.querySelector('[data-action=modes]');button.addEventListener('click',event=>event.preventDefault(),{once:true});button.click();});
    assert.equal(await page.evaluate(()=>window.__rdoAppConcept.getState().screen),'directory');
    await page.evaluate(()=>window.__rdoAppConcept.showScreen('unknown-guards'));
    await page.locator('[data-action=back]').click();
    assert.equal(await page.evaluate(()=>window.__rdoAppConcept.getState().screen),'directory');
  });
  await page.screenshot({path:fileURLToPath(new URL(`${phase}-app.png`,out))});
  report.passed=report.cases.every(c=>c.passed)&&report.errors.length===0;
} finally {await writeFile(new URL(`${phase}-report.json`,out),JSON.stringify(report,null,2));await browser.close();}
console.log(JSON.stringify({passed:report.passed,cases:report.cases,errors:report.errors}));
if(!report.passed)process.exitCode=1;
