import { FOOT_KEYS, footControlGuide, keyLabel } from '../game/input/FootControls';
import { version as clientVersion } from '../../package.json';
import { bootstrapGame } from '../game/bootstrap';
import { BUILDINGS } from '../game/buildings/BuildingRegistry';
import { MINIGAMES } from '../game/minigames/MinigameRegistry';
import { readMinigameGuide, type MinigameGuide } from '../game/minigames/MinigameGuide';
import './MinigameGuide.css';
import { AppSessionController } from './AppSessionController';
import {
  DEFAULT_VALENTINE_START_POINT, findValentineStartPoint, VALENTINE_START_POINTS, type ValentineStartPointId,
} from '../game/player/ValentineStartPoints';
import './StartPointPicker.css';
import { isDetachedTarget } from '../game/input/InputTarget';
import { loadAppSettings, normalizeAppSettings, saveAppSettings, type AppSettings } from './AppSettings';
import './AppShell.css';
import { AccountController } from './AccountController';
import { accountView, accountHeader, escapeAccount, modelCredits } from './AccountViews';
import './AccountViews.css';

type Screen='directory'|'modes'|'game'|'system'|'loading'|'settings'|'activities'|'manual'|'status'|'error'|string;
function minigameLocations(): string {
  const guides = new Map<string, { title: string; guide: MinigameGuide; locations: string[] }>();
  const cards = BUILDINGS.playable.flatMap(building => {
    const games = building.actions.flatMap(action => {
      if (!action.gameId || !action.variantId || !action.label) return [];
      const floor = building.floors.find(candidate => candidate.id === action.floorId);
      if (!floor) return [];
      let variant: unknown;
      try {
        ({ variant } = MINIGAMES.resolve(action.gameId, action.variantId));
      } catch {
        return [];
      }
      const guide = readMinigameGuide(variant);
      if (guide) {
        const key = `${action.gameId}/${action.variantId}`;
        const location = `${building.name} · ${floor.label} · ${guide.spot}`;
        const entry = guides.get(key);
        if (entry) {
          if (!entry.locations.includes(location)) entry.locations.push(location);
        } else {
          guides.set(key, { title: action.label, guide, locations: [location] });
        }
        return [];
      }
      return [`<li><strong>${escapeAccount(action.label)}</strong> · ${escapeAccount(floor.label)}</li>`];
    });
    return games.length ? [`<article><h2>${escapeAccount(building.name)}</h2><ul>${games.join('')}</ul></article>`] : [];
  });
  const guideCards = Array.from(guides.values(), ({ title, guide, locations }) => `
    <article class="app-minigame-guide">
      <img src="${escapeAccount(guide.image)}" alt="" loading="lazy" width="900" height="600">
      <h2>${escapeAccount(title)}</h2>
      ${locations.map(location => `<p class="app-minigame-location">${escapeAccount(location)}</p>`).join('')}
      <p>${escapeAccount(guide.rule)}</p>
      <p>${escapeAccount(guide.controls)}</p>
    </article>`);
  if (!guideCards.length && !cards.length) return '<p>Zurzeit sind keine Minigames in Gebäuden verfügbar.</p>';
  const illustrated = guideCards.length ? `<div class="app-activity-grid">${guideCards.join('')}</div>` : '';
  const locations = cards.length ? `<div class="app-activity-grid">${cards.join('')}</div>` : '';
  return illustrated + locations;
}

