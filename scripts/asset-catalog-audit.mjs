import { createHash, randomUUID } from 'node:crypto';
import { readdir, realpath, stat, readFile, mkdir, open, rename, unlink, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditReferences } from './asset-catalog-references.mjs';

const catalogPath = 'data/runtime/catalog/glb-inventory.json';
const referenceReviewPath = 'data/runtime/catalog/runtime-reference-review.json';
const reportPath = 'docs/local-artifacts/rdo-21-glb-audit.json';
const publicRoot = 'apps/client/public/';
const buildRoot = 'apps/client/dist/';
const excludedDirectories = new Set(['.git', 'node_modules', '.pnpm-store', '.venv']);
const categories = new Set(['animal', 'character', 'furniture', 'minigame', 'prop', 'structure', 'terrain', 'vehicle', 'unclassified']);
const environmentTypes = new Set(['outdoor', 'indoor']);
const statuses = new Set(['draft', 'approved']);
const archiveRoot = 'D:/Projects/RDO-RPG-Archive';
const glbExtension = /\.glb$/i;
const isWithin = (root, target) => {
  const relative = path.relative(root, target);
  return relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
};

function isCatalogPath(value) {
  return typeof value === 'string' && glbExtension.test(value) && !/[:\\\x00-\x1f]/.test(value)
    && value.split('/').every(part => part && part !== '.' && part !== '..' && part === part.trim());
}

export function validateCatalog(catalog) {
  if (catalog?.version !== 1 || !Array.isArray(catalog.assets)) throw new Error('Invalid GLB inventory version or assets');
  const ids = new Set();
  const paths = new Set();
  const variants = new Set();
  const entries = new Map(catalog.assets.map(asset => [asset?.id, asset]));
  for (const asset of catalog.assets) {
    if (!asset || typeof asset.id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(asset.id) || !isCatalogPath(asset.path)
      || !categories.has(asset.category) || !environmentTypes.has(asset.environment) || !statuses.has(asset.status)
      || (asset.sha256 !== undefined && !/^[a-f0-9]{64}$/.test(asset.sha256))) {
      throw new Error(`Invalid inventory entry: ${JSON.stringify(asset)}`);
    }
    const key = asset.path.toLowerCase();
    if (ids.has(asset.id) || paths.has(key)) throw new Error(`Duplicate inventory ID or path: ${asset.id} / ${asset.path}`);
    if (asset.status === 'approved' && (!asset.sha256 || asset.category === 'unclassified')) {
      throw new Error(`Approval requires classified, hashed asset: ${asset.path}`);
    }
    if (asset.parentModelId !== undefined || asset.variantId !== undefined || asset.thumbnail !== undefined) {
      const parent = entries.get(asset.parentModelId);
      const thumb = asset.thumbnail;
      const variantKey = `${asset.parentModelId}/${asset.variantId}`;
      if (!parent || parent.parentModelId !== undefined || parent.category !== asset.category || parent.id === asset.id
        || !/^var_\d{2,}$/.test(asset.variantId) || !thumb || thumb.parentModelId !== parent.id || thumb.category !== parent.category
        || !/^[a-f0-9]{64}$/.test(thumb.sha256) || typeof thumb.path !== 'string'
        || !isCatalogPath(thumb.path.replace(/\.webp$/, '.glb')) || !thumb.path.endsWith('.webp')
        || thumb.path !== asset.path.replace(/\.glb$/i, '.webp') || variants.has(variantKey)) {
        throw new Error(`Invalid character variant registration: ${asset.path}`);
      }
      variants.add(variantKey);
    }
    ids.add(asset.id);
    paths.add(key);
  }
}

async function optionalRead(operation) {
  try { return await operation(); }
  catch (error) {
    if (!['ENOENT', 'ENOTDIR'].includes(error.code)) throw error;
    return null;
  }
}

