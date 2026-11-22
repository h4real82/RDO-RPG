import type { AssetCatalogItem } from '@rdo-rpg/world-contracts';
import type { Position } from '../buildings/BuildingTypes';
import type { RoomFixture } from './RoomDraft';

export const VERIFIED_ASSET_CATALOG: AssetCatalogItem[] = [
  // 1. Waschtisch (Anm. 19)
  {
    id: 'catalog:furniture:washstand',
    name: 'Historischer Waschtisch mit Marmorplatte & Becken',
    category: 'furniture',
    channels: {
      albedoUrl: '/textures/interiors/tiles_bathroom.png',
      roughnessUrl: '/textures/interiors/wood_planks.png',
    },
    preview: {
      thumbnailUrl: '/textures/interiors/tiles_bathroom.png',
      iconUrl: 'washstand',
    },
    dimensions: { x: 0.92, y: 1.1, z: 0.7 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    sourceReference: 'docs/planning/Innenraum-Fotoreferenzen-2026-10-24.md#Anm-19',
    runtimeApproved: true,
    collision: {
      kind: 'box',
      size: { x: 0.92, y: 1.1, z: 0.7 },
      walkable: false,
    },
    supportedActions: ['hotel-bath-wash'],
    tags: ['bathroom', 'washstand', 'hotel', 'sanitary'],
  },

  // 2. Whirlpool / Zinnwanne (Anm. 20)
  {
    id: 'catalog:furniture:whirlpool',
    name: 'Große Zinn-Badewanne / Whirlpool',
    category: 'furniture',
    channels: {
      albedoUrl: '/textures/interiors/wood_veranda.png',
      roughnessUrl: '/textures/interiors/wood_pine.png',
    },
    preview: {
      thumbnailUrl: '/textures/interiors/wood_veranda.png',
      iconUrl: 'whirlpool',
    },
    dimensions: { x: 1.8, y: 0.85, z: 1.8 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    sourceReference: 'docs/planning/Innenraum-Fotoreferenzen-2026-10-24.md#Anm-20',
    runtimeApproved: true,
    collision: {
      kind: 'box',
      size: { x: 1.8, y: 0.85, z: 1.8 },
      walkable: false,
    },
    supportedActions: ['hotel-whirlpool-use'],
    tags: ['bathroom', 'bath', 'whirlpool', 'luxury'],
  },

  // 3. Loungecouch (Anm. 21)
  {
    id: 'catalog:furniture:sofa-lounge',
    name: 'Polstersofa mit geschwungener Lehne (Lounge)',
    category: 'furniture',
    channels: {
      albedoUrl: '/textures/interiors/wallpaper_damask_hotel.png',
    },
    preview: {
      thumbnailUrl: '/textures/interiors/wallpaper_damask_hotel.png',
      iconUrl: 'sofa',
    },
    dimensions: { x: 2.2, y: 0.9, z: 0.9 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    sourceReference: 'docs/planning/Innenraum-Fotoreferenzen-2026-10-24.md#Anm-21',
    runtimeApproved: true,
    collision: {
      kind: 'box',
      size: { x: 2.2, y: 0.9, z: 0.9 },
      walkable: false,
    },
    supportedActions: ['hotel-upper-sofa-use'],
    tags: ['lounge', 'seating', 'sofa', 'upholstery'],
  },

  // 4. Deluxe Doppelbett (Anm. 22)
  {
    id: 'catalog:furniture:bed-deluxe',
    name: 'Deluxe Doppelbett mit gedrechselten Pfosten',
    category: 'furniture',
    channels: {
      albedoUrl: '/textures/interiors/wood_planks.png',
    },
    preview: {
      thumbnailUrl: '/textures/interiors/wood_planks.png',
      iconUrl: 'bed',
    },
    dimensions: { x: 2.0, y: 1.2, z: 2.2 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    sourceReference: 'docs/planning/Innenraum-Fotoreferenzen-2026-10-24.md#Anm-22',
    runtimeApproved: true,
    collision: {
      kind: 'box',
      size: { x: 2.0, y: 1.2, z: 2.2 },
      walkable: false,
    },
    supportedActions: ['hotel-bed-use'],
    tags: ['bedroom', 'bed', 'sleep', 'hotel'],
  },

  // 5. Basismöbel (Nachttisch, Kleiderschrank, Kommode, Sessel, Stuhl, Esstisch)
  {
    id: 'catalog:furniture:nightstand',
    name: 'Nachttisch mit Schublade & Messinggriff',
    category: 'furniture',
    channels: {},
    preview: {
      thumbnailUrl: '/textures/interiors/wood_pine.png',
      iconUrl: 'nightstand',
    },
    dimensions: { x: 0.55, y: 0.75, z: 0.55 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    runtimeApproved: true,
    collision: {
      kind: 'box',
      size: { x: 0.55, y: 0.75, z: 0.55 },
      walkable: false,
    },
    supportedActions: ['hotel-nightstand-search'],
    tags: ['bedroom', 'storage', 'nightstand'],
  },
  {
    id: 'catalog:furniture:wardrobe',
    name: 'Großer zweitüriger Kleiderschrank',
    category: 'furniture',
    channels: {},
    preview: {
      thumbnailUrl: '/textures/interiors/wood_planks.png',
      iconUrl: 'wardrobe',
    },
    dimensions: { x: 1.6, y: 2.2, z: 0.75 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    runtimeApproved: true,
    collision: {
      kind: 'box',
      size: { x: 1.6, y: 2.2, z: 0.75 },
      walkable: false,
    },
    supportedActions: ['hotel-wardrobe-open'],
    tags: ['bedroom', 'storage', 'wardrobe'],
  },
  {
    id: 'catalog:furniture:dresser',
    name: 'Schwere Vierschubladen-Kommode',
    category: 'furniture',
    channels: {},
    preview: {
      thumbnailUrl: '/textures/interiors/wood_pine.png',
      iconUrl: 'dresser',
    },
    dimensions: { x: 1.4, y: 1.0, z: 0.65 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    runtimeApproved: true,
    collision: {
      kind: 'box',
      size: { x: 1.4, y: 1.0, z: 0.65 },
      walkable: false,
    },
    supportedActions: ['hotel-tv-toggle'],
    tags: ['storage', 'dresser', 'lounge'],
  },
  {
    id: 'catalog:furniture:armchair',
    name: 'Gepolsterter Clubsessel',
    category: 'furniture',
    channels: {},
    preview: {
      thumbnailUrl: '/textures/interiors/wallpaper_damask_hotel.png',
      iconUrl: 'armchair',
    },
    dimensions: { x: 0.9, y: 0.95, z: 0.9 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    runtimeApproved: true,
    collision: {
      kind: 'box',
      size: { x: 0.9, y: 0.95, z: 0.9 },
      walkable: false,
    },
    supportedActions: ['hotel-tv-chair-use'],
    tags: ['seating', 'armchair', 'lounge'],
  },
  {
    id: 'catalog:furniture:chair-wood',
    name: 'Klassischer Holzstuhl mit Rückenlehne',
    category: 'furniture',
    channels: {},
    preview: {
      thumbnailUrl: '/textures/interiors/wood_planks.png',
      iconUrl: 'chair',
    },
    dimensions: { x: 0.55, y: 0.9, z: 0.55 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    runtimeApproved: true,
    collision: {
      kind: 'box',
      size: { x: 0.55, y: 0.9, z: 0.55 },
      walkable: false,
    },
    supportedActions: ['hotel-tv-chair-use'],
    tags: ['seating', 'chair'],
  },
  {
    id: 'catalog:furniture:table-dining',
    name: 'Esstisch / Schreibtisch aus Eichenholz',
    category: 'furniture',
    channels: {},
    preview: {
      thumbnailUrl: '/textures/interiors/wood_planks.png',
      iconUrl: 'table',
    },
    dimensions: { x: 1.8, y: 0.8, z: 1.0 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    runtimeApproved: true,
    collision: {
      kind: 'box',
      size: { x: 1.8, y: 0.8, z: 1.0 },
      walkable: false,
    },
    supportedActions: [],
    tags: ['table', 'dining', 'desk'],
  },

  // 6. Teppichvarianten (Anm. 24: 4 Varianten)
  {
    id: 'catalog:decor:rug-runner-red',
    name: 'Flurläufer Klassisch Rot mit Fransen',
    category: 'decor',
    channels: {
      albedoUrl: '/textures/interiors/rug_oriental.png',
    },
    preview: {
      thumbnailUrl: '/textures/interiors/rug_oriental.png',
      iconUrl: 'rug-runner',
    },
    dimensions: { x: 1.2, y: 0.02, z: 3.5 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    sourceReference: 'docs/planning/Innenraum-Fotoreferenzen-2026-10-24.md#Anm-24',
    runtimeApproved: true,
    collision: {
      kind: 'box',
      size: { x: 1.2, y: 0.02, z: 3.5 },
      walkable: true,
    },
    supportedActions: [],
    tags: ['rug', 'runner', 'hallway', 'carpet', 'decor'],
  },
  {
    id: 'catalog:decor:rug-runner-blue',
    name: 'Flurläufer Marineblau mit Bordüre',
    category: 'decor',
    channels: {
      albedoUrl: '/textures/interiors/rug_oriental.png',
    },
    preview: {
      thumbnailUrl: '/textures/interiors/rug_oriental.png',
      iconUrl: 'rug-runner',
    },
    dimensions: { x: 1.2, y: 0.02, z: 3.5 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    sourceReference: 'docs/planning/Innenraum-Fotoreferenzen-2026-10-24.md#Anm-24',
    runtimeApproved: true,
    collision: {
      kind: 'box',
      size: { x: 1.2, y: 0.02, z: 3.5 },
      walkable: true,
    },
    supportedActions: [],
    tags: ['rug', 'runner', 'blue', 'carpet', 'decor'],
  },
  {
    id: 'catalog:decor:rug-oval-patterned',
    name: 'Ovaler Orientteppich mit Ornamentmuster',
    category: 'decor',
    channels: {
      albedoUrl: '/textures/interiors/rug_oriental.png',
    },
    preview: {
      thumbnailUrl: '/textures/interiors/rug_oriental.png',
      iconUrl: 'rug-oval',
    },
    dimensions: { x: 2.5, y: 0.02, z: 1.8 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    sourceReference: 'docs/planning/Innenraum-Fotoreferenzen-2026-10-24.md#Anm-24',
    runtimeApproved: true,
    collision: {
      kind: 'box',
      size: { x: 2.5, y: 0.02, z: 1.8 },
      walkable: true,
    },
    supportedActions: [],
    tags: ['rug', 'oval', 'bedroom', 'carpet', 'decor'],
  },
  {
    id: 'catalog:decor:rug-rectangular-crimson',
    name: 'Großer Salon-Teppich Karminrot',
    category: 'decor',
    channels: {
      albedoUrl: '/textures/interiors/rug_oriental.png',
    },
    preview: {
      thumbnailUrl: '/textures/interiors/rug_oriental.png',
      iconUrl: 'rug-rect',
    },
    dimensions: { x: 3.0, y: 0.02, z: 2.2 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    sourceReference: 'docs/planning/Innenraum-Fotoreferenzen-2026-10-24.md#Anm-24',
    runtimeApproved: true,
    collision: {
      kind: 'box',
      size: { x: 3.0, y: 0.02, z: 2.2 },
      walkable: true,
    },
    supportedActions: [],
    tags: ['rug', 'lounge', 'large', 'carpet', 'decor'],
  },

  // 7. Bilderrahmen & Wandspiegel (Wand-Deko, Anm. 26)
  {
    id: 'catalog:decor:picture-framed-bedroom',
    name: 'Gerahmtes Landschaftsgemälde (Schlafzimmer)',
    category: 'decor',
    channels: {},
    preview: {
      thumbnailUrl: '/textures/interiors/trim_wood.png',
      iconUrl: 'picture',
    },
    dimensions: { x: 1.2, y: 0.9, z: 0.08 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    sourceReference: 'docs/planning/Innenraum-Fotoreferenzen-2026-10-24.md#Anm-26',
    runtimeApproved: true,
    collision: {
      kind: 'none',
      walkable: true,
    },
    supportedActions: ['hotel-bedroom-picture-view'],
    tags: ['picture', 'wall', 'painting', 'art', 'decor'],
  },
  {
    id: 'catalog:decor:picture-framed-lounge',
    name: 'Gerahmtes Western-Porträt (Lounge)',
    category: 'decor',
    channels: {},
    preview: {
      thumbnailUrl: '/textures/interiors/trim_wood.png',
      iconUrl: 'picture',
    },
    dimensions: { x: 1.4, y: 1.0, z: 0.08 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    sourceReference: 'docs/planning/Innenraum-Fotoreferenzen-2026-10-24.md#Anm-26',
    runtimeApproved: true,
    collision: {
      kind: 'none',
      walkable: true,
    },
    supportedActions: ['hotel-lounge-picture-view'],
    tags: ['picture', 'wall', 'portrait', 'art', 'decor'],
  },
  {
    id: 'catalog:decor:mirror-wall',
    name: 'Großer Wandspiegel mit Zierrahmen',
    category: 'decor',
    channels: {},
    preview: {
      thumbnailUrl: '/textures/interiors/trim_wood.png',
      iconUrl: 'mirror',
    },
    dimensions: { x: 0.8, y: 1.4, z: 0.08 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    sourceReference: 'docs/planning/Innenraum-Fotoreferenzen-2026-10-24.md#Anm-26',
    runtimeApproved: true,
    collision: {
      kind: 'none',
      walkable: true,
    },
    supportedActions: [],
    tags: ['mirror', 'wall', 'bathroom', 'hallway', 'decor'],
  },

  // 8. Fensterrahmen (Struktur, Wandöffnung, Anm. 26)
  {
    id: 'catalog:structure:window-frame-hall',
    name: 'Hoher Holzfensterrahmen mit Sprossen (Flur)',
    category: 'structure',
    channels: {
      albedoUrl: '/textures/interiors/wood_planks.png',
    },
    preview: {
      thumbnailUrl: '/textures/interiors/wood_planks.png',
      iconUrl: 'window',
    },
    dimensions: { x: 1.2, y: 1.8, z: 0.2 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    sourceReference: 'docs/planning/Innenraum-Fotoreferenzen-2026-10-24.md#Anm-26',
    runtimeApproved: true,
    collision: {
      kind: 'box',
      size: { x: 1.2, y: 1.8, z: 0.2 },
      walkable: false,
    },
    supportedActions: ['hotel-window-look'],
    tags: ['structure', 'window', 'opening', 'wall'],
  },
  {
    id: 'catalog:structure:window-frame-bath',
    name: 'Kompakter Badezimmer-Fensterrahmen',
    category: 'structure',
    channels: {
      albedoUrl: '/textures/interiors/wood_planks.png',
    },
    preview: {
      thumbnailUrl: '/textures/interiors/wood_planks.png',
      iconUrl: 'window',
    },
    dimensions: { x: 1.0, y: 1.5, z: 0.2 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    sourceReference: 'docs/planning/Innenraum-Fotoreferenzen-2026-10-24.md#Anm-26',
    runtimeApproved: true,
    collision: {
      kind: 'box',
      size: { x: 1.0, y: 1.5, z: 0.2 },
      walkable: false,
    },
    supportedActions: ['hotel-window-look'],
    tags: ['structure', 'window', 'bathroom', 'wall'],
  },

  // 9. Hirschkopf-Trophäe (Anm. 28)
  {
    id: 'catalog:decor:trophy-stag',
    name: 'Präparierte Hirschkopf-Jagdtrophäe mit 12-Ender-Geweih',
    category: 'decor',
    channels: {
      albedoUrl: '/textures/interiors/trim_wood.png',
    },
    preview: {
      thumbnailUrl: '/textures/interiors/trim_wood.png',
      iconUrl: 'trophy',
    },
    dimensions: { x: 0.8, y: 1.1, z: 0.6 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    sourceReference: 'docs/planning/Innenraum-Fotoreferenzen-2026-10-24.md#Anm-28',
    runtimeApproved: true,
    collision: {
      kind: 'box',
      size: { x: 0.8, y: 1.1, z: 0.6 },
      walkable: false,
    },
    supportedActions: ['hotel-trophy-inspect'],
    tags: ['trophy', 'hunting', 'stag', 'wall', 'lounge', 'decor'],
  },

  // 10. Kräuterbündel (Anm. 28)
  {
    id: 'catalog:prop:dried-herbs',
    name: 'Getrocknetes Kräuterbündel (Salbei & Thymian)',
    category: 'prop',
    channels: {},
    preview: {
      thumbnailUrl: '/textures/interiors/wood_pine.png',
      iconUrl: 'herbs',
    },
    dimensions: { x: 0.35, y: 0.8, z: 0.3 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    sourceReference: 'docs/planning/Innenraum-Fotoreferenzen-2026-10-24.md#Anm-28',
    runtimeApproved: true,
    collision: {
      kind: 'none',
      walkable: true,
    },
    supportedActions: ['hotel-herbs-inspect'],
    tags: ['herbs', 'dried', 'prop', 'nature', 'medicinal'],
  },

  // 11. Außenobjekte
  {
    id: 'catalog:prop:barrel',
    name: 'Holzfass (Regen/Vorratsfass)',
    category: 'prop',
    channels: {
      albedoUrl: '/textures/interiors/wood_pine.png',
    },
    preview: {
      thumbnailUrl: '/textures/interiors/wood_pine.png',
      iconUrl: 'barrel',
    },
    dimensions: { x: 0.65, y: 0.95, z: 0.65 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    runtimeApproved: true,
    collision: {
      kind: 'box',
      size: { x: 0.65, y: 0.95, z: 0.65 },
      walkable: false,
    },
    supportedActions: [],
    tags: ['outdoor', 'prop', 'barrel', 'wood'],
  },
  {
    id: 'catalog:prop:feed-barrel',
    name: 'Futterfass / Eimer',
    category: 'prop',
    channels: {},
    preview: {
      thumbnailUrl: '/textures/interiors/wood_pine.png',
      iconUrl: 'barrel',
    },
    dimensions: { x: 0.55, y: 0.75, z: 0.55 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    runtimeApproved: true,
    collision: {
      kind: 'box',
      size: { x: 0.55, y: 0.75, z: 0.55 },
      walkable: false,
    },
    supportedActions: [],
    tags: ['outdoor', 'prop', 'feed', 'barrel'],
  },
  {
    id: 'catalog:furniture:bench',
    name: 'Verandabank mit Holzlehne',
    category: 'furniture',
    channels: {
      albedoUrl: '/textures/interiors/wood_veranda.png',
    },
    preview: {
      thumbnailUrl: '/textures/interiors/wood_veranda.png',
      iconUrl: 'bench',
    },
    dimensions: { x: 1.8, y: 0.85, z: 0.65 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    runtimeApproved: true,
    collision: {
      kind: 'box',
      size: { x: 1.8, y: 0.85, z: 0.65 },
      walkable: false,
    },
    supportedActions: ['hotel-tv-chair-use'],
    tags: ['outdoor', 'furniture', 'bench', 'porch'],
  },
  {
    id: 'catalog:structure:railing',
    name: 'Holzgeländer mit Balustern',
    category: 'structure',
    channels: {
      albedoUrl: '/textures/interiors/wood_veranda.png',
    },
    preview: {
      thumbnailUrl: '/textures/interiors/wood_veranda.png',
      iconUrl: 'railing',
    },
    dimensions: { x: 2.5, y: 0.95, z: 0.15 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    runtimeApproved: true,
    collision: {
      kind: 'box',
      size: { x: 2.5, y: 0.95, z: 0.15 },
      walkable: false,
    },
    supportedActions: [],
    tags: ['outdoor', 'structure', 'railing', 'porch'],
  },
  {
    id: 'catalog:structure:exterior-stair',
    name: 'Außentreppe mit Handlauf',
    category: 'structure',
    channels: {
      albedoUrl: '/textures/interiors/wood_veranda.png',
    },
    preview: {
      thumbnailUrl: '/textures/interiors/wood_veranda.png',
      iconUrl: 'stairs',
    },
    dimensions: { x: 1.6, y: 1.2, z: 2.2 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    runtimeApproved: true,
    collision: {
      kind: 'box',
      size: { x: 1.6, y: 1.2, z: 2.2 },
      walkable: true,
    },
    supportedActions: [],
    tags: ['outdoor', 'structure', 'stairs'],
  },
  {
    id: 'catalog:lighting:streetlamp',
    name: 'Straßenlaterne / Öllampe',
    category: 'lighting',
    channels: {},
    preview: {
      thumbnailUrl: '/textures/interiors/trim_wood.png',
      iconUrl: 'lamp',
    },
    dimensions: { x: 0.45, y: 2.8, z: 0.45 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    runtimeApproved: true,
    collision: {
      kind: 'box',
      size: { x: 0.45, y: 2.8, z: 0.45 },
      walkable: false,
    },
    supportedActions: [],
    tags: ['outdoor', 'lighting', 'streetlamp'],
  },
  {
    id: 'catalog:structure:hitching-post',
    name: 'Anbindebalken für Pferde',
    category: 'structure',
    channels: {
      albedoUrl: '/textures/interiors/wood_pine.png',
    },
    preview: {
      thumbnailUrl: '/textures/interiors/wood_pine.png',
      iconUrl: 'hitching-post',
    },
    dimensions: { x: 2.2, y: 0.95, z: 0.35 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    runtimeApproved: true,
    collision: {
      kind: 'box',
      size: { x: 2.2, y: 0.95, z: 0.35 },
      walkable: false,
    },
    supportedActions: [],
    tags: ['outdoor', 'structure', 'horses', 'hitching-post'],
  },

  // 12. Ungeprüfte Kandidaten (runtimeApproved: false)
  {
    id: 'catalog:furniture:piano-upright',
    name: 'Saloon-Klavier / Pianola (Ungeprüft)',
    category: 'furniture',
    channels: {
      albedoUrl: '/textures/interiors/wood_planks.png',
    },
    preview: {
      thumbnailUrl: '/textures/interiors/wood_planks.png',
      iconUrl: 'piano',
    },
    dimensions: { x: 1.6, y: 1.3, z: 0.75 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    sourceReference: 'docs/planning/CandidateAssets-2026-11-14.md',
    runtimeApproved: false, // Nicht freigegeben!
    collision: {
      kind: 'box',
      size: { x: 1.6, y: 1.3, z: 0.75 },
      walkable: false,
    },
    supportedActions: [],
    tags: ['candidate', 'unverified', 'music', 'piano'],
  },
  {
    id: 'catalog:lighting:chandelier-crystal',
    name: 'Kristall-Kronleuchter Hotel (Ungeprüft)',
    category: 'lighting',
    channels: {},
    preview: {
      thumbnailUrl: '/textures/interiors/trim_wood.png',
      iconUrl: 'chandelier',
    },
    dimensions: { x: 1.2, y: 1.5, z: 1.2 },
    license: 'authored-rdo-rpg',
    origin: 'authored',
    sourceReference: 'docs/planning/CandidateAssets-2026-11-14.md',
    runtimeApproved: false, // Nicht freigegeben!
    collision: {
      kind: 'none',
      walkable: true,
    },
    supportedActions: [],
    tags: ['candidate', 'unverified', 'lighting', 'chandelier'],
  },
];

export function getApprovedCatalogItems(): AssetCatalogItem[] {
  return VERIFIED_ASSET_CATALOG.filter((item) => item.runtimeApproved);
}

const CATALOG_SLUG_ALIASES: Record<string, string> = {
  'prop_hotel_bed_double': 'catalog:furniture:bed-deluxe',
  'prop_saloon_table_round': 'catalog:furniture:table-dining',
  'prop_whirlpool_square': 'catalog:furniture:whirlpool',
  'prop_whiskey_bottle_saloon': 'catalog:prop:barrel',
  'prop_street_lantern_gas': 'catalog:lighting:streetlamp',
  'prop_hotel_washstand': 'catalog:furniture:washstand',
  'prop_hotel_sofa_lounge': 'catalog:furniture:sofa-lounge',
};

export function getCatalogItemById(id: string): AssetCatalogItem | undefined {
  const direct = VERIFIED_ASSET_CATALOG.find((item) => item.id === id);
  if (direct) return direct;
  const aliasedId = CATALOG_SLUG_ALIASES[id];
  if (aliasedId) {
    const aliased = VERIFIED_ASSET_CATALOG.find((item) => item.id === aliasedId);
    if (aliased) return aliased;
  }
  return VERIFIED_ASSET_CATALOG.find((item) => item.tags.includes(id));
}

const KIND_MAPPING: Record<string, string> = {
  'catalog:furniture:washstand': 'washstand',
  'catalog:furniture:whirlpool': 'whirlpool',
  'catalog:furniture:sofa-lounge': 'sofa',
  'catalog:furniture:bed-deluxe': 'bed-deluxe',
  'catalog:furniture:nightstand': 'dresser',
  'catalog:furniture:wardrobe': 'wardrobe',
  'catalog:furniture:dresser': 'dresser',
  'catalog:furniture:armchair': 'armchair',
  'catalog:furniture:chair-wood': 'chair',
  'catalog:furniture:table-dining': 'plain-table',
  'catalog:decor:rug-runner-red': 'rug-runner',
  'catalog:decor:rug-runner-blue': 'rug-runner',
  'catalog:decor:rug-oval-patterned': 'rug-oval',
  'catalog:decor:rug-rectangular-crimson': 'rug',
  'catalog:decor:picture-framed-bedroom': 'picture',
  'catalog:decor:picture-framed-lounge': 'picture',
  'catalog:decor:mirror-wall': 'hotel-mirror',
  'catalog:structure:window-frame-hall': 'window-frame',
  'catalog:structure:window-frame-bath': 'window-frame',
  'catalog:decor:trophy-stag': 'trophy-stag',
  'catalog:prop:dried-herbs': 'dried-herbs',
  'catalog:prop:barrel': 'barrel',
  'catalog:prop:feed-barrel': 'feed-barrel',
  'catalog:furniture:bench': 'bench',
  'catalog:structure:railing': 'railing',
  'catalog:structure:exterior-stair': 'exterior-stair',
  'catalog:lighting:streetlamp': 'streetlamp',
  'catalog:structure:hitching-post': 'hitching-post',
};

export function createFixtureFromCatalog(
  item: AssetCatalogItem,
  position: Position,
  yaw = 0,
): RoomFixture {
  const uuid = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : 'uuid-' + Math.random().toString(36).substring(2, 11);

  const kind = KIND_MAPPING[item.id] ?? (item.category === 'decor' ? 'picture' : 'plain-table');
  const isWallItem = item.category === 'decor' && item.dimensions.z < 0.15 || kind === 'window-frame' || kind === 'trophy-stag' || kind === 'dried-herbs';

  return {
    id: `entwurf-catalog-${uuid}`,
    kind,
    position: { ...position },
    size: { ...item.dimensions },
    yaw,
    color: '#8b5a2b',
    collision: item.collision.kind !== 'none',
    wallMounted: isWallItem,
    catalogId: item.id,
  };
}

export function mapFixtureToCatalogId(fixture: RoomFixture): string {
  if (fixture.catalogId) return fixture.catalogId;

  const id = fixture.id;
  const kind = fixture.kind;

  if (id.includes('wardrobe')) return 'catalog:furniture:wardrobe';
  if (id.includes('nightstand')) return 'catalog:furniture:nightstand';
  if (id.includes('dresser')) return 'catalog:furniture:dresser';
  if (id.includes('armchair')) return 'catalog:furniture:armchair';
  if (id.includes('sofa')) return 'catalog:furniture:sofa-lounge';
  if (id.includes('bed')) return 'catalog:furniture:bed-deluxe';
  if (id.includes('washstand')) return 'catalog:furniture:washstand';
  if (id.includes('whirlpool')) return 'catalog:furniture:whirlpool';
  if (id.includes('bedroom-picture') || id.includes('hotel-upper-picture')) return 'catalog:decor:picture-framed-bedroom';
  if (id.includes('lounge-picture')) return 'catalog:decor:picture-framed-lounge';
  if (id.includes('mirror')) return 'catalog:decor:mirror-wall';
  if (id.includes('trophy')) return 'catalog:decor:trophy-stag';
  if (id.includes('herbs')) return 'catalog:prop:dried-herbs';
  if (id.includes('window')) return 'catalog:structure:window-frame-hall';

  // Fallback by kind
  if (kind === 'wardrobe') return 'catalog:furniture:wardrobe';
  if (kind === 'dresser') return 'catalog:furniture:dresser';
  if (kind === 'armchair') return 'catalog:furniture:armchair';
  if (kind === 'chair') return 'catalog:furniture:chair-wood';
  if (kind === 'plain-table') return 'catalog:furniture:table-dining';
  if (kind === 'sofa') return 'catalog:furniture:sofa-lounge';
  if (kind === 'washstand') return 'catalog:furniture:washstand';
  if (kind === 'whirlpool') return 'catalog:furniture:whirlpool';
  if (kind === 'bed-deluxe') return 'catalog:furniture:bed-deluxe';
  if (kind === 'rug-runner') return 'catalog:decor:rug-runner-red';
  if (kind === 'rug-oval') return 'catalog:decor:rug-oval-patterned';
  if (kind === 'rug') return 'catalog:decor:rug-rectangular-crimson';
  if (kind === 'picture') return 'catalog:decor:picture-framed-bedroom';
  if (kind === 'hotel-mirror') return 'catalog:decor:mirror-wall';
  if (kind === 'trophy-stag') return 'catalog:decor:trophy-stag';
  if (kind === 'dried-herbs') return 'catalog:prop:dried-herbs';
  if (kind === 'window-frame') return 'catalog:structure:window-frame-hall';
  if (kind === 'barrel') return 'catalog:prop:barrel';
  if (kind === 'feed-barrel') return 'catalog:prop:feed-barrel';
  if (kind === 'bench') return 'catalog:furniture:bench';
  if (kind === 'railing') return 'catalog:structure:railing';
  if (kind === 'exterior-stair') return 'catalog:structure:exterior-stair';
  if (kind === 'streetlamp') return 'catalog:lighting:streetlamp';
  if (kind === 'hitching-post') return 'catalog:structure:hitching-post';

  return `catalog:unknown:${kind ?? 'prop'}`;
}
