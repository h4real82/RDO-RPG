/** Subtract a visible authored gate's passage from inferred fence centre-lines.
 * Applies equally to visible rails and their sole collision hull. */
export function gateClearSpans(a,b,openings){
 const length=Math.hypot(b.x-a.x,b.z-a.z);if(length<1e-6)return[];const cuts=[];
 for(const g of openings){
  if(![g.x,g.z,g.yaw,g.width,g.depth].every(Number.isFinite)||g.width<=0||g.depth<=0)throw new Error('Invalid authored gate clearance');
  const co=Math.cos(g.yaw),si=Math.sin(g.yaw),local=p=>({x:(p.x-g.x)*co-(p.z-g.z)*si,z:(p.x-g.x)*si+(p.z-g.z)*co}),p=local(a),q=local(b);
  let lo=0,hi=1,intersects=true;
  for(const[axis,half]of[['x',g.width/2],['z',g.depth/2]]){const delta=q[axis]-p[axis];if(Math.abs(delta)<1e-10){if(Math.abs(p[axis])>half){intersects=false;break;}}else{const t0=(-half-p[axis])/delta,t1=(half-p[axis])/delta;lo=Math.max(lo,Math.min(t0,t1));hi=Math.min(hi,Math.max(t0,t1));if(lo>=hi-1e-9){intersects=false;break;}}}
  if(intersects)cuts.push([lo,hi]);
 }
 if(!cuts.length)return[{a,b}];cuts.sort((a,b)=>a[0]-b[0]);const merged=[];for(const c of cuts){const last=merged.at(-1);if(last&&c[0]<=last[1]+1e-6)last[1]=Math.max(last[1],c[1]);else merged.push([...c]);}
 const point=t=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t}),spans=[];let cursor=0;
 for(const[start,end]of[...merged,[1,1]]){if((start-cursor)*length>=.25)spans.push({a:point(cursor),b:point(start)});cursor=Math.max(cursor,end);}
 return spans;
}
