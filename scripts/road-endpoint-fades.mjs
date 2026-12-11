const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
function segmentDistance(p,a,b){const dx=b.x-a.x,dz=b.z-a.z,l=dx*dx+dz*dz,t=l?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.z-a.z)*dz)/l)):0;return Math.hypot(p.x-a.x-t*dx,p.z-a.z-t*dz);}
/** Soften actual dead ends; connected source-road joints remain fully covered. */
export function roadEndpointFades(trace,traces,{width,endFade=0}){
 const points=trace.points;if(points.length<2)return{start:0,end:0,length:0};
 const length=points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-points[i].x,p.z-points[i].z),0),fade=Math.min(endFade,length/3);
 if(Math.hypot(points[0].x-points.at(-1).x,points[0].z-points.at(-1).z)<.001)return{start:0,end:0,length};
 const connected=p=>traces.some(other=>other!==trace&&other.kind==='road'&&other.points.slice(1).some((b,i)=>segmentDistance(p,other.points[i],b)<=width/2));
 return{start:connected(points[0])?0:fade,end:connected(points.at(-1))?0:fade,length};
}
/** Changes COLOR_0 alpha only: positions, normals, UVs, routes and support stay exact.
 * Recompute from existing authored UVs rather than multiplying a previous patch. */
export function applyRoadEndpointFades(doc,traces,road){
 if(![road.width,road.edgeFade,road.endFade??0].every(Number.isFinite)||road.width<=0||road.edgeFade<=0||(road.endFade??0)<0)throw new Error('Invalid authored road fading configuration');
 const plans=new Map(traces.filter(t=>t.kind==='road').map(t=>[t.id,roadEndpointFades(t,traces,road)])),changed=[];
 for(const node of doc.getRoot().listNodes()){
  const cap=plans.get(node.getName());if(!cap)continue;let vertices=0;
  for(const primitive of node.getMesh()?.listPrimitives()??[]){
   if(primitive.getMaterial()?.getName()!=='authored-road-dirt')continue;
   const uv=primitive.getAttribute('TEXCOORD_0'),color=primitive.getAttribute('COLOR_0');
   if(!uv||!color||color.getElementSize()!==4||uv.getCount()!==color.getCount())throw new Error('Missing authored road UV/alpha: '+node.getName());
   const uvs=uv.getArray(),colors=color.getArray();
   for(let i=0;i<uv.getCount();i++){
    const along=uvs[i*2+1]*3,edge=smooth((road.width/2-Math.abs(uvs[i*2]*3))/road.edgeFade);
    colors[i*4+3]=edge*(cap.start?smooth(along/cap.start):1)*(cap.end?smooth((cap.length-along)/cap.end):1);vertices++;
   }
  }
  if(vertices)changed.push({id:node.getName(),...cap,vertices});
 }
 return changed;
}
