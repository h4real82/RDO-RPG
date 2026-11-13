import{readFile,writeFile,mkdir}from'node:fs/promises';
const root='data/reference/valentine/buildings/',out='data/runtime/valentine/access-2026-10-29/avatar-activities';await mkdir(out,{recursive:true});
const venues={
 'second-saloon':[['western-uno','Western UNO · Kartentisch','color-cards','western-uno',1.45,2.3],['saloon-boxing','Faustkampf · Herausforderung','boxing','saloon-brawl',0,3.3]],
 gunsmith:[['archery-training','Bogenschießen · Anmeldung','archery','target-practice',.1,-1.4]],
 'val-03-jail-ext':[['duel-training','Duelltraining · Sheriff','duel','artillery-outlaws',0,1.4]],
 'val-03-stable-ext':[['cross-golf','Cross Golf · Turnierbrett','mini-golf','cross-golf',2.5,5.6],['valentine-kart','Valentine Kart · Rennanschlag','valentine-kart','valentine-routes',1,-.6]],
};
const report=[];
for(const[id,entries]of Object.entries(venues)){
 const p=root+id+'/building.json',bytes=await readFile(p);await writeFile(out+'/'+id+'-before.json',bytes,{flag:'wx'}).catch(e=>{if(e.code!=='EEXIST')throw e;});const b=JSON.parse(bytes),c=JSON.parse(await readFile(root+id+'/floors/ground.json')).layout;
 for(const[actionId,label,gameId,variantId,dx,dz]of entries){
  const point={x:c.x+dx,y:c.floorY,z:c.z+dz};const action={id:actionId,kind:'game',label,gameId,variantId,floorId:'ground',position:{...point,y:point.y+1},interactionPosition:point,radius:1.25,anchorStatus:'authored-gameplay'};
  b.actions=(b.actions??[]).filter(a=>a.id!==actionId);b.actions.push(action);report.push({building:id,...action});
 }
 await writeFile(p,JSON.stringify(b,null,2)+'\n');
}
await writeFile(out+'/activity-anchors.json',JSON.stringify({classification:'authored-gameplay',scope:'Existing playable local-practice games, no new rules or claimed original activity positions.',anchors:report},null,2));console.log(JSON.stringify({newAnchors:report.length,buildings:Object.keys(venues).length}));
