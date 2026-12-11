import { readFile } from 'node:fs/promises';
import path from 'node:path';

const publicRoot = 'apps/client/public/';
const glbLiteral = /(["'`])([^"'`\r\n]*?\.glb(?:[?#][^"'`\r\n]*)?)\1/gi;
const isGlb = /\.glb$/i;
const layerCategories = { terrain: 'terrain', buildings: 'structure', vegetation: 'terrain', props: 'prop', dressing: 'prop' };
const adminCategories = { furniture_rooms: 'furniture', props_world: 'prop', vehicles_mounts: 'vehicle' };

async function readOptional(file) {
  try { return await readFile(file, 'utf8'); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return '';
  }
}

export async function auditReferences(root, sources, files) {
  const paths = new Map(files.map(file => [file.path.toLowerCase(), file]));
  const basenames = new Map();
  for (const file of files) {
    const name = path.posix.basename(file.path).toLowerCase();
    if (!basenames.has(name)) basenames.set(name, []);
    basenames.get(name).push(file.path);
  }
  const vite = await readOptional(path.join(root, 'apps/client/vite.config.ts'));
  const sceneSource = await readOptional(path.join(root, 'apps/client/src/game/world/SceneSource.ts'));
  const sceneUrl = sceneSource.match(/\bSCENE_BASE_URL\s*=\s*['"]([^'"]+)['"]/)?.[1];
  // Match the explicit Vite middleware route declarations in their registration order.
  const mounts = [...vite.matchAll(/\bmount\(\s*['"]([^'"]+)['"]\s*,\s*['"]([^'"]+)['"]\s*\)/g)]
    .map(([, url, directory]) => ({ url, root: path.posix.join('apps/client', directory) }));
  const confirmed = new Map();
  const open = new Map();
  const dynamic = new Map();
  const classifications = new Map();
  function record(source, literal, kind, expected = []) {
    const matches = expected.map(candidate => paths.get(candidate.toLowerCase())).filter(Boolean);
    // A public build can serve a different file than the local middleware.
    const candidates = basenames.get(path.posix.basename(literal).toLowerCase()) ?? [];
    if (!matches.length) {
      const key = JSON.stringify([source, literal, kind]);
      open.set(key, { source, literal, kind, expected, candidates });
    }
    for (const file of new Set(matches)) {
      const key = JSON.stringify([source, literal, file.path]);
      confirmed.set(key, { source, literal, kind, path: file.path, physical: file.physical,
        caseMismatch: !expected.includes(file.path) });
    }
  }
  for (const source of [...sources].sort()) {
    const text = await readFile(path.join(root, source), 'utf8');
    const runtimeManifest = source.startsWith('data/runtime/') && /(?:^|\/)[^/]*manifest[^/]*\.json$/i.test(source);
    if (runtimeManifest && source.endsWith('/rdo_world_manifest.json')) {
      for (const placement of JSON.parse(text).placements ?? []) {
        const category = layerCategories[placement.layer];
        if (!category || typeof placement.asset !== 'string' || !isGlb.test(placement.asset)) continue;
        const target = path.posix.join(path.posix.dirname(source), placement.asset);
        const environment = placement.tags?.includes('interior') ? 'indoor' : undefined;
        classifications.set(target, { category, environment });
      }
    }
    if (source === 'packages/shared/src/ag-valentine-assets.json') {
      for (const asset of JSON.parse(text)) {
        const category = adminCategories[asset.category];
        if (!category || asset.assetType !== 'model') continue;
        for (const url of new Set([asset.modelPath, ...Object.values(asset.gameplayProperties?.lods ?? {})])) {
          if (typeof url === 'string' && url.startsWith('/') && isGlb.test(url)) {
            classifications.set(publicRoot + url.slice(1), { category });
          }
        }
      }
    }
    // The first capture is the quote delimiter used by the backreference.
    for (const { 2: raw, index } of text.matchAll(glbLiteral)) {
      if (!raw || raw === '.glb' || raw.includes('<') || raw.includes('>')) continue;
      if (/\$\{|\*|\\(?!\\)/.test(raw)) {
        dynamic.set(`${source}\0${raw}`, { source, expression: raw });
        continue;
      }
      let literal = raw.replaceAll('\\\\', '/').split(/[?#]/, 1)[0];
      try { literal = decodeURIComponent(literal); } catch { /* retain the invalid literal for review */ }
      const sceneCall = /\bsceneAssetUrl\(\s*$/.test(text.slice(Math.max(0, index - 80), index));
      const raceScenery = source === 'apps/client/src/minigames/horse-race/scenery.json'
        && /"asset"\s*:\s*$/.test(text.slice(Math.max(0, index - 40), index));
      if (sceneUrl && (sceneCall || raceScenery)) literal = sceneUrl + literal;
      if (/^[a-z][a-z\d+.-]*:|^\/\//i.test(literal)) {
        record(source, literal, 'external-url-or-drive-path');
      } else if (literal.startsWith('/')) {
        const mounted = mounts.filter(mount => literal.startsWith(mount.url + '/'))
          .map(mount => path.posix.join(mount.root, literal.slice(mount.url.length + 1)));
        record(source, literal, 'public-or-local-runtime-url', [...mounted, path.posix.normalize(publicRoot + literal.slice(1))]);
      } else if (/^(?:apps|data)\//.test(literal)) {
        record(source, literal, 'repository-path', [path.posix.normalize(literal)]);
      } else if (runtimeManifest || literal.startsWith('.')) {
        record(source, literal, runtimeManifest ? 'runtime-manifest-relative' : 'source-relative',
          [path.posix.join(path.posix.dirname(source), literal)]);
      } else {
        record(source, literal, 'logical-name-review');
      }
    }
    if (!/\.[cm]?[jt]sx?$/.test(source)) continue;
    const lines = text.split(/\r?\n/);
    for (const [index, line] of lines.entries()) {
      if (!/\b(?:import\.meta\.glob|sceneAssetUrl|loadGLTF|modelUrl|modelPath|glbUrl|SCENE_BASE_URL)\b/i.test(line)) continue;
      if (!/\b(?:import\.meta\.glob|sceneAssetUrl|loadGLTF|SCENE_BASE_URL)\b|\$\{|\+/.test(line)) continue;
      if (isGlb.test(line.trim()) || /^\s*\/\//.test(line)) continue;
      dynamic.set(`${source}:${index + 1}`, { source, line: index + 1, expression: line.trim().slice(0, 300) });
    }
  }
  return { mounts, resolved: [...confirmed.values()], unresolved: [...open.values()], dynamic: [...dynamic.values()], classifications };
}
