import index from './registry.json';
import type {MinigameDefinition} from './types';
const files=import.meta.glob('./*/game.json',{eager:true,import:'default'});
const variants=import.meta.glob('./*/variants/*.json',{eager:true,import:'default'});
const base='./';
export function createMinigameRegistry(all:MinigameDefinition[]){
  const definitions=new Map<string,MinigameDefinition>();
  for(const definition of all){if(definitions.has(definition.id))throw new Error('Duplicate minigame');definitions.set(definition.id,definition);}
  return {all,
    isPlayable(gameId:string,variantId?:string){
      const game=definitions.get(gameId);
      if(!game || game.planned || !game.load || !game.modes.includes('local-practice'))return false;
      return variantId ? game.variants.has(variantId) : true;
    },
    resolve(gameId:string,variantId:string){
      const game=definitions.get(gameId);
      if(!game)throw new Error('Dieses Spiel ist noch nicht verfügbar.');
      if(game.planned || !game.load || !game.modes.includes('local-practice'))throw new Error('Dieses Spiel befindet sich noch in Vorbereitung.');
      const variant=game.variants.get(variantId);if(!variant)throw new Error('Diese Spielvariante ist nicht verfügbar.');
      return {variant,load:game.load};
    }};
}
const LOADERS: Record<string, () => Promise<unknown>> = {
  darts: () => import('./darts/definition'),
  poker: () => import('./poker/definition'),
  'valentine-kart': () => import('./valentine-kart/definition'),
  blackjack: () => import('./blackjack/definition'),
  archery: () => import('./archery/definition'),
  boxing: () => import('./boxing/definition'),
  duel: () => import('./duel/definition'),
  'color-cards': () => import('./color-cards/definition'),
  'horse-race': () => import('./horse-race/definition'),
  'mini-golf': () => import('./mini-golf/definition'),
  schwimmen: () => import('./schwimmen/definition'),
  wettsaufen: () => import('./wettsaufen/definition'),
  maexchen: () => import('./maexchen/definition'),
  skat: () => import('./skat/definition'),
  'quake-valentine': () => import('./quake-valentine/definition'),
};
export const MINIGAMES=createMinigameRegistry(index.games.map(ref=>{
  const raw=files[base+ref.file] as {id:string;name?:string;notes?:string;implementationStatus:string;implementedModes:string[];variants:{id:string;file:string}[]};
  if(!raw || raw.id!==ref.id)throw new Error('Invalid game catalog');
  const configs=new Map<string,unknown>();
  for(const variant of raw.variants){
    const value=variants[base+ref.file.replace('game.json','')+variant.file] as {id:string;gameId:string};
    if(!value || value.id!==variant.id || value.gameId!==raw.id || configs.has(value.id))throw new Error('Invalid game variant');
    configs.set(value.id,value);
  }
  const planned = raw.implementationStatus === 'planned' || raw.implementedModes.length === 0 || !LOADERS[raw.id];
  return {id:raw.id,name:raw.name,notes:raw.notes,status:raw.implementationStatus,planned,modes:raw.implementedModes,variants:configs,
    load:planned ? undefined : ((LOADERS[raw.id] as unknown as MinigameDefinition['load']) ?? undefined)};
}));

export function isPlayableMinigame(gameId:string,variantId?:string):boolean{
  return MINIGAMES.isPlayable(gameId,variantId);
}
