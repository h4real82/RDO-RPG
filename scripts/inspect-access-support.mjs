import{chromium}from'playwright';import{writeFile}from'node:fs/promises';
const browser=await chromium.launch({headless:true}),page=await browser.newPage({viewport:{width:600,height:450}});
try{await page.goto('http://127.0.0.1:4178/map-preview.html');await page.locator('[data-game-ready=true]').waitFor({timeout:90000});const data=await page.evaluate(()=>{
 const a=window.__rdoPreview,b=a.getBuildingLayouts().find(b=>b.id==='bank'),c=b.floors[0].layout,stair=c.porch.stairs.find(s=>s.id==='west'),points=[];
 for(let i=0;i<=10;i++){const t=i/10,x=stair.from.x+(stair.to.x-stair.from.x)*t,z=stair.from.z+(stair.to.z-stair.from.z)*t,dx=x-c.x,dz=z-c.z,p={x:c.x+dx*Math.cos(c.yaw)+dz*Math.sin(c.yaw),z:c.z-dx*Math.sin(c.yaw)+dz*Math.cos(c.yaw)};points.push({t,...p,expected:stair.from.y+(stair.to.y-stair.from.y)*t,surfaces:a.getSupportSurfaces(p.x,p.z)});}
 return{layout:c,points};});await writeFile('data/runtime/valentine/access-2026-10-29/support-inspection.json',JSON.stringify(data,null,2));console.log(JSON.stringify(data.points.map(p=>({t:p.t,expected:p.expected,surfaces:p.surfaces.filter(s=>s.kind==='structure')}))));}finally{await browser.close();}