// Adapted from the Phase 2 dry run's GLB document reader and SHA-256 grouping.
function readGlbDocument(bytes) {
  if (bytes.length < 20 || bytes.toString('ascii', 0, 4) !== 'glTF' || bytes.readUInt32LE(4) !== 2) {
    throw new Error('Invalid GLB 2 header');
  }
  if (bytes.readUInt32LE(8) !== bytes.length) throw new Error('GLB header length differs from file size');
  let document;
  let binaryLength = 0;
  let sawBinary = false;
  for (let offset = 12; offset < bytes.length;) {
    if (offset + 8 > bytes.length) throw new Error('Truncated GLB chunk header');
    const length = bytes.readUInt32LE(offset);
    const chunk = bytes.toString('ascii', offset + 4, offset + 8);
    const end = offset + 8 + length;
    if (length % 4 || end > bytes.length) throw new Error('Invalid GLB chunk length');
    if (offset === 12 && chunk !== 'JSON') throw new Error('First GLB chunk must be JSON');
    if (chunk === 'JSON') {
      if (document) throw new Error('Repeated GLB JSON chunk');
      document = JSON.parse(bytes.toString('utf8', offset + 8, end));
    }
    if (chunk === 'BIN\0') {
      if (sawBinary) throw new Error('Repeated GLB binary chunk');
      binaryLength = length;
      sawBinary = true;
    }
    offset = end;
  }
  if (document?.asset?.version !== '2.0') throw new Error('Missing glTF 2.0 asset metadata');
  const buffers = document.buffers ?? [];
  for (const [index, buffer] of buffers.entries()) {
    if (!Number.isInteger(buffer.byteLength) || buffer.byteLength < 1
      || (buffer.uri === undefined && (index !== 0 || !sawBinary || binaryLength < buffer.byteLength || binaryLength > buffer.byteLength + 3))) {
      throw new Error(`Invalid buffer ${index}`);
    }
  }
  for (const view of document.bufferViews ?? []) {
    const offset = view.byteOffset ?? 0;
    if (!buffers[view.buffer] || !Number.isInteger(view.byteLength) || view.byteLength < 1 || !Number.isInteger(offset)
      || offset < 0 || offset + view.byteLength > buffers[view.buffer].byteLength) throw new Error('Invalid bufferView range');
  }
  return document;
}

async function readDependencies(document, physicalFile, resolveDependency) {
  let embedded = 0;
  const external = [];
  for (const [kind, items] of [['image', document.images ?? []], ['buffer', document.buffers ?? []]]) {
    for (const [index, item] of items.entries()) {
      const { uri } = item;
      if (uri === undefined) {
        if (kind === 'image' && !document.bufferViews?.[item.bufferView]) throw new Error(`Invalid embedded image ${index}`);
        embedded++;
        continue;
      }
      if (typeof uri !== 'string' || !uri.length) throw new Error(`Invalid ${kind} URI ${index}`);
      if (uri.startsWith('data:')) {
        if (!uri.includes(',')) throw new Error(`Invalid embedded ${kind} data URI ${index}`);
        embedded++;
        continue;
      }
      external.push({ kind, uri, ...await resolveDependency(physicalFile, uri, item.byteLength) });
    }
  }
  return { embedded, external };
}

function lifecycle(file) {
  if (file.startsWith('data/runtime/valentine/local-preview/')) return 'local-preview';
  if (file.startsWith(publicRoot) || file.startsWith('data/runtime/')) return 'runtime';
  if (file.startsWith('data/raw/')) return 'raw';
  if (file.startsWith('data/reference/')) return 'reference';
  return 'unassigned';
}

function inferClassification(file) {
  const name = file.toLowerCase();
  const rules = [
    [/minigames|quake-valentine/, 'minigame'],
    [/animals|meshy-mounts|horse|shire|andalusier|einhorn|doberman|hedgehog|mustang/, 'animal'],
    [/characters|player-models|\/npc\/|cowboy|prisoner|bartender|sommelier|undertaker|deputy/, 'character'],
    [/vehicle|wagon|coach|\btrain\b|\bcart\b/, 'vehicle'],
    [/road|terrain|ground|landscape|vegetation|tree|rock|grass|rail|\bbush/, 'terrain'],
    [/\bchair|\btable|\bshelf|\bbed|\bdesk|\bbench|furniture/, 'furniture'],
    [/building|house|saloon|church|station|depot|hotel|barn|wall|roof|floor|interior|_ext[._/]|_int[._/]/, 'structure'],
    [/prop|dressing|\bp_|_p_|\bbarrel|\bcrate|\bbottle|\blamp|\bfence|\bdoor|\bweapon/, 'prop'],
  ];
  return {
    category: rules.find(([pattern]) => pattern.test(name))?.[1] ?? 'unclassified',
    environment: /interiors?|indoor|_int[._/]|saloon.*(?:chair|table|bar)|minigames\/(?:poker|darts)/.test(name) ? 'indoor' : 'outdoor',
  };
}

