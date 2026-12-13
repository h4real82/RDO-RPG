import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, symlink, unlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { auditInventory, checkCatalog, reconcileCatalog, validateCatalog } from './asset-catalog-audit.mjs';

function glb(document) {
  const json = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, ...document }));
  const bytes = Buffer.alloc(20 + Math.ceil(json.length / 4) * 4, 32);
  bytes.write('glTF');
  bytes.writeUInt32LE(2, 4);
  bytes.writeUInt32LE(bytes.length, 8);
  bytes.writeUInt32LE(bytes.length - 20, 12);
  bytes.write('JSON', 16);
  json.copy(bytes, 20);
  return bytes;
}

test('catalog rejects invalid paths, approvals and duplicate identities', () => {
  const item = { id: 'one', path: 'data/raw/one.glb', category: 'prop', environment: 'outdoor', status: 'draft' };
  assert.doesNotThrow(() => validateCatalog({ version: 1, assets: [item] }));
  for (const change of [{ path: 'data/../one.glb' }, { path: 'C:/one.glb' }, { environment: 'both' }, { status: 'published' }]) {
    assert.throws(() => validateCatalog({ version: 1, assets: [{ ...item, ...change }] }));
  }
  assert.throws(() => validateCatalog({ version: 1, assets: [item, { ...item, path: 'data/raw/two.glb' }] }));
});

test('character variants require a base and a same-path hashed thumbnail', () => {
  const sha256 = 'a'.repeat(64);
  const base = { id: 'base', path: 'data/runtime/base.glb', category: 'character', environment: 'outdoor', status: 'approved', sha256 };
  const child = { ...base, id: 'base-var-01', path: 'data/runtime/base_var_01.glb', parentModelId: base.id, variantId: 'var_01',
    thumbnail: { path: 'data/runtime/base_var_01.webp', parentModelId: base.id, category: base.category, sha256 } };
  assert.doesNotThrow(() => validateCatalog({ version: 1, assets: [base, child] }));
  assert.throws(() => validateCatalog({ version: 1, assets: [child] }), /variant registration/);
  assert.throws(() => validateCatalog({ version: 1, assets: [base, { ...child, thumbnail: { ...child.thumbnail, path: 'data/runtime/other.webp' } }] }), /variant registration/);
});

test('audit preserves editor approval metadata and pins a missing production LOD as draft', () => {
  const sha256 = 'a'.repeat(64);
  const entry = { id: 'lamp', path: 'apps/client/public/runtime/valentine/ag/lamp.glb', category: 'prop',
    environment: 'outdoor', status: 'approved', sha256, editorEnvironment: 'outdoor', editorProduction: true,
    editorDependencyRevision: 'b'.repeat(64) };
  const previous = { version: 1, assets: [entry] };
  const file = { path: entry.path, sha256, lifecycle: 'runtime' };
  assert.deepEqual(reconcileCatalog([file], previous), previous);

  const { editorDependencyRevision, ...pinned } = entry;
  const replacementHash = 'c'.repeat(64);
  assert.deepEqual(reconcileCatalog([{ ...file, sha256: replacementHash }], previous).assets,
    [{ ...pinned, sha256: replacementHash, status: 'draft' }]);
  const { sha256: _oldHash, ...missing } = pinned;
  const absent = reconcileCatalog([], previous);
  assert.deepEqual(absent.assets, [{ ...missing, status: 'draft' }]);
  assert.deepEqual(reconcileCatalog([], absent), absent);
  assert.deepEqual(reconcileCatalog([file], absent).assets, [{ ...pinned, status: 'draft' }]);
});

test('audit update respects the editor and variant writer lock', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'rdo-catalog-lock-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const inventory = path.join(root, 'data/runtime/catalog/glb-inventory.json');
  await mkdir(path.dirname(inventory), { recursive: true });
  await writeFile(path.join(root, 'data/runtime/model.glb'), glb({}));
  const before = '{"version":1,"assets":[]}';
  await writeFile(inventory, before);
  await writeFile(inventory + '.variants.lock', 'active writer');
  await assert.rejects(checkCatalog(root, { update: true }), { code: 'EEXIST' });
  assert.equal(await readFile(inventory, 'utf8'), before);
  assert.equal(await readFile(inventory + '.variants.lock', 'utf8'), 'active writer');

  await unlink(inventory + '.variants.lock');
  assert.equal((await checkCatalog(root, { update: true })).catalogChanged, false);
  const saved = await readFile(inventory, 'utf8');
  assert.equal(JSON.parse(saved).assets[0].path, 'data/runtime/model.glb');
  await assert.rejects(readFile(inventory + '.variants.lock'), { code: 'ENOENT' });
  assert.equal((await checkCatalog(root)).catalogChanged, false);
});

test('audit follows junctions, separates dist copies and detects defects and duplicates', async t => {
  const temporary = await mkdtemp(path.join(os.tmpdir(), 'rdo-catalog-'));
  t.after(() => rm(temporary, { recursive: true, force: true }));
  const root = path.join(temporary, 'repo');
  const target = path.join(temporary, 'target');
  for (const directory of ['apps/client/public/runtime', 'apps/client/dist/runtime', 'data/raw', 'data/runtime']) {
    await mkdir(path.join(root, directory), { recursive: true });
  }
  await mkdir(target);
  await symlink(target, path.join(root, 'data/runtime/linked'), 'junction');
  const model = glb({ images: [{ uri: 'missing.png' }] });
  await writeFile(path.join(target, 'one.glb'), model);
  await writeFile(path.join(root, 'data/raw/One Copy.GLB'), model);
  await writeFile(path.join(root, 'apps/client/public/runtime/model.glb'), glb({}));
  await writeFile(path.join(root, 'apps/client/dist/runtime/model.glb'), glb({}));
  await writeFile(path.join(root, 'apps/client/vite.config.ts'), "mount('/runtime/linked','../../data/runtime/linked');");
  await writeFile(path.join(root, 'apps/client/index.html'), '<script>load("/runtime/linked/one.glb");load("/runtime/model.glb");</script>');
  await writeFile(path.join(target, 'rdo_world_manifest.json'), '{"placements":[{"asset":"one.glb"},{"asset":"missing.glb"}]}');
  await writeFile(path.join(root, 'data/raw/broken.glb'), 'truncated');
  const audit = await auditInventory(root);
  assert.equal(audit.files.length, 4);
  assert.deepEqual(audit.duplicateGroups.map(group => group.paths.length), [2]);
  assert.equal(audit.links[0].target, target);
  assert.equal(audit.buildCopies[0].status, 'matches-public');
  assert.equal(audit.files.filter(file => file.error).length, 1);
  assert.equal(audit.files.find(file => file.path.endsWith('one.glb')).dependencies.external[0].status, 'missing');
  assert.deepEqual(audit.references.resolved.map(item => item.path), [
    'data/runtime/linked/one.glb', 'apps/client/public/runtime/model.glb', 'data/runtime/linked/one.glb',
  ]);
  assert.equal(audit.references.unresolved[0].literal, 'missing.glb');
  const catalog = reconcileCatalog(audit.files);
  const entry = catalog.assets.find(item => item.path.endsWith('model.glb'));
  entry.category = 'prop';
  entry.status = 'approved';
  assert.equal(reconcileCatalog(audit.files, catalog).assets.find(item => item.id === entry.id).status, 'approved');
  assert.equal(reconcileCatalog([...audit.files.filter(file => file.path !== entry.path), { ...audit.files.find(file => file.path === entry.path), error: 'invalid' }], catalog).assets.find(item => item.id === entry.id).status, 'draft');
});
