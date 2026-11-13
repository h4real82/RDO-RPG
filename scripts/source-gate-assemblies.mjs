/** These paired source components previously each received a complete authored
 * gate. Group only the observed family/pose pairs; no native component role is
 * inferred and every source record remains available in components. */
export function sourceGateAssemblies(objects){
 const gates=objects.filter(o=>o.kind==='fence-gate'),used=new Set(),result=[];
 for(const item of [...gates.filter(o=>!o.model.endsWith('_h')),...gates.filter(o=>o.model.endsWith('_h'))]){
  if(used.has(item.id))continue;const components=[item];used.add(item.id);
  if(/^p_emrfencegate[lr]02x$/.test(item.model)){
   const partner=gates.find(o=>!used.has(o.id)&&o.model===item.model+'_h'&&o.source.path===item.source.path&&o.source.sha256===item.source.sha256
    &&Math.hypot(o.position.x-item.position.x,o.position.z-item.position.z)<=.2&&Math.abs(o.position.y-item.position.y)<=1
    &&Math.abs(Math.atan2(Math.sin(o.yaw-item.yaw),Math.cos(o.yaw-item.yaw)))<.01
    &&Math.abs(o.scaleXY-item.scaleXY)<1e-6&&Math.abs(o.scaleZ-item.scaleZ)<1e-6);
   if(partner){components.push(partner);used.add(partner.id);}
  }
  result.push({item,components,componentIds:components.map(o=>o.id)});
 }
 return result;
}
