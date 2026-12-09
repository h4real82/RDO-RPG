import { playerModels } from '@rdo-rpg/shared';

export type { PlayerModelKind as ModelKind } from '@rdo-rpg/shared';
export const modelRoster = playerModels.map(model => ({ ...model, author: 'RDO-RPG Meshy & Blender 5.3 Pipeline' }));
/** One revolution per two minutes; capped delta avoids a jump after a hidden tab. */
export function modelRotation(angle:number,seconds:number,selected:boolean,reducedMotion:boolean):number {
 return selected&&!reducedMotion?(angle+Math.max(0,Math.min(.1,seconds))*Math.PI/60)%(Math.PI*2):angle;
}
