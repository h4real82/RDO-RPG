import{test}from'node:test';import assert from'node:assert/strict';import{gateClearSpans}from'./gate-access.mjs';
const gate={x:0,z:0,yaw:0,width:2.8,depth:4};
test('opens only the gate interval, retaining solid fence spans on both sides',()=>{
 const spans=gateClearSpans({x:-5,z:0},{x:5,z:0},[gate]);assert.equal(spans.length,2);assert.ok(Math.abs(spans[0].b.x+1.4)<1e-8);assert.ok(Math.abs(spans[1].a.x-1.4)<1e-8);assert.equal(spans[0].a.x,-5);assert.equal(spans[1].b.x,5);
});
test('rotated source anchors and overlapping component passages leave no collision sliver',()=>{
 const yaw=.8,g={...gate,x:-245,z:-663,yaw},world=t=>({x:g.x+t*Math.cos(yaw),z:g.z-t*Math.sin(yaw)}),spans=gateClearSpans(world(-5),world(5),[g,{...g,x:g.x+.07,z:g.z-.07}]);assert.equal(spans.length,2);assert.ok(Math.hypot(spans[0].b.x-spans[1].a.x,spans[0].b.z-spans[1].a.z)>=2.8-1e-8);
});
test('unrelated fences remain exact and invalid dimensions never erase geometry',()=>{
 const a={x:10,z:10},b={x:20,z:10};assert.deepEqual(gateClearSpans(a,b,[gate]),[{a,b}]);assert.throws(()=>gateClearSpans(a,b,[{...gate,width:NaN}]),/Invalid/);
});
