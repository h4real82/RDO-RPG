import {
  createPlayableBoundary, isRenderablePlacement, tacticalAtlasSchema, tacticalPlacementKey, VALENTINE_BOUNDARY,
  type TacticalAtlas, type WorldManifest,
} from '@rdo-rpg/world-contracts';
import type { SessionPublication } from '@rdo-rpg/shared';
import type { createBuildingRegistry } from '../buildings/BuildingRegistry';
import type { BuildingDefinition, Position } from '../buildings/BuildingTypes';
import { toWorld } from '../buildings/RoomTransform';
import { placementRoles } from '../world/PlacementRoles';
import { buildDynamicWorldSnapshot, type DynamicWorldSnapshot } from './TacticalDynamicWorldSync';

interface AtlasPoi { id: string; position: Position; manifestRef?: string }

interface AtlasScene {
  manifest: WorldManifest;
  sourceManifest?: WorldManifest;
  manifestSha256?: string;
  buildings: Pick<ReturnType<typeof createBuildingRegistry>, 'byId'>;
  pois: readonly AtlasPoi[];
  publications?: ReadonlyMap<string, SessionPublication> | readonly SessionPublication[];
}

export type AtlasReference = TacticalAtlas['references'][number] & {
  availability: 'available' | 'unavailable' | 'unresolved';
  syncState?: 'baked' | 'transformed' | 'removed';
  proxies: TacticalAtlas['proxies'];
  building?: BuildingDefinition;
  floorVolumes?: ReturnType<typeof floorVolumes>;
  entrances: { floorId: string; position: Position }[];
  poi?: AtlasPoi;
};

const atlasUrl = '/runtime/valentine/tactical/atlas.json';
const boundary = createPlayableBoundary(VALENTINE_BOUNDARY.polygon, VALENTINE_BOUNDARY.playerRadiusMetres);

/** Produces a smooth closed XZ polygon via Catmull-Rom subdivision for crisp vector border rendering. */
export function smoothBoundaryPolygon(
  polygon: readonly (readonly [number, number])[],
  subdivisions = 3,
): [number, number][] {
  const n = polygon.length;
  if (n < 3 || subdivisions <= 1) return polygon.map(([x, z]) => [x, z]);
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const p0 = polygon[(i - 1 + n) % n];
    const p1 = polygon[i];
    const p2 = polygon[(i + 1) % n];
    const p3 = polygon[(i + 2) % n];
    for (let s = 0; s < subdivisions; s++) {
      const t = s / subdivisions;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2
        + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const z = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2
        + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      out.push([x, z]);
    }
  }
  return out;
}

/**
 * Returns a visually continuous terrain grid by filling ALL null height gaps inside and along
 * the playable boundary via iterative neighbour expansion (leaves original collision/height queries untouched).
 */
export function fillVisualTerrainGaps(terrain: TacticalAtlas['terrain']): TacticalAtlas['terrain'] {
  const { columns, rows, heights, origin, step } = terrain;
  const filled = [...heights];
  // Iteratively expand known heights outward across every gap inside the bounding grid
  // so no corner near the smooth outer boundary ever stays empty.
  const maxPasses = Math.max(columns, rows);
  for (let pass = 0; pass < maxPasses; pass++) {
    let changed = false;
    const next = [...filled];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < columns; c++) {
        const idx = r * columns + c;
        if (filled[idx] != null) continue;
        let sum = 0;
        let count = 0;
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (!dr && !dc) continue;
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nr >= rows || nc < 0 || nc >= columns) continue;
            const nh = filled[nr * columns + nc];
            if (nh != null) {
              sum += nh;
              count++;
            }
          }
        }
        if (count >= 1) {
          next[idx] = sum / count;
          changed = true;
        }
      }
    }
    for (let i = 0; i < filled.length; i++) filled[i] = next[i];
    if (!changed) break;
  }

  // Enable every cell that intersects or lies near the playable boundary polygon;
  // the fragment shader clips each pixel exactly to the smooth Catmull-Rom boundary line.
  const mask = new Array<string>((rows - 1) * (columns - 1));
  const pad = step * 1.5;
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < columns - 1; c++) {
      const i = r * columns + c;
      const cellIdx = r * (columns - 1) + c;
      const corners = [filled[i], filled[i + 1], filled[i + columns], filled[i + columns + 1]];
      if (!corners.every(v => v != null)) {
        mask[cellIdx] = '0';
        continue;
      }
      if (terrain.cellMask[cellIdx] === '1') {
        mask[cellIdx] = '1';
        continue;
      }
      const cx = origin[0] + (c + 0.5) * step;
      const cz = origin[1] + (r + 0.5) * step;
      const hitsBoundary = boundary.contains({ x: cx, z: cz })
        || boundary.contains({ x: cx - pad, z: cz })
        || boundary.contains({ x: cx + pad, z: cz })
        || boundary.contains({ x: cx, z: cz - pad })
        || boundary.contains({ x: cx, z: cz + pad });
      mask[cellIdx] = hitsBoundary ? '1' : '0';
    }
  }
  return { ...terrain, heights: filled, cellMask: mask.join('') };
}

