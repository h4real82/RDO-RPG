import { createHash, randomUUID } from 'node:crypto';
import { open, readFile, readdir, realpath, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import type { EditorAssetApproval, EditorAssetEnvironment, EditorAssetFamily } from '@rdo-rpg/world-contracts';
import { AdminError } from './AdminStore.js';

const publicPrefix = 'apps/client/public/';
const scope = publicPrefix + 'runtime/valentine/ag/';
const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
const inside = (root: string, file: string) => {
  const part = relative(root, file);
  return Boolean(part && part !== '..' && !part.startsWith('..' + sep) && !isAbsolute(part));
};
const runtimeUrl = (path: string) => '/' + path.slice(publicPrefix.length).split('/').map(encodeURIComponent).join('/');

interface Asset {
  id: string;
  path: string;
  category: string;
  environment: string;
  status: EditorAssetApproval;
  sha256?: string;
  parentModelId?: string;
  editorEnvironment?: 'indoor' | 'outdoor';
  editorProduction?: boolean;
  editorDependencyRevision?: string;
}

interface Source {
  id: string;
  name: string;
  environment?: EditorAssetEnvironment;
  adminCategoryKey?: string;
  modelPath?: string;
  thumbnailUrl?: string;
  lods?: Record<string, string>;
}

interface Family {
  id: string;
  name: string;
  environment: EditorAssetEnvironment;
  category?: string;
  thumbnail?: string;
  conflict?: boolean;
  entries: { asset: Asset; level: number | null }[];
}

interface Inspection {
  path: string;
  stamp: string;
  sha256: string;
  size: number;
  dependencies: { path: string; stamp: string }[];
  dependencyRevision?: string;
}

const stamp = (info: Awaited<ReturnType<typeof stat>>) => [info.ino, info.size, info.mtimeMs, info.ctimeMs].join(':');
const isMissing = (error: unknown) => (error as NodeJS.ErrnoException)?.code === 'ENOENT';

async function discover(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const result: string[] = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) result.push(...await discover(path));
    else if (entry.isFile() && /\.glb$/i.test(entry.name)) result.push(path);
  }
  return result;
}

