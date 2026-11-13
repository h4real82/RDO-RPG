import type { Position } from '../buildings/BuildingTypes';
import type { SpatialContext } from '../interiors/SpatialContext';

export interface CameraGoal {target:Position;visibleHeight:number;contain?:boolean;lockZoom?:boolean;yaw?:number;pitch?:number;weight?:number}
interface ActionFocus { position: Position; visibleHeight: number; yaw?: number; pitch?: number; weight?: number }

export function resolveContextCamera(context:SpatialContext,player:Position,aspect:number,yaw:number,focus?:ActionFocus):CameraGoal {
  if(context.mode==='outdoor' || !context.floor)return {target:{...player},visibleHeight:42};
  const c=context.floor.layout,sin=Math.sin(yaw-(c.yaw??0)),cos=Math.cos(yaw-(c.yaw??0));
  const width=Math.abs(c.width*cos)+Math.abs(c.depth*sin);
  const height=.8*(Math.abs(c.width*sin)+Math.abs(c.depth*cos))+1.8;
  const fit=Math.max(6,height/.84,width/(Math.max(.2,aspect)*.84));
  // Enhanced dynamic interior zoom: frames rooms ~40-60% larger so furnishings and characters are prominent and detailed
  const fitIndoor=Math.max(5.5,Math.min(20,fit*0.72));
  const target={x:c.x,y:c.floorY+.6,z:c.z};
  if (context.mode === 'indoor' && focus) {
    const dx = focus.position.x - player.x, dz = focus.position.z - player.z;
    const proximity = Math.max(0, Math.min(1, focus.weight ?? 1));
    const weight = proximity * proximity * (3 - 2 * proximity);
    const closeHeight = Math.max(focus.visibleHeight, (Math.hypot(dx, dz) + 1.3) / Math.max(.2, aspect));
    return {
      target: {
        x: target.x + (player.x + dx / 2 - target.x) * weight,
        y: target.y + ((player.y + 1.1 + focus.position.y) / 2 - target.y) * weight,
        z: target.z + (player.z + dz / 2 - target.z) * weight,
      },
      visibleHeight: fitIndoor + (closeHeight - fitIndoor) * weight,
      lockZoom: true, yaw: focus.yaw, pitch: focus.pitch, weight
    };
  }
  if(context.mode==='indoor')return {target,visibleHeight:fitIndoor,contain:true};
  const t=Math.max(0,Math.min(1,context.approach)),smooth=t*t*(3-2*t);
  return {target:{x:player.x+(target.x-player.x)*smooth*.35,y:player.y,z:player.z+(target.z-player.z)*smooth*.35},
    visibleHeight:42+(Math.min(30,fit)-42)*smooth};
}