function floorVolumes(building: BuildingDefinition) {
  return building.floors.map(({ id, layout }) => {
    const { x, z, width, depth, floorY, wallHeight, footprint, floorHoles } = layout;
    const polygon = footprint ?? [
      { x: x - width / 2, z: z - depth / 2 }, { x: x + width / 2, z: z - depth / 2 },
      { x: x + width / 2, z: z + depth / 2 }, { x: x - width / 2, z: z + depth / 2 },
    ];
    const worldXZ = (point: { x: number; z: number }): [number, number] => {
      const world = toWorld(layout, { ...point, y: floorY });
      return [world.x, world.z];
    };
    return { floorId: id, footprint: polygon.map(worldXZ), holes: (floorHoles ?? []).map(hole => hole.map(worldXZ)),
      minY: floorY, maxY: floorY + (wallHeight ?? 2.65) };
  });
}

function applyTransformToProxy(
  proxy: TacticalAtlas['proxies'][number],
  delta: { offsetX: number; offsetY: number; offsetZ: number; deltaYaw: number; scaleX: number; scaleY: number; scaleZ: number },
): TacticalAtlas['proxies'][number] {
  const cx = proxy.footprint.reduce((sum, [x]) => sum + x, 0) / proxy.footprint.length;
  const cz = proxy.footprint.reduce((sum, [, z]) => sum + z, 0) / proxy.footprint.length;
  const cy = proxy.minY;
  const cos = Math.cos(delta.deltaYaw);
  const sin = Math.sin(delta.deltaYaw);
  const transformXZ = ([x, z]: readonly [number, number]): [number, number] => {
    const lx = (x - cx) * delta.scaleX;
    const lz = (z - cz) * delta.scaleZ;
    return [cx + lx * cos + lz * sin + delta.offsetX, cz - lx * sin + lz * cos + delta.offsetZ];
  };
  const footprint = proxy.footprint.map(transformXZ);
  const minY = cy + delta.offsetY;
  const maxY = cy + (proxy.maxY - cy) * delta.scaleY + delta.offsetY;
  const silhouette = proxy.silhouette ? {
    vertices: proxy.silhouette.vertices.map(([vx, vy, vz]): [number, number, number] => {
      const [nx, nz] = transformXZ([vx, vz]);
      return [nx, cy + (vy - cy) * delta.scaleY + delta.offsetY, nz];
    }),
    triangles: proxy.silhouette.triangles,
  } : undefined;
  return { ...proxy, footprint, minY, maxY, silhouette };
}

export async function loadTacticalAtlas(scene: AtlasScene, signal?: AbortSignal, request = fetch) {
  try {
    const response = await request(atlasUrl, { signal });
    if (!response.ok) return undefined;
    const raw: unknown = await response.json();
    const parsed = tacticalAtlasSchema.safeParse(raw);
    if (!parsed.success) return undefined;
    return resolveTacticalAtlas(parsed.data, scene);
  } catch {
    return undefined;
  }
}

