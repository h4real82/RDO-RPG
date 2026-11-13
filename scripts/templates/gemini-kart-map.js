// Runs inside the preserved Kart script's lexical scope; only map adapters differ.
let rdoWorld, rdoCourse, rdoNodesReady=false;
// Urban map tuning, requested after the first playtest: smaller rigs and reaction time.
DRIVERS.forEach(driver=>{driver.maxSpeed*=.40;driver.accel*=.24;});
const rdoTrackObjects=new THREE.Group(); scene.add(rdoTrackObjects);
const rdoPrevious=new WeakMap();
const rdoLapProgress=new WeakMap();
const rdoLinePrevious=new WeakMap();
function rdoLocal(p){return new THREE.Vector3(p.x+300,0,p.z+780);}
function rdoGround(x,z){return rdoWorld.heightAt(x,z);}
function rdoLoops(){return rdoCourse.boundaryLoops.map(loop=>loop.map(p=>({x:p.x+300,z:p.z+780})));}
function rdoNearestNode(p){let idx=0,d=Infinity;trackNodes.forEach((n,i)=>{const q=(p.x-n.pos.x)**2+(p.z-n.pos.z)**2;if(q<d){d=q;idx=i;}});return idx;}
function rdoBuildTrack(){
  trackNodes.length=0;
  const points=rdoCourse.centerline.slice(0,-1).map(rdoLocal);
  // Piecewise interpolation respects the traced route and does not cut corners across islands.
  const route=new THREE.CurvePath();
  for(let i=0;i<points.length;i++) route.add(new THREE.LineCurve3(points[i],points[(i+1)%points.length]));
  for(let i=0;i<TRACK_SAMPLES;i++){
    const p=route.getPointAt(i/TRACK_SAMPLES),q=route.getPointAt((i+.3)/TRACK_SAMPLES),t=q.sub(p).normalize();
    p.y=rdoGround(p.x,p.z);
    trackNodes.push({pos:p,tangent:t,normal:new THREE.Vector3(-t.z,0,t.x),angle:Math.atan2(t.x,t.z)});
  }
  const straw=createStrawTexture(),material=new THREE.MeshStandardMaterial({map:straw,roughness:.9});
  const balePositions=[];
  for(const loop of rdoLoops()) for(let i=0;i<loop.length;i++){
    const a=loop[i],b=loop[(i+1)%loop.length],len=Math.hypot(b.x-a.x,b.z-a.z),steps=Math.ceil(len/2.35);
    for(let j=0;j<steps;j++)balePositions.push({x:a.x+(b.x-a.x)*j/steps,z:a.z+(b.z-a.z)*j/steps,angle:Math.atan2(b.x-a.x,b.z-a.z)});
  }
  const bales=new THREE.InstancedMesh(new THREE.BoxGeometry(1.5,1.35,2.6),material,balePositions.length),dummy=new THREE.Object3D();
  balePositions.forEach((p,i)=>{dummy.position.set(p.x,rdoGround(p.x,p.z)+.675,p.z);dummy.rotation.set(0,p.angle,0);dummy.updateMatrix();bales.setMatrixAt(i,dummy.matrix);});
  bales.receiveShadow=true;rdoTrackObjects.add(bales);
  const start=rdoLocal(rdoCourse.start),line=rdoCourse.start.line.map(rdoLocal),width=line[0].distanceTo(line[1]);
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=32;const ctx=canvas.getContext('2d');
  for(let y=0;y<2;y++)for(let x=0;x<16;x++){ctx.fillStyle=(x+y)%2?'#26231c':'#f4e9d1';ctx.fillRect(x*16,y*16,16,16);}
  const mat=new THREE.MeshStandardMaterial({map:new THREE.CanvasTexture(canvas),roughness:1});
  const marker=new THREE.Mesh(new THREE.PlaneGeometry(width,1.7),mat);marker.rotation.x=-Math.PI/2;marker.rotation.z=trackNodes[0].angle;
  marker.position.set(start.x,rdoGround(start.x,start.z)+.08,start.z);rdoTrackObjects.add(marker);
  const boostTexture=createBoostChevronTexture();
  rdoCourse.boosts.forEach(p=>{
    const pos=rdoLocal(p);pos.y=rdoGround(pos.x,pos.z)+.07;
    const pad=new THREE.Mesh(new THREE.PlaneGeometry(4.3,7),new THREE.MeshBasicMaterial({map:boostTexture,transparent:true,opacity:.88}));
    pad.position.copy(pos);pad.rotation.x=-Math.PI/2;pad.rotation.z=rdoWorld.boostPlaneRotation(p.direction);rdoTrackObjects.add(pad);
    boostPads.push({pos,radius:4,direction:p.direction});
  });
  const crateMat=new THREE.MeshStandardMaterial({map:createSignTexture('?', '#874413','#ffe5a0'),roughness:.8});
  rdoCourse.pickups.forEach(p=>{const pos=rdoLocal(p);pos.y=rdoGround(pos.x,pos.z)+1.8;
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(1.7,1.7,1.7),crateMat);mesh.position.copy(pos);rdoTrackObjects.add(mesh);
    itemCrates.push({mesh,basePos:pos.clone(),active:true,respawnTimer:0});
  });
  rdoNodesReady=true;
}
function rdoContact(kart){
  const loops=rdoLoops(),from=rdoPrevious.get(kart)||{x:kart.pos.x,z:kart.pos.z};
  const result=rdoWorld.slideTrack(from,kart.pos,loops,.65);
  kart.pos.x=result.x;kart.pos.z=result.z;kart.pos.y=rdoGround(result.x,result.z);
  if(result.contacts){
    const along=Math.sin(kart.angle)*result.tangent.x+Math.cos(kart.angle)*result.tangent.z;
    // Preserve the reference's forgiving slide; no full stop on a glancing contact.
    const tangentAngle=Math.atan2(result.tangent.x*Math.sign(along||1),result.tangent.z*Math.sign(along||1));
    let diff=tangentAngle-kart.angle;while(diff>Math.PI)diff-=Math.PI*2;while(diff< -Math.PI)diff+=Math.PI*2;
    kart.angle+=diff*.18;kart.speed*=Math.max(.6,Math.abs(along));
  }
  rdoPrevious.set(kart,{x:kart.pos.x,z:kart.pos.z});
}
function rdoProgress(kart){
 const idx=rdoNearestNode(kart.pos);kart.nodeIdx=idx;
 const gates=rdoCourse.checkpoints.map(rdoLocal);
 let progress=rdoLapProgress.get(kart)||0;
 if(progress<gates.length && Math.hypot(kart.pos.x-gates[progress].x,kart.pos.z-gates[progress].z)<15)progress++;
 const first=trackNodes[0],forward=Math.sin(kart.angle)*first.tangent.x+Math.cos(kart.angle)*first.tangent.z;
 const previous=rdoLinePrevious.get(kart)||kart.pos;
 const line=rdoCourse.start.line.map(rdoLocal),halfWidth=line[0].distanceTo(line[1])/2;
 if(progress===gates.length && forward>.1 && rdoWorld.crossesFinish(previous,kart.pos,first.pos,first.tangent,halfWidth)){
   kart.lap++;progress=0;
   if(kart.isPlayer){sound.playCratePickup();if(kart.lap>gameState.totalLaps)completeRace();else showBannerMessage(`RUNDE ${kart.lap} VON ${gameState.totalLaps}`);}
 }
 rdoLinePrevious.set(kart,{x:kart.pos.x,z:kart.pos.z});
 const before=progress?gates[progress-1]:first.pos,after=progress<gates.length?gates[progress]:first.pos;
 const travelled=kart.pos.distanceTo(before),remaining=kart.pos.distanceTo(after),fraction=travelled/Math.max(.001,travelled+remaining);
 rdoLapProgress.set(kart,progress);kart.totalProgress=(kart.lap-1)*TRACK_SAMPLES+(progress+fraction)/(gates.length+1)*TRACK_SAMPLES;
 return kart.pos.distanceTo(trackNodes[idx].pos);
}
function rdoMinimap(wx,wz){
 const pts=rdoCourse.boundaryLoops.flat(),xs=pts.map(p=>p.x+300),zs=pts.map(p=>p.z+780);
 const xmin=Math.min(...xs),zmin=Math.min(...zs),size=Math.max(Math.max(...xs)-xmin,Math.max(...zs)-zmin);
 return {mx:10+(wx-xmin)*116/size,my:10+(wz-zmin)*116/size};
}
function rdoWorldFrame(dt){
  const player=gameState.karts[0];if(player&&rdoWorld)rdoWorld.occlude(camera,player.pos.clone().add(new THREE.Vector3(0,1,0)),dt);
}
async function rdoStartMap(){
 const loading=document.createElement('div');loading.style.cssText='position:fixed;inset:0;z-index:999;background:#160f08;display:grid;place-items:center;color:#f4d9a4;font:20px Georgia;text-align:center;padding:30px';loading.textContent='Valentine-Karte laden …';document.body.append(loading);
 try{
  groundMesh.visible=false;
  const requested=Number(new URLSearchParams(location.search).get('course')||1);
  rdoCourse=RDO_COURSES.tracks[Math.max(0,Math.min(4,requested-1))];
  scene.fog=new THREE.FogExp2(0x9bafba,.0016);scene.background=new THREE.Color(0x9bafba);
  hemiLight.intensity=2.5;sunLight.intensity=2.8;sunLight.position.set(-150,230,70);
  rdoWorld=await window.RDOValentine.load(scene,message=>loading.textContent=message);
  rdoBuildTrack();initRacers();
  camCurrentPos.copy(trackNodes[0].pos).add(new THREE.Vector3(0,8,15));camCurrentLook.copy(trackNodes[0].pos);
  const select=document.createElement('select');select.setAttribute('aria-label','Valentine Rundkurs');
  select.style.cssText='position:fixed;left:50%;top:118px;transform:translateX(-50%);z-index:55;background:#281b10;color:#f4d8a3;border:1px solid #ca9a50;padding:8px;font:14px Georgia';
  RDO_COURSES.tracks.forEach((c,i)=>{const o=document.createElement('option');o.value=String(i+1);o.textContent=c.name+(c.branchFree?' · freie Verzweigung':'');o.selected=c.id===rdoCourse.id;select.append(o);});
  select.addEventListener('change',e=>{try{if(!e||!select.isConnected)return;location.search='?course='+select.value;}catch(error){console.error(error);}});document.body.append(select);
  loading.remove();lastFrameTime=performance.now();animate(lastFrameTime);
 }catch(error){loading.textContent='Valentine konnte nicht geladen werden: '+error.message+' · Schließen (Esc) bleibt verfügbar.';console.error(error);}
}
