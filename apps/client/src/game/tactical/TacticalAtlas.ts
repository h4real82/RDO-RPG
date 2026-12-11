import {
  createPlayableBoundary, isRenderablePlacement, tacticalAtlasSchema, tacticalPlacementKey, VALENTINE_BOUNDARY,
  type TacticalAtlas, type WorldManifest,
} from '@rdo-rpg/world-contracts';
import type { createBuildingRegistry } from '../buildings/BuildingRegistry';
import type { BuildingDefinition, Position } from '../buildings/BuildingTypes';
import { toWorld } from '../buildings/RoomTransform';
import { placementRoles } from '../world/PlacementRoles';

interface AtlasPoi { id: string; position: Position; manifestRef?: string }

interface AtlasScene {
  manifest: WorldManifest;
  sourceManifest?: WorldManifest;
  manifestSha256?: string;
  buildings: Pick<ReturnType<typeof createBuildingRegistry>, 'byId'>;
  pois: readonly AtlasPoi[];
}

type AtlasReference = TacticalAtlas['references'][number] & {
  availability: 'available' | 'unavailable' | 'unresolved';
  proxies: TacticalAtlas['proxies'];
  building?: BuildingDefinition;
  floorVolumes?: ReturnType<typeof floorVolumes>;
  entrances: { floorId: string; position: Position }[];
  poi?: AtlasPoi;
};

const atlasUrl = '/runtime/valentine/tactical/atlas.json';
const boundary = createPlayableBoundary(VALENTINE_BOUNDARY.polygon, VALENTINE_BOUNDARY.playerRadiusMetres);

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
  const bakedProxies = new Map(atlas.proxies.map(proxy => [proxy.placementId, proxy]));
  const compatible = (id: string, key: string, world = placements) => {
    const placement = world.get(id);
    return sourceMatches && placement && tacticalPlacementKey(placement) === key;
  };
  const proxyFor = (id: string) => {
    const proxy = bakedProxies.get(id);
    return proxy && compatible(id, proxy.placementKey) ? proxy : undefined;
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
    const proxies = ids.flatMap(id => {
      const proxy = proxyFor(id);
      return proxy ? [proxy] : [];
    });
    const mainProxy = ids.length ? proxyFor(ids[0]) : undefined;
    const available = !!mainProxy || (sourceMatches && !!terrain && !!poi && !poi.manifestRef);
    if (!available) return { ...ref, availability: 'unavailable', proxies, entrances: [] };

    const entrances = terrain && sectors.length && building ? building.floors.flatMap(({ id, layout }) => {
      if (layout.exteriorEntrance === false) return [];
      const position = toWorld(layout, { x: layout.doorX, y: layout.floorY, z: layout.front });
      return boundary.contains(position) ? [{ floorId: id, position }] : [];
    }) : [];
    return { ...ref, availability: 'available', building, poi, proxies, entrances,
      floorVolumes: building ? floorVolumes(building) : undefined };
  });

  return { sectors, references, terrain, shadeTrees, manifestSha256: atlas.manifestSha256, contentSha256: atlas.contentSha256 };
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
