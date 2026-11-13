const supported=new Set(['hay','cargo','woodpile','barrel','bucket','feedbags']);
/** Explicit design adaptation; never overwrite the supplied source anchor. */
export function sourcePropPlacement(item,override){
 if(!override)return{x:item.position.x,z:item.position.z};
 const p=override.position;if(override.classification!=='authored-gameplay'||!supported.has(item.kind)||!Number.isFinite(p?.x)||!Number.isFinite(p?.z)||!Number.isFinite(override.clearanceRadius)||override.clearanceRadius<=0||!override.reason||!override.reference)throw new Error('Invalid authored source-prop placement: '+item.id);
 const distance=Math.hypot(p.x-item.position.x,p.z-item.position.z);if(distance>6.001)throw new Error('Source-prop adaptation exceeds six metres: '+item.id);
 return{x:p.x,z:p.z,adaptation:{classification:'authored-gameplay',sourcePosition:{...item.position},distanceMetres:distance,reason:override.reason,reference:override.reference}};
}
