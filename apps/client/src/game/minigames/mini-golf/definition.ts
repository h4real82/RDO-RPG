import {createImportedGame} from '../imported/ImportedGameHost';
import type {Venue} from '../types';
export function create(parent:HTMLElement,_variant:unknown,_venue:Venue){
 return createImportedGame(parent,{id:'mini-golf',title:'Valentine Golf',src:'/minigames/gemini/golf.html',allowSameOrigin:true,
 description:'19 markierte Löcher auf der Projektkarte · eigenständige Übung'});
}
