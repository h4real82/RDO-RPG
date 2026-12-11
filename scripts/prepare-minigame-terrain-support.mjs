/** Additional support samples from the existing authored landscape function.
 * Original world GLBs, placements and all course annotations remain unchanged.
 * Dependencies are the project's installed glTF-transform and Three.js packages.
 */
import {readFile,writeFile,realpath} from 'node:fs/promises';
import {resolve,dirname,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {loadGameplayHeight} from './prepare-authored-landscape.mjs';
import {meadowWeight} from './gameplay-terrain.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const live=resolve(root,'data/runtime/valentine/verified-scene');
const output=resolve(root,'apps/client/src/minigames/valentine-courses/terrain-support.json');
const inputHashes=new Map();
const round=value=>Math.round(value*1e4)/1e4;
const json=async path=>{
  const absolute=resolve(root,path),bytes=await readFile(absolute);
  inputHashes.set(relative(root,absolute).replaceAll('\\','/'),createHash('sha256').update(bytes).digest('hex'));
  return JSON.parse(bytes.toString('utf8'));
};
const hashFile=async absolute=>{
  const bytes=await readFile(absolute);
  inputHashes.set(relative(root,absolute).replaceAll('\\','/'),createHash('sha256').update(bytes).digest('hex'));
};

const manifest=await json(resolve(live,'rdo_world_manifest.json'));
const courses=await json('apps/client/src/minigames/valentine-courses/courses.json');
const boundary=await json('data/reference/valentine/playable-boundary.json');
const design=await json('data/reference/valentine/level-design.json');
const registry=await json('data/reference/valentine/buildings/registry.json');
await json('data/runtime/valentine/area-expansion-2026-10-19/height-samples.json');
await hashFile(resolve(root,'scripts/prepare-authored-landscape.mjs'));
await hashFile(resolve(root,'scripts/gameplay-terrain.mjs'));
await hashFile(fileURLToPath(import.meta.url));

// Same ground-floor layouts as loadGameplayHeight's private gameplayLayouts.
// meadowWeight itself is reused directly, with the same groundZones config.
const layouts=[];
for(const reference of registry.buildings){
  const buildingPath=resolve(root,'data/reference/valentine/buildings',reference.file);
  const building=await json(buildingPath);
  for(const floor of building.interior.floorDefinitions){
    if(floor.id==='ground')layouts.push((await json(resolve(dirname(buildingPath),floor.file))).layout);
  }
}
const nativeInputs=[];
for(const placement of manifest.placements.filter(p=>p.layer==='terrain'&&!p.tags?.includes('authored-gameplay'))){
  const assetPath=resolve(live,placement.asset);
  await hashFile(assetPath);
  nativeInputs.push({asset:placement.asset,sha256:inputHashes.get(relative(root,assetPath).replaceAll('\\','/'))});
}

const require=createRequire(await realpath(resolve(root,'node_modules/@gltf-transform/cli/package.json')));
const {NodeIO}=require('@gltf-transform/core');
// This is the canonical project function. No copied height equations, constant
// heights, inferred native coverage or moved course coordinates are used here.
const height=await loadGameplayHeight(new NodeIO(),manifest,live);
const step=1,margin=4;
const origin={x:Math.floor((Math.min(...boundary.polygon.map(p=>p[0]))-margin)/step)*step,
              z:Math.floor((Math.min(...boundary.polygon.map(p=>p[1]))-margin)/step)*step};
const maximum={x:Math.ceil((Math.max(...boundary.polygon.map(p=>p[0]))+margin)/step)*step,
               z:Math.ceil((Math.max(...boundary.polygon.map(p=>p[1]))+margin)/step)*step};
const columns=Math.round((maximum.x-origin.x)/step)+1,rows=Math.round((maximum.z-origin.z)/step)+1;
const heights=[],grassWeights=[];
for(let row=0;row<rows;row++)for(let column=0;column<columns;column++){
  const x=origin.x+column*step,z=origin.z+row*step,y=height(x,z);
  if(!Number.isFinite(y))throw new Error(`Canonical authored terrain has no finite height at ${x},${z}`);
  heights.push(round(y));
  grassWeights.push(round(meadowWeight(layouts,x,z,design.groundZones??[])));
}
const sample=(x,z)=>{
  const gx=(x-origin.x)/step,gz=(z-origin.z)/step;
  if(gx<0||gz<0||gx>columns-1||gz>rows-1)return;
  const column=Math.min(columns-2,Math.floor(gx)),row=Math.min(rows-2,Math.floor(gz));
  const tx=gx-column,tz=gz-row,index=row*columns+column;
  return (heights[index]*(1-tx)+heights[index+1]*tx)*(1-tz)
    +(heights[index+columns]*(1-tx)+heights[index+columns+1]*tx)*tz;
};
const courseChecks=[],allPoints=[];
for(const track of courses.tracks){
  const points=[...track.centerline,...track.boundaryLoops.flat(),...track.pickups,...track.boosts,
    ...track.checkpoints,...track.optionalBranchPoints,track.start,...track.start.line];
  allPoints.push(...points);
  const differences=points.map(p=>{
    const y=sample(p.x,p.z);
    if(!Number.isFinite(y))throw new Error(`Support grid does not cover ${track.id}: ${p.x},${p.z}`);
    return Math.abs(y-height(p.x,p.z));
  });
  courseChecks.push({id:track.id,points:points.length,allCovered:true,
    maximumBilinearDifferenceToCanonicalMetres:round(Math.max(...differences))});
}
for(const hole of courses.holes){
  const points=[hole.tee,hole.cup];allPoints.push(...points);
  for(const point of points)if(!Number.isFinite(sample(point.x,point.z)))throw new Error(`Support grid does not cover ${hole.id}`);
  courseChecks.push({id:hole.id,points:2,allCovered:true,
    maximumBilinearDifferenceToCanonicalMetres:round(Math.max(...points.map(p=>Math.abs(sample(p.x,p.z)-height(p.x,p.z)))))});
}
const target={x:-368.5,z:-581};
const data={version:1,id:'valentine-minigame-canonical-terrain-support-2026-10-28',
  geometryKind:'authored-gameplay',coordinateSpace:'three-xz-metres; heights are world Three.js Y metres',
  origin,step,columns,rows,heights,grassWeights,
  indexing:'index=row*columns+column; x=origin.x+column*step; z=origin.z+row*step',
  usage:'Fallback only where existing promoted terrain support is absent. Clip generated visible patches inside the confirmed map boundary. Preserve native terrain and existing authored surfaces.',
  materialControl:'Reuse existing authored landscape material; UV=worldX/3,worldZ/3; COLOR_0=[grassWeights[index],0,0,1].',
  provenance:{classification:'Existing authored terrain interpolation and grading; not recovered original terrain geometry.',
    heightFunction:'scripts/prepare-authored-landscape.mjs#loadGameplayHeight',
    grassFunction:'scripts/gameplay-terrain.mjs#meadowWeight',
    samplePolicy:'Exact canonical function at regular 1m vertices, rounded to 4 decimals; interpolate only between finite samples.',
    extentPolicy:'Confirmed playable-boundary polygon axis-aligned bounds plus at least 4m margin, expanded to 1m grid.',
    nativeTerrainInputs:nativeInputs,groundFloorLayouts:layouts.length,
    terrainGrading:design.terrainGrading??[],terrainSmoothing:design.terrainSmoothing??[],groundZones:design.groundZones??[],
    sourceHashes:[...inputHashes].sort(([a],[b])=>a.localeCompare(b)).map(([path,sha256])=>({path,sha256}))},
  validation:{passed:true,finiteGridHeights:heights.length,totalGridVertices:columns*rows,
    minimumHeight:heights.reduce((a,b)=>Math.min(a,b),Infinity),maximumHeight:heights.reduce((a,b)=>Math.max(a,b),-Infinity),allCourseCoordinatesAndMarkersCovered:true,
    checkedCourseCoordinatesAndMarkers:allPoints.length,courses:courseChecks,
    reportedGap:{...target,canonicalHeight:round(height(target.x,target.z)),bilinearGridHeight:round(sample(target.x,target.z))},
    limits:'This validates numerical support data and coverage. Runtime collision, visible seam and driving checks remain separate.'}};
if(grassWeights.some(v=>!Number.isFinite(v)||v<0||v>1))throw new Error('Invalid canonical grass weight');
await writeFile(output,JSON.stringify(data)+'\n');
console.log(JSON.stringify({output,origin,maximum,step,columns,rows,vertices:heights.length,
  nativeInputs:nativeInputs.length,sourceHashes:data.provenance.sourceHashes.length,
  checkedPoints:allPoints.length,reportedGap:data.validation.reportedGap,
  maximumCourseBilinearDifferenceMetres:Math.max(...courseChecks.map(c=>c.maximumBilinearDifferenceToCanonicalMetres)),passed:true}));
