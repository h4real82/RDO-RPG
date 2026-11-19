export interface Point { x: number; z: number }
/** The drawn chevron points along the plane's local +Y, which becomes world -Z. */
export const boostPlaneRotation=(direction:Point)=>Math.atan2(direction.x,direction.z)+Math.PI;
export function crossesFinish(from:Point,to:Point,start:Point,direction:Point,halfWidth:number){
 const before=(from.x-start.x)*direction.x+(from.z-start.z)*direction.z;
 const after=(to.x-start.x)*direction.x+(to.z-start.z)*direction.z;
 if(before>=0||after<0)return false;
 const t=-before/(after-before),x=from.x+(to.x-from.x)*t,z=from.z+(to.z-from.z)*t;
 return Math.abs((x-start.x)*direction.z-(z-start.z)*direction.x)<=halfWidth;
}
export function insideLoop(p: Point, loop: readonly Point[]) {
  let inside = false;
  for(let i=0,j=loop.length-1;i<loop.length;j=i++) {
    const a=loop[i],b=loop[j];
    if ((a.z>p.z)!==(b.z>p.z) && p.x<(b.x-a.x)*(p.z-a.z)/(b.z-a.z)+a.x) inside=!inside;
  }
  return inside;
}
/** Yellow loops use even/odd fill: outside perimeter minus all inner islands. */
export function insideTrack(p: Point, loops: readonly Point[][]) {
  return loops.reduce((inside,loop) => insideLoop(p,loop) ? !inside : inside,false);
}
export function closestBoundary(p: Point, loops: readonly Point[][]) {
  let best={x:0,z:0,distance:Infinity,tx:1,tz:0};
  for(const loop of loops) for(let i=0;i<loop.length;i++) {
    const a=loop[i],b=loop[(i+1)%loop.length],dx=b.x-a.x,dz=b.z-a.z,len2=dx*dx+dz*dz;
    if (!len2) continue;
    const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/len2));
    const x=a.x+t*dx,z=a.z+t*dz,distance=Math.hypot(p.x-x,p.z-z);
    if(distance<best.distance) best={x,z,distance,tx:dx/Math.sqrt(len2),tz:dz/Math.sqrt(len2)};
  }
  return best;
}
/** Swept, substepped contact retains tangential travel and prevents crossing a bale row. */
export function slideTrack(from: Point,to: Point,loops: readonly Point[][],radius=1) {
  let p={...from},contacts=0;
  const count=Math.max(1,Math.ceil(Math.hypot(to.x-from.x,to.z-from.z)/.4));
  let dx=(to.x-from.x)/count,dz=(to.z-from.z)/count;
  let tangent={x:0,z:0};
  for(let i=0;i<count;i++) {
    let next={x:p.x+dx,z:p.z+dz};
    const edge=closestBoundary(next,loops),inside=insideTrack(next,loops);
    if(!inside || edge.distance<radius) {
      let nx=-edge.tz,nz=edge.tx;
      if(!insideTrack({x:edge.x+nx*.1,z:edge.z+nz*.1},loops)){nx=-nx;nz=-nz;}
      next={x:edge.x+nx*(radius+.015),z:edge.z+nz*(radius+.015)};
      const outward=dx*nx+dz*nz;
      if(outward<0){dx-=outward*nx;dz-=outward*nz;}
      tangent={x:edge.tx,z:edge.tz}; contacts++;
    }
    p=next;
  }
  return {...p,contacts,tangent};
}
