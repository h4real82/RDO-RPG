import {createImportedGame} from '../imported/ImportedGameHost';
import type {Venue} from '../types';
export function create(parent:HTMLElement,_variant:unknown,_venue:Venue){
 return createImportedGame(parent,{id:'valentine-kart',title:'Valentine Kart',src:'/minigames/gemini/kart.html',allowSameOrigin:true,
 description:'5 markierte Rundkurse auf der Projektkarte · eigenständiges Übungsrennen'});
}
