import type {
  ArenaBarricadeSegment,
  ArenaJumpPad,
  ArenaPickupSpawn,
  ArenaSpawnPoint,
  QuakeVariantConfig,
} from './types';

export const DEFAULT_QUAKE_VARIANT: QuakeVariantConfig = {
  id: 'valentine-ffa',
  gameId: 'quake-valentine',
  name: 'Quake Valentine · Sektor A+B FFA',
  fragLimit: 20,
  timeLimitSec: 600,
  respawnDelaySec: 3,
  postMatchDurationSec: 10,
  countdownDurationSec: 3,
  botCount: 3,
};

/**
 * Polygon defining the playable Sektor A + Sektor B boundary in Three.js XZ meters,
 * directly mapped from `Valentine Map Sectors.png` and `rdo_world_manifest.json`.
 * Excludes Sector C (southwest) and Sector D (north).
 */
export const SECTOR_AB_POLYGON: readonly [number, number][] = [
  [-210, -592], // South-east railway / road entrance (Sector A south)
  [-162, -612], // East of Train Station
  [-155, -660], // East yard boundary
  [-195, -715], // East border transition A -> B
  [-198, -825], // Behind Church & Cemetery (Sector B east)
  [-235, -876], // Northeast edge of Sector B
  [-298, -882], // North loop behind res-a / res-c (border B <-> D)
  [-345, -848], // Northwest edge of Sector B
  [-384, -818], // West behind Livery & Smithy (border B <-> C/D)
  [-385, -768], // West of Livery / Butcher
  [-340, -738], // Curve south of Hotel / Gallows (border B <-> C)
  [-305, -708], // A <-> C neck
  [-295, -636], // West of Auction Barn 2 (Sector A west)
  [-258, -606], // Southwest corner of Sector A
];

