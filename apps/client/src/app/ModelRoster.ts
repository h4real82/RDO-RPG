export type ModelKind='characters'|'horses';
export interface ModelSlot {id:string;kind:ModelKind;label:string;url:string;author?:string;source?:string;}
export const modelRoster:ModelSlot[]=(['characters','horses'] as const).flatMap(kind=>Array.from({length:8},(_,i)=>{
 const id=`${kind==='characters'?'cowboy':'horse'}-${String(i+1).padStart(2,'0')}`;
 const variant=variantRecipes[kind].find(entry=>entry.id===id);
 const credit=kind==='characters'?{label:variant?.label??'Western Cowboy',author:'human being',source:'https://sketchfab.com/3d-models/western-cowboy-rigged-160bf043b71c458984c81c717b7483c9'}:{label:variant?.label??'Pferd mit Sattel',author:'Ayan',source:'https://sketchfab.com/3d-models/animated-rigged-horse-with-saddle-b08743c2c4734fb98a4e0a2f5767c318'};
 return {id,kind,url:`/runtime/player-models/${kind}/${id}/model.glb`,...credit};
}));
/** One revolution per two minutes; capped delta avoids a jump after a hidden tab. */
export function modelRotation(angle:number,seconds:number,selected:boolean,reducedMotion:boolean):number {
 return selected&&!reducedMotion?(angle+Math.max(0,Math.min(.1,seconds))*Math.PI/60)%(Math.PI*2):angle;
}
import variantRecipes from '../../../../data/reference/player-models/variants.json';
