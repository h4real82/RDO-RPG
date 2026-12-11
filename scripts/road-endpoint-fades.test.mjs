import{test}from'node:test';import assert from'node:assert/strict';import{createRequire}from'node:module';import{realpath}from'node:fs/promises';
import{roadEndpointFades,applyRoadEndpointFades}from'./road-endpoint-fades.mjs';
const {Document}=createRequire(await realpath('node_modules/@gltf-transform/cli/package.json'))('@gltf-transform/core');
const road={width:5.5,edgeFade:.8,endFade:1.6},a={id:'a',kind:'road',points:[{x:0,z:0},{x:10,z:0}]};
test('dead ends fade but a connected source continuation and a T-junction do not open grass gaps',()=>{
 const b={id:'b',kind:'road',points:[{x:10,z:0},{x:20,z:0}]},t={id:'t',kind:'road',points:[{x:5,z:8},{x:5,z:0}]};
 assert.deepEqual(roadEndpointFades(a,[a,b],road),{start:1.6,end:0,length:10});
 assert.equal(roadEndpointFades(t,[a,b,t],road).end,0);
 assert.deepEqual(roadEndpointFades(a,[a],road),{start:1.6,end:1.6,length:10});
 const loop={id:'loop',kind:'road',points:[{x:0,z:0},{x:10,z:0},{x:0,z:0}]};assert.equal(roadEndpointFades(loop,[loop],road).start,0);
});
test('only authored-road alpha changes and repeating the repair is idempotent',()=>{
 const d=new Document(),buffer=d.createBuffer(),p=d.createPrimitive().setMaterial(d.createMaterial('authored-road-dirt'));
 const positions=new Float32Array([0,0,0,5,0,0,10,0,0]),uv=new Float32Array([0,0,0,5/3,0,10/3]),colors=new Float32Array(12).fill(1);
 p.setAttribute('POSITION',d.createAccessor().setType('VEC3').setArray(positions).setBuffer(buffer));p.setAttribute('TEXCOORD_0',d.createAccessor().setType('VEC2').setArray(uv).setBuffer(buffer));p.setAttribute('COLOR_0',d.createAccessor().setType('VEC4').setArray(colors).setBuffer(buffer));d.createNode('a').setMesh(d.createMesh().addPrimitive(p));
 applyRoadEndpointFades(d,[a],road);assert.equal(colors[3],0);assert.equal(colors[7],1);assert.ok(colors[11]<1e-10);assert.deepEqual([...positions],[0,0,0,5,0,0,10,0,0]);
 const first=[...colors];applyRoadEndpointFades(d,[a],road);assert.deepEqual([...colors],first);
});
