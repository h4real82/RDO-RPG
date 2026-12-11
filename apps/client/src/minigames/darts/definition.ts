import {DartsGame} from './DartsGame';
import {Darts301} from './Darts301';
import type {Venue} from '../types';
export function create(parent:HTMLElement,variant:unknown,_venue:Venue){return (variant as {id?:string}|null)?.id==='saloon-301'?new Darts301(parent):new DartsGame(parent,variant);}
