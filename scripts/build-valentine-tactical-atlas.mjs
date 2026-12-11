import { createHash } from 'node:crypto';
import { readFile, mkdir, realpath, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  createPlayableBoundary, isRenderablePlacement, projectTacticalPixel, tacticalAtlasSchema, tacticalPlacementKey,
  VALENTINE_BOUNDARY, worldManifestSchema,
} from '../packages/world-contracts/dist/index.js';
import { loadNativeTerrainSurface } from './prepare-authored-landscape.mjs';
import { resolveDressingAnchors } from './prepare-authored-dressing.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const live = resolve(root, 'data/runtime/valentine/verified-scene');
const referenceDir = resolve(root, 'data/reference/valentine');
export const atlasOutput = resolve(root, 'apps/client/public/runtime/valentine/tactical/atlas.json');

const { Box3, Euler, Matrix4, Quaternion, Vector3 } = createRequire(resolve(root, 'apps/client/package.json'))('three');
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const json = async path => JSON.parse(await readFile(path, 'utf8'));
const round = value => Number(value.toFixed(3));

async function verifyImage(source) {
  const bytes = await readFile(resolve(root, source.path));
  if (sha256(bytes) !== source.sha256
    || bytes.readUInt32BE(16) !== source.size[0] || bytes.readUInt32BE(20) !== source.size[1]) {
    throw new Error('Tactical atlas image changed: ' + source.path);
  }
}

// Least-squares affine fit using centered pixel coordinates.
export function fitProjection(points) {
  const average = values => values.reduce((sum, value) => sum + value, 0) / values.length;
  const u = average(points.map(point => point.pixel[0]));
  const v = average(points.map(point => point.pixel[1]));
  const centered = points.map(({ pixel: [x, y], world }) => ({ x: x - u, y: y - v, world }));
  const sum = term => centered.reduce((total, point) => total + term(point), 0);
  const xx = sum(({ x }) => x * x), xy = sum(({ x, y }) => x * y), yy = sum(({ y }) => y * y);
  const determinant = xx * yy - xy * xy;
  if (points.length < 3 || determinant <= 1e-8) throw new Error('Collinear tactical projection points');
  return [0, 1].map(axis => {
    const xw = sum(({ x, world }) => x * world[axis]);
    const yw = sum(({ y, world }) => y * world[axis]);
    const a = (xw * yy - yw * xy) / determinant;
    const b = (yw * xx - xw * xy) / determinant;
    return [a, b, average(points.map(point => point.world[axis])) - a * u - b * v];
  });
}

async function loadBuildingPlacements() {
  const directory = resolve(referenceDir, 'buildings');
  const registry = await json(resolve(directory, 'registry.json'));
  return new Map(await Promise.all(registry.buildings.map(async ({ id, file }) => {
    const building = await json(resolve(directory, file));
    if (building.id !== id) throw new Error('Building ID mismatch: ' + id);
    return [id, building.sourcePlacementIds];
  })));
}

function meshBoundsLoader(io) {
  const cache = new Map();
  return async placement => {
    if (!cache.has(placement.id)) {
      cache.set(placement.id, loadMeshBounds(io, placement));
    }
    return cache.get(placement.id);
  };
}

function placementTransform({ position, scale, rotation }) {
  const vector = ({ x, y, z }) => new Vector3(x, y, z);
  return new Matrix4().compose(vector(position),
    new Quaternion().setFromEuler(new Euler(rotation.x, rotation.y, rotation.z)), vector(scale));
}

async function loadMeshBounds(io, placement) {
  const local = placementTransform(placement);
  const document = await io.read(resolve(live, placement.asset));
  const bounds = new Box3(), vertex = new Vector3();
  for (const node of document.getRoot().listNodes()) {
    if (!node.getMesh() || /__lod_(?:med|low|vlow)__/.test(node.getName())) continue;
    const world = local.clone().multiply(new Matrix4().fromArray(node.getWorldMatrix()));
    for (const primitive of node.getMesh().listPrimitives()) {
      const positions = primitive.getAttribute('POSITION')?.getArray();
      if (!positions) continue;
      for (let i = 0; i < positions.length; i += 3) {
        bounds.expandByPoint(vertex.fromArray(positions, i).applyMatrix4(world));
      }
    }
  }
  if (bounds.isEmpty()) throw new Error('No proxy bounds for ' + placement.id);
  return bounds;
}

