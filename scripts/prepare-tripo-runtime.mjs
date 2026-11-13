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
  console.log(`Processing: ${srcPath} -> ${destPath}`);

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

  await doc.transform(prune());

  let totalTriangles = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION');
      if (pos) {
        totalTriangles += prim.getIndices() ? prim.getIndices().getCount() / 3 : pos.getCount() / 3;
      }
    }
  }

  const outBytes = await io.writeBinary(doc);
  await writeFile(destPath, outBytes);
  console.log(` -> Triangles: ${Math.round(totalTriangles)}, Size: ${(outBytes.byteLength / 1024 / 1024).toFixed(2)} MB`);
}

async function findGlbs(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await findGlbs(full)));
    } else if (entry.isFile() && (entry.name.endsWith('.glb') || entry.name.endsWith('.gltf'))) {
      files.push(full);
    }
  }
  return files;
}

async function main() {
  const targetArg = process.argv[2];
  if (targetArg) {
    const absSrc = resolve(process.cwd(), targetArg);
    const rel = relative(resolve(root, 'data/raw'), absSrc);
    const absDest = rel.startsWith('..')
      ? absSrc.replace(/\.glb$/, '-runtime.glb')
      : resolve(root, 'data/runtime', rel);
    await processGlb(absSrc, absDest);
    return;
  }

  // Scan all data/raw/tripo
  const rawDir = resolve(root, 'data/raw/tripo');
  const runtimeDir = resolve(root, 'data/runtime/tripo');
  if (!fs.existsSync(rawDir)) {
    console.log('No data/raw/tripo directory found.');
    return;
  }

  const glbs = await findGlbs(rawDir);
  console.log(`Found ${glbs.length} models to process in data/raw/tripo/`);
  for (const src of glbs) {
    const rel = relative(rawDir, src);
    const dest = resolve(runtimeDir, rel);
    await processGlb(src, dest);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main().catch(console.error);
}

