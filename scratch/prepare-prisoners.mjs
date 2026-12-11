import { processGlb } from '../scripts/prepare-tripo-runtime.mjs';
import * as fs from 'node:fs';
import * as path from 'node:path';

const src1 = 'D:/Projects/RDO-RPG/data/runtime/NPC/anime girl 3d model (1).glb';
const src2 = 'D:/Projects/RDO-RPG/data/runtime/NPC/female character 3d model (2).glb';

const rawDir = 'data/raw/tripo/characters';
const runtimeDir = 'data/runtime/tripo/characters';

fs.mkdirSync(rawDir, { recursive: true });
fs.mkdirSync(runtimeDir, { recursive: true });

// Copy raw models
fs.copyFileSync(src1, path.join(rawDir, 'anime girl 3d model (1).glb'));
fs.copyFileSync(src1, path.join(rawDir, 'anime_girl_prisoner.glb'));
fs.copyFileSync(src2, path.join(rawDir, 'female character 3d model (2).glb'));
fs.copyFileSync(src2, path.join(rawDir, 'female_character_prisoner.glb'));

console.log('Copied raw models. Now optimizing for WebGL runtime...');

await processGlb(path.join(rawDir, 'anime_girl_prisoner.glb'), path.join(runtimeDir, 'anime_girl_prisoner.glb'), {
  maxTexSize: 1024,
  simplifyRatio: 0.15,
  simplifyError: 0.003
});

fs.copyFileSync(path.join(runtimeDir, 'anime_girl_prisoner.glb'), path.join(runtimeDir, 'anime girl 3d model (1).glb'));

await processGlb(path.join(rawDir, 'female_character_prisoner.glb'), path.join(runtimeDir, 'female_character_prisoner.glb'), {
  maxTexSize: 1024,
  simplifyRatio: 0.15,
  simplifyError: 0.003
});

fs.copyFileSync(path.join(runtimeDir, 'female_character_prisoner.glb'), path.join(runtimeDir, 'female character 3d model (2).glb'));

console.log('Finished prisoner asset optimization!');