async function bakeSilhouette(definition, placement, bounds) {
  const { assetSha256, headingDegrees, parts } = definition;
  const assetBytes = await readFile(resolve(live, placement.asset));
  if (sha256(assetBytes) !== assetSha256) throw new Error('Silhouette source changed: ' + placement.id);
  const transform = placementTransform(placement).multiply(new Matrix4().makeRotationY(headingDegrees * Math.PI / 180));
  const vertices = [], triangles = [];
  for (const part of Object.values(parts)) {
    const offset = vertices.length;
    for (const point of part.vertices) {
      const world = new Vector3(...point).applyMatrix4(transform);
      if (!bounds.containsPoint(world)) throw new Error('Silhouette exceeds source bounds: ' + placement.id);
      vertices.push(world.toArray().map(round));
    }
    for (const face of part.faces) {
      if (face.length < 3 || face.length > 4
        || face.some(index => !Number.isInteger(index) || index < 0 || index >= part.vertices.length)) {
        throw new Error('Invalid authored silhouette face: ' + placement.id);
      }
      const [a, b, c, d] = face.map(index => offset + index);
      triangles.push([a, b, c]);
      if (d !== undefined) triangles.push([a, c, d]);
    }
  }
  return { vertices, triangles };
}

async function bakeShadeTrees(definition, placement, manifest) {
  if (!placement || !isRenderablePlacement(placement) || !placement.tags?.includes('role:dressing')) {
    throw new Error('Missing published shade-tree dressing placement');
  }
  const placementKey = tacticalPlacementKey(placement);
  const [asset, configBytes] = await Promise.all([
    readFile(resolve(live, placement.asset)), readFile(resolve(referenceDir, 'environment-dressing.json')),
  ]);
  if (sha256(asset) !== definition.assetSha256 || sha256(configBytes) !== definition.configSha256
    || sha256(placementKey) !== definition.placementSha256) {
    throw new Error('Shade-tree sources changed: recheck the published trunk and foliage measurements');
  }
  const config = JSON.parse(configBytes);
  const anchors = resolveDressingAnchors(config, manifest);
  const items = new Map(config.placements.map(item => [item.id, item]));
  const trees = Object.entries(definition.measurements).map(([id, { trunkY, crownMin, crownMax }]) => {
    const item = items.get(id);
    const anchor = item && anchors.get(item.anchor);
    if (!anchor || item.kind !== 'tree' || item.provenance !== 'authored-gameplay') {
      throw new Error('Missing authored shade-tree source: ' + id);
    }
    const [dx, dz] = item.offset;
    return { id, trunkBase: [anchor.x + dx, trunkY, anchor.z + dz].map(round), crownMin, crownMax };
  });
  return { placementId: placement.id, placementKey, trees };
}

