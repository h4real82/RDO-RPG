/** Exercise normal guarded input listeners; never mutate player transforms.
 * Keep eight-way key steering close to the intended segment under slow CDP. */
export async function walkKeys(page,target){return page.evaluate(target=>new Promise((resolve,reject)=>{
 let pressed=new Set(),last,origin,same=0,tick=0;const start=performance.now(),trace=[];
 const apply=next=>{for(const key of pressed)if(!next.has(key))window.dispatchEvent(new KeyboardEvent('keyup',{key,code:'Key'+key.toUpperCase(),bubbles:true}));for(const key of next)if(!pressed.has(key))window.dispatchEvent(new KeyboardEvent('keydown',{key,code:'Key'+key.toUpperCase(),bubbles:true}));pressed=next;};
 const step=()=>{try{
  const state=window.__rdoPreview.getState(),p=state.player;origin??={...p};const vx=target.x-origin.x,vz=target.z-origin.z,length=Math.hypot(vx,vz),progress=Math.max(0,((p.x-origin.x)*vx+(p.z-origin.z)*vz)/length),look=Math.min(length,progress+(target.lookAhead??.25));
  const dx=origin.x+vx/length*look-p.x,dz=origin.z+vz/length*look-p.z,distance=Math.hypot(target.x-p.x,target.z-p.z),steeringDistance=Math.hypot(dx,dz);
  if(distance<(target.tolerance===undefined?.18:Math.max(target.tolerance,state.context.mode==='indoor'?.1:.18))){apply(new Set());resolve(state);return;}
  if(last&&Math.hypot(p.x-last.x,p.z-last.z)<.005)same++;else same=0;last=p;
  const next=new Set();if(Math.abs(dx)>Math.max(.025,steeringDistance*.2))next.add(dx>0?'d':'a');if(Math.abs(dz)>Math.max(.025,steeringDistance*.2))next.add(dz>0?'s':'w');apply(next);
  if(tick%10===0){trace.push({p,keys:[...next],tick});if(trace.length>20)trace.shift();}
  if(same>100||tick++>1000||performance.now()-start>120000){apply(new Set());reject(new Error('WASD deadline/stuck: '+JSON.stringify({target,trace,state,recovery:window.__rdoPreview.getRecoveryState()})));return;}
  requestAnimationFrame(step);
 }catch(error){apply(new Set());reject(error);}};requestAnimationFrame(step);
 }),target);}
