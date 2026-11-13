/**
 * Bakes the NPC poses with Blender and installs the posed runtime models.
 *
 * Pipeline: prepare-npc-models.mjs (decimate + texture resize) produces the
 * `*-decimated` inputs, this script applies the role pose and writes the
 * `*-posed.glb` files the building JSONs reference.
 *
 * Blender path: set BLENDER_EXE or install to the project tools folder.
 *   node scripts/prepare-npc-poses.mjs
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const npcDir = path.join(root, 'data/runtime/valentine/verified-scene/interiors/npcs');
const blender = process.env.BLENDER_EXE
  ?? 'D:/Projects/RDO-RPG/apps/tools/Blender/blender-3.2.2-windows-x64/blender.exe';

if (!existsSync(blender)) {
  console.error(`Blender not found: ${blender}\nSet BLENDER_EXE to the blender.exe path.`);
  process.exit(1);
}

/** Rigged models get the role pose plus a looping idle clip baked in Blender. */
const JOBS = [
  { script: 'animate-npc-blender.py', source: 'female-character.glb', target: 'female-character-idle.glb',
    args: ['barkeeper'] },
  { script: 'animate-npc-blender.py', source: 'steampunk-masked-figure.glb', target: 'steampunk-masked-figure-idle.glb',
    args: ['sheriff'] }
];

for (const job of JOBS) {
  const source = path.join(npcDir, job.source);
  if (!existsSync(source)) {
    console.error(`missing source model: ${source}`);
    process.exitCode = 1;
    continue;
  }
  const args = [
    '--background', '--python', path.join(root, 'scripts', job.script), '--',
    source, path.join(npcDir, job.target), ...job.args
  ];
  console.log(`posing ${job.source} -> ${job.target}`);
  execFileSync(blender, args, { stdio: 'inherit' });
}

console.log('NPC poses baked.');
