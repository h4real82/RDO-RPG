/** Conservative authored tails inside an existing rejected fence span. */
export function safeFenceSpans(a,b,allowed,{spacing=.08,minimumLength=.7}={}){
 if(![a.x,a.z,b.x,b.z,spacing,minimumLength].every(Number.isFinite)||spacing<=0||spacing>.1||minimumLength<.5)throw new Error('Invalid safe fence sampling');
 const length=Math.hypot(b.x-a.x,b.z-a.z);if(length<minimumLength)return[];const steps=Math.ceil(length/spacing),point=t=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t}),spans=[];let start;
 const finish=end=>{if(start!==undefined&&(end-start)*length>=minimumLength-1e-9)spans.push({a:point(start),b:point(end)});start=undefined;};
 for(let i=0;i<steps;i++){const lo=i/steps,hi=(i+1)/steps,ok=[lo,(lo+hi)/2,hi].every(t=>{const p=point(t);return allowed(p.x,p.z);});if(ok){if(start===undefined)start=lo;}else finish(lo);}finish(1);return spans;
}
export function connectedFenceSpans(spans,anchors,maxGap=.2){
 if(!Number.isFinite(maxGap)||maxGap<0||maxGap>.25)throw new Error('Invalid fence anchor tolerance');
 return spans.filter(s=>anchors.some(p=>Math.min(Math.hypot(s.a.x-p.x,s.a.z-p.z),Math.hypot(s.b.x-p.x,s.b.z-p.z))<=maxGap));
}