/** Shared browser shell; unavailable online/activity states stay explicit. */
export function startAppShell(root: HTMLElement): ()=>void {
  if(!root) throw new Error('App root is required');
  let storage: Storage | undefined;
  try {storage=window.localStorage;} catch { /* In-memory settings remain usable. */ }
  const motionPreference=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const systemReducedMotion=motionPreference?.matches ?? false;
  let settings=loadAppSettings(storage,systemReducedMotion), persisted=Boolean(storage);
  let screen: Screen='directory', disposed=false, renderGeneration=0, returnFocusAction='', nextFocusAction='';
  let activitiesFromManual = false;
  let selectedStart: ValentineStartPointId = DEFAULT_VALENTINE_START_POINT.id;
  let stopModelSelectors:(()=>void)|undefined;
  const app=document.createElement('div');app.className='app-concept';
  app.innerHTML=`<link rel="stylesheet" href="/runtime/valentine/frontier-ui/fonts.css"><div class="app-atmosphere" aria-hidden="true"></div><div class="app-world" aria-label="Valentine Solo-Vorschau"></div>
    <div class="app-concept-tag">VALENTINE <span>· ${import.meta.env.DEV ? 'ENTWICKLUNG' : 'LOKALE ERKUNDUNG'}</span></div>
    <button type="button" class="app-system-toggle" data-action="system" hidden>Menü <kbd>${keyLabel(FOOT_KEYS.menu)}</kbd></button>
    <section class="app-overlay" aria-label="Valentine Menü"></section>`;
  root.append(app);
  const world=app.querySelector<HTMLElement>('.app-world');
  const overlay=app.querySelector<HTMLElement>('.app-overlay');
  const menuButton=app.querySelector<HTMLButtonElement>('.app-system-toggle');
  if(!world || !overlay || !menuButton) {app.remove();throw new Error('App surfaces unavailable');}
  const controller: AppSessionController=new AppSessionController(()=>bootstrapGame(world,{
    pixelRatioCap:settings.pixelRatioCap,runtimeOptions:{startPointId:selectedStart,onAccountChanged:()=>{void accounts.load();},isInputCaptured:()=>controller.inputCaptured,reducedMotion:()=>settings.reducedMotion},
  }),()=> {
    screen=controller.state==='menu'?'directory':controller.state==='paused'?'system':controller.state==='playing'?'game':controller.state;
    if(controller.state==='paused' && controller.recoveryResult && !controller.recovering) nextFocusAction='recover';
    render();
  });
  const accounts=new AccountController(()=>{if(!disposed)render();});
  const accountScreens=['character','login','register','password-reset','password-update','verify'];
  let verification:{tokenHash:string;type:'email'|'recovery'}|null=null;

  const button=(action: string,label: string,primary=false): string=>`<button type="button" data-action="${action}"${primary?' class="primary"':''}>${label}</button>`;
  const back=(): string=>button('back',screen==='activities' && activitiesFromManual?'Zurück zur Anleitung':controller.hasSession?'Zurück zum Systemmenü':'Zurück zum Hauptmenü');
  const title=(eyebrow: string,heading: string,body: string): string=>`<div class="app-eyebrow">${eyebrow}</div><h1>${heading}</h1><p class="app-lead">${body}</p>`;
  const modeCards=(): string=>`<div class="app-mode-grid">
    <article data-mode="solo">
      <img class="app-mode-emblem" src="/runtime/valentine/frontier-ui/solo-emblem.png" alt="" width="512" height="512">
      <h2>Allein erkunden</h2><p>Wähle deinen Startpunkt und entdecke Valentine. Du kannst direkt als Gast spielen.</p>
      ${button('start','Singleplayer',true)}
    </article>
    <article data-mode="private" class="planned">
      <img class="app-mode-emblem" src="/runtime/valentine/frontier-ui/posse-emblem.png" alt="" width="512" height="512">
      <h2>Private Session</h2><p>Gemeinsam mit eingeladenen Freunden spielen.</p>
      <button type="button" disabled>Noch nicht verfügbar</button>
    </article>
    <article data-mode="discord" class="planned">
      <img class="app-mode-emblem" src="/runtime/valentine/frontier-ui/discord-emblem.png" alt="" width="512" height="512">
      <h2>Discord-Session</h2><p>Valentine mit deiner Gruppe in Discord starten.</p>
      <button type="button" disabled>Noch nicht verfügbar</button>
    </article>
  </div>`;
  const startPointPicker=(): string => {
    const choices = VALENTINE_START_POINTS.map(point => `
      <button type="button" class="app-start-point" data-action="spawn-${point.id}"
        aria-pressed="${selectedStart===point.id}">
        <img src="${point.image}" alt="" width="800" height="450">
        <span><strong>${point.label}</strong><small>${point.description}</small></span>
      </button>`).join('');
    return `<div class="app-start-points" role="group" aria-label="Startpunkte">${choices}</div>
      <div class="app-start-actions">${button('spawn-back','Zurück')}${button('launch-solo','Singleplayer starten',true)}</div>`;
  };
  const ledgerFrame=(content:string):string=>`<div class="app-ledger"><header class="app-ledger-header"><img class="app-portrait" src="/runtime/valentine/frontier-ui/outlaw-portrait.png" alt="" width="512" height="512"><div><div class="app-eyebrow">The Valentine Chronicles</div><h1 class="app-wordmark">RDO <em>RPG</em></h1></div><div class="app-ledger-connection">${accountHeader(accounts)}</div></header><div class="app-ledger-body"><nav class="app-ledger-nav" aria-label="Hauptmenü"><div class="app-eyebrow">Hauptmenü</div>${button('modes','Spielen <span>→</span>',screen==='directory'||screen==='modes')}${button('character','Charakter <span>→</span>',screen==='character')}${button('activities','Minigames <span>→</span>')}${button('settings','Einstellungen <span>→</span>')}${button('manual','Anleitung <span>→</span>')}${button('status','Projektstand <span>→</span>')}</nav><section class="app-ledger-main" aria-label="${accountScreens.includes(screen)?'Spielerprofil und Anmeldung':'Spielmodus wählen'}">${content}</section></div></div>`;
  const frontierLedger=(): string=>ledgerFrame(`<h2 class="app-ledger-title">Valentine spielen</h2>${modeCards()}`);
  const applySettings=(): void=> {
    app.style.setProperty('--app-scale',String(settings.uiScale/100));
    app.dataset.reducedMotion=String(settings.reducedMotion);
    controller.setPixelRatioCap(settings.pixelRatioCap);
  };
  const persist=(): void=> {
    persisted=saveAppSettings(storage,settings);
    const status=overlay.querySelector<HTMLElement>('[data-save-state]');
    if(status) status.textContent=persisted?'Auf diesem Gerät gespeichert.':'Nur für diese Sitzung: Browser-Speicher nicht verfügbar.';
  };
  function render(): void {
    if(disposed || !overlay || !world || !menuButton) return;
    stopModelSelectors?.();stopModelSelectors=undefined;
    const generation=++renderGeneration;
    app.dataset.screen=screen;app.dataset.sessionState=controller.state;
    const playing=screen==='game';
    overlay.hidden=playing;menuButton.hidden=!playing;world.hidden=!controller.hasSession;
    overlay.setAttribute('role',controller.hasSession?'dialog':'region');
    overlay.setAttribute('aria-modal',controller.hasSession?'true':'false');
    if(playing) {overlay.innerHTML='';}
    else {
      let content='';
      switch(screen) {
        case 'character': case 'login': case 'register': case 'password-reset': case 'password-update': case 'verify': content=ledgerFrame(accountView(screen,accounts));break;
        case 'directory': content=frontierLedger();break;
        case 'modes': content=frontierLedger();break;
        case 'loading': content=`${title('','Valentine wird geladen','Der gewählte Startpunkt wird vorbereitet.')}<div class="app-loading" role="status">Die Welt wird geladen …</div>${button('leave','Laden abbrechen')}`;break;
        case 'spawn': content=`<h2>Startpunkt wählen</h2>${startPointPicker()}`;break;
        case 'system': content=`${title('Du bist in Valentine','Systemmenü','Die lokale Bewegung und Kamerasteuerung ruhen, solange dieses Menü geöffnet ist.')}<nav class="app-system-nav" aria-label="Systemmenü">${controller.recovering?'<button type="button" disabled>Fortsetzen</button>':button('resume','Fortsetzen',true)}${controller.recovering?'<button type="button" disabled>Straßenpunkt wird geprüft …</button>':button('recover','Zur Straße zurücksetzen')}${button('activities','Minigames')}${button('settings','Einstellungen')}${button('manual','Anleitung')}${button('status','Quellen- und Projektstand')}${button('leave','Solo-Vorschau beenden')}</nav><p data-recovery-status role="status"></p>`;break;
        case 'settings': content=`${title('Dein Gerät, deine Ansicht','Einstellungen','Passe Lesbarkeit, Menübewegung und Render-Auflösung für dieses Gerät an.')}<div class="app-settings"><label for="app-text-scale">Textgröße <output id="app-scale-value">${settings.uiScale}%</output></label><input id="app-text-scale" data-setting="uiScale" type="range" min="100" max="150" step="25" value="${settings.uiScale}"><label for="app-pixel-ratio">Render-Auflösung: maximaler Gerätefaktor</label><select id="app-pixel-ratio" data-setting="pixelRatioCap">${[1,1.5,2].map(v=>`<option value="${v}"${settings.pixelRatioCap===v?' selected':''}>${v}×${v===2?' · Standard':''}</option>`).join('')}</select><p class="app-note">Begrenzt den tatsächlichen Canvas-Backbuffer auf die Geräteauflösung. Sichtbar bei Geräten mit höherem Pixelfaktor.</p><label class="app-check"><input data-setting="reducedMotion" type="checkbox"${settings.reducedMotion?' checked':''}>Kamera- und Menüanimationen reduzieren</label><p class="app-note">Audio, Voice, Schatten und FOV sind hier nicht als Scheinregler aktiv. Die aktuelle Kamera ist orthografisch.</p><p data-save-state role="status">${persisted?'Auf diesem Gerät gespeichert.':'Nur für diese Sitzung: Browser-Speicher nicht verfügbar.'}</p>${button('reset-settings','Einstellungen zurücksetzen')}${back()}</div>`;break;
        case 'activities': content=`<h1 data-screen-heading tabindex="-1">Minigames in Gebäuden</h1><p class="app-lead">Geh zum Spielort und wähle die Aktion vor Ort.</p>${minigameLocations()}${back()}`;break;
        case 'manual': content=`<h1>Anleitung</h1><dl class="app-manual">${footControlGuide().map(row => `<dt>${row.keys}</dt><dd>${row.description}</dd>`).join('')}</dl><p class="app-note">Das responsive Menü ist mobil nutzbar. Eine vollständige Touch-Weltsteuerung ist noch nicht implementiert.</p>${button('activities','Minigame-Anleitungen')} ${back()}`;break;
        case 'status': content=`<h1>Projektstand</h1><p class="app-lead" data-client-version>Client-Version ${escapeAccount(clientVersion)} · ${import.meta.env.DEV ? 'Entwicklung' : 'Lokaler Build'}</p><p>Valentine ist im Singleplayer verfügbar. Private Sessions und Discord sind in diesem Build noch geschlossen.</p>${modelCredits()}${back()}`;break;
        case 'error': content=`${title('','Valentine konnte nicht starten','Wähle einen Startpunkt oder kehre zum Hauptmenü zurück.')}<p data-error-detail role="alert"></p>${button('start','Startpunkt wählen',true)}${button('leave','Zum Hauptmenü')}`;break;
        default: content=`${title('','Ansicht nicht verfügbar','Kehre zum Menü zurück.')} ${back()}`;
      }
      overlay.innerHTML=`<div class="app-page">${!['directory','modes',...accountScreens].includes(screen)?'<div class="app-small-brand">RDO RPG <span>◆</span> Valentine</div>':''}${content}<footer><span>VALENTINE · NEW HANOVER</span><span>Lokale Erkundung · Welt im Aufbau</span></footer></div>`;
      const recoveryStatus=overlay.querySelector<HTMLElement>('[data-recovery-status]');
      if(recoveryStatus) recoveryStatus.textContent=controller.recovering?'Straßenpunkt und freier Weg werden geprüft …':controller.recoveryResult?.message ?? 'Wenn du festhängst, kannst du zu einem geprüften Straßenpunkt zurückkehren.';
      const errorDetail=overlay.querySelector<HTMLElement>('[data-error-detail]');
      if(errorDetail) errorDetail.textContent=controller.error ?? 'Unbekannter Startfehler';
    }
    if(screen==='character')void import('./ModelSelector').then(module=>{
      if(disposed||generation!==renderGeneration||!overlay.isConnected)return;
      stopModelSelectors=module.mountModelSelectors(overlay,accounts.profile?.id??'guest',()=>settings.reducedMotion||Boolean(motionPreference?.matches));
    }).catch(()=>{/* Missing WebGL/module leaves unavailable tiles without breaking account forms. */});
    requestAnimationFrame(()=> {
      if(disposed || generation!==renderGeneration || !app.isConnected) return;
      if(playing) {const canvas=world.querySelector('canvas');if(canvas){canvas.tabIndex=0;canvas.focus();}}
      else {
        const preferred=nextFocusAction?overlay.querySelector<HTMLElement>(`[data-action="${nextFocusAction}"]`):null;
        (preferred ?? overlay.querySelector<HTMLElement>('[data-screen-heading],button:not(:disabled),input,select'))?.focus();
        nextFocusAction='';
      }
    });
  }
  const open=(next: Screen): void=> {
    if(controller.state==='playing') controller.pause();
    screen=next;render();
  };
  const goBack=(): void=> {
    if (screen==='activities' && activitiesFromManual) {
      activitiesFromManual=false;nextFocusAction='activities';open('manual');return;
    }
    nextFocusAction=returnFocusAction;screen=controller.hasSession?'system':'directory';render();
  };
  const cleanup: (()=>void)[]=[];
  const listen=(node: EventTarget | null,type: string,callback: (event: Event)=>void,options?: AddEventListenerOptions | boolean): void=> {
    if(!node) return;
    const guarded=(event: Event): void=> {try {if(!event || disposed || !app.isConnected || event.defaultPrevented || isDetachedTarget(event)) return; callback(event);}catch(error){console.error(`App ${type} failed.`,error);}};
    node.addEventListener(type,guarded,options);cleanup.push(()=>node.removeEventListener(type,guarded,options));
  };
  listen(app,'click',(event)=> {
    if(!(event.target instanceof Element)) return;
    const target=event.target.closest<HTMLButtonElement>('button[data-action]');
    if(!target || target.disabled || !app.contains(target)) return;
    const action=target.dataset.action;
    if(accountScreens.includes(action??'')){if(['verification-required','reset-requested'].includes(accounts.state))accounts.state='signed-out';returnFocusAction=action??'';open(action!);}
    else if(action==='account-retry')void accounts.load();
    else if(action==='account-discord')void accountAction('/discord/link/start',{},true);
    else if(action==='account-logout'||action==='account-logout-all'){controller.leave();void accountAction(action==='account-logout'?'/auth/logout':'/auth/logout-all',{});}
    else if(action==='account-verify'&&verification)void confirmVerification();
    else if(action==='account-history')void showHistory();
    else if(action==='activities') {
      activitiesFromManual=screen==='manual';
      if(!activitiesFromManual) returnFocusAction=action;
      open(action);
    }
    else if(['settings','manual','status'].includes(action??'')) {returnFocusAction=action??'';open(action!);}
    else if(action==='modes') {nextFocusAction='start';open('modes');}
    else if(action==='start') {nextFocusAction=`spawn-${selectedStart}`;open('spawn');}
    else if(action==='spawn-back' && screen==='spawn') {nextFocusAction='start';open('modes');}
    else if(action==='launch-solo' && screen==='spawn') void controller.start();
    else if(action?.startsWith('spawn-') && screen==='spawn') {
      const point=findValentineStartPoint(action.slice('spawn-'.length));
      if(point){selectedStart=point.id;nextFocusAction=action;render();}
    }
    else if(action==='system') controller.pause();
    else if(action==='recover') void controller.resetToRoad();
    else if(action==='resume') controller.resume();
    else if(action==='leave') controller.leave();
    else if(action==='back') goBack();
    else if(action==='reset-settings') {settings=normalizeAppSettings(null,systemReducedMotion);persist();applySettings();render();}
  });
  async function accountAction(path:string,body:unknown,navigate=false,method='POST'):Promise<void>{
    try{
      const data=await accounts.action(path,body,method);if(disposed||!data)return;
      if(navigate){const url=new URL(data.url,location.origin);if(url.protocol!=='https:')throw new Error('Invalid provider URL');location.assign(url.href);return;}
      if(data.state==='password-update'){open('password-update');return;}
      if(data.profile){await accounts.load();if(!disposed)open('character');}
      else if(data.state==='signed-out')open('login');else render();
    }catch{if(!disposed)accounts.feedback('accounts_unavailable');}
  }
  async function confirmVerification():Promise<void>{
    if(!verification||accounts.busy)return;
    try{
      const data=await accounts.action('/auth/verify',verification);if(!data||disposed)return;
      verification=null;
      if(data.state==='password-update')open('password-update');
      else if(data.profile){await accounts.load();if(!disposed)open('character');}
    }catch{if(!disposed)accounts.feedback('accounts_unavailable');}
  }
  async function showHistory():Promise<void>{
    const ownerId=accounts.profile?.id;if(!ownerId)return;
    try{
      const r=await fetch('/api/me/wallet/entries',{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(8000)});if(!r.ok)throw new Error('History unavailable');
      const data=await r.json();if(disposed||screen!=='character'||accounts.profile?.id!==ownerId)return;
      const list=overlay?.querySelector<HTMLElement>('[data-account-history]');
      if(list)list.innerHTML=`<ul class="app-wallet-history">${data.entries.map((v:any)=>`<li>${escapeAccount(v.reason)} <strong>${escapeAccount(v.amount)} Coins</strong></li>`).join('')}</ul>`;
    }catch{if(!disposed)accounts.feedback('accounts_unavailable');}
  }
  listen(app,'submit',event=>{
    if(!(event.target instanceof HTMLFormElement)||!event.target.dataset.accountForm)return;
    event.preventDefault();if(accounts.busy)return;
    const form=event.target,data=new FormData(form),mode=form.dataset.accountForm;
    const values:Record<string,FormDataEntryValue>={};data.forEach((value,name)=>{values[name]=value;});
    if((mode==='register'||mode==='password-update')&&values.password!==values.confirmPassword){accounts.feedback('password_mismatch');return;}
    if(mode==='profile')void accountAction('/me',{displayName:values.displayName},false,'PATCH');
    else if(mode==='unlink')void accountAction('/discord/unlink',{password:values.password});
    else if(['login','register','password-reset','password-update'].includes(mode??''))void accountAction('/auth/'+mode,{...values,remember:data.get('remember')==='on'});
  });
  listen(app,'contextmenu',event=>{if(event)event.preventDefault();},{capture:true});
  listen(app,'change',(event)=> {
    const target=event.target;
    if(!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return;
    const key=target.dataset.setting;
    if(key==='uiScale') settings=normalizeAppSettings({...settings,uiScale:Number(target.value)});
    else if(key==='pixelRatioCap') settings=normalizeAppSettings({...settings,pixelRatioCap:Number(target.value)});
    else if(key==='reducedMotion' && target instanceof HTMLInputElement) settings={...settings,reducedMotion:target.checked};
    else return;
    applySettings();persist();const output=app.querySelector<HTMLOutputElement>('#app-scale-value');if(output)output.value=`${settings.uiScale}%`;
  });
  listen(app,'error',(event)=> {
    if(event.target instanceof HTMLImageElement) event.target.hidden=true;
  },true);
  listen(window,'keydown',(event)=> {
    const key=event as KeyboardEvent;
    if(key.isComposing || key.ctrlKey || key.metaKey || key.altKey || key.key==='Process') return;
    if(key.key===FOOT_KEYS.menu && !key.repeat) {
      key.preventDefault();
      if(controller.state==='loading') controller.leave();
      else if(screen==='spawn') {nextFocusAction='start';open('modes');}
      else if(screen==='game') {if(!controller.closeInteractionMenu()) controller.pause();}
      else if(screen==='system') controller.resume();
      else if(screen!=='directory') goBack();
    }
    if(key.key==='Tab' && controller.hasSession && screen!=='game') {
      const focusable=Array.from(overlay.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,a[href]')).filter(n=>n.getClientRects().length);
      if(!focusable.length) return;
      const first=focusable[0],last=focusable[focusable.length-1],active=document.activeElement;
      if(key.shiftKey && (active===first || !overlay.contains(active))) {key.preventDefault();last.focus();}
      else if(!key.shiftKey && (active===last || !overlay.contains(active))) {key.preventDefault();first.focus();}
    }
  });
  const api={getState:()=>({screen,sessionState:controller.state,inputCaptured:controller.inputCaptured,settings:{...settings},persisted,recovering:controller.recovering}),showScreen:open};
  if(import.meta.env.DEV) window.__rdoAppConcept=api;
  try{
    const query=new URLSearchParams(location.search),view=query.get('account');
    if(view==='profile'||view==='login')screen=view==='profile'?'character':'login';
    const tokenHash=query.get('token_hash'),type=query.get('type');
    if(tokenHash&&(type==='email'||type==='recovery')){verification={tokenHash,type};screen='verify';}
    if(query.get('auth_error')){accounts.error='auth_cancelled';screen='login';}
    if(view||tokenHash){for(const name of ['account','token_hash','type','auth_error'])query.delete(name);const cleanUrl=new URL(location.href);cleanUrl.search=query.toString();history.replaceState(null,'',cleanUrl.href);}
  }catch{/* A blocked History API does not prevent opening the menu. */}
  applySettings();render();void accounts.load();
  return ()=> {
    if(disposed) return;
    disposed=true;stopModelSelectors?.();accounts.dispose();verification=null;cleanup.forEach(stop=>stop());controller.leave();app.remove();
    if(window.__rdoAppConcept===api) delete window.__rdoAppConcept;
  };
}

export {startAppShell as startAppConcept};

declare global {interface Window {__rdoAppConcept?: {getState(): {screen:string;sessionState:string;inputCaptured:boolean;settings:AppSettings;persisted:boolean;recovering:boolean};showScreen(screen:string):void};}}
