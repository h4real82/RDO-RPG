import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import ts from 'typescript';
import {transformImportedHtml,exportSources} from './prepare-gemini-minigames.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const require=createRequire(resolve(root,'apps/client/package.json'));
const esbuild=createRequire(require.resolve('vite'))('esbuild');
const destination=resolve(root,'apps/client/public/minigames/gemini');
const intake=process.argv[2]||'D:/Projects/RDO-RPG/docs/TEMP/User-Intake/Mini Game';
const courses=JSON.parse(await readFile(resolve(root,'data/reference/minigames/valentine-courses/courses.json'),'utf8'));
await mkdir(destination,{recursive:true});
const supportBytes=await readFile(resolve(root,'data/reference/minigames/valentine-courses/terrain-support.json'));
// The numerical support export has no polygon. Ship the same confirmed boundary
// used by the traced courses so runtime patch clipping never receives undefined.
await writeFile(resolve(destination,'terrain-support.json'),JSON.stringify({...JSON.parse(supportBytes),mapBoundary:courses.mapBoundary}));
// Compile the exact canonical terrain function without pulling the entire app UI into the frame.
const terrainSource=await readFile(resolve(root,'apps/client/src/game/ValentineRuntime.ts'),'utf8');
const terrainParsed=ts.createSourceFile('ValentineRuntime.ts',terrainSource,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
const terrainFunction=terrainParsed.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='prepareTerrainFourLayerPreview');
if(!terrainFunction)throw new Error('Canonical Valentine terrain shader missing');
const terrainImports=terrainParsed.statements.filter(n=>ts.isImportDeclaration(n)&&n.moduleSpecifier.text==='three').map(n=>n.getText(terrainParsed)).join('\n');
await esbuild.build({entryPoints:[resolve(root,'apps/client/src/game/minigames/imported-map/ValentineMapBridge.ts')],
 outfile:resolve(destination,'valentine-map-bridge.js'),bundle:true,format:'iife',platform:'browser',target:'es2020',minify:true,
 plugins:[{name:'canonical-valentine-terrain',setup(build){
   build.onResolve({filter:/^\.\.\/\.\.\/ValentineRuntime$/},()=>({path:'terrain-preview',namespace:'rdo-terrain'}));
   build.onLoad({filter:/.*/,namespace:'rdo-terrain'},()=>({loader:'ts',resolveDir:resolve(root,'apps/client'),
    contents:terrainImports+'\nimport {sceneAssetUrl} from '+JSON.stringify(resolve(root,'apps/client/src/game/world/SceneSource.ts'))+';\nimport levelDesign from '+JSON.stringify(resolve(root,'data/reference/valentine/level-design.json'))+';\n'+terrainFunction.getText(terrainParsed)}));
 }}]});