function reviewReasons(file) {
  return [
    file.error && 'glb-error',
    file.format?.errors && 'glb-conformance-error',
    file.dependencies?.external.some(dependency => dependency.status !== 'found') && 'external-dependency',
    file.lifecycle === 'unassigned' && 'unassigned-root',
  ].filter(Boolean);
}

export function reconcileCatalog(files, previous = { version: 1, assets: [] }, classifications = new Map()) {
  validateCatalog(previous);
  const existing = new Map(previous.assets.map(entry => [entry.path, entry]));
  const assets = files.map(file => {
    const entry = existing.get(file.path);
    existing.delete(file.path);
    const classification = inferClassification(file.path);
    const hint = classifications.get(file.path);
    const refine = !entry || entry.category === 'unclassified';
    const unchanged = entry?.sha256 === file.sha256 && !reviewReasons(file).length;
    return {
      id: entry?.id ?? `glb-${createHash('sha256').update(file.path).digest('hex').slice(0, 24)}`,
      path: file.path,
      category: refine ? hint?.category ?? entry?.category ?? classification.category : entry.category,
      environment: refine ? hint?.environment ?? entry?.environment ?? classification.environment : entry.environment,
      status: unchanged ? entry?.status ?? 'draft' : 'draft',
      ...(file.sha256 && { sha256: file.sha256 }),
      ...(entry?.parentModelId && { parentModelId: entry.parentModelId, variantId: entry.variantId, thumbnail: entry.thumbnail }),
      ...(entry?.editorEnvironment && { editorEnvironment: entry.editorEnvironment }),
      ...(entry?.editorProduction && { editorProduction: true }),
      ...(unchanged && entry?.editorDependencyRevision && { editorDependencyRevision: entry.editorDependencyRevision }),
    };
  });
  // Keep the selected production LOD's identity so the editor cannot fall back to another approved LOD.
  for (const entry of existing.values()) {
    if (!entry.editorProduction) continue;
    const { sha256, editorDependencyRevision, ...asset } = entry;
    assets.push({ ...asset, status: 'draft' });
  }
  const catalog = { version: 1, assets };
  validateCatalog(catalog);
  return catalog;
}