async function bakeTerrain(io, placements) {
  const step = 4;
  const polygon = VALENTINE_BOUNDARY.polygon;
  const boundary = createPlayableBoundary(polygon, 0);
  const bounds = axis => {
    const values = polygon.map(point => point[axis]);
    return [Math.floor(Math.min(...values) / step) * step, Math.ceil(Math.max(...values) / step) * step];
  };
  const [minX, maxX] = bounds(0), [minZ, maxZ] = bounds(1);
  const columns = (maxX - minX) / step + 1, rows = (maxZ - minZ) / step + 1;
  // Same effective height triangles as TerrainGround.heightAt(x,z),
  // including the same upward-normal cutoff and no inferred plane outside coverage.
  const sourcePlacements = placements.map(placement => ({ ...placement, tags: [] }));
  const { source } = await loadNativeTerrainSurface(io, { placements: sourcePlacements }, live, { minNormalY: 0.65 });
  const sample = (x, z) => boundary.contains({ x, z }) ? source(x, z) ?? null : null;
  const heights = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const height = sample(minX + column * step, minZ + row * step);
      heights.push(height === null ? null : round(height));
    }
  }
  const cellMask = [];
  for (let row = 0; row < rows - 1; row++) {
    for (let column = 0; column < columns - 1; column++) {
      const i = row * columns + column;
      const corners = [heights[i], heights[i + 1], heights[i + columns], heights[i + columns + 1]];
      const x = minX + column * step, z = minZ + row * step;
      // Preserve holes and steep transitions instead of connecting either bank
      // of a cut. Half-grid probes guard the edges, interior and render diagonal.
      const checks = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5], [0.5, 0.5], [0.25, 0.25], [0.75, 0.75]];
      const valid = corners.every(Number.isFinite) && checks.every(([u, v]) => {
        const height = sample(x + u * step, z + v * step);
        const [nw, ne, sw, se] = corners;
        const interpolated = u + v <= 1 ? nw + (ne - nw) * u + (sw - nw) * v
          : se + (sw - se) * (1 - u) + (ne - se) * (1 - v);
        return height !== null && Math.abs(height - interpolated) <= 0.75;
      });
      cellMask.push(valid ? '1' : '0');
    }
  }
  if (!cellMask.includes('1')) throw new Error('Effective scene has no usable tactical terrain cells');
  return { placements: Object.fromEntries(placements.map(p => [p.id, tacticalPlacementKey(p)])), origin: [minX, minZ],
    step, columns, rows, heights, cellMask: cellMask.join('') };
}