function replaceFunction(source,name,body){
 const parsed=ts.createSourceFile('game.js',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
 const node=parsed.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name);
 if(!node)throw new Error('Missing expected source function '+name);
 return source.slice(0,node.getStart(parsed))+body+source.slice(node.end);
}
function change(source,from,to){if(!source.includes(from))throw new Error('Source changed; cannot patch '+from.slice(0,65));return source.replace(from,to);}
const manifest=[];
for(const id of ['kart','golf']){
 const original=await readFile(resolve(intake,exportSources[id]),'utf8');
 let html=change(original,'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js','/minigames/gemini/valentine-map-bridge.js');
 const match=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1);
 if(!match)throw new Error('No source game script');
 let code=match[1];
 code=`const RDO_COURSES=${JSON.stringify(courses)};\n`+code;
 if(id==='kart'){
  code=replaceFunction(code,'buildRibbonTrackMesh','function buildRibbonTrackMesh() { rdoBuildTrack(); }');
  code=replaceFunction(code,'buildTrackPropsAndBarriers','function buildTrackPropsAndBarriers() {}');
  code=replaceFunction(code,'buildValentineTownAndLandmarks','function buildValentineTownAndLandmarks() {}');
  code=replaceFunction(code,'worldToMinimap','function worldToMinimap(wx,wz) { return rdoMinimap(wx,wz); }');
  code=replaceFunction(code,'updateKartTrackProgress','function updateKartTrackProgress(kart) { return rdoProgress(kart); }');
  const first=code.indexOf('        // Forgiving Straw Bale Barrier Collision'),last=code.indexOf('        // Check Speed Boost Strips',first);
  if(first<0||last<0)throw new Error('Kart barrier adapter location missing');
  code=code.slice(0,first)+'        rdoContact(kart);\n        updateKartTrackProgress(kart);\n\n'+code.slice(last);
  code=change(code,'kart.mesh.position.set(kart.pos.x, kart.hopY, kart.pos.z);','kart.mesh.position.set(kart.pos.x, kart.pos.y + kart.hopY, kart.pos.z);');
  code=change(code,'const rig = createHorseKartMesh(profile);','const rig = createHorseKartMesh(profile);\n        rig.mesh.scale.setScalar(.55);');
  code=change(code,'if (kart.pos.distanceToSquared(pad.pos) < pad.radius * pad.radius)',
   'if (Math.hypot(kart.pos.x-pad.pos.x,kart.pos.z-pad.pos.z) < pad.radius && Math.sin(kart.angle)*pad.direction.x+Math.cos(kart.angle)*pad.direction.z>0)');
  code=change(code,'const side = (slot % 2 === 0) ? -4.2 : 4.2;','const side = (slot % 2 === 0) ? -1.7 : 1.7;');
  code=change(code,'const backOffset = -row * 7.5 - 3;','const backOffset = -row * 4.2 - 2;');
  code=change(code,'aiLaneOffset: (slot - 1.5) * 3.2','aiLaneOffset: (slot - 1.5) * 1.1');
  code=code.replaceAll('kart.profile.maxSpeed * 1.45','kart.profile.maxSpeed * 1.22').replaceAll('kart.profile.maxSpeed * 1.35','kart.profile.maxSpeed * 1.18').replaceAll('kart.profile.maxSpeed * 1.34','kart.profile.maxSpeed * 1.18').replaceAll('kart.profile.maxSpeed * 1.25','kart.profile.maxSpeed * 1.15');
  code=change(code,'kart.speed -= 42 * dt;','kart.speed -= 15 * dt;');
  code=change(code,'kart.speed = Math.max(-18, kart.speed);','kart.speed = Math.max(-4.2, kart.speed);');
  code=change(code,'if (dist > 0 && dist < 3.1)','if (dist > 0 && dist < 1.75)');
  code=change(code,'const push = (3.1 - dist) * 0.5;','const push = (1.75 - dist) * 0.5;');
  code=change(code,'const kmh = Math.round((Math.abs(player.speed) / player.profile.maxSpeed) * 110);','const kmh = Math.round(Math.abs(player.speed) * 3.6);');
  code=change(code,'dynMesh.position.y = 1.0;','dynMesh.position.y = rdoGround(dynMesh.position.x,dynMesh.position.z)+1.0;');
  code=change(code,'barrelMesh.position.y = 0.2;','barrelMesh.position.y = rdoGround(barrelMesh.position.x,barrelMesh.position.z)+0.2;');
  code=change(code,'h.pos.addScaledVector(h.vel, dt);','h.pos.addScaledVector(h.vel, dt);\n        try { h.pos.y=rdoGround(h.pos.x,h.pos.z)+(h.type===\'dynamite\'?1:.2); } catch { h.life=0; }');
  code=change(code,'    renderer.render(scene, camera);','    rdoWorldFrame(dt);\n    renderer.render(scene, camera);');
  // Export scenery clouds/locomotive are removed with its town; no duplicate world remains.
  code=code.replace(/window\.onload = function \(\) \{[\s\S]*?\n\};\s*$/,'window.onload = rdoStartMap;');
 } else {
  const parsed=ts.createSourceFile('game.js',code,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
  const statement=parsed.statements.find(n=>ts.isVariableStatement(n)&&n.declarationList.declarations.some(d=>d.name.getText(parsed)==='HOLES'));
  if(!statement)throw new Error('No source holes');
  const holes=courses.holes.map((h,i)=>({id:i+1,shortName:'LOCH '+(i+1),name:h.name.toUpperCase(),subtitle:'Abschlag und Loch entsprechend deiner Valentine-Kartenmarkierung',par:4,tee:h.tee,pin:h.cup}));
  // Par 4 is an explicit provisional score baseline, not inferred from the map image.
  const declaration=`const HOLES=${JSON.stringify(holes)}.map(h=>({...h,tee:new THREE.Vector3(h.tee.x+300,0,h.tee.z+780),pin:new THREE.Vector3(h.pin.x+300,0,h.pin.z+780)}));`;
  code=code.slice(0,statement.getStart(parsed))+declaration+code.slice(statement.end);
  code=replaceFunction(code,'buildWorld','function buildWorld() {}');
  code=replaceFunction(code,'getSurfaceAt','function getSurfaceAt(x,z,y) { return rdoSurface(x,z,y); }');
  code=change(code,'scores: [null, null, null]','scores: Array(19).fill(null)');
  code=change(code,"            [0, 1, 2].forEach(i => {\n                document.getElementById(`hole-btn-${i}`).classList.toggle('active', state.holeIndex === i);\n            });",
   "            document.getElementById('rdo-hole-select').value=String(state.holeIndex);");
  code=change(code,'if (pos.y > 0.28 || vel.y > 0.4)','if (pos.y > rdoHeight(pos.x,pos.z)+0.28 || vel.y > 0.4)');
  code=change(code,'const nextPos = pos.clone().addScaledVector(vel, dt);',
   'const nextPos = pos.clone().addScaledVector(vel, dt);\n            hitStructure=rdoWorld.collideBall(pos,nextPos,vel,.24);');
  code=change(code,'const groundY = 0.24;','const groundY = rdoHeight(nextPos.x,nextPos.z)+0.24;');
  code=change(code,'if (hit && simPos.y > 0.7)','if (hit && simPos.y > rdoHeight(simPos.x,simPos.z)+0.7)');
  code=change(code,'if (i > 2 && simPos.y <= 0.30)','if (i > 2 && simPos.y <= rdoHeight(simPos.x,simPos.z)+0.30)');
  code=change(code,'ballRing.position.set(state.ballPos.x, 0.05, state.ballPos.z);','ballRing.position.set(state.ballPos.x, rdoHeight(state.ballPos.x,state.ballPos.z)+0.05, state.ballPos.z);');
  code=change(code,'if (Math.abs(state.ballPos.x) > 160 || Math.abs(state.ballPos.z) > 160)','if (rdoOutside(state.ballPos))');
  code=change(code,"state.ballPos.y <= 0.65)","state.ballPos.y <= rdoHeight(state.ballPos.x,state.ballPos.z)+0.65)");
  code=change(code,'            renderer.render(scene, camera);','            if(rdoWorld)rdoWorld.occlude(camera,state.ballPos,dt);\n            renderer.render(scene, camera);');
  code=code.replace(/window\.onload = function \(\) \{[\s\S]*?\n        \};\s*$/,'window.onload = rdoStartMap;');
 }
 code+='\n'+await readFile(resolve(root,`scripts/templates/gemini-${id}-map.js`),'utf8');
 html=html.slice(0,match.index)+`<script>${code}</script>`+html.slice(match.index+match[0].length);
 if(id==='golf'){
   html=html.replace(/<button onclick="loadHole\(0\)"[\s\S]*?<\/button>\s*<button onclick="loadHole\(1\)"[\s\S]*?<\/button>\s*<button onclick="loadHole\(2\)"[\s\S]*?<\/button>/,
    '<select id="rdo-hole-select" aria-label="Valentine Golf Loch" onchange="loadHole(Number(this.value))" style="max-width:160px;background:#172431;color:#dcf3fa;border:1px solid #5b7181;border-radius:8px;padding:7px">'+
    courses.holes.map((h,i)=>`<option value="${i}">${h.name}</option>`).join('')+'</select>');
 }
 html=transformImportedHtml(html,{id,vendorThree:false});
 await writeFile(resolve(destination,`${id}.html`),html);
 manifest.push({id,source:resolve(intake,exportSources[id]),sourceSha256:createHash('sha256').update(original).digest('hex'),
  output:`apps/client/public/minigames/gemini/${id}.html`,outputSha256:createHash('sha256').update(html).digest('hex'),
  retained:'Original input, UI, character meshes, sound, game loop, power-ups or shot mechanics',
  adapted:'Project Valentine scene/terrain/collision and user supplied courses',
  limitations:id==='golf'?['Par 4 provisional for all19; authored gameplay baseline, not a user decision']:[]});
}
await writeFile(resolve(root,'data/reference/minigames/valentine-courses/runtime-provenance.json'),JSON.stringify({version:1,manifest},null,2)+'\n');
console.log('Prepared Kart/Golf with shared Valentine scene bridge and traced course data.');
