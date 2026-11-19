export type UserRole = 'user' | 'admin' | 'gamemaster';

export type AssetCategoryKey =
  | 'furniture_rooms'
  | 'props_world'
  | 'vehicles_mounts'
  | 'fauna_npcs'
  | 'textures_materials'
  | string;

export interface AssetCategoryDef {
  id: AssetCategoryKey;
  label: string;
  description: string;
}

export const ASSET_CATEGORIES: AssetCategoryDef[] = [
  { id: 'furniture_rooms', label: 'Furniture / Rooms', description: 'Möbel, Sanitäreinrichtungen und Raumelemente' },
  { id: 'props_world', label: 'Props / World', description: 'Requisiten, Straßenlaternen, Flaschen und Weltobjekte' },
  { id: 'vehicles_mounts', label: 'Vehicles / Mounts', description: 'Kutschen, Planwagen, Handkarren und Reittiere' },
  { id: 'fauna_npcs', label: 'Fauna / NPCs', description: 'Stadteinwohner, Sheriffs, Wildtiere, Hunde und Vögel' },
  { id: 'textures_materials', label: 'Textures / Materials', description: 'PBR-Materialsets, Holz-, Stein- und Wandtexturen' }
];

export interface AdminAssetRecord {
  id: string;
  slug: string;
  name: string;
  category: string;
  tags: string[];
  lodClass: 'high' | 'med' | 'low' | 'slod' | 'vlow' | 'unknown';
  modelPath?: string;
  thumbnailUrl?: string;
  sha256?: string;
  textureMaps: {
    albedo?: string;
    normal?: string;
    roughness?: string;
    metallic?: string;
    ao?: string;
    emissive?: string;
    [key: string]: string | undefined;
  };
  vertexCount: number;
  polyCount: number;
  boundingBox: {
    min: [number, number, number];
    max: [number, number, number];
    size: [number, number, number];
  };
  fileSizeBytes: number;
  status: 'active' | 'deprecated' | 'in_review' | 'draft';
  gameplayProperties: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_ADMIN_ASSETS: AdminAssetRecord[] = [
  {
    id: 'ast-001',
    slug: 'prop_hotel_bed_double',
    name: 'Deluxe Doppelbett Saints Hotel',
    category: 'furniture_rooms',
    tags: ['hotel', 'furniture', 'bed', 'interactive', 'wood'],
    lodClass: 'high',
    modelPath: '/runtime/valentine/models/prop_hotel_bed_double.glb',
    thumbnailUrl: '/textures/interiors/wood_planks.png',
    sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    textureMaps: {
      albedo: '/textures/interiors/wood_planks.png',
      normal: '/textures/interiors/wood_planks_normal.png',
      roughness: '/textures/interiors/wood_planks_roughness.png',
      ao: '/textures/interiors/wood_planks_ao.png'
    },
    vertexCount: 2140,
    polyCount: 4280,
    boundingBox: {
      min: [-1.0, 0.0, -1.1],
      max: [1.0, 1.2, 1.1],
      size: [2.0, 1.2, 2.2]
    },
    fileSizeBytes: 1420500,
    status: 'active',
    gameplayProperties: {
      interactable: true,
      sleepable: true,
      collisionKind: 'box',
      soundMaterial: 'wood',
      flammable: true
    },
    createdAt: '2026-11-15T12:00:00.000Z',
    updatedAt: '2026-11-18T18:30:00.000Z'
  },
  {
    id: 'ast-002',
    slug: 'prop_saloon_table_round',
    name: 'Runder Saloontisch mit 4 Stühlen',
    category: 'furniture_rooms',
    tags: ['saloon', 'table', 'furniture', 'minigame', 'wood'],
    lodClass: 'high',
    modelPath: '/runtime/valentine/models/prop_saloon_table_round.glb',
    thumbnailUrl: '/textures/interiors/wood_pine.png',
    sha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08',
    textureMaps: {
      albedo: '/textures/interiors/wood_pine.png',
      normal: '/textures/interiors/wood_pine_normal.png',
      roughness: '/textures/interiors/wood_pine_roughness.png',
      ao: '/textures/interiors/wood_pine_ao.png'
    },
    vertexCount: 950,
    polyCount: 1850,
    boundingBox: {
      min: [-0.8, 0.0, -0.8],
      max: [0.8, 0.9, 0.8],
      size: [1.6, 0.9, 1.6]
    },
    fileSizeBytes: 785200,
    status: 'active',
    gameplayProperties: {
      interactable: true,
      minigameSlot: 'poker',
      collisionKind: 'cylinder',
      soundMaterial: 'wood',
      flammable: true
    },
    createdAt: '2026-11-15T12:00:00.000Z',
    updatedAt: '2026-11-18T18:30:00.000Z'
  },
  {
    id: 'ast-003',
    slug: 'prop_whirlpool_square',
    name: 'Zinn-Badewanne / Whirlpool',
    category: 'furniture_rooms',
    tags: ['bathroom', 'luxury', 'fixture', 'metal', 'water'],
    lodClass: 'med',
    modelPath: '/runtime/valentine/models/prop_whirlpool_square.glb',
    thumbnailUrl: '/textures/interiors/wood_veranda.png',
    sha256: '5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8',
    textureMaps: {
      albedo: '/textures/interiors/wood_veranda.png',
      normal: '/textures/interiors/metal_pewter_normal.png',
      roughness: '/textures/interiors/metal_pewter_roughness.png',
      metallic: '/textures/interiors/metal_pewter_metallic.png'
    },
    vertexCount: 2800,
    polyCount: 5120,
    boundingBox: {
      min: [-0.9, 0.0, -0.9],
      max: [0.9, 0.85, 0.9],
      size: [1.8, 0.85, 1.8]
    },
    fileSizeBytes: 1890000,
    status: 'in_review',
    gameplayProperties: {
      interactable: true,
      privacyZone: true,
      soundMaterial: 'metal',
      climbable: false
    },
    createdAt: '2026-11-16T09:00:00.000Z',
    updatedAt: '2026-11-18T18:30:00.000Z'
  },
  {
    id: 'ast-004',
    slug: 'prop_whiskey_bottle_saloon',
    name: 'Tennessee Bourbon Whiskeyflasche',
    category: 'props_world',
    tags: ['saloon', 'prop', 'bottle', 'destructible', 'glass'],
    lodClass: 'high',
    modelPath: '/runtime/valentine/models/prop_whiskey_bottle.glb',
    thumbnailUrl: '/textures/interiors/tiles_bathroom.png',
    sha256: '4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a',
    textureMaps: {
      albedo: '/textures/interiors/glass_bottle_albedo.png',
      normal: '/textures/interiors/glass_bottle_normal.png',
      roughness: '/textures/interiors/glass_bottle_roughness.png',
      emissive: '/textures/interiors/glass_bottle_label.png'
    },
    vertexCount: 180,
    polyCount: 320,
    boundingBox: {
      min: [-0.05, 0.0, -0.05],
      max: [0.05, 0.28, 0.05],
      size: [0.1, 0.28, 0.1]
    },
    fileSizeBytes: 145000,
    status: 'active',
    gameplayProperties: {
      interactable: true,
      consumable: true,
      destructible: true,
      soundMaterial: 'glass'
    },
    createdAt: '2026-11-16T10:00:00.000Z',
    updatedAt: '2026-11-18T18:30:00.000Z'
  },
  {
    id: 'ast-005',
    slug: 'prop_street_lantern_gas',
    name: 'Gusseiserne Gas-Straßenlaterne',
    category: 'props_world',
    tags: ['street', 'exterior', 'lighting', 'prop', 'iron'],
    lodClass: 'high',
    modelPath: '/runtime/valentine/models/prop_street_lantern.glb',
    thumbnailUrl: '/textures/interiors/wallpaper_damask_hotel.png',
    sha256: 'ef2d127de37b942baad06145e54b0c619a1f22327b2ebbcfbec78f5564afe39d',
    textureMaps: {
      albedo: '/textures/interiors/iron_lantern_albedo.png',
      normal: '/textures/interiors/iron_lantern_normal.png',
      roughness: '/textures/interiors/iron_lantern_roughness.png',
      metallic: '/textures/interiors/iron_lantern_metallic.png',
      emissive: '/textures/interiors/iron_lantern_emissive.png'
    },
    vertexCount: 820,
    polyCount: 1600,
    boundingBox: {
      min: [-0.3, 0.0, -0.3],
      max: [0.3, 3.4, 0.3],
      size: [0.6, 3.4, 0.6]
    },
    fileSizeBytes: 920000,
    status: 'active',
    gameplayProperties: {
      lightSource: true,
      emitsLight: true,
      collisionKind: 'cylinder',
      soundMaterial: 'iron'
    },
    createdAt: '2026-11-16T11:00:00.000Z',
    updatedAt: '2026-11-18T18:30:00.000Z'
  },
  {
    id: 'ast-006',
    slug: 'veh_stagecoach_western',
    name: 'Overland Stagecoach Postkutsche',
    category: 'vehicles_mounts',
    tags: ['vehicle', 'carriage', 'mount', 'transport', 'wood'],
    lodClass: 'med',
    modelPath: '/runtime/valentine/models/veh_stagecoach_western.glb',
    thumbnailUrl: '/textures/interiors/wood_veranda.png',
    sha256: '8c6976e5b5410415bde908bd4dee15dfb167a9c873fc4bb8a81f6f2ab448a918',
    textureMaps: {
      albedo: '/textures/interiors/stagecoach_wood_albedo.png',
      normal: '/textures/interiors/stagecoach_normal.png',
      roughness: '/textures/interiors/stagecoach_roughness.png',
      metallic: '/textures/interiors/stagecoach_metallic.png',
      ao: '/textures/interiors/stagecoach_ao.png'
    },
    vertexCount: 6400,
    polyCount: 12800,
    boundingBox: {
      min: [-1.2, 0.0, -2.4],
      max: [1.2, 2.6, 2.4],
      size: [2.4, 2.6, 4.8]
    },
    fileSizeBytes: 4200000,
    status: 'active',
    gameplayProperties: {
      rideable: true,
      seatsCount: 6,
      trunkStorage: true,
      soundMaterial: 'wood_iron'
    },
    createdAt: '2026-11-17T08:00:00.000Z',
    updatedAt: '2026-11-18T18:30:00.000Z'
  },
  {
    id: 'ast-007',
    slug: 'npc_sheriff_malloy',
    name: 'Sheriff Curtis Malloy',
    category: 'fauna_npcs',
    tags: ['npc', 'lawman', 'valentine', 'character', 'quest'],
    lodClass: 'high',
    modelPath: '/runtime/valentine/models/npc_sheriff_malloy.glb',
    thumbnailUrl: '/runtime/valentine/frontier-ui/outlaw-emblem.png',
    sha256: 'a591a6d40bf420404a011733cfb7b190d62c65bf0bcda32b57b277d9ad9f146e',
    textureMaps: {
      albedo: '/textures/characters/sheriff_malloy_albedo.png',
      normal: '/textures/characters/sheriff_malloy_normal.png',
      roughness: '/textures/characters/sheriff_malloy_roughness.png',
      ao: '/textures/characters/sheriff_malloy_ao.png'
    },
    vertexCount: 4800,
    polyCount: 9200,
    boundingBox: {
      min: [-0.35, 0.0, -0.25],
      max: [0.35, 1.82, 0.25],
      size: [0.7, 1.82, 0.5]
    },
    fileSizeBytes: 3450000,
    status: 'active',
    gameplayProperties: {
      dialogueNpc: true,
      combatReady: true,
      patrolRoute: 'town_center',
      faction: 'law'
    },
    createdAt: '2026-11-17T09:00:00.000Z',
    updatedAt: '2026-11-18T18:30:00.000Z'
  },
  {
    id: 'ast-008',
    slug: 'tex_hotel_wood_parquet',
    name: 'Saints Hotel Eichenparkett (Fischgrät)',
    category: 'textures_materials',
    tags: ['material', 'pbr', 'flooring', 'hotel', 'wood'],
    lodClass: 'high',
    thumbnailUrl: '/textures/interiors/wood_planks.png',
    sha256: 'd8e8fca2dc0f896fd7cb4cb0031ba249',
    textureMaps: {
      albedo: '/textures/interiors/wood_planks.png',
      normal: '/textures/interiors/wood_planks_normal.png',
      roughness: '/textures/interiors/wood_planks_roughness.png',
      ao: '/textures/interiors/wood_planks_ao.png'
    },
    vertexCount: 0,
    polyCount: 0,
    boundingBox: {
      min: [0.0, 0.0, 0.0],
      max: [2.0, 0.05, 2.0],
      size: [2.0, 0.05, 2.0]
    },
    fileSizeBytes: 3145728,
    status: 'active',
    gameplayProperties: {
      tileable: true,
      repeatU: 4,
      repeatV: 4,
      footstepSound: 'wood_creak'
    },
    createdAt: '2026-11-17T10:00:00.000Z',
    updatedAt: '2026-11-18T18:30:00.000Z'
  },
  {
    id: 'ast-009',
    slug: 'tex_saloon_wallpaper_vintage',
    name: 'Saloon Damast-Wandtapete Victorian Gold',
    category: 'textures_materials',
    tags: ['material', 'pbr', 'wallpaper', 'saloon', 'interior'],
    lodClass: 'high',
    thumbnailUrl: '/textures/interiors/wallpaper_damask_hotel.png',
    sha256: '9b71d224bd62f3785d96d46ad3ea3d73319bfbc2890caadae2dff72519673ca7',
    textureMaps: {
      albedo: '/textures/interiors/wallpaper_damask_hotel.png',
      normal: '/textures/interiors/wallpaper_damask_normal.png',
      roughness: '/textures/interiors/wallpaper_damask_roughness.png'
    },
    vertexCount: 0,
    polyCount: 0,
    boundingBox: {
      min: [0.0, 0.0, 0.0],
      max: [1.0, 2.8, 0.02],
      size: [1.0, 2.8, 0.02]
    },
    fileSizeBytes: 2450000,
    status: 'active',
    gameplayProperties: {
      tileable: true,
      wallCovering: true,
      acousticDamping: 0.2
    },
    createdAt: '2026-11-17T11:00:00.000Z',
    updatedAt: '2026-11-18T18:30:00.000Z'
  }
];

export interface WorldLayoutDiff {
  id: string;
  environment: string;
  version: number;
  authorId?: string;
  diffPayload: {
    added?: unknown[];
    modified?: unknown[];
    removed?: unknown[];
    metadata?: Record<string, unknown>;
  };
  isActive: boolean;
  createdAt: string;
}

export type LogicNodeType = 'trigger' | 'condition' | 'action' | 'state' | 'npc_spawn';
export type LogicImplementationStatus = 'planned' | 'in_progress' | 'implemented';

/**
 * Returns the exact cycle path as an array of node IDs if a cycle exists, or null if acyclic.
 */
export function findCyclePath(nodes: { id: string; connections?: { targetNodeId: string }[] }[]): string[] | null {
  const adj = new Map<string, string[]>();
  for (const n of nodes) {
    adj.set(n.id, (n.connections ?? []).map(c => c.targetNodeId));
  }
  const visited = new Set<string>();
  const inStack = new Map<string, number>();
  const stack: string[] = [];

  function dfs(nodeId: string): string[] | null {
    visited.add(nodeId);
    inStack.set(nodeId, stack.length);
    stack.push(nodeId);
    const neighbors = adj.get(nodeId) ?? [];
    for (const neighbor of neighbors) {
      if (!visited.has(neighbor)) {
        const cycle = dfs(neighbor);
        if (cycle) return cycle;
      } else if (inStack.has(neighbor)) {
        const cycleStartIndex = inStack.get(neighbor)!;
        return [...stack.slice(cycleStartIndex), neighbor];
      }
    }
    inStack.delete(nodeId);
    stack.pop();
    return null;
  }

  for (const node of nodes) {
    if (!visited.has(node.id)) {
      const cycle = dfs(node.id);
      if (cycle) return cycle;
    }
  }
  return null;
}

/**
 * Validates whether a set of logic nodes contains a circular directed dependency.
 */
export function detectCycle(nodes: { id: string; connections?: { targetNodeId: string }[] }[]): boolean {
  return findCyclePath(nodes) !== null;
}

export interface LogicPropertyTriggerDef {
  id: string;
  event: 'onMin' | 'onMax' | 'onChange' | 'onInteract' | 'onProximity' | 'onCondition' | string;
  action: string;
  targetNodeId?: string;
  description?: string;
  implementationStatus: 'implemented' | 'planned';
}

export interface LogicPropertyDef {
  key: string;
  label: string;
  type: 'number' | 'boolean' | 'string' | 'enum';
  currentValue: number | boolean | string;
  defaultValue: number | boolean | string;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  implementationStatus: 'implemented' | 'planned';
  isSituational: boolean;
  isInactive?: boolean;
  contextRequirement?: string;
  triggers: LogicPropertyTriggerDef[];
  description?: string;
}

export interface GameObjectLogicDef {
  id: string;
  assetId?: string;
  name: string;
  category: 'prop' | 'furniture' | 'character' | 'vehicle' | 'system' | 'environmental';
  implementationStatus: 'implemented' | 'planned';
  description: string;
  properties: LogicPropertyDef[];
  associatedNodeIds?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface GameLogicNode {
  id: string;
  graphId: string;
  nodeType: LogicNodeType;
  title: string;
  implementationStatus: LogicImplementationStatus;
  assetId?: string;
  description?: string;
  position?: { x: number; y: number };
  config: {
    minRange?: number;
    maxRange?: number;
    eventTriggers?: string[];
    params?: Record<string, unknown>;
    situational?: {
      isSituational: boolean;
      isActiveInContext: boolean;
      context: string;
    };
  };
  connections: {
    targetNodeId: string;
    port: string;
    type?: string;
  }[];
  createdAt: string;
  updatedAt: string;
}

export interface LogicSnapshot {
  id: string;
  graphId: string;
  versionTag: string;
  snapshotData: unknown;
  createdBy?: string;
  createdAt: string;
}

export interface NpcSpecialFunctionDef {
  id: string;
  name: string;
  trigger: string;
  effect: string;
  implementationStatus: 'implemented' | 'planned';
  description?: string;
}

export interface NpcPreferencesDef {
  preferredLocations: string[];
  combatStyle: 'defensive' | 'aggressive' | 'flee' | 'bystander';
  dialogueDisposition: 'friendly' | 'hostile' | 'neutral' | 'guarded';
  favoriteBeverage?: string;
  sleepSchedule?: string;
  routineNotes?: string;
  [key: string]: unknown;
}

export interface NpcSceneDef {
  id: string;
  name: string;
  type: 'dialogue' | 'ambient' | 'routine' | 'patrol';
  trigger: string;
  cameraAngle?: string;
  participants: string[];
  durationSec: number;
  implementationStatus: 'implemented' | 'planned';
  description?: string;
}

export interface NpcSpecialSceneDef {
  id: string;
  name: string;
  cinematicKey: string;
  triggerCondition: string;
  cameraPath: string;
  fov: number;
  musicCue?: string;
  lightingPreset?: string;
  isInteractive: boolean;
  implementationStatus: 'implemented' | 'planned';
  description?: string;
}

export interface NpcSpawnConditionsDef {
  timeOfDay?: { min: string; max: string };
  weather?: string[];
  requiredFlags?: string[];
  minPlayerLevel?: number;
  proximityRadiusMeters?: number;
  prerequisites?: string[];
  [key: string]: unknown;
}

export interface NpcSpawnConfig {
  id: string;
  npcKey: string;
  name: string;
  role: string;
  spawnType: 'static' | 'schedule' | 'conditional' | 'cinematic' | 'event';
  conditions: NpcSpawnConditionsDef;
  behaviorTree?: Record<string, unknown>;
  preferences: NpcPreferencesDef;
  specialFunctions: NpcSpecialFunctionDef[];
  scenes: NpcSceneDef[];
  specialScenes: NpcSpecialSceneDef[];
  cinematicSequence?: unknown;
  implementationStatus: 'planned' | 'implemented';
  createdAt: string;
  updatedAt: string;
}

export const DEFAULT_GAME_OBJECTS: GameObjectLogicDef[] = [
  {
    id: 'obj-hotel-bed',
    assetId: 'prop_hotel_bed_double',
    name: 'Deluxe Doppelbett Saints Hotel',
    category: 'furniture',
    implementationStatus: 'implemented',
    description: 'Luxuriöses Mahagonibett im 1. OG des Saints Hotel. Erlaubt Schlafen und Ausruhen.',
    associatedNodeIds: ['trig_hotel_bed_sleep', 'act_time_advance_morning'],
    createdAt: '2026-11-15T12:00:00.000Z',
    updatedAt: '2026-11-18T18:00:00.000Z',
    properties: [
      {
        key: 'comfort_rating',
        label: 'Komfort-Wert',
        type: 'number',
        currentValue: 85,
        defaultValue: 80,
        min: 0,
        max: 100,
        unit: '%',
        implementationStatus: 'implemented',
        isSituational: false,
        triggers: [
          {
            id: 'trig_comfort_max',
            event: 'onMax',
            action: 'GrantWellRestedBuff',
            description: 'Verleiht Ausgeruht-Bonus (+15% Stamina-Regeneration)',
            implementationStatus: 'implemented'
          }
        ]
      },
      {
        key: 'occupancy_state',
        label: 'Belegungs-Status',
        type: 'number',
        currentValue: 0,
        defaultValue: 0,
        min: 0,
        max: 2,
        unit: 'Personen',
        implementationStatus: 'implemented',
        isSituational: false,
        triggers: [
          {
            id: 'trig_bed_occupied',
            event: 'onChange',
            action: 'UpdateRoomPrivacy',
            description: 'Aktualisiert die Sichtbarkeit und Privatsphäre des Zimmers',
            implementationStatus: 'implemented'
          },
          {
            id: 'trig_bed_full',
            event: 'onMax',
            action: 'LockBedInteraction',
            description: 'Blockiert weitere Schlaf-Aktionen, wenn Bett voll ist',
            implementationStatus: 'implemented'
          }
        ]
      },
      {
        key: 'pillow_talk_whisper',
        label: 'Geheime Hotel-Notiz (Kissenversteck)',
        type: 'string',
        currentValue: 'Notiz an Bürgermeister: Geld liegt im Tresor',
        defaultValue: 'Leer',
        implementationStatus: 'implemented',
        isSituational: true,
        isInactive: true,
        contextRequirement: 'Nachtzeit (23:00 - 05:00) & Zimmer 2B gebucht',
        triggers: [
          {
            id: 'trig_find_note',
            event: 'onInteract',
            action: 'CollectHotelSecretClue',
            description: 'Fügt dem Tagebuch einen geheimen Hinweis hinzu',
            implementationStatus: 'implemented'
          }
        ]
      }
    ]
  },
  {
    id: 'obj-saloon-table',
    assetId: 'prop_saloon_table_round',
    name: 'Runder Saloontisch mit 4 Stühlen',
    category: 'furniture',
    implementationStatus: 'implemented',
    description: 'Klassischer Spiel- und Trinktisch im Smithfields Saloon.',
    associatedNodeIds: ['trig_player_whiskey_drink', 'cond_saloon_drunk_threshold'],
    createdAt: '2026-11-15T12:00:00.000Z',
    updatedAt: '2026-11-18T18:00:00.000Z',
    properties: [
      {
        key: 'seated_players',
        label: 'Besetzte Plätze',
        type: 'number',
        currentValue: 2,
        defaultValue: 0,
        min: 0,
        max: 4,
        unit: 'Spieler',
        implementationStatus: 'implemented',
        isSituational: false,
        triggers: [
          {
            id: 'trig_poker_full',
            event: 'onMax',
            action: 'DealPokerHand',
            description: 'Startet automatisch eine Pokerrunde bei voller Besetzung',
            implementationStatus: 'implemented'
          }
        ]
      },
      {
        key: 'table_cleanliness',
        label: 'Sauberkeit des Tisches',
        type: 'number',
        currentValue: 60,
        defaultValue: 100,
        min: 0,
        max: 100,
        unit: '%',
        implementationStatus: 'implemented',
        isSituational: false,
        triggers: [
          {
            id: 'trig_table_dirty',
            event: 'onMin',
            action: 'BartenderWipeTable',
            description: 'Ruft den Barkeeper herbei, um Bierlachen abzuwischen',
            implementationStatus: 'implemented'
          }
        ]
      },
      {
        key: 'high_roller_pot',
        label: 'High-Roller Goldtopf',
        type: 'number',
        currentValue: 250,
        defaultValue: 50,
        min: 50,
        max: 1000,
        unit: 'Goldmünzen',
        implementationStatus: 'implemented',
        isSituational: true,
        isInactive: true,
        contextRequirement: 'High-Stakes Poker Event aktiv (Nur Freitagnachts)',
        triggers: [
          {
            id: 'trig_high_pot_alert',
            event: 'onChange',
            action: 'AlertBountyHunters',
            description: 'Erhöht die Wahrscheinlichkeit eines Banditenüberfalls',
            implementationStatus: 'implemented'
          }
        ]
      }
    ]
  },
  {
    id: 'obj-drinking-meter',
    assetId: 'prop_whiskey_bottle_saloon',
    name: 'Saloon Drinking & Intoxication Meter',
    category: 'system',
    implementationStatus: 'implemented',
    description: 'System-Regelwerk für Alkoholpegel, Sehstörungen und Taumeln.',
    associatedNodeIds: ['trig_player_whiskey_drink', 'cond_saloon_drunk_threshold', 'act_trigger_brawl_event'],
    createdAt: '2026-11-16T10:00:00.000Z',
    updatedAt: '2026-11-18T18:00:00.000Z',
    properties: [
      {
        key: 'alcohol_promille',
        label: 'Blutalkoholpegel',
        type: 'number',
        currentValue: 1.4,
        defaultValue: 0.0,
        min: 0.0,
        max: 5.0,
        step: 0.1,
        unit: '‰',
        implementationStatus: 'implemented',
        isSituational: false,
        triggers: [
          {
            id: 'trig_drunk_max',
            event: 'onMax',
            action: 'PassOutToGutters',
            description: 'Spieler wird ohnmächtig und wacht im Schlamm von Valentine auf',
            implementationStatus: 'implemented'
          },
          {
            id: 'trig_drunk_change',
            event: 'onChange',
            action: 'UpdateVisionBlurShader',
            description: 'Passt die chromatische Aberration und das Wanken der Kamera an',
            implementationStatus: 'implemented'
          },
          {
            id: 'trig_drunk_min',
            event: 'onMin',
            action: 'ClearHangoverState',
            description: 'Entfernt alle Kater-Debuffs nach Ausnüchterung',
            implementationStatus: 'implemented'
          }
        ]
      },
      {
        key: 'bar_fight_adrenaline',
        label: 'Schlägerei-Adrenalin-Multiplikator',
        type: 'number',
        currentValue: 2.0,
        defaultValue: 1.0,
        min: 1.0,
        max: 3.0,
        unit: 'x',
        implementationStatus: 'implemented',
        isSituational: true,
        isInactive: true,
        contextRequirement: 'Während aktiver Saloon-Schlägerei (Brawl Event)',
        triggers: [
          {
            id: 'trig_adrenaline_max',
            event: 'onMax',
            action: 'ShatterWhiskeyBottleOverHead',
            description: 'Schaltet die Finisher-Animation mit Whiskeyflasche frei',
            implementationStatus: 'implemented'
          }
        ]
      }
    ]
  },
  {
    id: 'obj-sheriff-patrol',
    assetId: 'npc_sheriff_malloy',
    name: 'Sheriff Curtis Malloy AI State Controller',
    category: 'character',
    implementationStatus: 'implemented',
    description: 'Verhaltenszustände, Warnstufen und Schussfreigabe des Sheriffs von Valentine.',
    associatedNodeIds: ['spawn_sheriff_patrol', 'state_town_alert'],
    createdAt: '2026-11-17T09:00:00.000Z',
    updatedAt: '2026-11-18T18:00:00.000Z',
    properties: [
      {
        key: 'town_alert_level',
        label: 'Stadtwarnstufe',
        type: 'number',
        currentValue: 1,
        defaultValue: 0,
        min: 0,
        max: 5,
        unit: 'Alarmstufe',
        implementationStatus: 'implemented',
        isSituational: false,
        triggers: [
          {
            id: 'trig_sheriff_alert_max',
            event: 'onMax',
            action: 'LockdownValentineStreets',
            description: 'Riegelt die Hauptstraße ab und postiert Scharfschützen auf den Dächern',
            implementationStatus: 'implemented'
          },
          {
            id: 'trig_sheriff_draw',
            event: 'onChange',
            action: 'AdjustWeaponStance',
            description: 'Sheriff zieht Revolver ab Alarmstufe 2',
            implementationStatus: 'implemented'
          }
        ]
      },
      {
        key: 'deputy_backup_count',
        label: 'Verfügbare Hilfssheriffs',
        type: 'number',
        currentValue: 2,
        defaultValue: 4,
        min: 0,
        max: 8,
        unit: 'Deputies',
        implementationStatus: 'implemented',
        isSituational: false,
        triggers: [
          {
            id: 'trig_deputy_depleted',
            event: 'onMin',
            action: 'CallStateMarshals',
            description: 'Fordert berittene Bundesmarschälle aus Rhodes an',
            implementationStatus: 'planned'
          }
        ]
      },
      {
        key: 'secret_affair_guilt',
        label: 'Skandal-Gesprächsstrang (Verhältnis mit Moira)',
        type: 'string',
        currentValue: 'Sheriff verlässt nachts heimlich das Büro',
        defaultValue: 'Inaktiv',
        implementationStatus: 'implemented',
        isSituational: true,
        isInactive: true,
        contextRequirement: 'Nachts (22:00 - 02:00) im oberen Stockwerk des Sheriffs-Büros',
        triggers: [
          {
            id: 'trig_eavesdrop',
            event: 'onInteract',
            action: 'OverhearSheriffSecret',
            description: 'Eröffnet Erpressungs- oder Ehre-Questzweig',
            implementationStatus: 'implemented'
          }
        ]
      }
    ]
  },
  {
    id: 'obj-lantern-gas',
    assetId: 'prop_street_lantern_gas',
    name: 'Gusseiserne Gas-Straßenlaterne',
    category: 'environmental',
    implementationStatus: 'implemented',
    description: 'Automatische Beleuchtung an der Main Street mit Dämmerungstrigger.',
    createdAt: '2026-11-16T11:00:00.000Z',
    updatedAt: '2026-11-18T18:00:00.000Z',
    properties: [
      {
        key: 'lumens_output',
        label: 'Lichtstrom',
        type: 'number',
        currentValue: 850,
        defaultValue: 0,
        min: 0,
        max: 1200,
        unit: 'Lumen',
        implementationStatus: 'implemented',
        isSituational: false,
        triggers: [
          {
            id: 'trig_light_dusk',
            event: 'onMax',
            action: 'EnableStreetCastShadows',
            description: 'Aktiviert volumetrisches Licht und Bodenschatten',
            implementationStatus: 'implemented'
          },
          {
            id: 'trig_light_dawn',
            event: 'onMin',
            action: 'DisablePointLight',
            description: 'Löscht die Flamme bei Sonnenaufgang (06:00)',
            implementationStatus: 'implemented'
          }
        ]
      },
      {
        key: 'storm_flicker_intensity',
        label: 'Sturmflackern & Windstöße',
        type: 'number',
        currentValue: 40,
        defaultValue: 0,
        min: 0,
        max: 100,
        unit: '%',
        implementationStatus: 'planned',
        isSituational: true,
        isInactive: true,
        contextRequirement: 'Wetter = Sturm oder Starkregen',
        triggers: [
          {
            id: 'trig_flicker_fx',
            event: 'onChange',
            action: 'AudioSparksAndFlicker',
            description: 'Erzeugt Flacker-Shader und Zisch-Soundeffekt',
            implementationStatus: 'planned'
          }
        ]
      }
    ]
  },
  {
    id: 'obj-bandit-ambush',
    assetId: 'npc_outlaw_ambusher',
    name: 'O\'Driscoll Hinterhalt Trigger-Zone',
    category: 'character',
    implementationStatus: 'planned',
    description: 'Geplante dynamische Begegnung hinter der Kirche von Valentine.',
    associatedNodeIds: ['trig_bandit_proximity', 'act_bandit_cutscene'],
    createdAt: '2026-11-17T11:00:00.000Z',
    updatedAt: '2026-11-18T18:00:00.000Z',
    properties: [
      {
        key: 'detection_radius',
        label: 'Auslöse-Radius',
        type: 'number',
        currentValue: 20,
        defaultValue: 15,
        min: 5,
        max: 40,
        unit: 'Meter',
        implementationStatus: 'planned',
        isSituational: false,
        triggers: [
          {
            id: 'trig_ambush_prox',
            event: 'onProximity',
            action: 'StartCinematicAlleywayAmbush',
            description: 'Startet filmische Zwischensequenz und Cutscene-Kamera',
            implementationStatus: 'planned'
          }
        ]
      },
      {
        key: 'fog_stealth_buff',
        label: 'Nebel-Tarnungsbonus der Räuber',
        type: 'number',
        currentValue: 50,
        defaultValue: 0,
        min: 0,
        max: 80,
        unit: '%',
        implementationStatus: 'planned',
        isSituational: true,
        isInactive: true,
        contextRequirement: 'Wetter = Dichter Nebel & Nachtzeit',
        triggers: []
      }
    ]
  }
];

export const DEFAULT_GAME_LOGIC_NODES: GameLogicNode[] = [
  {
    id: 'trig_player_whiskey_drink',
    graphId: 'main_game_loop',
    nodeType: 'trigger',
    title: 'Player Whiskey Consumption',
    implementationStatus: 'implemented',
    assetId: 'prop_whiskey_bottle_saloon',
    description: 'Registriert Interaktion des Spielers mit einer Saloon-Flasche',
    position: { x: 50, y: 80 },
    config: {
      minRange: 0,
      maxRange: 5,
      eventTriggers: ['onInteract', 'onConsume'],
      params: { alcoholGain: 0.8 }
    },
    connections: [
      { targetNodeId: 'cond_saloon_drunk_threshold', port: 'out', type: 'flow' }
    ],
    createdAt: '2026-11-16T10:00:00.000Z',
    updatedAt: '2026-11-18T18:00:00.000Z'
  },
  {
    id: 'cond_saloon_drunk_threshold',
    graphId: 'main_game_loop',
    nodeType: 'condition',
    title: 'Drunkenness Threshold Check (>= 3.0‰)',
    implementationStatus: 'implemented',
    description: 'Prüft, ob der Schwellenwert für aggressive Trunkenheit erreicht ist',
    position: { x: 320, y: 80 },
    config: {
      params: { threshold: 3.0, operator: '>=' }
    },
    connections: [
      { targetNodeId: 'act_trigger_brawl_event', port: 'true', type: 'flow' }
    ],
    createdAt: '2026-11-16T10:00:00.000Z',
    updatedAt: '2026-11-18T18:00:00.000Z'
  },
  {
    id: 'act_trigger_brawl_event',
    graphId: 'main_game_loop',
    nodeType: 'action',
    title: 'Initiate Smithfields Saloon Brawl',
    implementationStatus: 'implemented',
    description: 'Löst das Kneipen-Schlägerei-Event mit fliegenden Stühlen aus',
    position: { x: 600, y: 80 },
    config: {
      params: { noiseRadiusMeters: 30, alertSheriff: true }
    },
    connections: [
      { targetNodeId: 'spawn_sheriff_patrol', port: 'out', type: 'flow' },
      { targetNodeId: 'state_town_alert', port: 'alert', type: 'state' }
    ],
    createdAt: '2026-11-16T10:00:00.000Z',
    updatedAt: '2026-11-18T18:00:00.000Z'
  },
  {
    id: 'spawn_sheriff_patrol',
    graphId: 'main_game_loop',
    nodeType: 'npc_spawn',
    title: 'Dispatch Sheriff Curtis Malloy',
    implementationStatus: 'implemented',
    assetId: 'npc_sheriff_malloy',
    description: 'Spawnt den Sheriff vor dem Büro und setzt Wegpunkt auf den Saloon',
    position: { x: 880, y: 80 },
    config: {
      params: { spawnPoint: 'sheriff_office_door', urgency: 'high' }
    },
    connections: [
      { targetNodeId: 'state_town_alert', port: 'state', type: 'state' }
    ],
    createdAt: '2026-11-17T09:00:00.000Z',
    updatedAt: '2026-11-18T18:00:00.000Z'
  },
  {
    id: 'state_town_alert',
    graphId: 'main_game_loop',
    nodeType: 'state',
    title: 'Valentine Town Alert State',
    implementationStatus: 'implemented',
    description: 'Zustand der Stadt-Alarmierung (Zivilisten flüchten in Gebäude)',
    position: { x: 880, y: 260 },
    config: {
      minRange: 0,
      maxRange: 5,
      eventTriggers: ['onMax', 'onChange']
    },
    connections: [],
    createdAt: '2026-11-17T09:00:00.000Z',
    updatedAt: '2026-11-18T18:00:00.000Z'
  },
  {
    id: 'trig_hotel_bed_sleep',
    graphId: 'main_game_loop',
    nodeType: 'trigger',
    title: 'Saints Hotel Bed Rest',
    implementationStatus: 'implemented',
    assetId: 'prop_hotel_bed_double',
    description: 'Auslöser beim Hinlegen im Hotelbett',
    position: { x: 50, y: 260 },
    config: {
      minRange: 0,
      maxRange: 100,
      eventTriggers: ['onInteract']
    },
    connections: [
      { targetNodeId: 'act_time_advance_morning', port: 'out', type: 'flow' }
    ],
    createdAt: '2026-11-15T12:00:00.000Z',
    updatedAt: '2026-11-18T18:00:00.000Z'
  },
  {
    id: 'act_time_advance_morning',
    graphId: 'main_game_loop',
    nodeType: 'action',
    title: 'Advance Clock to 06:00 & Restore Cores',
    implementationStatus: 'implemented',
    description: 'Dreht die Spielzeit auf den nächsten Morgen vor und regeneriert Kerne',
    position: { x: 320, y: 260 },
    config: {
      params: { targetHour: 6, healthRestorePct: 100 }
    },
    connections: [
      { targetNodeId: 'state_morning_routines', port: 'out', type: 'state' }
    ],
    createdAt: '2026-11-15T12:00:00.000Z',
    updatedAt: '2026-11-18T18:00:00.000Z'
  },
  {
    id: 'state_morning_routines',
    graphId: 'main_game_loop',
    nodeType: 'state',
    title: 'Daytime Ambient Schedules',
    implementationStatus: 'implemented',
    description: 'Aktiviert Morgenroutinen aller Stadtbewohner und öffnet Geschäfte',
    position: { x: 600, y: 260 },
    config: {
      params: { townAmbient: 'active_day', storeOpen: true }
    },
    connections: [],
    createdAt: '2026-11-15T12:00:00.000Z',
    updatedAt: '2026-11-18T18:00:00.000Z'
  },
  {
    id: 'trig_bandit_proximity',
    graphId: 'main_game_loop',
    nodeType: 'trigger',
    title: 'Outlaw Ambush Distance Sensor',
    implementationStatus: 'planned',
    assetId: 'npc_outlaw_ambusher',
    description: 'Prüft Nähe zur Gasse hinter der Holzkirche',
    position: { x: 50, y: 440 },
    config: {
      minRange: 5,
      maxRange: 30,
      eventTriggers: ['onProximity']
    },
    connections: [
      { targetNodeId: 'act_bandit_cutscene', port: 'out', type: 'flow' }
    ],
    createdAt: '2026-11-17T11:00:00.000Z',
    updatedAt: '2026-11-18T18:00:00.000Z'
  },
  {
    id: 'act_bandit_cutscene',
    graphId: 'main_game_loop',
    nodeType: 'action',
    title: 'Trigger Cinematic Alleyway Ambush',
    implementationStatus: 'planned',
    description: 'Schaltet in filmischen Weitwinkel und startet Banditenangriff',
    position: { x: 320, y: 440 },
    config: {
      params: { cinematicKey: 'cin_odriscoll_alley_jump', cameraFov: 65 }
    },
    connections: [],
    createdAt: '2026-11-17T11:00:00.000Z',
    updatedAt: '2026-11-18T18:00:00.000Z'
  }
];

export const DEFAULT_NPC_SPAWNS: NpcSpawnConfig[] = [
  {
    id: 'spw-001',
    npcKey: 'npc_sheriff_malloy',
    name: 'Sheriff Curtis Malloy',
    role: 'Chief Lawman of Valentine',
    spawnType: 'schedule',
    implementationStatus: 'implemented',
    conditions: {
      timeOfDay: { min: '06:00', max: '22:00' },
      weather: ['clear', 'fog', 'rain'],
      requiredFlags: ['chapter_1_intro_complete'],
      minPlayerLevel: 1,
      proximityRadiusMeters: 40,
      prerequisites: [
        'Büro des Sheriffs ist aufgeschlossen',
        'Valentine unterliegt keiner aktiven Belagerung'
      ]
    },
    preferences: {
      preferredLocations: ["Sheriff's Office", "Main Street Gallow", "Smithfields Porch"],
      combatStyle: 'defensive',
      dialogueDisposition: 'guarded',
      favoriteBeverage: 'Kentucky Straight Rye Whiskey',
      sleepSchedule: '22:30 - 05:30',
      routineNotes: 'Morgens Inspektion der Arrestzellen, nachmittags Patrouille vor dem General Store.'
    },
    specialFunctions: [
      {
        id: 'fn_bounty_claim',
        name: 'Bounty Claim Verification',
        trigger: 'onTalk (bei abgeliefertem Gesuchten)',
        effect: 'Zahlt das Kopfgeld aus und verbucht Ehrenpunkte',
        implementationStatus: 'implemented',
        description: 'Überprüft Steckbriefe und zahlt Belohnungen bar aus.'
      },
      {
        id: 'fn_peacekeeper_aura',
        name: 'Town Peacekeeper Aura',
        trigger: 'onBrawlNear (Schlägerei in 15m Umkreis)',
        effect: 'Revolver-Warnschuss in die Luft; stoppt Nahkämpfe',
        implementationStatus: 'implemented',
        description: 'Erzwingt sofortigen Waffenstillstand unter NPCs.'
      },
      {
        id: 'fn_deputize_player',
        name: 'Deputize Outlaw Hunter',
        trigger: 'onHighHonor (Ehre >= +75 & Level >= 10)',
        effect: 'Verleiht temporären Hilfssheriff-Stern',
        implementationStatus: 'planned',
        description: 'Erlaubt legales Eingreifen bei Banditenüberfällen.'
      }
    ],
    scenes: [
      {
        id: 'scn_cell_inspection',
        name: 'Morning Cell Inspection',
        type: 'routine',
        trigger: 'Täglich um 07:00',
        cameraAngle: 'isometric_office_high',
        participants: ['Sheriff Curtis Malloy', 'Gefangener Bandit'],
        durationSec: 45,
        implementationStatus: 'implemented',
        description: 'Sheriff prüft Schloss und reicht einen Becher Kaffee in die Zelle.'
      },
      {
        id: 'scn_saloon_dispute',
        name: 'Saloon Dispute Mediation',
        type: 'ambient',
        trigger: 'onSaloonNoise (Lärmpegel > 80)',
        cameraAngle: 'saloon_swingdoor_eye_level',
        participants: ['Sheriff Curtis Malloy', 'Betrunkener Viehtreiber'],
        durationSec: 60,
        implementationStatus: 'implemented',
        description: 'Sheriff betritt den Saloon und verweist Raufbolde der Stadt.'
      }
    ],
    specialScenes: [
      {
        id: 'sscn_bank_standoff',
        name: 'Bank Robbery Standoff Climax',
        cinematicKey: 'cin_bank_heist_climax',
        triggerCondition: 'onBankAlarm (Banktresor-Sprengung)',
        cameraPath: 'orbit_bank_facade_dolly',
        fov: 46,
        musicCue: 'cue_standoff_high_noon',
        lightingPreset: 'high_noon_harsh_shadows',
        isInteractive: true,
        implementationStatus: 'implemented',
        description: 'Dramatischer Showdown vor der Bank von Valentine mit Dead-Eye-Option.'
      },
      {
        id: 'sscn_gallows_execution',
        name: 'Valentine Public Execution',
        cinematicKey: 'cin_public_hanging',
        triggerCondition: 'onTargetCapturedAlive & Hinrichtungsurteil',
        cameraPath: 'crane_gallows_pan',
        fov: 50,
        musicCue: 'cue_dirge_bell',
        lightingPreset: 'dusk_cloudy_amber',
        isInteractive: false,
        implementationStatus: 'planned',
        description: 'Vollstreckung eines Todesurteils am Galgen mit versammelter Stadt.'
      }
    ],
    createdAt: '2026-11-17T09:00:00.000Z',
    updatedAt: '2026-11-18T18:00:00.000Z'
  },
  {
    id: 'spw-002',
    npcKey: 'npc_bartender_smithfields',
    name: 'Cletus Smith (Bartender)',
    role: 'Smithfields Saloon Proprietor & Barkeeper',
    spawnType: 'static',
    implementationStatus: 'implemented',
    conditions: {
      timeOfDay: { min: '00:00', max: '24:00' },
      weather: ['any'],
      requiredFlags: [],
      minPlayerLevel: 1,
      proximityRadiusMeters: 25,
      prerequisites: ['Saloon ist für Gäste geöffnet']
    },
    preferences: {
      preferredLocations: ['Behind Saloon Main Bar', 'Liquor Storage Cellar'],
      combatStyle: 'bystander',
      dialogueDisposition: 'neutral',
      favoriteBeverage: 'Blackberry Liqueur',
      routineNotes: 'Gläser polieren, Drinks servieren, Raufbolde mit Schrotflinte unter der Theke bedrohen.'
    },
    specialFunctions: [
      {
        id: 'fn_whiskey_pour',
        name: 'Serve Tennessee Whiskey',
        trigger: 'onOrderDrink',
        effect: 'Füllt Glas, bucht 50 Cents ab, erhöht Promille um +0.8',
        implementationStatus: 'implemented',
        description: 'Standard-Trinkausschank am Tresen.'
      },
      {
        id: 'fn_rumor_whisper',
        name: 'Local Rumor Whisperer',
        trigger: 'onTipCoin (mindestens $1.00 Trinkgeld)',
        effect: 'Markiert geheimen Schwarzbrenner-Unterschlupf auf der Karte',
        implementationStatus: 'implemented',
        description: 'Gibt gegen Trinkgeld Gerüchte über Kopfgeldziele preis.'
      }
    ],
    scenes: [
      {
        id: 'scn_bar_cleaning',
        name: 'Polishing Pint Glasses',
        type: 'ambient',
        trigger: 'idle_loop',
        cameraAngle: 'bar_side_low',
        participants: ['Cletus Smith'],
        durationSec: 30,
        implementationStatus: 'implemented',
        description: 'Klassische Western-Wirtshausanimation.'
      }
    ],
    specialScenes: [
      {
        id: 'sscn_piano_ragtime_intro',
        name: 'Saloon Piano Show Stopper',
        cinematicKey: 'cin_piano_bar_intro',
        triggerCondition: 'first_saloon_entry_evening',
        cameraPath: 'dolly_bar_entrance',
        fov: 55,
        musicCue: 'cue_ragtime_intro',
        lightingPreset: 'warm_lantern_glow',
        isInteractive: false,
        implementationStatus: 'implemented',
        description: 'Kameraschwenk über den gefüllten Saloon mit Ragtime-Klavier.'
      }
    ],
    createdAt: '2026-11-16T10:00:00.000Z',
    updatedAt: '2026-11-18T18:00:00.000Z'
  },
  {
    id: 'spw-003',
    npcKey: 'npc_hotel_manager',
    name: 'Augustus Saints (Hotel Manager)',
    role: 'Saints Hotel Proprietor',
    spawnType: 'schedule',
    implementationStatus: 'implemented',
    conditions: {
      timeOfDay: { min: '07:00', max: '23:00' },
      weather: ['any'],
      requiredFlags: [],
      minPlayerLevel: 1,
      proximityRadiusMeters: 20,
      prerequisites: ['Saints Hotel Lobby zugänglich']
    },
    preferences: {
      preferredLocations: ['Hotel Front Desk', 'Upstairs Balcony'],
      combatStyle: 'flee',
      dialogueDisposition: 'friendly',
      favoriteBeverage: 'French Cognac',
      sleepSchedule: '23:30 - 06:30',
      routineNotes: 'Gästebuch führen, Zimmerschlüssel aushändigen, Badewannenservice buchen.'
    },
    specialFunctions: [
      {
        id: 'fn_room_rent',
        name: 'Deluxe Room Rental (Room 2B)',
        trigger: 'onPayRoomRent ($1.50)',
        effect: 'Schließt Zimmer 2B auf und aktiviert Kleiderschrank/Bett',
        implementationStatus: 'implemented',
        description: 'Mietet das Zimmer für 24 Stunden In-Game-Zeit.'
      },
      {
        id: 'fn_deluxe_bath',
        name: 'Deluxe Hot Bath Service',
        trigger: 'onBookBath ($0.50)',
        effect: 'Füllt Badewanne mit heißem Wasser und Seife',
        implementationStatus: 'implemented',
        description: 'Reinigt Kleidung und Gesicht, stellt Ausdauer voll her.'
      }
    ],
    scenes: [
      {
        id: 'scn_guest_ledger',
        name: 'Ledger Bookkeeping',
        type: 'routine',
        trigger: 'morning_desk_routine',
        cameraAngle: 'desk_over_shoulder',
        participants: ['Augustus Saints'],
        durationSec: 120,
        implementationStatus: 'implemented',
        description: 'Manager trägt neue Gäste mit Federkiel ins Hauptbuch ein.'
      }
    ],
    specialScenes: [
      {
        id: 'sscn_vip_arrival',
        name: 'VIP Guest Stagecoach Arrival',
        cinematicKey: 'cin_hotel_vip_welcome',
        triggerCondition: 'onStagecoachVipArrival',
        cameraPath: 'steadicam_hotel_lobby',
        fov: 48,
        musicCue: 'cue_hotel_strings',
        lightingPreset: 'afternoon_sunbeams',
        isInteractive: false,
        implementationStatus: 'planned',
        description: 'Feierlicher Empfang vornehmer Gäste aus Saint Denis an den Stufen des Hotels.'
      }
    ],
    createdAt: '2026-11-15T12:00:00.000Z',
    updatedAt: '2026-11-18T18:00:00.000Z'
  },
  {
    id: 'spw-004',
    npcKey: 'npc_outlaw_ambusher',
    name: 'Colm O\'Driscoll Raider',
    role: 'Outlaw Ambush Sniper',
    spawnType: 'conditional',
    implementationStatus: 'planned',
    conditions: {
      timeOfDay: { min: '21:00', max: '04:00' },
      weather: ['fog', 'rain'],
      requiredFlags: ['bounty_level_gt_25'],
      minPlayerLevel: 3,
      proximityRadiusMeters: 30,
      prerequisites: [
        'Spieler trägt mindestens $25 Kopfgeld',
        'Spieler betritt dunkle Gasse ohne Zeugen'
      ]
    },
    preferences: {
      preferredLocations: ['Valentine Alleyway Behind Church', 'Livery Stable Shadows'],
      combatStyle: 'aggressive',
      dialogueDisposition: 'hostile',
      routineNotes: 'Im Schatten lauern, auf wohlhabende Reisende warten, Überfall starten.'
    },
    specialFunctions: [
      {
        id: 'fn_holdup_demand',
        name: 'Armed Robbery Demand',
        trigger: 'onSurroundPlayer',
        effect: 'Fordert Übergabe der Brieftasche ($10 oder Kampf)',
        implementationStatus: 'planned',
        description: 'Erzwingt Entscheidung zwischen Nachgeben oder Duell.'
      }
    ],
    scenes: [
      {
        id: 'scn_whistle_signal',
        name: 'Whistling Ambush Signal',
        type: 'patrol',
        trigger: 'onFootstepsHeard',
        cameraAngle: 'alleyway_roof_down',
        participants: ['Colm O\'Driscoll Raider', 'Komplize'],
        durationSec: 15,
        implementationStatus: 'planned',
        description: 'Pfeifsignal zur Vorbereitung des Hinterhalts.'
      }
    ],
    specialScenes: [
      {
        id: 'sscn_alley_ambush',
        name: 'Midnight Alleyway Ambush',
        cinematicKey: 'cin_odriscoll_alley_jump',
        triggerCondition: 'onDarkAlleyStep',
        cameraPath: 'handheld_low_angle',
        fov: 65,
        musicCue: 'cue_tension_violins',
        lightingPreset: 'cold_moonlight_high_contrast',
        isInteractive: true,
        implementationStatus: 'planned',
        description: 'Plötzlicher Sprung vom Vordach mit Nahkampf-QTE.'
      }
    ],
    createdAt: '2026-11-17T11:00:00.000Z',
    updatedAt: '2026-11-18T18:00:00.000Z'
  }
];

export interface LiveOpsServerMetrics {
  serverTime: string;
  uptimeSeconds: number;
  targetTickRateHz: number;
  actualTickRateHz: number;
  tickDriftMs: number;
  cpuPercent?: number;
  memory: {
    heapUsedMb: number;
    heapTotalMb: number;
    rssMb: number;
    externalMb?: number;
  };
  activeRooms: {
    roomId: string;
    name: string;
    clientsCount: number;
    maxClients: number;
    avgPingMs?: number;
    errorRatePct?: number;
  }[];
  totalConnections: number;
}

export interface GlobalUserRecord {
  accountId: string;
  displayName: string;
  email?: string;
  role: UserRole;
  isOwner: boolean;
  isBanned: boolean;
  isMuted: boolean;
  coins: string;
  createdAt: string;
  activeSession?: {
    tokenHash: string;
    ipHash?: string;
    lastSeenAt: string;
    socketConnected?: boolean;
  };
}

export interface ConnectedAdService {
  id: string;
  name: string;
  providerType: 'local_asset' | 'syndicate_network' | 'sponsor_feed';
  endpointUrl: string;
  status: 'healthy' | 'degraded' | 'offline';
  latencyMs: number;
  supportedPlacements: ('cinema_lantern' | 'billboard_wood' | 'saloon_table' | 'wanted_board')[];
  lastSyncAt: string;
}

export interface AdPlacementLocation {
  id: string;
  name: string;
  placementKind: 'cinema_lantern' | 'billboard_wood' | 'saloon_table' | 'wanted_board';
  inGameZone: string;
  coordinates?: { x: number; y: number; z: number };
  physicalSurface: string;
  activeCampaignCount: number;
  status: 'operational' | 'maintenance' | 'offline';
}

export interface AdMetricsSummary {
  totalCampaigns: number;
  activeCampaigns: number;
  totalImpressions: number;
  totalClicks: number;
  totalBudget: number;
  totalSpent: number;
  remainingBudget: number;
  overallCtr: string;
  burnRatePct: string;
}

export interface AdCampaignRecord {
  id: string;
  name: string;
  placement: 'cinema_lantern' | 'billboard_wood' | 'saloon_table' | 'wanted_board';
  targetLocation: string;
  adMediaUrl: string;
  status: 'active' | 'paused' | 'ended' | 'review';
  rotationWeight: number;
  impressionsCount: number;
  clicksCount: number;
  budgetTotal: number;
  budgetSpent: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAuditLogRecord {
  id: string;
  actorId: string;
  toolSource: 'worldeditor' | 'asset_manager' | 'logic_console' | 'live_ops' | 'ads_manager';
  action: string;
  targetId?: string;
  beforeState?: unknown;
  afterState?: unknown;
  createdAt: string;
}

export const DEFAULT_CONNECTED_AD_SERVICES: ConnectedAdService[] = [
  {
    id: 'srv-frontier-local',
    name: 'Frontier Local Asset Provider',
    providerType: 'local_asset',
    endpointUrl: 'https://assets.valentine.internal/ads/v1',
    status: 'healthy',
    latencyMs: 8,
    supportedPlacements: ['billboard_wood', 'saloon_table', 'wanted_board'],
    lastSyncAt: '2026-11-19T16:00:00.000Z'
  },
  {
    id: 'srv-cinema-syndicate',
    name: 'Valentine Cinema Lantern Network',
    providerType: 'syndicate_network',
    endpointUrl: 'https://lantern.theatre.syndicate.net/reels',
    status: 'healthy',
    latencyMs: 22,
    supportedPlacements: ['cinema_lantern'],
    lastSyncAt: '2026-11-19T16:15:00.000Z'
  },
  {
    id: 'srv-saloon-feed',
    name: 'Saloon Syndicate Sponsor Feed',
    providerType: 'sponsor_feed',
    endpointUrl: 'https://saloon-ads.valentine.net/api/v2',
    status: 'healthy',
    latencyMs: 15,
    supportedPlacements: ['saloon_table', 'billboard_wood'],
    lastSyncAt: '2026-11-19T16:20:00.000Z'
  }
];

export const DEFAULT_AD_PLACEMENTS: AdPlacementLocation[] = [
  {
    id: 'plc-billboard-main-st',
    name: 'Valentine Main Street Wooden Billboard',
    placementKind: 'billboard_wood',
    inGameZone: 'valentine_exterior',
    coordinates: { x: -45.2, y: 1.2, z: 12.8 },
    physicalSurface: 'Weathered Oak Planks 3.2m x 2.0m',
    activeCampaignCount: 2,
    status: 'operational'
  },
  {
    id: 'plc-station-board',
    name: 'Valentine Train Station Notice Board',
    placementKind: 'billboard_wood',
    inGameZone: 'valentine_station',
    coordinates: { x: 112.5, y: 0.8, z: -84.6 },
    physicalSurface: 'Cedar Telegraph Board 2.4m x 1.6m',
    activeCampaignCount: 1,
    status: 'operational'
  },
  {
    id: 'plc-sheriff-wanted',
    name: 'Sheriff Curtis Malloy Bounty Board',
    placementKind: 'wanted_board',
    inGameZone: 'sheriff_office_exterior',
    coordinates: { x: -12.4, y: 1.5, z: 34.1 },
    physicalSurface: 'Pine Log Wall with Brass Pins',
    activeCampaignCount: 1,
    status: 'operational'
  },
  {
    id: 'plc-cinema-screen',
    name: 'Magic Lantern Cinema Theatre Screen',
    placementKind: 'cinema_lantern',
    inGameZone: 'valentine_cinema',
    coordinates: { x: 15.0, y: 2.1, z: -40.5 },
    physicalSurface: 'Canvas Projection Screen 4.5m x 3.0m',
    activeCampaignCount: 1,
    status: 'operational'
  },
  {
    id: 'plc-saloon-tables',
    name: 'Smithfields Saloon Card & Table Displays',
    placementKind: 'saloon_table',
    inGameZone: 'smithfields_saloon',
    coordinates: { x: -28.6, y: 0.9, z: -15.4 },
    physicalSurface: 'Mahogany Table Stand & Bar Counter Cards',
    activeCampaignCount: 1,
    status: 'operational'
  }
];

export const DEFAULT_AD_CAMPAIGNS: AdCampaignRecord[] = [
  {
    id: 'camp-001',
    name: 'Valentine Gunsmith Winchester Special',
    placement: 'billboard_wood',
    targetLocation: 'valentine_all',
    adMediaUrl: '/runtime/valentine/ads/billboard_winchester.png',
    status: 'active',
    rotationWeight: 3,
    impressionsCount: 2420,
    clicksCount: 128,
    budgetTotal: 500.0,
    budgetSpent: 182.5,
    createdAt: '2026-11-15T10:00:00.000Z',
    updatedAt: '2026-11-18T18:00:00.000Z'
  },
  {
    id: 'camp-002',
    name: 'Magic Lantern: The Great Train Robbery Reel',
    placement: 'cinema_lantern',
    targetLocation: 'valentine_cinema',
    adMediaUrl: '/runtime/valentine/ads/cinema_train_robbery.png',
    status: 'active',
    rotationWeight: 2,
    impressionsCount: 1850,
    clicksCount: 96,
    budgetTotal: 750.0,
    budgetSpent: 320.0,
    createdAt: '2026-11-16T12:00:00.000Z',
    updatedAt: '2026-11-18T18:00:00.000Z'
  },
  {
    id: 'camp-003',
    name: 'Smithfields Tennessee Bourbon Reserve',
    placement: 'saloon_table',
    targetLocation: 'smithfields_saloon',
    adMediaUrl: '/runtime/valentine/ads/saloon_whiskey_card.png',
    status: 'active',
    rotationWeight: 1,
    impressionsCount: 1240,
    clicksCount: 84,
    budgetTotal: 300.0,
    budgetSpent: 140.0,
    createdAt: '2026-11-16T14:00:00.000Z',
    updatedAt: '2026-11-18T18:00:00.000Z'
  },
  {
    id: 'camp-004',
    name: 'Dead or Alive: Dutch van der Linde Gang Bounty',
    placement: 'wanted_board',
    targetLocation: 'sheriff_office_exterior',
    adMediaUrl: '/runtime/valentine/ads/wanted_dutch.png',
    status: 'active',
    rotationWeight: 2,
    impressionsCount: 3820,
    clicksCount: 312,
    budgetTotal: 1000.0,
    budgetSpent: 450.0,
    createdAt: '2026-11-17T09:00:00.000Z',
    updatedAt: '2026-11-18T18:00:00.000Z'
  }
];

export const DEFAULT_GLOBAL_USERS: GlobalUserRecord[] = [
  {
    accountId: 'usr-owner-001',
    displayName: 'Mongo Peter',
    email: 'mongo.peter@valentine.internal',
    role: 'admin',
    isOwner: true,
    isBanned: false,
    isMuted: false,
    coins: '50000',
    createdAt: '2026-11-01T08:00:00.000Z',
    activeSession: {
      tokenHash: 'tok_owner_88291aef72c',
      ipHash: 'ip_192_168_1_10',
      lastSeenAt: '2026-11-19T16:45:00.000Z',
      socketConnected: true
    }
  },
  {
    accountId: 'usr-admin-002',
    displayName: 'Deputy Malloy',
    email: 'curtis.malloy@valentine.gov',
    role: 'admin',
    isOwner: false,
    isBanned: false,
    isMuted: false,
    coins: '12500',
    createdAt: '2026-11-02T10:00:00.000Z',
    activeSession: {
      tokenHash: 'tok_deputy_3718bcde910',
      ipHash: 'ip_10_0_0_15',
      lastSeenAt: '2026-11-19T16:30:00.000Z',
      socketConnected: true
    }
  },
  {
    accountId: 'usr-gm-003',
    displayName: 'GameMaster_Sean',
    email: 'sean.gm@rdo-rpg.net',
    role: 'gamemaster',
    isOwner: false,
    isBanned: false,
    isMuted: false,
    coins: '8200',
    createdAt: '2026-11-05T14:00:00.000Z',
    activeSession: {
      tokenHash: 'tok_gm_4819cae1102',
      ipHash: 'ip_172_16_0_4',
      lastSeenAt: '2026-11-19T16:10:00.000Z',
      socketConnected: false
    }
  },
  {
    accountId: 'usr-player-004',
    displayName: 'ArthurMorgan',
    email: 'arthur@vanderlinde.gang',
    role: 'user',
    isOwner: false,
    isBanned: false,
    isMuted: false,
    coins: '3850',
    createdAt: '2026-11-10T18:00:00.000Z',
    activeSession: {
      tokenHash: 'tok_arthur_9921bba8821',
      ipHash: 'ip_84_112_23_4',
      lastSeenAt: '2026-11-19T16:40:00.000Z',
      socketConnected: true
    }
  },
  {
    accountId: 'usr-player-005',
    displayName: 'MicahBell_Troublemaker',
    email: 'micah@rat.net',
    role: 'user',
    isOwner: false,
    isBanned: true,
    isMuted: true,
    coins: '120',
    createdAt: '2026-11-12T20:00:00.000Z',
    activeSession: undefined
  }
];