export function resolveTacticalAtlas(atlas: TacticalAtlas, scene: AtlasScene) {
  const placements = new Map(scene.manifest.placements.map(p => [p.id, p]));
  const source = new Map((scene.sourceManifest ?? scene.manifest).placements.map(p => [p.id, p]));
  const sourceMatches = scene.manifest.version === atlas.manifestVersion
    && (!scene.manifestSha256 || scene.manifestSha256 === atlas.manifestSha256);
  const dynamicWorld: DynamicWorldSnapshot = buildDynamicWorldSnapshot({
    sourceManifest: scene.sourceManifest,
    effectiveManifest: scene.manifest,
    publications: scene.publications,
  });
  const bakedProxies = new Map(atlas.proxies.map(proxy => [proxy.placementId, proxy]));
  const compatible = (id: string, key: string, world = placements) => {
    const placement = world.get(id);
    return sourceMatches && placement && tacticalPlacementKey(placement) === key;
  };
  const proxyFor = (id: string): { proxy: TacticalAtlas['proxies'][number]; transformed: boolean } | undefined => {
    if (dynamicWorld.removedPlacementIds.has(id)) return undefined;
    const proxy = bakedProxies.get(id);
    if (!proxy) return undefined;
    if (compatible(id, proxy.placementKey)) return { proxy, transformed: false };
    const delta = dynamicWorld.transformedPlacements.get(id);
    if (sourceMatches && delta) {
      return { proxy: applyTransformToProxy(proxy, delta), transformed: true };
    }
    return undefined;
  };
  const terrainIds = scene.manifest.placements.filter(p => p.layer === 'terrain' && isRenderablePlacement(p) && placementRoles(p).support);
  const terrain = sourceMatches && terrainIds.length === Object.keys(atlas.terrain.placements).length
    && terrainIds.every(p => compatible(p.id, atlas.terrain.placements[p.id])) ? atlas.terrain : undefined;
  const dressing = atlas.dressing;
  const shadeTrees = terrain && dressing && compatible(dressing.placementId, dressing.placementKey) ? dressing.trees : [];
  const sectors = atlas.registration.checks.every(({ placementId }) => {
    const proxy = bakedProxies.get(placementId);
    return proxy && compatible(placementId, proxy.placementKey, source);
  }) ? atlas.sectors : [];

  const pois = new Map(scene.pois.map(poi => [poi.id, poi]));
  const references = atlas.references.map((ref): AtlasReference => {
    if (ref.status === 'unresolved') return { ...ref, availability: 'unresolved', proxies: [], entrances: [] };
    const building = ref.kind === 'building' ? scene.buildings.byId.get(ref.entityRef) : undefined;
    const poi = ref.kind === 'poi' ? pois.get(ref.entityRef) : undefined;
    const ids = building?.sourcePlacementIds ?? (ref.kind === 'placement' ? [ref.entityRef] : poi?.manifestRef ? [poi.manifestRef] : []);
    const resolved = ids.flatMap(id => {
      const hit = proxyFor(id);
      return hit ? [hit] : [];
    });
    const proxies = resolved.map(item => item.proxy);
    const anyTransformed = resolved.some(item => item.transformed);
    const mainProxy = ids.length ? proxyFor(ids[0]) : undefined;
    const removed = ids.length > 0 && ids.every(id => dynamicWorld.removedPlacementIds.has(id));
    const available = !!mainProxy || (sourceMatches && !!terrain && !!poi && !poi.manifestRef);
    if (!available) {
      return { ...ref, availability: 'unavailable', syncState: removed ? 'removed' : undefined, proxies, entrances: [] };
    }

    const mainDelta = ids.length ? dynamicWorld.transformedPlacements.get(ids[0]) : undefined;
    const entrances = terrain && sectors.length && building ? building.floors.flatMap(({ id, layout }) => {
      if (layout.exteriorEntrance === false) return [];
      const basePos = toWorld(layout, { x: layout.doorX, y: layout.floorY, z: layout.front });
      const position = mainDelta
        ? { x: basePos.x + mainDelta.offsetX, y: basePos.y + mainDelta.offsetY, z: basePos.z + mainDelta.offsetZ }
        : basePos;
      return boundary.contains(position) ? [{ floorId: id, position }] : [];
    }) : [];
    return {
      ...ref,
      availability: 'available',
      syncState: anyTransformed ? 'transformed' : 'baked',
      building,
      poi,
      proxies,
      entrances,
      floorVolumes: building ? floorVolumes(building) : undefined,
    };
  });

  const boundaryPolygon = atlas.boundaryPolygon ?? VALENTINE_BOUNDARY.polygon;
  return {
    sectors,
    references,
    terrain,
    shadeTrees,
    boundaryPolygon,
    dynamicWorld,
    manifestSha256: atlas.manifestSha256,
    contentSha256: atlas.contentSha256,
  };
}

/** Samples the same NW/NE/SW + NE/SE/SW triangles as the baked cell mask. */
export function tacticalTerrainHeight(terrain: TacticalAtlas['terrain'], x: number, z: number): number | undefined {
  const u = (x - terrain.origin[0]) / terrain.step;
  const v = (z - terrain.origin[1]) / terrain.step;
  const column = Math.floor(u), row = Math.floor(v);
  if (!(column >= 0 && column < terrain.columns - 1 && row >= 0 && row < terrain.rows - 1)
    || terrain.cellMask[row * (terrain.columns - 1) + column] !== '1') return undefined;
  const index = row * terrain.columns + column;
  const nw = terrain.heights[index], ne = terrain.heights[index + 1];
  const sw = terrain.heights[index + terrain.columns], se = terrain.heights[index + terrain.columns + 1];
  if (nw == null || ne == null || sw == null || se == null) return undefined;
  const fx = u - column, fz = v - row;
  return fx + fz <= 1 ? nw + (ne - nw) * fx + (sw - nw) * fz
    : se + (sw - se) * (1 - fx) + (ne - se) * (1 - fz);
}
