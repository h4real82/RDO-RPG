import{test}from'node:test';import assert from'node:assert/strict';import{createGameplayHeight,meadowWeight}from'./gameplay-terrain.mjs';
test('district filtering removes a height seam without flattening the hill or moving a ramp foot',()=>{
 const base=x=>x*.05+(x>=0?4:0),area={bounds:[-30,30,-30,30],grid:2,shoulder:6},h=createGameplayHeight(base,[],[],[area]);
 for(let x=-6;x<6;x+=.5)assert.ok(Math.abs(h(x+.5,0)-h(x,0))<.4);
 assert.ok(Math.abs(h(20,0)-base(20,0))<.01);
 const room={x:0,z:-10,width:4,depth:4,yaw:0,front:-8,doorX:0,rampStart:0};
 assert.equal(createGameplayHeight(base,[room],[],[area])(0,0),base(0,0));
});
test('smooths a narrow height spike while retaining a registered access foot',()=>{const base=(x,z)=>Math.abs(x)<.1&&Math.abs(z)<.1?2:0;assert.equal(createGameplayHeight(base,[])(0,0),1);const c={x:0,z:-6,width:4,depth:4,front:-4,doorX:0,rampStart:0,floorY:2,rampLow:2,frontDirection:1};assert.equal(createGameplayHeight(base,[c])(0,0),2);});
test('retains missing support and blends yards into meadow without tinting buildings',()=>{assert.equal(createGameplayHeight(()=>undefined,[])(0,0),undefined);const c={x:0,z:0,width:4,depth:4};assert.equal(meadowWeight([c],0,0),0);assert.equal(meadowWeight([c],12,0),1);assert.ok(meadowWeight([c],6,0)>0&&meadowWeight([c],6,0)<1);});

test('grades an explicit road corridor across a source step while retaining surrounding terrain',()=>{const base=x=>x<0?0:6,grade={points:[{x:-10,z:0},{x:10,z:0}],halfWidth:3,shoulder:4,maxGrade:.5};const h=createGameplayHeight(base,[],[grade]);assert.ok(Math.abs(h(0,0)-3)<1e-6);assert.ok(Math.abs(h(1,0)-h(0,0))<=.5);assert.equal(h(5,15),6);const c={x:0,z:0,width:3,depth:3};assert.equal(createGameplayHeight(base,[c],[grade])(0,0),6);});

test('road grade advances along the nearest segment at a corner without a flat cap step',()=>{const h=createGameplayHeight((x,z)=>z>0?6:0,[],[{points:[{x:-10,z:0},{x:0,z:0},{x:0,z:10}],halfWidth:3,shoulder:4,maxGrade:.5}]);assert.ok(Math.abs(h(0,1)-3.3)<1e-6);assert.ok(Math.abs(h(0,2)-h(0,1))<.31);});
