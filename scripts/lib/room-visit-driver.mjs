import {walkKeys} from './wasd-input-driver.mjs';

/** QA only: plan on supported room geometry, then use the ordinary guarded input. */
export async function visitRoomFixtures(page,layout){
 const plan=await page.evaluate(c=>{
  const a=window.__rdoPreview,co=Math.cos(c.yaw??0),si=Math.sin(c.yaw??0);
  const world=p=>({x:c.x+(p.x-c.x)*co+(p.z-c.z)*si,y:c.floorY,z:c.z-(p.x-c.x)*si+(p.z-c.z)*co});
  const nodes=[],nx=Math.floor((c.width-1.6)/.65)+1,nz=Math.floor((c.depth-1.6)/.65)+1;
  for(let iz=0;iz<nz;iz++)for(let ix=0;ix<nx;ix++)nodes.push(world({x:c.x-c.width/2+.8+ix*.65,z:c.z-c.depth/2+.8+iz*.65}));
  const clear=(p,q)=>[[0,0],[.18,0],[-.18,0],[0,.18],[0,-.18]].every(([dx,dz])=>{
   const target={...q,x:q.x+dx,z:q.z+dz},r=a.probeMove({...p,x:p.x+dx,z:p.z+dz},target);
   return r.allowed&&Math.abs(r.position.y-c.floorY)<.12&&Math.hypot(r.position.x-target.x,r.position.z-target.z)<.03;
  });
  const edges=nodes.map(()=>[]);
  for(let i=0;i<nodes.length;i++)for(const j of[i+1,i+nx]){
   if(j>=nodes.length||j===i+1&&Math.floor(i/nx)!==Math.floor(j/nx))continue;
   if(clear(nodes[i],nodes[j])&&clear(nodes[j],nodes[i])){edges[i].push(j);edges[j].push(i);}
  }
  const initial=a.getState().player,roots=nodes.map((p,i)=>({i,d:Math.hypot(p.x-initial.x,p.z-initial.z)})).filter(p=>p.d<1.8&&clear(initial,nodes[p.i])).sort((a,b)=>a.d-b.d);
  if(!roots.length)throw new Error('No supported room root with steering clearance');
  const root=roots[0].i,reach=new Set([root]),queue=[root];
  while(queue.length)for(const j of edges[queue.shift()])if(!reach.has(j)){reach.add(j);queue.push(j);}
  const targets=c.fixtures.map(f=>{
   const dx=c.x-f.position.x,dz=c.z-f.position.z,l=Math.hypot(dx,dz)||1,stand=Math.hypot(f.size.x/2,f.size.z/2)+.8;
   const p=world({x:f.position.x+dx/l*stand,z:f.position.z+dz/l*stand});
   const node=[...reach].reduce((best,i)=>Math.hypot(nodes[i].x-p.x,nodes[i].z-p.z)<Math.hypot(nodes[best].x-p.x,nodes[best].z-p.z)?i:best,root);
   return{id:f.id,node};
  });
  const route=(start,end)=>{
   const previous=new Map(),seen=new Set([start]),q=[start];
   while(q.length){const i=q.shift();if(i===end)break;for(const j of edges[i])if(!seen.has(j)){seen.add(j);previous.set(j,i);q.push(j);}}
   if(!seen.has(end))throw new Error('Disconnected room target');
   const path=[end];while(path[0]!==start)path.unshift(previous.get(path[0]));return path.map(i=>nodes[i]);
  };
  let current=root;
  const visits=targets.map(t=>{const points=route(current,t.node);current=t.node;return{id:t.id,points};});
  return{root:nodes[root],visits,back:route(current,root),initial,reachableNodes:reach.size};
 },layout);
 const walk=p=>walkKeys(page,{...p,tolerance:.1,lookAhead:.16}),visits=[];
 await walk(plan.root);
 for(const visit of plan.visits){
  for(const p of visit.points)await walk(p);
  const state=await page.evaluate(()=>window.__rdoPreview.getState());
  if(state.context.mode!=='indoor'||Math.abs(state.player.y-layout.floorY)>.15)throw new Error('Lost room support/context');
  visits.push({fixture:visit.id,player:state.player,building:state.context.buildingId,floor:state.context.floorId});
 }
 for(const p of plan.back)await walk(p);await walk(plan.initial);
 return{visits,reachableNodes:plan.reachableNodes};
}