export async function buildAtlas() {
  const require = createRequire(await realpath(resolve(root, 'node_modules/@gltf-transform/cli/package.json')));
  const { NodeIO } = require('@gltf-transform/core');
  const io = new NodeIO();
  const definition = await json(resolve(referenceDir, 'tactical/atlas.json'));
  await Promise.all([verifyImage(definition.sectorImage), verifyImage(definition.buildingImage)]);
  const manifestBytes = await readFile(resolve(live, 'rdo_world_manifest.json'));
  const manifest = worldManifestSchema.parse(JSON.parse(manifestBytes));
  const placements = new Map(manifest.placements.map(placement => [placement.id, placement]));
  if (placements.size !== manifest.placements.length) throw new Error('Duplicate scene placement');
  const buildings = await loadBuildingPlacements();
  const pois = new Map((await json(resolve(root, 'data/runtime/valentine/pois.json'))).map(poi => [poi.id, poi]));
  const linkedPlacements = ref => {
    if (ref.kind === 'building') return buildings.get(ref.entityRef);
    if (ref.kind === 'placement') return [ref.entityRef];
    if (ref.kind === 'poi' && pois.has(ref.entityRef)) return [pois.get(ref.entityRef).manifestRef].filter(Boolean);
  };
  const needed = new Set();
  for (const ref of definition.references.filter(ref => ref.status === 'linked')) {
    const sources = linkedPlacements(ref);
    if (!sources || sources.some(id => !placements.has(id))) throw new Error('Missing tactical reference: ' + ref.referenceId);
    for (const id of sources) needed.add(id);
  }

  const meshBounds = meshBoundsLoader(io);
  const refs = new Map(definition.references.map(ref => [ref.referenceId, ref]));
  const points = [];
  for (const point of definition.landmarks) {
    const ref = refs.get(point.referenceId);
    const placementId = linkedPlacements(ref)?.[0];
    const center = (await meshBounds(placements.get(placementId))).getCenter(new Vector3());
    points.push({ ...point, placementId, pixel: ref.imagePixel, world: [center.x, center.z] });
  }
  const matrix = fitProjection(points.filter(point => point.role === 'fit'));
  const registration = {
    sectorImage: definition.sectorImage,
    buildingImage: definition.buildingImage,
    matrix,
    checks: points.map(point => {
      const [x, z] = projectTacticalPixel(matrix, point.pixel);
      const error = Math.hypot(x - point.world[0], z - point.world[1]);
      return { ...point, error };
    }),
  };
  const sectors = definition.sectors.map(({ pixels, ...sector }) => ({
    ...sector, polygon: pixels.map(pixel => projectTacticalPixel(matrix, pixel).map(round)),
  }));
  for (const ref of definition.references.filter(ref => ref.status === 'linked')) {
    const [x, z] = projectTacticalPixel(matrix, ref.imagePixel);
    const [id] = linkedPlacements(ref);
    const poi = ref.kind === 'poi' ? pois.get(ref.entityRef) : undefined;
    const { min, max } = poi ? { min: poi.position, max: poi.position } : await meshBounds(placements.get(id));
    const error = Math.hypot(Math.max(min.x - x, x - max.x, 0), Math.max(min.z - z, z - max.z, 0));
    if (error > 3) throw new Error('Tactical reference misses scene geometry: ' + ref.referenceId);
  }
  const proxies = [];
  const silhouettes = new Map();
  for (const [referenceId, entry] of Object.entries(definition.silhouettes ?? {})) {
    const ref = refs.get(referenceId);
    const sources = ref?.status === 'linked' ? linkedPlacements(ref) ?? [] : [];
    for (const silhouette of Array.isArray(entry) ? entry : [entry]) {
      const placementId = silhouette.placementId ?? sources[0];
      const placement = placements.get(placementId);
      if (!sources.includes(placementId) || placement?.layer !== 'buildings' || !isRenderablePlacement(placement)
        || placement.tags?.includes('role:decal') || silhouettes.has(placementId)
        || silhouette.provenance !== 'authored-gameplay' || !silhouette.evidence) {
        throw new Error('Invalid authored building silhouette ' + referenceId + ': ' + placementId);
      }
      silhouettes.set(placementId, silhouette);
    }
  }
  for (const id of [...needed].sort()) {
    const placement = placements.get(id);
    if (placement.layer !== 'buildings' || placement.tags?.some(tag => tag === 'render:physics-only' || tag === 'role:decal')) continue;
    const bounds = await meshBounds(placement);
    const { min, max } = bounds;
    const silhouette = silhouettes.has(id) ? await bakeSilhouette(silhouettes.get(id), placement, bounds) : undefined;
    proxies.push({ placementId: id, placementKey: tacticalPlacementKey(placement),
      footprint: [[min.x, min.z], [max.x, min.z], [max.x, max.z], [min.x, max.z]].map(point => point.map(round)),
      minY: round(min.y), maxY: round(max.y), silhouette });
  }
  const terrain = await bakeTerrain(io, manifest.placements.filter(p => p.layer === 'terrain' && isRenderablePlacement(p)
    && !p.tags?.some(tag => ['role:decal', 'role:emissive-detail', 'role:shadow-detail', 'role:dressing'].includes(tag))));
  const dressing = await bakeShadeTrees(definition.shadeTrees, placements.get(definition.shadeTrees.placementId), manifest);
  const content = {
    schemaVersion: definition.schemaVersion, provenance: definition.provenance, coordinateSpace: 'three-xz-metres',
    manifestVersion: manifest.version, manifestSha256: sha256(manifestBytes),
    registration, sectors, references: definition.references, terrain, proxies, dressing,
  };
  // Validate without replacing the input property order used for the content hash.
  const atlas = { ...content, contentSha256: sha256(JSON.stringify(content)) };
  tacticalAtlasSchema.parse(atlas);
  return atlas;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const atlas = await buildAtlas();
  await mkdir(dirname(atlasOutput), { recursive: true });
  await writeFile(atlasOutput, JSON.stringify(atlas) + '\n');
  console.log('Valentine tactical atlas ' + atlas.contentSha256);
}
