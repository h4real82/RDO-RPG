import{Box3,Mesh,Vector3,type Camera}from'three';
import type{CameraGoal}from'../player/ContextCamera';
export interface ScreenPoint{x:number;y:number}
export type ScreenCorners=[ScreenPoint,ScreenPoint,ScreenPoint];
/** Project an actual cloth surface; the provider remains a visible DOM player. */
export function cinemaScreenPose(surface:Mesh,camera:Camera,viewport:{left:number;top:number;width:number;height:number}):{corners:ScreenCorners;goal:CameraGoal}{
 surface.updateWorldMatrix(true,false);surface.geometry.computeBoundingBox();const box=surface.geometry.boundingBox??new Box3();
 const points=[new Vector3(box.min.x,box.max.y,box.max.z+.002),new Vector3(box.max.x,box.max.y,box.max.z+.002),new Vector3(box.min.x,box.min.y,box.max.z+.002)].map(p=>surface.localToWorld(p));
 const center=points[1].clone().add(points[2]).multiplyScalar(.5),normal=new Vector3(0,0,1).transformDirection(surface.matrixWorld),pitch=.62;
 const height=points[0].distanceTo(points[2]),visibleHeight=Math.max(3,Math.min(8,height*Math.cos(pitch)*viewport.height/270));
 const corners=points.map(p=>{const projected=p.clone().project(camera);return{x:viewport.left+(projected.x+1)*viewport.width/2,y:viewport.top+(1-projected.y)*viewport.height/2};}) as ScreenCorners;
 return{corners,goal:{target:{x:center.x,y:center.y,z:center.z},visibleHeight,contain:true,lockZoom:true,yaw:Math.atan2(normal.x,normal.z),pitch}};
}
