import fs from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const root = fileURLToPath(new URL('../', import.meta.url));
const real = fs.realpathSync(resolve(root, 'node_modules/@gltf-transform/cli/package.json'));
const require = createRequire(real);
const { NodeIO } = require('@gltf-transform/core');

async function main() {
  const io = new NodeIO();
  const bytes = fs.readFileSync('data/raw/tripo/vehicles/mazda_323_faded_red.glb');
  const doc = await io.readBinary(bytes);
  console.log('Meshes:', doc.getRoot().listMeshes().map(m => m.getName()));
  console.log('Nodes:', doc.getRoot().listNodes().map(n => n.getName()));
  console.log('Materials:', doc.getRoot().listMaterials().map(m => ({
    name: m.getName(),
    alphaMode: m.getAlphaMode(),
    roughness: m.getRoughnessFactor(),
    color: m.getBaseColorFactor()
  })));
}

main().catch(console.error);

