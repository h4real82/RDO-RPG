import { createHash } from 'node:crypto';
import { readFile, realpath, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createPlayableBoundary, tacticalAtlasSchema, VALENTINE_BOUNDARY, worldManifestSchema } from '../packages/world-contracts/dist/index.js';
import { loadNativeTerrainSurface } from './prepare-authored-landscape.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const live = resolve(root, 'data/runtime/valentine/verified-scene');
const reference = resolve(root, 'data/reference/valentine');
const tactical = resolve(root, 'apps/client/public/runtime/valentine/tactical');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const at = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
const cross = (x, z, u, v) => x * v - z * u;

function intersection(a, b) {
  const dx = a.to.x - a.from.x, dz = a.to.z - a.from.z;
  const ex = b.to.x - b.from.x, ez = b.to.z - b.from.z;
  const divisor = cross(dx, dz, ex, ez);
  if (Math.abs(divisor) < 1e-8) return;
  const x = b.from.x - a.from.x, z = b.from.z - a.from.z;
  const t = cross(x, z, ex, ez) / divisor, u = cross(x, z, dx, dz) / divisor;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return [t, u];
}

function project(point, { from, to }) {
  const x = to.x - from.x, z = to.z - from.z;
  return ((point.x - from.x) * x + (point.z - from.z) * z) / (x * x + z * z);
}

/** Sample at the walking resolver's spacing. The live resolver supplies structure
 * support, body clearance and effective scene collision before any edge is used. */
export function bakeRoutes(traces, { boundary, height, roadWidth, blocks = () => false }) {
  const segments = [];
  for (const trace of traces) {
    if (trace.kind !== 'road') continue;
    for (let i = 1; i < trace.points.length; i++) {
      const from = trace.points[i - 1], to = trace.points[i];
      if (distance(from, to) > 1e-4) segments.push({ from, to, trace: trace.id, cuts: [0, 1],
        terminal: [i === 1, i === trace.points.length - 1] });
    }
  }

  const joins = [];
  for (const [i, a] of segments.entries()) {
    for (const b of segments.slice(i + 1)) {
      if (a.trace === b.trace) continue;
      const hit = intersection(a, b);
      if (hit) {
        a.cuts.push(hit[0]);
        b.cuts.push(hit[1]);
      }
    }
    // A clipped endpoint within another road's authored width is a junction
    // candidate. Do not connect parallel tracks or unrelated nearby samples.
    for (const [side, endpoint] of [a.from, a.to].entries()) {
      if (!a.terminal[side]) continue;
      const nearest = segments.filter(b => b.trace !== a.trace).flatMap(b => {
        const t = Math.max(0, Math.min(1, project(endpoint, b)));
        const point = at(b.from, b.to, t);
        const gap = distance(endpoint, point);
        return gap <= roadWidth / 2 ? [{ b, t, point, gap }] : [];
      }).sort((a, b) => a.gap - b.gap)[0];
      if (!nearest) continue;
      nearest.b.cuts.push(nearest.t);
      joins.push({ from: endpoint, to: nearest.point, trace: a.trace, junction: nearest.b.trace });
    }
  }

  const nodes = [], edges = [], keys = new Map(), seen = new Set();
  const node = point => {
    const key = [point.x, point.z].map(value => value.toFixed(5)).join(',');
    if (!keys.has(key)) {
      keys.set(key, nodes.length);
      nodes.push(point);
    }
    return keys.get(key);
  };
  function add(from, to, trace, junction) {
    if (!boundary.allowsMove(from, to) || !boundary.allowsMove(from, from) || !boundary.allowsMove(to, to)) return;
    let previous;
    const count = Math.ceil(distance(from, to) / .15);
    if (!count) return;
    for (let i = 0; i <= count; i++) {
      const point = at(from, to, i / count);
      const y = height(point.x, point.z);
      if (!Number.isFinite(y)) return;
      const current = { ...point, y };
      if (previous && (Math.abs(previous.y - y) > .45 || blocks(previous, current))) return;
      previous = current;
    }
    const a = node({ ...from, y: height(from.x, from.z) });
    const b = node(previous);
    if (a === b) return;
    for (const [start, end] of [[a, b], [b, a]]) {
      const key = start + ':' + end;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push({ from: start, to: end, trace, ...(junction ? { junction } : {}) });
    }
  }
  for (const { from, to, trace, cuts } of segments) {
    cuts.sort((a, b) => a - b);
    for (let i = 1; i < cuts.length; i++) {
      const a = at(from, to, cuts[i - 1]), b = at(from, to, cuts[i]);
      const count = Math.ceil(distance(a, b) / 4);
      for (let j = 0; j < count; j++) add(at(a, b, j / count), at(a, b, (j + 1) / count), trace);
    }
  }
  for (const { from, to, trace, junction } of joins) add(from, to, trace, junction);
  return { nodes, edges };
}

export async function buildRoutes() {
  const [manifestBytes, axisBytes, atlasBytes, boundaryBytes] = await Promise.all([
    readFile(resolve(live, 'rdo_world_manifest.json')), readFile(resolve(reference, 'authored-paths.json')),
    readFile(resolve(tactical, 'atlas.json')), readFile(resolve(reference, 'playable-boundary.json')),
  ]);
  const manifest = worldManifestSchema.parse(JSON.parse(manifestBytes));
  const atlas = tacticalAtlasSchema.parse(JSON.parse(atlasBytes));
  const axes = JSON.parse(axisBytes);
  if (atlas.manifestSha256 !== hash(manifestBytes) || axes.boundarySha256 !== hash(boundaryBytes)
    || axes.coordinateSpace !== 'three-right-handed' || atlas.manifestVersion !== manifest.version) {
    throw new Error('Atlas, Wegachsen oder Spielgrenze sind inkompatibel.');
  }
  const require = createRequire(await realpath(resolve(root, 'node_modules/@gltf-transform/cli/package.json')));
  const { NodeIO } = require('@gltf-transform/core');
  const placements = manifest.placements.filter(p => Object.hasOwn(atlas.terrain.placements, p.id))
    .map(p => ({ ...p, tags: [] }));
  const { source } = await loadNativeTerrainSurface(new NodeIO(), { placements }, live, { minNormalY: .65 });
  const boundary = createPlayableBoundary(VALENTINE_BOUNDARY.polygon, VALENTINE_BOUNDARY.playerRadiusMetres);
  const graph = bakeRoutes(axes.traces, { boundary, height: source, roadWidth: axes.appearance.road.width });
  if (!graph.edges.length) throw new Error('Die Quellen ergeben keine Routenkanten.');
  const content = { schemaVersion: 1, atlas: atlas.contentSha256, manifest: atlas.manifestSha256,
    axes: hash(axisBytes), ...graph };
  return { ...content, revision: hash(JSON.stringify(content)) };
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const graph = await buildRoutes();
  await writeFile(resolve(tactical, 'routes.json'), JSON.stringify(graph) + '\n');
  console.log(`Valentine routes: ${graph.nodes.length} nodes, ${graph.edges.length} directed candidates · ${graph.revision}`);
}
