import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, readFile, rm, unlink } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { editorAssetCatalog } from './EditorAssetCatalog.js';

test('reconciles an editor asset by ID and persists approval and withdrawal', async () => {
  const root = await mkdtemp(join(tmpdir(), 'editor-catalog-'));
  const path = 'apps/client/public/runtime/valentine/ag/gaslampe_strasse/gaslampe_strasse_lod0.glb';
  const file = join(root, path);
  const catalog = join(root, 'data/runtime/catalog/glb-inventory.json');
  const bytes = await readFile(resolve(__dirname, '../../../..', path));
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  try {
    await mkdir(dirname(file), { recursive: true });
    await mkdir(dirname(catalog), { recursive: true });
    await writeFile(file, bytes);
    const lamp = { id: 'lamp', path, sha256, status: 'draft', category: 'prop', environment: 'outdoor', editorEnvironment: 'outdoor' };
    const character = { ...lamp, id: 'character', category: 'character', status: 'approved' };
    await writeFile(catalog, JSON.stringify({ version: 1, assets: [lamp, character] }));
    for (let n = 0; n < 2; n++) {
      const rows = await editorAssetCatalog(root, 'refresh');
      assert.deepEqual(rows.map(row => row.id), ['lamp']);
      assert.ok(rows[0].url);
    }
    await editorAssetCatalog(root, { id: 'lamp', status: 'approved' });
    assert.equal((await editorAssetCatalog(root))[0].status, 'approved');
    await editorAssetCatalog(root, { id: 'lamp', status: 'draft' });
    assert.equal((await editorAssetCatalog(root))[0].status, 'draft');
    await editorAssetCatalog(root, { id: 'lamp', status: 'approved' });
    await unlink(file);
    const [missing] = await editorAssetCatalog(root, 'refresh');
    assert.equal(missing.url, null);
    assert.equal(missing.status, 'draft');
    await assert.rejects(editorAssetCatalog(root, { id: 'lamp', status: 'approved' }), /asset_requires_audit/);
    const saved = JSON.parse(await readFile(catalog, 'utf8'));
    assert.deepEqual(saved.assets, [{ ...lamp, editorProduction: true }, character]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('keeps the catalog readable when the entire local model directory is missing', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'editor-catalog-missing-root-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const path = 'apps/client/public/runtime/valentine/ag/gaslampe_strasse/gaslampe_strasse_lod0.glb';
  const catalog = join(root, 'data/runtime/catalog/glb-inventory.json');
  const bytes = await readFile(resolve(__dirname, '../../../..', path));
  const lamp = { id: 'lamp', path, sha256: createHash('sha256').update(bytes).digest('hex'),
    status: 'approved', category: 'prop', environment: 'outdoor', editorEnvironment: 'outdoor', editorProduction: true };
  await mkdir(dirname(catalog), { recursive: true });
  await writeFile(catalog, JSON.stringify({ version: 1, assets: [lamp] }));

  const [unavailable] = await editorAssetCatalog(root);
  assert.equal(unavailable.id, lamp.id);
  assert.equal(unavailable.url, null);
  assert.equal(unavailable.productionUrl, null);

  const [missing] = await editorAssetCatalog(root, 'refresh');
  assert.equal(missing.status, 'draft');
  const saved = await readFile(catalog, 'utf8');
  assert.deepEqual(JSON.parse(saved).assets, [{ ...lamp, status: 'draft' }]);
  await editorAssetCatalog(root, 'refresh');
  assert.equal(await readFile(catalog, 'utf8'), saved);

  await mkdir(dirname(join(root, path)), { recursive: true });
  await writeFile(join(root, path), bytes);
  const [restored] = await editorAssetCatalog(root, 'refresh');
  assert.equal(restored.id, lamp.id);
  assert.ok(restored.url);
  assert.equal(restored.productionUrl, null);
});

test('projects provenance LODs as one family and registers discovered models as drafts', async () => {
  const root = await mkdtemp(join(tmpdir(), 'editor-catalog-family-'));
  const directory = 'apps/client/public/runtime/valentine/ag';
  const base = directory + '/lamp/lamp_lod0.glb';
  const low = directory + '/lamp/lamp_lod2.glb';
  const unknown = directory + '/other/lamp_lod0.glb';
  const catalog = join(root, 'data/runtime/catalog/glb-inventory.json');
  const source = join(root, 'data/reference/valentine/ag-generated-catalog.json');
  try {
    const bytes = await readFile(resolve(__dirname, '../../../..', directory, 'gaslampe_strasse/gaslampe_strasse_lod0.glb'));
    for (const file of [base, low, unknown]) {
      await mkdir(dirname(join(root, file)), { recursive: true });
      await writeFile(join(root, file), bytes);
    }
    await mkdir(dirname(catalog), { recursive: true });
    await mkdir(dirname(source), { recursive: true });
    await writeFile(catalog, JSON.stringify({ version: 1, assets: [
      { id: 'existing-lamp', path: base, status: 'draft', category: 'prop', environment: 'outdoor',
        sha256: createHash('sha256').update(bytes).digest('hex') },
    ] }));
    await writeFile(source, JSON.stringify({ assets: [{ id: 'V_GEN_TEST', name: 'Lamp', lods: {
      lod0: '/runtime/valentine/ag/lamp/lamp_lod0.glb', lod2: '/runtime/valentine/ag/lamp/lamp_lod2.glb',
    } }] }));
    const rows = await editorAssetCatalog(root, 'refresh');
    assert.equal(rows.length, 2);
    const lamp = rows.find(row => row.id === 'ag:v_gen_test');
    assert.ok(lamp);
    assert.deepEqual(lamp.lods.map(lod => lod.level), [0, 2]);
    assert.equal(lamp.lods[0].id, 'existing-lamp');
    assert.equal(lamp.lods[1].status, 'draft');
    assert.equal(lamp.environment, 'unknown');
    assert.equal(lamp.releaseReady, false);
    const saved = await readFile(catalog, 'utf8');
    assert.equal(JSON.parse(saved).assets.length, 3);
    await editorAssetCatalog(root, 'refresh');
    assert.equal(await readFile(catalog, 'utf8'), saved);
    const [confirmed] = await editorAssetCatalog(root, { id: lamp.id, revision: lamp.revision, environment: 'outdoor' });
    const [released] = await editorAssetCatalog(root, { id: lamp.id, revision: confirmed.revision, status: 'approved' });
    assert.ok(released.productionUrl);
    const replacement = await readFile(resolve(__dirname, '../../../..', directory, 'gaslampe_strasse/gaslampe_strasse_lod1.glb'));
    await writeFile(join(root, low), replacement);
    await assert.rejects(editorAssetCatalog(root, { id: lamp.id, revision: released.revision, status: 'approved' }), /asset_revision_changed/);
    await writeFile(catalog + '.variants.lock', '');
    await assert.rejects(editorAssetCatalog(root, 'refresh'), /catalog_busy/);
    await unlink(catalog + '.variants.lock');
    const refreshed = (await editorAssetCatalog(root, 'refresh')).find(row => row.id === lamp.id);
    assert.equal(refreshed?.status, 'approved');
    assert.equal(refreshed?.lods[1].status, 'draft');
    assert.equal(refreshed?.lods[1].sha256, createHash('sha256').update(replacement).digest('hex'));
    await writeFile(join(root, base), replacement);
    assert.equal((await editorAssetCatalog(root)).find(row => row.id === lamp.id)?.productionUrl, null);
    const replaced = (await editorAssetCatalog(root, 'refresh')).find(row => row.id === lamp.id);
    assert.ok(replaced);
    assert.equal(replaced.status, 'draft');
    assert.equal(replaced.productionUrl, null);
    assert.equal(replaced.lods[0].id, 'existing-lamp');
    assert.equal(replaced.lods[0].status, 'draft');
    assert.equal(replaced.lods[0].sha256, createHash('sha256').update(replacement).digest('hex'));
    const afterReplacement = await readFile(catalog, 'utf8');
    await editorAssetCatalog(root, 'refresh');
    assert.equal(await readFile(catalog, 'utf8'), afterReplacement);
    const [reapproved] = await editorAssetCatalog(root, { id: lamp.id, revision: replaced.revision, status: 'approved' });
    assert.equal(reapproved.productionUrl, released.productionUrl);
    await unlink(join(root, base));
    assert.equal((await editorAssetCatalog(root, 'refresh')).find(row => row.id === lamp.id)?.productionUrl, null);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('excludes a GLB with a buffer view extending beyond its declared buffer', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'editor-catalog-buffer-view-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const path = 'apps/client/public/runtime/valentine/ag/gaslampe_strasse/gaslampe_strasse_lod0.glb';
  const file = join(root, path);
  const catalog = join(root, 'data/runtime/catalog/glb-inventory.json');
  const bytes = await readFile(resolve(__dirname, '../../../..', path));
  const jsonEnd = 20 + bytes.readUInt32LE(12);
  const document = JSON.parse(bytes.toString('utf8', 20, jsonEnd));
  const view = document.bufferViews[0];
  view.byteOffset = document.buffers[view.buffer].byteLength;
  const json = Buffer.from(JSON.stringify(document));
  const padding = Buffer.alloc((4 - json.length % 4) % 4, ' ');
  const malformed = Buffer.concat([bytes.subarray(0, 20), json, padding, bytes.subarray(jsonEnd)]);
  malformed.writeUInt32LE(malformed.length, 8);
  malformed.writeUInt32LE(json.length + padding.length, 12);

  await mkdir(dirname(file), { recursive: true });
  await mkdir(dirname(catalog), { recursive: true });
  await writeFile(file, malformed);
  const lamp = { id: 'lamp', path, sha256: createHash('sha256').update(malformed).digest('hex'),
    status: 'approved', category: 'prop', environment: 'outdoor', editorEnvironment: 'outdoor', editorProduction: true };
  await writeFile(catalog, JSON.stringify({ version: 1, assets: [lamp] }));

  const [before] = await editorAssetCatalog(root);
  assert.equal(before.productionUrl, null);
  assert.equal(before.url, null);
  const [refreshed] = await editorAssetCatalog(root, 'refresh');
  assert.equal(refreshed.lods[0].verified, false);
  assert.equal(JSON.parse(await readFile(catalog, 'utf8')).assets[0].status, 'draft');
  await assert.rejects(editorAssetCatalog(root, { id: lamp.id, status: 'approved' }), /asset_requires_audit/);
});
