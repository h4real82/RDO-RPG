import{test}from'node:test';import assert from'node:assert/strict';import{sourceGateAssemblies}from'./source-gate-assemblies.mjs';
const a={id:'gate',kind:'fence-gate',model:'p_emrfencegater02x',position:{x:10,y:5,z:20},yaw:.8,scaleXY:1,scaleZ:1,source:{path:'source.xml',sha256:'same-source'}};
const h={...a,id:'component',model:a.model+'_h',position:{x:10.07,y:5.42,z:20.07}};
test('one authored assembly represents the observed paired records without deleting source evidence',()=>{
 const input=JSON.stringify([a,h]),groups=sourceGateAssemblies([h,a]);assert.equal(groups.length,1);assert.equal(groups[0].item,a);assert.deepEqual(groups[0].componentIds,['gate','component']);assert.equal(JSON.stringify([a,h]),input);
});
test('distinct poses, floors, sources and unknown model families never merge',()=>{
 for(const other of [{...h,yaw:1.1},{...h,position:{...h.position,y:7}},{...h,source:{...h.source,path:'other.xml'}},{...h,position:{...h.position,x:10.5}},{...h,scaleXY:2}])assert.equal(sourceGateAssemblies([a,other]).length,2);
 const unknown={...a,model:'unknown_gate'};assert.equal(sourceGateAssemblies([unknown,{...h,model:'unknown_gate_h'}]).length,2);
});