export async function auditInventory(inputRoot, { validateFormat = false } = {}) {
  const root = await realpath(inputRoot);
  const require = createRequire(import.meta.url);
  // Use the same Khronos validator as the repository's pinned glTF Transform CLI.
  const validator = validateFormat ? createRequire(require.resolve('@gltf-transform/cli'))('gltf-validator') : null;
  const links = [];
  const items = [];
  const sources = [];
  const scopeIssues = [];
  async function walk(directory, ancestors) {
    for (const entry of (await readdir(path.join(root, directory), { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name, 'en'))) {
      const relative = directory ? `${directory}/${entry.name}` : entry.name;
      const absolute = path.join(root, relative);
      if (excludedDirectories.has(entry.name)) continue;
      if (entry.isSymbolicLink()) {
        const target = await optionalRead(() => realpath(absolute));
        const link = { path: relative, target, external: Boolean(target && !isWithin(root, target)), status: 'followed' };
        links.push(link);
        if (!target || ancestors.has(target)) {
          link.status = target ? 'cycle' : 'missing';
          continue;
        }
        const linkedStat = await stat(target);
        if (linkedStat.isDirectory()) await walk(relative, new Set([...ancestors, target]));
        else if (linkedStat.isFile()) addFile(relative);
      } else if (entry.isDirectory()) {
        const target = await realpath(absolute);
        if (ancestors.has(target)) scopeIssues.push({ path: relative, reason: 'directory cycle' });
        else await walk(relative, new Set([...ancestors, target]));
      } else if (entry.isFile()) addFile(relative);
    }
  }
  function addFile(relative) {
    if (glbExtension.test(relative)) items.push(relative);
    else if (!/^(?:data\/runtime\/catalog\/|scripts\/asset-catalog-)/.test(relative)
      && /^(?:apps\/[^/]+\/(?:src\/|[^/]+\.html$)|packages\/[^/]+\/src\/|scripts\/|tools\/|data\/runtime\/|data\/reference\/(?:valentine|player-models)\/|apps\/client\/public\/)/.test(relative)
      && /\.(?:[cm]?[jt]sx?|py|json|html|css)$/i.test(relative) && !/\.(?:test|spec)\.[^.]+$/.test(relative)) sources.push(relative);
  }
  await walk('', new Set([root]));
  items.sort();
  const knownRoots = [root, ...links.filter(link => link.status === 'followed').map(link => link.target)];
  async function resolveDependency(model, uri, minimumBytes = 1) {
    if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(uri)) return { status: 'remote-or-absolute' };
    let target;
    try { target = path.resolve(path.dirname(model), decodeURIComponent(uri.split(/[?#]/, 1)[0])); }
    catch { return { status: 'invalid-uri' }; }
    if (!knownRoots.some(known => isWithin(known, target))) return { status: 'outside-audit-roots', target };
    const physical = await optionalRead(() => realpath(target));
    if (!physical) return { status: 'missing', target };
    if (!knownRoots.some(known => isWithin(known, physical))) return { status: 'outside-audit-roots', target: physical };
    const info = await stat(physical);
    return { status: info.isFile() && info.size >= minimumBytes ? 'found' : 'invalid-or-truncated', target: physical };
  }
  const files = [];
  const buildFiles = [];
  const byPhysicalFile = new Map();
  const byHash = new Map();
  const selfContainedValidation = new Map();
  for (const relative of items) {
    const physical = await realpath(path.join(root, relative));
    const info = await stat(physical, { bigint: true });
    const identity = info.ino ? `${info.dev}:${info.ino}` : physical;
    let metadata = byPhysicalFile.get(identity);
    if (!metadata) {
      metadata = { sizeBytes: Number(info.size) };
      byPhysicalFile.set(identity, metadata);
      try {
        const bytes = await readFile(physical);
        metadata.sha256 = createHash('sha256').update(bytes).digest('hex');
        metadata.document = readGlbDocument(bytes);
      } catch (error) {
        metadata.error = error.message;
      }
    }
    const { document, ...digest } = metadata;
    const file = { path: relative, physical, ...digest };
    if (document) {
      try { file.dependencies = await readDependencies(document, physical, resolveDependency); }
      catch (error) { file.error = error.message; }
    }
    if (validator && !file.error) {
      const dependencies = file.dependencies.external;
      const cached = dependencies.length === 0 && selfContainedValidation.get(file.sha256);
      if (cached) file.format = cached;
      else {
        const bytes = await readFile(physical);
        const options = {
          maxIssues: 60,
          externalResourceFunction: async uri => {
            const result = await resolveDependency(physical, uri);
            if (result.status !== 'found') throw new Error(`External resource: ${result.status}`);
            return readFile(result.target);
          },
        };
        let validation = await validator.validateBytes(bytes, options);
        // A cap filled by notices must not hide an error later in the file.
        if (validation.issues.truncated && validation.issues.numErrors === 0) {
          validation = await validator.validateBytes(bytes, { ...options, maxIssues: 0 });
        }
        const { numErrors, numWarnings, truncated, messages } = validation.issues;
        file.format = { errors: numErrors, warnings: numWarnings, truncated,
          errorCodes: [...new Set(messages.filter(item => item.severity === 0).map(item => item.code))] };
        if (dependencies.length === 0) selfContainedValidation.set(file.sha256, file.format);
      }
    }
    // Keep only parsed dependency fields in memory after reading each model.
    if (document) metadata.document = { images: document.images, buffers: document.buffers, bufferViews: document.bufferViews };
    if (relative.startsWith(buildRoot)) {
      buildFiles.push(file);
      continue;
    }
    file.lifecycle = lifecycle(relative);
    file.namingReview = !/^[a-z0-9]+(?:[._-][a-z0-9]+)*\.glb$/.test(path.posix.basename(relative));
    files.push(file);
    if (file.sha256) {
      const key = `${file.sizeBytes}:${file.sha256}`;
      if (!byHash.has(key)) byHash.set(key, new Map());
      const physicalGroup = byHash.get(key);
      if (!physicalGroup.has(identity)) physicalGroup.set(identity, []);
      physicalGroup.get(identity).push(relative);
    }
  }
  const equivalent = [...byHash.values()].filter(group => group.size > 1);
  const duplicateGroups = equivalent.map(group => {
    const paths = [...group.values()].map(aliases => aliases.slice().sort((a, b) =>
      Number(lifecycle(b) === 'runtime') - Number(lifecycle(a) === 'runtime') || a.localeCompare(b, 'en'))[0]);
    paths.sort((a, b) => Number(lifecycle(b) === 'runtime') - Number(lifecycle(a) === 'runtime') || a.localeCompare(b, 'en'));
    const model = files.find(file => file.path === paths[0]);
    return { sha256: model.sha256, sizeBytes: model.sizeBytes, paths };
  });
  const physicalAliases = [...byHash.values()].flatMap(group => [...group.values()].filter(paths => paths.length > 1));
  const byPath = new Map(files.map(file => [file.path, file]));
  const buildCopies = buildFiles.map(file => {
    const source = publicRoot + file.path.slice(buildRoot.length);
    const expected = byPath.get(source);
    const status = expected && file.sha256 ? (expected.sha256 === file.sha256 ? 'matches-public' : 'differs-from-public') : 'no-public-counterpart-or-unreadable';
    return { ...file, source, status };
  });
  const { classifications, ...references } = await auditReferences(root, sources, files);
  return { files, links, physicalAliases, duplicateGroups, references, classifications, buildCopies, scopeIssues,
    formatValidator: validator?.version() ?? null };
}

export async function checkCatalog(root, { update = false, report = false } = {}) {
  const current = await optionalRead(() => readFile(path.join(root, catalogPath), 'utf8'));
  if (!current && !update) throw new Error('GLB inventory missing. Run pnpm assets:audit --update to initialize it.');
  const before = current ? JSON.parse(current) : undefined;
  const { classifications, ...audit } = await auditInventory(root, { validateFormat: report });
  const catalog = reconcileCatalog(audit.files, before, classifications);
  for (const asset of catalog.assets.filter(entry => entry.thumbnail)) {
    const bytes = await readFile(path.join(root, asset.thumbnail.path));
    if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP'
      || createHash('sha256').update(bytes).digest('hex') !== asset.thumbnail.sha256) {
      throw new Error(`Invalid character variant thumbnail: ${asset.thumbnail.path}`);
    }
  }
  const after = JSON.stringify(catalog);
  const catalogChanged = JSON.stringify(before) !== after;
  const registeredVariants = new Set(catalog.assets.filter(asset => asset.parentModelId && asset.status === 'approved').map(asset => asset.path));
  const confirmedRefs = new Set(audit.references.resolved.map(item => item.path));
  const possibleRefs = new Set(audit.references.unresolved.flatMap(item => item.candidates));
  const fileByPath = new Map(audit.files.map(file => [file.path, file]));
  const reviewedText = await optionalRead(() => readFile(path.join(root, referenceReviewPath), 'utf8'));
  const referenceReview = reviewedText ? JSON.parse(reviewedText) : [];
  const reviewedPaths = new Set();
  for (const entry of referenceReview) {
    if (fileByPath.get(entry.path)?.lifecycle !== 'runtime'
      || !['dynamic-runtime', 'pipeline-reference'].includes(entry.status)
      || !Array.isArray(entry.evidence) || entry.evidence.length === 0 || reviewedPaths.has(entry.path)) {
      throw new Error(`Invalid runtime reference review entry: ${JSON.stringify(entry)}`);
    }
    reviewedPaths.add(entry.path);
  }
  const archiveCandidates = audit.duplicateGroups.flatMap(group => group.paths.slice(1).map(source => ({
    source,
    matchingCopy: group.paths[0],
    proposal: path.posix.join(archiveRoot, 'asset-management/rdo-21', source),
    review: fileByPath.get(source).lifecycle === 'runtime' || confirmedRefs.has(source) || possibleRefs.has(source)
      || reviewedPaths.has(source) ? 'runtime-or-reference-evidence' : 'check-provenance-and-dynamic-use',
  })));
  const findings = {
    naming: audit.files.filter(file => file.namingReview).map(file => file.path),
    unclassified: catalog.assets.filter(asset => asset.category === 'unclassified').map(asset => asset.path),
    unassignedRoots: audit.files.filter(file => file.lifecycle === 'unassigned').map(file => file.path),
    runtimeWithoutResolvedReference: audit.files.filter(file => file.lifecycle === 'runtime'
      && !confirmedRefs.has(file.path) && !reviewedPaths.has(file.path) && !registeredVariants.has(file.path)).map(file => file.path),
    structuralErrors: audit.files.filter(file => file.error).map(({ path, error }) => ({ path, error })),
    formatErrors: audit.files.filter(file => file.format?.errors).map(({ path, format }) => ({ path, ...format })),
    unresolvedDependencies: audit.files.flatMap(file => (file.dependencies?.external ?? [])
      .filter(dependency => dependency.status !== 'found').map(dependency => ({ model: file.path, ...dependency }))),
  };
  const summary = {
    catalogEntries: catalog.assets.length,
    approved: catalog.assets.filter(asset => asset.status === 'approved').length,
    byLifecycle: Object.fromEntries([...new Set(audit.files.map(file => file.lifecycle))].sort().map(
      kind => [kind, audit.files.filter(file => file.lifecycle === kind).length])),
    duplicateGroups: audit.duplicateGroups.length,
    archiveCandidates: archiveCandidates.length,
    links: audit.links.length,
    linkIssues: audit.links.filter(link => link.status !== 'followed').length,
    physicalAliasGroups: audit.physicalAliases.length,
    referencedPaths: new Set(audit.references.resolved.map(item => item.path)).size,
    unresolvedReferences: audit.references.unresolved.length,
    unresolvedLocalPaths: audit.references.unresolved.filter(item => item.expected.length).length,
    dynamicReferences: audit.references.dynamic.length,
    reviewedDynamicRuntime: referenceReview.filter(entry => entry.status === 'dynamic-runtime').length,
    registeredDynamicVariants: registeredVariants.size,
    reviewedPipelineReferences: referenceReview.filter(entry => entry.status === 'pipeline-reference').length,
    runtimeFormatErrors: audit.files.filter(file => file.lifecycle === 'runtime' && file.format?.errors).length,
    buildFiles: audit.buildCopies.length,
    buildMismatches: audit.buildCopies.filter(file => file.status !== 'matches-public').length,
    validatedFormat: audit.files.filter(file => file.format).length,
    formatDetailsCapped: audit.files.filter(file => file.format?.truncated).length,
    ...Object.fromEntries(Object.entries(findings).map(([key, values]) => [key, values.length])),
  };
  const scanIncomplete = audit.scopeIssues.length > 0 || summary.linkIssues > 0 || audit.files.some(file => !file.sha256);
  if (update && catalogChanged && !scanIncomplete) {
    const destination = path.join(root, catalogPath);
    const temporary = `${destination}.${randomUUID()}.tmp`;
    await mkdir(path.dirname(destination), { recursive: true });
    const lockPath = destination + '.variants.lock';
    const lock = await open(lockPath, 'wx');
    try {
      if (await optionalRead(() => readFile(destination, 'utf8')) !== current) {
        throw new Error('GLB inventory changed during the audit. Run the audit again.');
      }
      await writeFile(temporary, `{\n  "version": 1,\n  "assets": [\n${catalog.assets.map(asset => `    ${JSON.stringify(asset)}`).join(',\n')}\n  ]\n}\n`, { flag: 'wx' });
      await rename(temporary, destination);
    } finally {
      await unlink(temporary).catch(() => undefined);
      await lock.close();
      await unlink(lockPath);
    }
  }
  if (report) {
    const destination = path.join(root, reportPath);
    await mkdir(path.dirname(destination), { recursive: true });
    await writeFile(destination, JSON.stringify({
      catalog: catalogPath, summary, ...audit, findings, archiveCandidates, referenceReview,
      candidateRoot: archiveRoot,
    }, null, 2) + '\n');
  }
  return {
    summary,
    catalogChanged: catalogChanged && (!update || scanIncomplete),
    missing: before?.assets.filter(asset => !fileByPath.has(asset.path)).map(asset => asset.path) ?? [],
    scanIncomplete,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.some(arg => arg !== '--update' && arg !== '--report')) throw new Error('Usage: asset-catalog-audit.mjs [--update] [--report]');
  const result = await checkCatalog(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), {
    update: args.includes('--update'), report: args.includes('--report'),
  });
  console.log(JSON.stringify(result, null, 2));
  if (result.catalogChanged || result.scanIncomplete) process.exitCode = 1;
}
