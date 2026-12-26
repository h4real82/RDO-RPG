#!/usr/bin/env node
import { createHash, randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { copyFile, mkdir, mkdtemp, open, readFile, readdir, realpath, rename, rm, unlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { validateCatalog } from './asset-catalog-audit.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const inventoryPath = path.join(root, 'data/runtime/catalog/glb-inventory.json');
const publicVariants = 'apps/client/public/runtime/valentine/character-variants';
const wrapper = process.env.RDO_ASSET_TOOL_WRAPPER ?? 'D:/Projects/Default Temp Workdir/scripts/Invoke-AssetTool.ps1';
const require = createRequire(import.meta.url);
const validator = createRequire(require.resolve('@gltf-transform/cli'))('gltf-validator');
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const materials = [
  { label: 'Dark leather', color: '#563020', roughness: 0.62 },
  { label: 'Washed denim', color: '#357DA8', roughness: 0.88 },
  { label: 'Brown suede', color: '#C38841', roughness: 0.91 },
  { label: 'Dark cloth', color: '#42355B', roughness: 0.86 },
  { label: 'Oxide red cloth', color: '#9F3C46', roughness: 0.82 },
  { label: 'Sage cloth', color: '#70955D', roughness: 0.85 },
];

function parseOptions(args) {
  const values = { count: 3, add: false };
  for (let index = 0; index < args.length; index++) {
    if (args[index] === '--add') values.add = true;
    else if (args[index] === '--model' && /^[a-z0-9][a-z0-9-]*$/.test(args[index + 1] ?? '')) values.model = args[++index];
    else if (args[index] === '--count' && /^[1-6]$/.test(args[index + 1] ?? '')) values.count = Number(args[++index]);
    else throw new Error('Usage: generate-character-variants.mjs [--model <id>] [--count 1..6] [--add]');
  }
  if (values.add && !values.model) throw new Error('--add requires --model');
  return values;
}

function run(binary, args, env = process.env) {
  const child = spawnSync(binary, args, { cwd: root, encoding: 'utf8', windowsHide: true, timeout: 180_000, env });
  if (child.error) throw child.error;
  if (child.status !== 0) throw new Error(binary + ' exited ' + child.status + ': ' + (child.stderr || child.stdout || '').trim());
  return child.stdout;
}

function tool(name, ...args) {
  const command = '$job = ConvertFrom-Json $env:RDO_VARIANT_TOOL_COMMAND; $toolArgs = @($job.arguments); & $job.wrapper $job.name @toolArgs; exit $LASTEXITCODE';
  return run('pwsh', ['-NoProfile', '-NonInteractive', '-Command', command], {
    ...process.env, RDO_VARIANT_TOOL_COMMAND: JSON.stringify({ wrapper, name, arguments: args }),
  });
}

async function verifyGlb(file) {
  const bytes = await readFile(file);
  const loaded = await validator.validateBytes(bytes, { maxIssues: 15 });
  if (loaded.issues.numErrors) throw new Error(file + ': ' + loaded.issues.messages.filter(item => item.severity === 0).map(item => item.code).join(', '));
  return hash(bytes);
}

async function loadMaterial(staging, number) {
  const material = materials[number - 1];
  const base = path.join(staging, 'pbr-template.sbs');
  const colored = path.join(staging, 'pbr-' + number + '.sbs');
  const recipe = path.join(staging, 'pbr-' + number + '.json');
  const directory = path.join(staging, 'pbr-' + number);
  await writeFile(recipe, JSON.stringify({
    open: base,
    steps: [
      { id: 'graph.node.param', params: { id: 1, param: 'color', value: material.color } },
      { id: 'graph.node.param', params: { id: 5, param: 'color', value: [material.roughness, material.roughness, material.roughness, 1] } },
    ],
    save: colored,
  }));
  tool('MaterialCraft', 'batch', recipe);
  tool('MaterialCraft', 'export', colored, directory, '--size', '256');
  const name = (await readdir(directory)).find(file => /_basecolor\.png$/i.test(file));
  if (!name) throw new Error('MaterialCraft did not export a base color map');
  return path.join(directory, name);
}

async function makeVariant({ model, source, project, number, map, staging }) {
  const variantId = 'var_' + String(number).padStart(2, '0');
  const filename = model.id + '_' + variantId;
  const work = path.join(staging, filename);
  await mkdir(work);
  const recipe = path.join(work, 'texture.json');
  const document = path.join(work, 'texture.tcraft');
  const exports = path.join(work, 'maps');
  await writeFile(recipe, JSON.stringify({
    open: project,
    steps: [
      { id: 'layer.add.fill', params: { name: materials[number - 1].label } },
      { id: 'resource.import', params: { path: map } },
      { id: 'layer.fill.set', params: { channel: 'baseColor', image: path.basename(map) } },
      { id: 'layer.fill.set', params: { channel: 'roughness', value: materials[number - 1].roughness } },
    ],
    save: document,
  }));
  tool('TextureCraft', 'batch', recipe);
  tool('TextureCraft', 'export', document, exports, '--size', '256');
  const mapName = (await readdir(exports)).find(file => /_basecolor\.png$/i.test(file));
  if (!mapName) throw new Error('TextureCraft did not export base color for ' + filename);
  const glb = path.join(work, filename + '.glb');
  run('python', [path.join(root, 'scripts/embed-character-variant.py'), source, path.join(exports, mapName), glb]);
  const sha256 = await verifyGlb(glb);
  const thumbnail = path.join(work, filename + '.webp');
  const relative = path.posix.join(publicVariants, model.id, filename);
  return {
    output: { glb, thumbnail, png: path.join(work, filename + '.png') },
    record: {
      id: model.id + '-var-' + String(number).padStart(2, '0'),
      path: relative + '.glb', category: model.category, environment: model.environment, status: 'approved', sha256,
      parentModelId: model.id, variantId, thumbnail: { path: relative + '.webp', parentModelId: model.id, category: model.category },
    },
  };
}

async function generate(options) {
  if (process.platform !== 'win32') throw new Error('Character generation requires the local Windows asset tools');
  const lockPath = inventoryPath + '.variants.lock';
  const lock = await open(lockPath, 'wx');
  let staging;
  const published = [];
  let committed = false;
  try {
    await lock.writeFile(String(process.pid));
    const before = await readFile(inventoryPath, 'utf8');
    const inventory = JSON.parse(before);
    validateCatalog(inventory);
    const parents = inventory.assets.filter(asset => asset.status === 'approved' && asset.category === 'character'
      && !asset.parentModelId && (!options.model || asset.id === options.model));
    if (!parents.length) throw new Error('No approved character base models match');
    const plan = parents.map(model => {
      const owned = new Set(inventory.assets.filter(asset => asset.parentModelId === model.id).map(asset => Number(asset.variantId.slice(4))));
      const base = options.add ? Math.max(0, ...owned) : 0;
      const numbers = Array.from({ length: options.count }, (_, index) => base + index + 1).filter(number => !owned.has(number));
      if (numbers.some(number => number > materials.length)) throw new Error('No unused palettes for ' + model.id);
      return { model, numbers };
    }).filter(item => item.numbers.length);
    if (!plan.length) {
      console.log(JSON.stringify({ generated: 0, models: parents.length }));
      return;
    }
    staging = await mkdtemp(path.join(tmpdir(), 'rdo-character-variants-'));
    const maps = new Map();
    const staged = [];
    // The full template is prepared once. Each model opens its own TextureCraft project.
    tool('MaterialCraft', 'new', 'pbr', path.join(staging, 'pbr-template.sbs'), '--size', '256');
    for (const { model, numbers } of plan) {
      const source = path.resolve(root, model.path);
      if (await verifyGlb(source) !== model.sha256) throw new Error('Base model changed since audit: ' + model.id);
      const project = path.join(staging, model.id + '.tcraft');
      let textureInput = source;
      const sourceBytes = await readFile(source);
      const gltf = JSON.parse(sourceBytes.toString('utf8', 20, 20 + sourceBytes.readUInt32LE(12)));
      if (gltf.extensionsUsed?.includes('EXT_texture_webp')) {
        textureInput = path.join(staging, model.id + '-texture-input.glb');
        run('python', [path.join(root, 'scripts/embed-character-variant.py'), '--portable', source, textureInput]);
      }
      tool('TextureCraft', 'new', textureInput, project, '--resolution', '256');
      for (const number of numbers) {
        if (!maps.has(number)) maps.set(number, await loadMaterial(staging, number));
        staged.push(await makeVariant({ model, source, project, number, map: maps.get(number), staging }));
      }
      console.log('Prepared ' + numbers.length + ' variants for ' + model.id);
    }
    const renderList = path.join(staging, 'previews.json');
    await writeFile(renderList, JSON.stringify(staged.map(item => item.output)));
    tool('Blender', '--python', path.join(root, 'scripts/render-character-variants.py'), '--', renderList);
    const assetsByParent = new Map();
    for (const item of staged) {
      const { record, output } = item;
      tool('PhotoCraft', 'convert', output.png, output.thumbnail, '--no-gpu', '--quality', '85', '--metadata', 'none');
      const thumbnail = await readFile(output.thumbnail);
      if (thumbnail.toString('ascii', 8, 12) !== 'WEBP') throw new Error('Invalid WebP for ' + record.id);
      record.thumbnail.sha256 = hash(thumbnail);
      const fingerprints = assetsByParent.get(record.parentModelId) ?? new Set();
      if (fingerprints.has(record.thumbnail.sha256)) throw new Error('Identical preview images for ' + record.parentModelId);
      fingerprints.add(record.thumbnail.sha256);
      assetsByParent.set(record.parentModelId, fingerprints);
    }
    const after = { ...inventory, assets: [...inventory.assets, ...staged.map(item => item.record)].sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0) };
    validateCatalog(after);
    if (await readFile(inventoryPath, 'utf8') !== before) throw new Error('Inventory changed concurrently; retry generation');
    for (const { record, output } of staged) {
      for (const [resolved, relative] of [[output.glb, record.path], [output.thumbnail, record.thumbnail.path]]) {
        const destination = path.join(root, relative);
        await mkdir(path.dirname(destination), { recursive: true });
        if (path.relative(await realpath(path.join(root, publicVariants)), await realpath(path.dirname(destination))).startsWith('..')) {
          throw new Error('Variant output folder has been redirected');
        }
        await copyFile(resolved, destination, constants.COPYFILE_EXCL);
        published.push(destination);
      }
    }
    const temporary = inventoryPath + '.' + randomUUID() + '.tmp';
    await writeFile(temporary, JSON.stringify(after, null, 2) + '\n', { flag: 'wx' });
    if (await readFile(inventoryPath, 'utf8') !== before) throw new Error('Inventory changed concurrently; retry generation');
    await rename(temporary, inventoryPath);
    committed = true;
    console.log(JSON.stringify({ generated: staged.length, models: plan.length }));
  } finally {
    if (!committed) for (const file of published.reverse()) await unlink(file);
    await lock.close();
    await unlink(lockPath);
    if (staging && committed) await rm(staging, { recursive: true });
    else if (staging) console.error('Staging retained for diagnosis: ' + staging);
  }
}

await generate(parseOptions(process.argv.slice(2)));
