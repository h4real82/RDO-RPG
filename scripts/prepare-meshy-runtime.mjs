import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { resolve, relative, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import fs from 'node:fs';

const root = fileURLToPath(new URL('../', import.meta.url));
const real = fs.realpathSync(resolve(root, 'node_modules/@gltf-transform/cli/package.json'));
const require = createRequire(real);
const { Document, NodeIO } = require('@gltf-transform/core');
const { prune, dedup, weld, simplify, resample } = require('@gltf-transform/functions');
const { MeshoptSimplifier } = require('meshoptimizer');
const sharp = require('sharp');

const io = new NodeIO();

export async function processGlb(srcPath, destPath, options = {}) {
  const { maxTexSize = 2048, simplifyRatio = 0.2, simplifyError = 0.002 } = options;
  console.log(`Processing Meshy 3D Asset: ${srcPath} -> ${destPath}`);

  await mkdir(dirname(destPath), { recursive: true });

  const bytes = await readFile(srcPath);
  const doc = await io.readBinary(bytes);

  // 1. Optimize large textures
  for (const tex of doc.getRoot().listTextures()) {
    const imgBuf = tex.getImage();
    if (imgBuf && imgBuf.byteLength > 1024 * 1024) {
      const resized = await sharp(Buffer.from(imgBuf))
        .resize({ width: maxTexSize, height: maxTexSize, fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 85 })
        .toBuffer();
      tex.setImage(resized);
      tex.setMimeType('image/jpeg');
    }
  }

  // 2. Structural glTF optimizations
  await doc.transform(
    prune(),
    dedup(),
    weld({ tolerance: 0.0001 }),
    resample()
  );

  // 3. Geometry decimation with Meshopt
  await MeshoptSimplifier.ready;
  await doc.transform(
    simplify({
      simplifier: MeshoptSimplifier,
      ratio: simplifyRatio,
      error: simplifyError
    })
  );

  const outBytes = await io.writeBinary(doc);
  await writeFile(destPath, outBytes);
  console.log(`Successfully optimized Meshy asset to ${(outBytes.byteLength / 1024 / 1024).toFixed(2)} MB: ${destPath}`);
}
