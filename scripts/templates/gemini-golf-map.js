let rdoWorld;
function rdoHeight(x,z){try{return rdoWorld.heightAt(x,z);}catch{return -500;}}
function rdoSurface(x,z){
 const h=rdoHeight(x,z);
 return {name:h< -100?'AUSSERHALB':'VALENTINE · GELÄNDE',bounce:.3,rollingDrag:4.2,color:0x786343};
}
function rdoOutside(p){return !window.RDOValentine.insideLoop(p,RDO_COURSES.mapBoundary.map(p=>({x:p.x+300,z:p.z+780})));}
async function rdoStartMap(){
 const loading=document.createElement('div');loading.style.cssText='position:fixed;inset:0;z-index:999;background:#0b1218;display:grid;place-items:center;color:#dcecf1;font:20px Georgia;text-align:center;padding:30px';loading.textContent='Valentine Golf-Karte laden …';document.body.append(loading);
 try{
  scene.fog=new THREE.FogExp2(0x9bafba,.0016);scene.background=new THREE.Color(0x9bafba);
  hemiLight.intensity=2.5;sunLight.intensity=2.8;sunLight.position.set(-150,230,70);
  rdoWorld=await window.RDOValentine.load(scene,message=>loading.textContent=message);
  HOLES.forEach(h=>{h.tee.y=rdoHeight(h.tee.x,h.tee.z)+.24;h.pin.y=rdoHeight(h.pin.x,h.pin.z)+.24;if(h.tee.y< -100||h.pin.y< -100)throw new Error('Gelände fehlt an '+h.name);});
  const notes=document.querySelectorAll('body *');notes.forEach(el=>{if(el.children.length===0&&el.textContent==='3 Signature Holes')el.textContent='19 Valentine-Löcher';});
  loading.remove();loadHole(0);requestAnimationFrame(animate);
 }catch(error){loading.textContent='Valentine konnte nicht geladen werden: '+error.message+' · Schließen (Esc) bleibt verfügbar.';console.error(error);}
}
