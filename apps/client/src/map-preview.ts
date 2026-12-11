import { FOOT_KEYS, keyLabel } from './game/input/FootControls';
import{bootstrapGame}from'./game/bootstrap';
import{FallbackMenu}from'./game/interaction/FallbackMenu';
import{isDetachedTarget}from'./game/input/InputTarget';
import{COWBOY_CREDIT,COWBOY_SOURCE}from'./game/player/CowboyAvatar';
import{BUILDINGS}from'./game/buildings/BuildingRegistry';
import{MINIGAMES}from'./minigames/MinigameRegistry';

/** Local distributable map entry. Uses the production runtime without DEV hooks. */
try{
 const root=document.getElementById('game-container');if(!root)throw new Error('Game root missing.');
 const pause=new FallbackMenu();
 const showActivities=()=>pause.open('Minigames · Spielorte in Valentine',BUILDINGS.playable.flatMap(building=>{
  const actions=building.actions.filter(action=>{try{return Boolean(action.gameId&&action.variantId&&MINIGAMES.resolve(action.gameId,action.variantId));}catch{return false;}});
  return actions.length?[{label:building.name,run:()=>pause.open(`${building.name}: ${actions.map(a=>a.label??a.id).join(' · ')}. Betritt das Gebäude, gehe zum passenden Tisch oder Ansprechpartner und drücke ${keyLabel(FOOT_KEYS.interact)}.`,[{label:'Alle Spielorte',run:showActivities}])}]:[];
 }));
 const session=bootstrapGame(root,{runtimeOptions:{isInputCaptured:()=>pause.isOpen},onStartupError:error=>{console.error('Valentine map failed to start.',error);const message=document.createElement('p');message.setAttribute('role','alert');message.textContent='Die Karte konnte nicht geladen werden. Bitte den lokalen Kartenstart erneut öffnen.';root.append(message);}});
 const onMenuKey=(event:KeyboardEvent)=>{try{
  if(!event||event.key!==FOOT_KEYS.menu||event.repeat||event.defaultPrevented||event.isComposing||event.ctrlKey||event.metaKey||event.altKey||!root.isConnected||isDetachedTarget(event))return;
  // Capture before runtime input: it sees defaultPrevented and clears held keys.
  event.preventDefault();
  if(pause.isOpen){pause.close();return;}
  if(session.closeInteractionMenu())return;
  pause.open('Spielmenü · Valentine',[{label:'Fortsetzen',run:()=>pause.close()},{label:'Minigames & Spielorte',run:showActivities},{label:'Cowboy · Modellnachweis',run:()=>pause.open(COWBOY_CREDIT,[{label:'Modellherkunft öffnen',run:()=>{window.open(COWBOY_SOURCE,'_blank','noopener,noreferrer');}}])}]);
 }catch(error){console.error('Could not process map menu input.',error);}};
 // The tactical briefing owns Escape in window capture before it reaches the game menu.
 document.addEventListener('keydown',onMenuKey,true);
 window.addEventListener('pagehide',event=>{try{if(!event)return;document.removeEventListener('keydown',onMenuKey,true);pause.close();session.dispose();}catch(error){console.error('Could not close map preview.',error);}},{once:true});
}catch(error){console.error('Valentine map startup failed.',error);}
