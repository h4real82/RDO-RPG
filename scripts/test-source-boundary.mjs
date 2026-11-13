import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { writeFile, mkdir } from 'node:fs/promises';
import { createPlayableBoundary, VALENTINE_BOUNDARY } from '../packages/world-contracts/dist/index.js';

const requireServer=createRequire(new URL('../apps/server/package.json',import.meta.url));
const requireClient=createRequire(new URL('../apps/client/package.json',import.meta.url));
const {advanceSourcePosition}=requireServer('./dist/rooms/SourceBoundarySimulation.js');
const {SourceBoundaryRoom}=requireServer('./dist/rooms/SourceBoundaryRoom.js');
const {Server}=requireServer('colyseus');
const {WebSocketTransport}=requireServer('@colyseus/ws-transport');
const express=requireServer('express');
const {Client}=requireClient('colyseus.js');
const boundary=createPlayableBoundary(VALENTINE_BOUNDARY.polygon, .25);
const square=createPlayableBoundary([[0,0],[10,0],[10,10],[0,10]], .25);
assert.deepEqual(advanceSourcePosition({x:9.7,z:5},{dx:1,dz:0,sprint:false},50,square),{x:9.7,z:5});
assert.deepEqual(advanceSourcePosition({x:5,z:5},{dx:NaN,dz:0,sprint:false},50,square),{x:5,z:5});
assert.ok(Math.hypot(advanceSourcePosition({x:5,z:5},{dx:1,dz:1,sprint:false},9999,square).x-5,
  advanceSourcePosition({x:5,z:5},{dx:1,dz:1,sprint:false},9999,square).z-5)<=.300001);
const concave=createPlayableBoundary([[0,0],[10,0],[10,10],[6,10],[6,4],[4,4],[4,10],[0,10]],.25);
assert.deepEqual(advanceSourcePosition({x:3.7,z:8},{dx:1,dz:0,sprint:true},50,concave),{x:3.7,z:8});
let edgeChecks=0;
for (let i=0;i<VALENTINE_BOUNDARY.polygon.length;i++) {
  const a=VALENTINE_BOUNDARY.polygon[i],b=VALENTINE_BOUNDARY.polygon[(i+1)%VALENTINE_BOUNDARY.polygon.length];
  const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const mid={x:(a[0]+b[0])/2,z:(a[1]+b[1])/2};
  const p={x:mid.x+(b[1]-a[1])/length,z:mid.z-(b[0]-a[0])/length};
  const q={x:mid.x-(b[1]-a[1])/length,z:mid.z+(b[0]-a[0])/length};
  assert.equal(boundary.allowsMove(p,q),false); assert.equal(boundary.allowsMove(q,p),false); edgeChecks++;
}
const http=createServer(express());
const server=new Server({transport:new WebSocketTransport({server:http}),greet:false});
server.define('valentine_source',SourceBoundaryRoom);
let edgeInside,edgeOutside;
for(let i=0;i<VALENTINE_BOUNDARY.polygon.length;i++) {
  const a=VALENTINE_BOUNDARY.polygon[i],b=VALENTINE_BOUNDARY.polygon[(i+1)%VALENTINE_BOUNDARY.polygon.length];
  const len=Math.hypot(b[0]-a[0],b[1]-a[1]); if(len<10)continue;
  const mid={x:(a[0]+b[0])/2,z:(a[1]+b[1])/2};
  const p={x:mid.x+2*(b[1]-a[1])/len,z:mid.z-2*(b[0]-a[0])/len};
  const q={x:mid.x-2*(b[1]-a[1])/len,z:mid.z+2*(b[0]-a[0])/len};
  if(boundary.contains(p)&&!boundary.contains(q)){edgeInside=p;edgeOutside=q;break;}
  if(boundary.contains(q)&&!boundary.contains(p)){edgeInside=q;edgeOutside=p;break;}
}
assert.ok(edgeInside&&edgeOutside);
class EdgeFixtureRoom extends SourceBoundaryRoom {
  onJoin(client){super.onJoin(client); Object.assign(this.state.players.get(client.sessionId),edgeInside);}
}
server.define('edge_fixture',EdgeFixtureRoom);
let room;
const report={boundaryId:VALENTINE_BOUNDARY.id,coordinateSpace:'three-xz-metres',edgeChecks,errors:[],scope:'Authoritative boundary only, no terrain/building or full multiplayer acceptance'};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
try {
  await server.listen(0,'127.0.0.1');
  const client=new Client(`ws://127.0.0.1:${http.address().port}`);
  room=await client.joinOrCreate('valentine_source');
  room.onMessage('boundary',payload=>{report.contract=payload;});
  let rejected=0; room.onMessage('movement_rejected',()=>{rejected++;});
  const deadline=Date.now()+5000;
  while (!room.state.players?.get(room.sessionId)) { if (Date.now()>deadline) throw new Error('No authoritative source state'); await wait(25); }
  assert.equal(room.state.coordinateSpace,'three-xz-metres');
  assert.equal(room.state.boundaryId,VALENTINE_BOUNDARY.id);
  const start={x:room.state.players.get(room.sessionId).x,z:room.state.players.get(room.sessionId).z};
  for(let i=0;i<6;i++) { room.send('move_intent',{dx:1,dz:0}); await wait(75); }
  room.send('move_intent',{dx:0,dz:0}); await wait(150);
  const after={x:room.state.players.get(room.sessionId).x,z:room.state.players.get(room.sessionId).z};
  assert.ok(after.x>start.x && after.x-start.x<3.1); assert.equal(after.z,start.z);
  room.send('move',{x:10000,z:10000}); room.send('travel',{x:10000,z:10000});
  room.send('move_intent',{dx:1e9,dz:0}); await wait(200);
  const guarded={x:room.state.players.get(room.sessionId).x,z:room.state.players.get(room.sessionId).z};
  assert.deepEqual(guarded,after); assert.equal(rejected,2);
  report.socket={start,after,guarded,rejected};
  await room.leave(); room=await client.joinOrCreate('edge_fixture');
  room.onMessage('boundary',()=>{});
  const edgeDeadline=Date.now()+5000;
  while(!room.state.players?.get(room.sessionId)){if(Date.now()>edgeDeadline)throw new Error('No edge fixture state');await wait(25);}
  const span=Math.hypot(edgeOutside.x-edgeInside.x,edgeOutside.z-edgeInside.z);
  const direction={dx:(edgeOutside.x-edgeInside.x)/span,dz:(edgeOutside.z-edgeInside.z)/span};
  for(let i=0;i<12;i++){room.send('move_intent',direction);await wait(75);}
  room.send('move_intent',{dx:0,dz:0});await wait(150);
  const stopped={x:room.state.players.get(room.sessionId).x,z:room.state.players.get(room.sessionId).z};
  assert.ok(boundary.contains(stopped));
  assert.ok(Math.hypot(stopped.x-edgeInside.x,stopped.z-edgeInside.z)>1);
  assert.ok(Math.hypot(stopped.x-edgeOutside.x,stopped.z-edgeOutside.z)>2);
  report.socketEdge={from:edgeInside,requestedOutside:edgeOutside,stopped,passed:true};report.passed=true;
} finally {
  if(room) await room.leave();
  await server.gracefullyShutdown(false);
}
const output=new URL('../data/runtime/valentine/test-artifacts/boundary/',import.meta.url);
await mkdir(output,{recursive:true}); await writeFile(new URL('server-report.json',output),JSON.stringify(report,null,2));
console.log(JSON.stringify(report));