async function inspect(root: string, scopeRoot: string, path: string): Promise<Inspection | undefined> {
  try {
    const file = await realpath(resolve(root, path));
    if (!inside(scopeRoot, file)) return;
    const info = await stat(file);
    if (!info.isFile()) return;
    const bytes = await readFile(file);
    if (bytes.length < 20 || bytes.toString('ascii', 0, 4) !== 'glTF'
        || bytes.readUInt32LE(4) !== 2 || bytes.readUInt32LE(8) !== bytes.length
        || bytes.readUInt32LE(16) !== 0x4e4f534a) return;
    const jsonEnd = 20 + bytes.readUInt32LE(12);
    if (jsonEnd > bytes.length || jsonEnd % 4) return;
    const doc = JSON.parse(bytes.toString('utf8', 20, jsonEnd));
    if (doc.asset?.version !== '2.0' || !Array.isArray(doc.meshes) || !doc.meshes.length) return;
    let binaryLength = 0;
    for (let offset = jsonEnd; offset < bytes.length;) {
      if (offset + 8 > bytes.length) return;
      const length = bytes.readUInt32LE(offset);
      const kind = bytes.readUInt32LE(offset + 4);
      offset += 8 + length;
      if (offset > bytes.length || length % 4) return;
      if (kind === 0x004e4942) binaryLength = length;
    }
    const buffers = doc.buffers ?? [];
    for (const view of doc.bufferViews ?? []) {
      const buffer = buffers[view.buffer];
      const offset = view.byteOffset ?? 0;
      if (!Number.isInteger(view.buffer) || !buffer || !Number.isInteger(buffer.byteLength)
          || !Number.isInteger(view.byteLength) || view.byteLength < 1
          || !Number.isInteger(offset) || offset < 0 || offset + view.byteLength > buffer.byteLength) return;
    }
    const dependencies: Inspection['dependencies'] = [];
    const dependencyHashes: string[] = [];
    for (const item of [...buffers, ...(doc.images ?? [])]) {
      if (!item.uri) {
        if (item.byteLength > binaryLength) return;
        continue;
      }
      if (typeof item.uri !== 'string') return;
      if (item.uri.startsWith('data:')) continue;
      const uri = decodeURIComponent(item.uri.split(/[?#]/, 1)[0]);
      if (isAbsolute(uri) || /[:\\]/.test(uri)) return;
      const dependency = await realpath(resolve(dirname(file), uri));
      if (!inside(scopeRoot, dependency)) return;
      const metadata = await stat(dependency);
      if (!metadata.isFile() || metadata.size < (item.byteLength ?? 1)) return;
      dependencyHashes.push(hash(await readFile(dependency)));
      if (stamp(await stat(dependency)) !== stamp(metadata)) return;
      dependencies.push({ path: dependency, stamp: stamp(metadata) });
    }
    if (stamp(await stat(file)) !== stamp(info)) return;
    return { path: file, stamp: stamp(info), sha256: hash(bytes), size: bytes.length, dependencies,
      dependencyRevision: dependencyHashes.length ? hash(JSON.stringify(dependencyHashes)) : undefined };
  } catch {
    return;
  }
}

async function sourceFamilies(root: string) {
  const source = resolve(root, 'data/reference/valentine/ag-generated-catalog.json');
  const raw = await readFile(source, 'utf8').catch(error => {
    if (isMissing(error)) return '{"assets":[]}';
    throw error;
  });
  const families = new Map<string, Family>();
  const byPath = new Map<string, { family: Family; level: number | null }>();
  for (const item of (JSON.parse(raw) as { assets: Source[] }).assets) {
    const id = 'ag:' + item.id.toLowerCase();
    const confirmed = item.environment === 'indoor' || item.environment === 'outdoor' ? item.environment : 'unknown';
    const family = families.get(id) ?? { id, name: item.name, environment: confirmed,
      category: item.adminCategoryKey, thumbnail: item.thumbnailUrl, entries: [] };
    if (families.has(id)) family.conflict = true;
    families.set(id, family);
    const entries = item.lods ? Object.entries(item.lods) : item.modelPath ? [['', item.modelPath]] : [];
    for (const [key, url] of entries) {
      const match = /^lod([0-3])$/i.exec(key);
      if (!url.startsWith('/runtime/valentine/ag/') || url.includes('..') || (key && !match)) continue;
      const path = publicPrefix + url.slice(1);
      const previous = byPath.get(path);
      if (previous) {
        previous.family.conflict = true;
        family.conflict = true;
        continue;
      }
      byPath.set(path, { family, level: match ? Number(match[1]) : null });
    }
  }
  return { byPath, source, raw };
}

const eligible = (asset: Asset) => asset.path.startsWith(scope) && !asset.parentModelId
  && !['character', 'animal', 'unclassified'].includes(asset.category);

export async function editorAssetCatalog(root: string, action?: 'refresh' | ({
  id: string; revision?: string;
} & ({ status: EditorAssetApproval; environment?: never } | {
  environment: 'indoor' | 'outdoor'; status?: never;
}))) {
  const file = resolve(root, 'data/runtime/catalog/glb-inventory.json');
  const lockPath = file + '.variants.lock';
  const before = await readFile(file, 'utf8');
  const catalog = JSON.parse(before) as { version: number; assets: Asset[] };
  const scopeRoot = await realpath(resolve(root, scope)).catch(error => {
    if (isMissing(error)) return undefined;
    throw error;
  });
  const { byPath, source, raw } = await sourceFamilies(root);
  const known = new Set(catalog.assets.map(asset => asset.path));
  const files = catalog.assets.filter(eligible);
  const found = new Map<string, Inspection>();
  const proposals: Asset[] = [];
  const changedPaths = new Set<string>();
  if (action === 'refresh' && scopeRoot) {
    for (const full of await discover(scopeRoot)) {
      const path = scope + relative(scopeRoot, full).split(sep).join('/');
      if (known.has(path)) continue;
      const checked = await inspect(root, scopeRoot, path);
      if (!checked) continue;
      const family = byPath.get(path)?.family;
      const asset: Asset = { id: 'glb-' + hash(path).slice(0, 24), path, category: 'prop',
        environment: family?.environment === 'indoor' ? 'indoor' : 'outdoor', status: 'draft', sha256: checked.sha256,
        editorDependencyRevision: checked.dependencyRevision };
      files.push(asset);
      proposals.push(asset);
      found.set(path, checked);
      changedPaths.add(path);
    }
  }
  const families = new Map<string, Family>();
  for (const asset of files) {
    const mapping = byPath.get(asset.path);
    const family = mapping?.family ?? { id: asset.id, name: basename(asset.path, '.glb'),
      environment: 'unknown' as const, entries: [] };
    if (family.entries.some(entry => entry.level === mapping?.level)) family.conflict = true;
    family.entries.push({ asset, level: mapping?.level ?? null });
    families.set(family.id, family);
  }
  const mutation = typeof action === 'object' ? action : undefined;
  const target = mutation && [...families.values()].find(family => family.id === mutation.id
    || family.entries.some(entry => entry.asset.id === mutation.id));
  if (mutation && !target) throw new AdminError('asset_not_found', 404);
  const rows: EditorAssetFamily[] = [];
  for (const family of target ? [target] : families.values()) {
    family.entries.sort((a, b) => (a.level ?? 0) - (b.level ?? 0));
    const confirmations = new Set(family.entries.flatMap(({ asset }) => asset.editorEnvironment ? [asset.editorEnvironment] : []));
    if (confirmations.size > 1) family.conflict = true;
    if (confirmations.size === 1) family.environment = [...confirmations][0];
    const lods: EditorAssetFamily['lods'] = [];
    for (const { asset, level } of family.entries) {
      const checked = scopeRoot ? found.get(asset.path) ?? await inspect(root, scopeRoot, asset.path) : undefined;
      if (checked) found.set(asset.path, checked);
      const matches = checked && asset.sha256 === checked.sha256
        && asset.editorDependencyRevision === checked.dependencyRevision;
      if (action === 'refresh' && (!matches && (checked || asset.status === 'approved'))) {
        if (checked) {
          asset.sha256 = checked.sha256;
          asset.editorDependencyRevision = checked.dependencyRevision;
        }
        asset.status = 'draft';
        changedPaths.add(asset.path);
      }
      const verified = Boolean(checked && checked.sha256 === asset.sha256
        && checked.dependencyRevision === asset.editorDependencyRevision);
      lods.push({ id: asset.id, level, verified, status: verified ? asset.status : 'draft',
        sha256: asset.sha256, size: checked?.size, url: verified ? runtimeUrl(asset.path) : null });
    }
    const pinned = family.entries.findIndex(({ asset }) => asset.editorProduction);
    const best = lods.findIndex(lod => lod.verified);
    const primary = lods[mutation?.status === 'approved' || pinned < 0 ? best : pinned];
    let releaseReady = best >= 0 && family.environment !== 'unknown' && !family.conflict;
    const revisionForFamily = () => hash(JSON.stringify([family.id, family.environment, family.conflict,
      family.entries.map(({ asset }, index) => [lods[index], asset.editorDependencyRevision, asset.editorProduction])]));
    const revision = revisionForFamily();
    if (mutation) {
      if (mutation.revision !== undefined && mutation.revision !== revision) throw new AdminError('asset_revision_changed', 409);
      if (mutation.environment) {
        if (best < 0 || family.conflict) throw new AdminError('asset_requires_audit', 409);
        family.environment = mutation.environment;
        releaseReady = true;
      }
      if (mutation.status === 'approved' && !releaseReady) throw new AdminError('asset_requires_audit', 409);
      for (const [index, { asset }] of family.entries.entries()) {
        if (mutation.environment) {
          asset.editorEnvironment = mutation.environment;
          changedPaths.add(asset.path);
          continue;
        }
        const status = mutation.status === 'approved' && lods[index].verified ? 'approved' : 'draft';
        const production = mutation.status === 'approved' && index === best;
        if (asset.status !== status || Boolean(asset.editorProduction) !== production) {
          asset.status = status;
          if (production) asset.editorProduction = true;
          else delete asset.editorProduction;
          lods[index].status = status;
          changedPaths.add(asset.path);
        }
      }
    }
    const productionUrl = primary?.status === 'approved' && releaseReady ? primary.url : null;
    rows.push({ id: family.id, name: family.name.replaceAll('_', ' '), category: family.category ?? family.entries[0].asset.category,
      environment: family.environment, releaseReady, status: productionUrl ? 'approved' : 'draft', productionUrl,
      revision: revisionForFamily(),
      url: lods.find(lod => lod.verified)?.url ?? null, thumbnailUrl: family.thumbnail, lods,
      issue: family.conflict ? 'conflicting_lods' : family.environment === 'unknown' ? 'environment_unconfirmed' : undefined });
  }
  if (!changedPaths.size) return rows;
  catalog.assets.push(...proposals);
  const lock = await open(lockPath, 'wx').catch(error => {
    if (error.code === 'EEXIST') throw new AdminError('catalog_busy', 409);
    throw error;
  });
  const temporary = file + '.' + randomUUID() + '.tmp';
  try {
    if (await readFile(file, 'utf8') !== before || await readFile(source, 'utf8').catch(error => {
      if (isMissing(error)) return '{"assets":[]}';
      throw error;
    }) !== raw) throw new AdminError('catalog_busy', 409);
    for (const path of changedPaths) {
      const checked = found.get(path);
      if (!checked) continue;
      if (await realpath(resolve(root, path)).catch(() => null) !== checked.path) throw new AdminError('asset_revision_changed', 409);
      for (const dependency of [checked, ...checked.dependencies]) {
        if (await stat(dependency.path).then(info => stamp(info)).catch(() => null) !== dependency.stamp) {
          throw new AdminError('asset_revision_changed', 409);
        }
      }
    }
    await writeFile(temporary, JSON.stringify(catalog, null, 2) + '\n', { flag: 'wx' });
    await rename(temporary, file);
  } finally {
    await unlink(temporary).catch(() => undefined);
    await lock.close();
    await unlink(lockPath);
  }
  return rows;
}