export function isPointInSectorAB(x: number, z: number, margin = 0): boolean {
  // Simple ray-casting point-in-polygon with optional conservative bounding-box margin.
  let inside = false;
  for (let i = 0, j = SECTOR_AB_POLYGON.length - 1; i < SECTOR_AB_POLYGON.length; j = i++) {
    const xi = SECTOR_AB_POLYGON[i][0];
    const zi = SECTOR_AB_POLYGON[i][1];
    const xj = SECTOR_AB_POLYGON[j][0];
    const zj = SECTOR_AB_POLYGON[j][1];
    const intersect = (zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi;
    if (intersect) inside = !inside;
  }
  if (!inside && margin > 0) {
    // Allow slight edge tolerance for boundary meshes / terrain tiles
    const offsets: readonly [number, number][] = [
      [margin, 0],
      [-margin, 0],
      [0, margin],
      [0, -margin],
    ];
    return offsets.some(([ox, oz]) => isPointInSectorAB(x + ox, z + oz, 0));
  }
  return inside;
}

/**
 * Placement filter for `rdo_world_manifest.json` so only Sector A & B assets load.
 */
export const EXCLUDED_SECTOR_CD_ASSETS: readonly string[] = [
  'val_07_resf',
  'val_07_pigpen',
  'val_07_magic',
  'val_07_props',
  'val_05_res_e',
  'val_05_res_d',
  'val_05_glue',
  'val_06_',
  'northwest-farm-map-shed',
];

export function isAssetAllowedInSectorAB(asset: string, layer: string, x: number, z: number): boolean {
  if (layer === 'terrain') {
    // Keep terrain tiles covering Sectors A & B (tiles are ~64x64m centered at p.position)
    return x >= -430 && x <= -150 && z >= -930 && z <= -540;
  }
  if (asset.includes('valentine-landscape') || asset.includes('valentine-dressing') || asset.includes('valentine-completion') || asset.includes('valentine-backdrop')) {
    return true;
  }
  if (EXCLUDED_SECTOR_CD_ASSETS.some((prefix) => asset.includes(prefix))) {
    return false;
  }
  return isPointInSectorAB(x, z, 28);
}

/**
 * Visible Western barricades (plan wagons + timber fences) & invisible clip walls
 * sealing every route into Sector C and Sector D.
 */
export const ARENA_BARRICADES: readonly ArenaBarricadeSegment[] = [
  {
    id: 'barricade-south-rail',
    label: 'Südausfahrt Bahnhof',
    from: { x: -215, y: 112.0, z: -598 },
    to: { x: -162, y: 112.5, z: -612 },
    wallHeight: 32,
    style: 'wagon-fence',
  },
  {
    id: 'barricade-a-west-road',
    label: 'Übergang Sektor A -> C (Südwest)',
    from: { x: -258, y: 112.0, z: -606 },
    to: { x: -295, y: 112.5, z: -636 },
    wallHeight: 32,
    style: 'wagon-fence',
  },
  {
    id: 'barricade-a-west-yard',
    label: 'Übergang Viehmarkt -> Sektor C',
    from: { x: -295, y: 112.5, z: -636 },
    to: { x: -305, y: 114.5, z: -708 },
    wallHeight: 32,
    style: 'timber-fence',
  },
  {
    id: 'barricade-bc-curve',
    label: 'Übergang Galgenkurve -> Sektor C',
    from: { x: -305, y: 114.5, z: -708 },
    to: { x: -340, y: 115.5, z: -738 },
    wallHeight: 32,
    style: 'wagon-fence',
  },
  {
    id: 'barricade-bc-west',
    label: 'Übergang Hauptstraße West -> Sektor C',
    from: { x: -340, y: 115.5, z: -738 },
    to: { x: -385, y: 115.6, z: -768 },
    wallHeight: 32,
    style: 'wagon-fence',
  },
  {
    id: 'barricade-livery-west',
    label: 'Westwand Livery-Stall',
    from: { x: -385, y: 115.6, z: -768 },
    to: { x: -384, y: 115.6, z: -818 },
    wallHeight: 32,
    style: 'timber-fence',
  },
  {
    id: 'barricade-bd-northwest',
    label: 'Übergang Nordwest -> Sektor D',
    from: { x: -384, y: 116.0, z: -818 },
    to: { x: -298, y: 120.2, z: -882 },
    wallHeight: 32,
    style: 'wagon-fence',
  },
  {
    id: 'barricade-bd-north-road',
    label: 'Nordausfahrt -> Sektor D',
    from: { x: -298, y: 120.2, z: -882 },
    to: { x: -235, y: 122.0, z: -876 },
    wallHeight: 32,
    style: 'wagon-fence',
  },
  {
    id: 'barricade-east-church',
    label: 'Osthang hinter Kirche',
    from: { x: -235, y: 122.0, z: -876 },
    to: { x: -198, y: 118.0, z: -825 },
    wallHeight: 32,
    style: 'timber-fence',
  },
  {
    id: 'barricade-east-slope',
    label: 'Ostgrenze Sektor B/A',
    from: { x: -198, y: 118.0, z: -825 },
    to: { x: -155, y: 113.0, z: -660 },
    wallHeight: 32,
    style: 'timber-fence',
  },
  {
    id: 'barricade-east-station',
    label: 'Ostgrenze Bahnhof',
    from: { x: -155, y: 113.0, z: -660 },
    to: { x: -162, y: 112.5, z: -612 },
    wallHeight: 32,
    style: 'timber-fence',
  },
];

/** 10 Spawnpunkte in Sektor A (4) und Sektor B (6). */
export const ARENA_SPAWN_POINTS: readonly ArenaSpawnPoint[] = [
  { id: 'sp-a1', sector: 'A', label: 'Bahnhof Bahnsteig', position: { x: -185.5, y: 113.4, z: -638.0 }, yaw: 0.9 },
  { id: 'sp-a2', sector: 'A', label: 'Auktionsscheune 2', position: { x: -266.0, y: 112.9, z: -644.0 }, yaw: -2.2 },
  { id: 'sp-a3', sector: 'A', label: 'Viehmarkt Mitte', position: { x: -232.0, y: 112.9, z: -658.0 }, yaw: 0.2 },
  { id: 'sp-a4', sector: 'A', label: 'Viehmarkt Nordtor', position: { x: -258.0, y: 113.4, z: -698.0 }, yaw: 0.1 },
  { id: 'sp-b1', sector: 'B', label: 'Galgenplatz', position: { x: -306.0, y: 116.8, z: -738.0 }, yaw: 0.0 },
  { id: 'sp-b2', sector: 'B', label: 'Keane Saloon Vorplatz', position: { x: -248.0, y: 117.1, z: -760.0 }, yaw: 1.5 },
  { id: 'sp-b3', sector: 'B', label: 'Livery-Hof', position: { x: -352.0, y: 115.9, z: -790.0 }, yaw: -1.55 },
  { id: 'sp-b4', sector: 'B', label: 'Saloon Nordgasse', position: { x: -312.0, y: 118.0, z: -828.0 }, yaw: 3.1 },
  { id: 'sp-b5', sector: 'B', label: 'Kirchhügel', position: { x: -236.0, y: 121.2, z: -796.0 }, yaw: 1.6 },
  { id: 'sp-b6', sector: 'B', label: 'Nord-Wohnhaus-Schleife', position: { x: -274.0, y: 120.8, z: -855.0 }, yaw: 3.05 },
];

/** 3 Jump-Pads für vertikale Dach-Routes in Sektor A & B. */
export const ARENA_JUMP_PADS: readonly ArenaJumpPad[] = [
  {
    id: 'jp-a-barn',
    sector: 'A',
    label: 'Viehmarkt Dach-Katapult',
    position: { x: -248.0, y: 112.7, z: -662.0 },
    radius: 1.75,
    velocity: { x: 6.2, y: 17.5, z: -3.2 },
  },
  {
    id: 'jp-b-west-hotel',
    sector: 'B',
    label: 'Hotel / Main Street Dach-Sprung',
    position: { x: -340.0, y: 116.0, z: -782.0 },
    radius: 1.75,
    velocity: { x: 5.5, y: 18.2, z: 3.4 },
  },
  {
    id: 'jp-b-east-church',
    sector: 'B',
    label: 'Kirchhügel / Gunsmith Sprung',
    position: { x: -256.0, y: 117.8, z: -792.0 },
    radius: 1.75,
    velocity: { x: 6.8, y: 18.5, z: -2.6 },
  },
];

/** Weapons, Ammo, Health, Armor and Central Quad Damage on Main Street (Sector B). */
export const ARENA_PICKUP_SPAWNS: readonly ArenaPickupSpawn[] = [
  // Central Quad Damage on Main Street in Sector B
  {
    id: 'pk-quad-mainstreet',
    kind: 'quad_damage',
    sector: 'B',
    position: { x: -306.0, y: 117.2, z: -788.5 },
    respawnSec: 60,
    initialDelaySec: 12,
  },
  // Weapons
  { id: 'pk-sg-station', kind: 'weapon_shotgun', sector: 'A', position: { x: -192.0, y: 113.2, z: -642.0 }, respawnSec: 15 },
  { id: 'pk-sg-sheriff', kind: 'weapon_shotgun', sector: 'B', position: { x: -262.0, y: 117.4, z: -748.0 }, respawnSec: 15 },
  { id: 'pk-rl-barn3-roof', kind: 'weapon_rocket', sector: 'A', position: { x: -222.0, y: 119.8, z: -673.0 }, respawnSec: 18 },
  { id: 'pk-rl-saloon', kind: 'weapon_rocket', sector: 'B', position: { x: -309.0, y: 118.2, z: -796.0 }, respawnSec: 18 },
  { id: 'pk-lg-livery', kind: 'weapon_lightning', sector: 'B', position: { x: -360.0, y: 115.9, z: -798.0 }, respawnSec: 18 },
  { id: 'pk-lg-aucyard', kind: 'weapon_lightning', sector: 'A', position: { x: -262.0, y: 112.9, z: -666.0 }, respawnSec: 18 },
  { id: 'pk-rail-church', kind: 'weapon_railgun', sector: 'B', position: { x: -232.0, y: 123.6, z: -804.0 }, respawnSec: 22 },
  { id: 'pk-rail-hotel', kind: 'weapon_railgun', sector: 'B', position: { x: -322.5, y: 124.2, z: -768.0 }, respawnSec: 22 },
  // Armor
  { id: 'pk-armor-heavy-a', kind: 'armor_heavy', sector: 'A', position: { x: -262.0, y: 112.9, z: -680.0 }, respawnSec: 25 },
  { id: 'pk-armor-combat-bank', kind: 'armor_combat', sector: 'B', position: { x: -306.4, y: 118.0, z: -781.5 }, respawnSec: 25 },
  { id: 'pk-armor-combat-station', kind: 'armor_combat', sector: 'A', position: { x: -181.0, y: 113.3, z: -622.0 }, respawnSec: 25 },
  { id: 'pk-shard-1', kind: 'armor_shard', sector: 'B', position: { x: -288.0, y: 117.8, z: -788.0 }, respawnSec: 15 },
  { id: 'pk-shard-2', kind: 'armor_shard', sector: 'B', position: { x: -292.0, y: 117.8, z: -788.0 }, respawnSec: 15 },
  // Health & Mega Health
  { id: 'pk-mega-north', kind: 'health_mega', sector: 'B', position: { x: -278.0, y: 120.7, z: -850.0 }, respawnSec: 35 },
  { id: 'pk-mega-gallows', kind: 'health_mega', sector: 'B', position: { x: -315.0, y: 117.2, z: -731.0 }, respawnSec: 35 },
  { id: 'pk-hp50-freight', kind: 'health_50', sector: 'B', position: { x: -238.0, y: 117.1, z: -750.0 }, respawnSec: 20 },
  { id: 'pk-hp50-barn2', kind: 'health_50', sector: 'A', position: { x: -252.0, y: 112.9, z: -644.0 }, respawnSec: 20 },
  { id: 'pk-hp25-gunsmith', kind: 'health_25', sector: 'B', position: { x: -279.0, y: 118.3, z: -786.0 }, respawnSec: 15 },
  { id: 'pk-hp25-store', kind: 'health_25', sector: 'B', position: { x: -324.0, y: 117.0, z: -792.0 }, respawnSec: 15 },
  // Ammo
  { id: 'pk-ammo-rockets-1', kind: 'ammo_rockets', sector: 'B', position: { x: -298.0, y: 117.5, z: -775.0 }, respawnSec: 15 },
  { id: 'pk-ammo-slugs-1', kind: 'ammo_slugs', sector: 'B', position: { x: -246.0, y: 121.0, z: -808.0 }, respawnSec: 15 },
  { id: 'pk-ammo-cells-1', kind: 'ammo_cells', sector: 'A', position: { x: -226.0, y: 112.9, z: -644.0 }, respawnSec: 15 },
  { id: 'pk-ammo-shells-1', kind: 'ammo_shells', sector: 'A', position: { x: -270.0, y: 112.9, z: -670.0 }, respawnSec: 15 },
];
