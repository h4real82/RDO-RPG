import { z } from 'zod';
import { createPlayableBoundary } from './boundary.js';
import { worldManifestSchema, type WorldPlacement } from './manifest.js';

const finite = z.number().finite();
const xz = z.tuple([finite, finite]);
const axis = z.tuple([finite, finite, finite]);
const sha256 = z.string().regex(/^[0-9a-f]{64}$/);
const sectorId = z.enum(['A', 'B', 'C', 'D']);
const id = z.string().min(1);
const evidence = z.string().min(1);
const referenceId = z.string().regex(/^(?:[1-9]|[12][0-9]|30|3[a-e])$/);
const referenceFields = {
  referenceId, sectorId: sectorId.optional(), label: id, kind: z.enum(['building', 'placement', 'poi', 'area']), evidence,
  imagePixel: xz,
};

export const tacticalReferenceSchema = z.discriminatedUnion('status', [
  z.object({ ...referenceFields, status: z.literal('linked'), entityRef: id }).strict(),
  z.object({ ...referenceFields, status: z.literal('unresolved') }).strict(),
]);

const imageSource = z.object({ path: id, sha256, size: z.tuple([z.number().int().positive(), z.number().int().positive()]) }).strict();
const vertexIndex = z.number().int().nonnegative();
const silhouette = z.object({
  vertices: z.array(axis).min(3).max(512),
  triangles: z.array(z.tuple([vertexIndex, vertexIndex, vertexIndex])).min(1).max(1024),
}).strict().refine(({ vertices, triangles }) => triangles.every(triangle =>
  new Set(triangle).size === 3 && triangle.every(index => index < vertices.length)),
  'Invalid silhouette triangle indices');
export const tacticalAtlasSchema = z.object({
  schemaVersion: z.literal(1),
  provenance: z.literal('authored-gameplay'),
  coordinateSpace: z.literal('three-xz-metres'),
  manifestVersion: worldManifestSchema.shape.version,
  manifestSha256: sha256,
  contentSha256: sha256,
  boundaryPolygon: z.array(xz).min(3).optional(),
  registration: z.object({
    sectorImage: imageSource,
    buildingImage: imageSource,
    matrix: z.tuple([axis, axis]),
    checks: z.array(z.object({
      referenceId, placementId: id, role: z.enum(['fit', 'control']), pixel: xz, world: xz, error: finite.nonnegative().max(3),
    }).strict()).min(4),
  }).strict(),
  sectors: z.array(z.object({ id: sectorId, name: id, polygon: z.array(xz).min(3) }).strict()).length(4),
  references: z.array(tacticalReferenceSchema).length(35),
  terrain: z.object({
    placements: z.record(id, id),
    origin: xz,
    step: finite.positive(),
    columns: z.number().int().min(2),
    rows: z.number().int().min(2),
    heights: z.array(finite.nullable()),
    // A masked cell must not be triangulated across a height discontinuity.
    cellMask: z.string().regex(/^[01]+$/),
  }).strict(),
  proxies: z.array(z.object({
    placementId: id, placementKey: id, footprint: z.array(xz).min(3), minY: finite, maxY: finite,
    silhouette: silhouette.optional(),
  }).strict()),
  dressing: z.object({
    placementId: id,
    placementKey: id,
    trees: z.array(z.object({ id, trunkBase: axis, crownMin: axis, crownMax: axis }).strict()).min(1).max(64),
  }).strict().optional(),
}).strict().superRefine((atlas, context) => {
  const fail = (path: string, message: string) => context.addIssue({ code: 'custom', path: [path], message });
  if (new Set(atlas.sectors.map(sector => sector.id)).size !== 4) fail('sectors', 'Duplicate sector IDs');
  if (new Set(atlas.references.map(ref => ref.referenceId)).size !== 35) fail('references', 'Duplicate reference IDs');
  if (atlas.references.some(ref => ref.status === 'linked' && ref.kind === 'area')) fail('references', 'An area cannot link to an entity');
  if (atlas.registration.checks.filter(point => point.role === 'fit').length < 3
    || !atlas.registration.checks.some(point => point.role === 'control')
    || new Set(atlas.registration.checks.map(point => point.placementId)).size !== atlas.registration.checks.length) {
    fail('registration', 'Fit and control placements must be distinct');
  }
  for (const point of atlas.registration.checks) {
    const [x, z] = projectTacticalPixel(atlas.registration.matrix, point.pixel);
    if (Math.abs(Math.hypot(x - point.world[0], z - point.world[1]) - point.error) > 1e-6) {
      fail('registration', 'Projection residual differs for reference ' + point.referenceId);
    }
  }
  for (const sector of atlas.sectors) {
    try { createPlayableBoundary(sector.polygon, 0); }
    catch { fail('sectors', 'Invalid geometry for sector ' + sector.id); }
  }
  const { rows, columns, heights, cellMask } = atlas.terrain;
  if (rows * columns !== heights.length || (rows - 1) * (columns - 1) !== cellMask.length
    || !Object.keys(atlas.terrain.placements).length) {
    fail('terrain', 'Grid, mask or source placements are incomplete');
  } else {
    for (let index = 0; index < cellMask.length; index++) {
      const start = index + Math.floor(index / (columns - 1));
      if (cellMask[index] === '1' && [start, start + 1, start + columns, start + columns + 1].some(i => heights[i] === null)) {
        fail('terrain', 'Enabled terrain cell has missing corners');
        break;
      }
    }
  }
  if (new Set(atlas.proxies.map(proxy => proxy.placementId)).size !== atlas.proxies.length
    || atlas.proxies.some(proxy => proxy.minY >= proxy.maxY)) fail('proxies', 'Duplicate or degenerate building proxy');
  if (atlas.proxies.some(proxy => proxy.silhouette?.vertices.some(([, y]) => y < proxy.minY || y > proxy.maxY))) {
    fail('proxies', 'Silhouette height lies outside the placement bounds');
  }
  const trees = atlas.dressing?.trees;
  if (trees && (new Set(trees.map(tree => tree.id)).size !== trees.length || trees.some(({ trunkBase: [x, y, z], crownMin, crownMax }) =>
    crownMin.some((min, index) => min >= crownMax[index]) || y >= crownMin[1]
    || x <= crownMin[0] || x >= crownMax[0] || z <= crownMin[2] || z >= crownMax[2]))) {
    fail('dressing', 'Invalid or duplicate shade-tree bounds');
  }
});

export type TacticalAtlas = z.infer<typeof tacticalAtlasSchema>;

export function projectTacticalPixel(matrix: TacticalAtlas['registration']['matrix'], [x, y]: readonly [number, number]): [number, number] {
  const [[a, b, c], [d, e, f]] = matrix;
  return [a * x + b * y + c, d * x + e * y + f];
}

/** Revision-independent fingerprint of the inputs that determine baked geometry. */
export function tacticalPlacementKey(placement: WorldPlacement): string {
  const { asset, layer, position, rotation, scale, lod, tags } = placement;
  return JSON.stringify([asset, layer, lod, ...[position, rotation, scale].flatMap(({ x, y, z }) => [x, y, z]),
    [...(tags ?? [])].filter(tag => tag !== 'persistent').sort()]);
}
