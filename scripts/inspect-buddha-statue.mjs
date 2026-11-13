import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import fs from 'node:fs';

const root = fileURLToPath(new URL('../', import.meta.url));
const real = fs.realpathSync(resolve(root, 'node_modules/@gltf-transform/cli/package.json'));
const require = createRequire(real);
const { NodeIO } = require('@gltf-transform/core');

const io = new NodeIO();

async function run() {
  const p = 'D:/Projects/RDO-RPG/data/runtime/interiors/Friedhof/Buddah_Statue.glb';
  console.log('Inspecting:', p);
  const bytes = await readFile(p);
  const doc = await io.readBinary(bytes);

  let triangles = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      if (pos) {
        triangles += prim.getIndices() ? prim.getIndices().getCount() / 3 : pos.getCount() / 3;
      }
    }
  }

  console.log('Triangles:', Math.round(triangles));
  console.log('Meshes:', doc.getRoot().listMeshes().length);
  console.log('Textures:', doc.getRoot().listTextures().length);
  for (const t of doc.getRoot().listTextures()) {
    console.log('Texture:', t.getName(), t.getMimeType(), (t.getImage()?.byteLength / 1024 / 1024).toFixed(2), 'MB');
  }
}

run().catch(console.error);

