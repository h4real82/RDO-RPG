import { readFile } from 'node:fs/promises';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { processGlb } from './prepare-tripo-runtime.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const floor = JSON.parse(await readFile(resolve(root,
  'data/reference/valentine/buildings/smithfields-saloon/floors/ground.json'), 'utf8'));
const shelfAssets = new Set(floor.layout.appearance.models.map(model => model.url)
  .filter(url => /^interiors\/smithfields-saloon\/shelf-props\/[a-z0-9_]+\.glb$/.test(url)));

for (const asset of shelfAssets) {
  await processGlb(resolve(root, 'data/runtime/tripo/drinks', basename(asset)),
    resolve(root, 'data/runtime/valentine/verified-scene', asset),
    { maxTexSize: 512, simplifyRatio: .025, simplifyError: .012 });
}
