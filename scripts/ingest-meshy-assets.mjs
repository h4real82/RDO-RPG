import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import fs from 'node:fs';

const root = fileURLToPath(new URL('../', import.meta.url));
const real = fs.realpathSync(resolve(root, 'node_modules/@gltf-transform/cli/package.json'));
const require = createRequire(real);
const { Document, NodeIO } = require('@gltf-transform/core');
const { prune, dedup, weld, resample, compactPrimitive } = require('@gltf-transform/functions');
const { MeshoptSimplifier } = require('meshoptimizer');
const sharp = require('sharp');

const io = new NodeIO();

export async function optimizeMeshyModel(srcPath, destPath, options = {}) {
  const { maxTexSize = 2048, targetTriangles = 45000 } = options;
  console.log(`\n=== Processing Meshy Asset: ${basename(srcPath)} ===`);
  console.log(`Source: ${srcPath}`);
  console.log(`Target: ${destPath}`);

  await mkdir(dirname(destPath), { recursive: true });

  const bytes = await readFile(srcPath);
  const doc = await io.readBinary(bytes);

  // 1. Textures
  for (const tex of doc.getRoot().listTextures()) {
    const imgBuf = tex.getImage();
    if (imgBuf && imgBuf.byteLength > 1024 * 1024) {
      try {
        const resized = await sharp(Buffer.from(imgBuf))
          .resize({ width: maxTexSize, height: maxTexSize, fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 85 })
          .toBuffer();
        tex.setImage(resized);
        tex.setMimeType('image/jpeg');
        console.log(`Resized texture ${tex.getName() || 'unnamed'} -> ${(resized.byteLength / 1024 / 1024).toFixed(2)} MB`);
      } catch (err) {
        console.warn(`Could not resize texture: ${err.message}`);
      }
    }
  }

  // 2. glTF cleanup
  await doc.transform(
    prune(),
    dedup(),
    weld({ tolerance: 0.0001 }),
    resample()
  );

  const outBytes = await io.writeBinary(doc);
  await writeFile(destPath, outBytes);
  console.log(`Wrote optimized Meshy model to ${destPath} (${(outBytes.byteLength / 1024 / 1024).toFixed(2)} MB)`);
}
