import type {
  TownSimulationState,
  PoliceOfficerState,
  ConstructionWorkerDef,
  UndertakerState
} from './types';

export const RESPAWN_INTERVAL_LADDER_MINUTES: number[] = [1, 2, 4, 8, 16, 32, 64];

export const ALL_VALENTINE_BUILDING_IDS: string[] = [
  'station',
  'val-01-aucyard-stables',
  'val-01-aucbarns-barn3',
  'val-01-aucyard-chkcoop',
  'val-01-aucyard-stable2',
  'val-01-aucbarns-barn2',
  'val-01-aucyard-shed',
  'val-01-aucyard-barn',
  'church',
  'val-07-resf-ext',
  'val-07-magic-ticketbooth',
  'val-03-stable-ext',
  'general-store',
  'val-05-res-e',
  'val-05-res-d',
  'val-07-magiclantern-ext',
  'val-03-jail-ext',
  'gunsmith',
  'bank',
  'val-freightstn',
  'law-office',
  'smithfields-saloon',
  'val-auchouse-ext',
  'val-06-auchouseb-ext',
  'val-03-default-jail',
  'hotel',
  'sheriff-house',
  'val-butcher-collapsed',
  'smithy',
  'doctor',
  'second-saloon',
  'val-05-res-a',
  'val-05-res-c',
  'shipping-stand',
  'val-05-pigpen-a',
  'main-street-map-house',
  'northwest-farm-map-shed',
  'doctor-yard-map-shed',
  'store-yard-map-shed'
];

export const DEFAULT_POLICE_OFFICERS: PoliceOfficerState[] = [
  {
    id: 'officer-malloy-sr',
    name: 'Deputy Malloy Sr.',
    badgeNumber: 'DEP-01',
    routeId: 'route-main-street',
    status: 'active',
    deathCount: 0,
    currentLadderIndex: 0,
    respawnRemainingSec: 0,
    activeServiceSecondsWithoutIncident: 0,
    peaceRadiusMeters: 40,
    position: { x: -28.0, y: 0.1, z: 12.0 }
  },
  {
    id: 'officer-miller',
    name: 'Deputy Miller',
    badgeNumber: 'DEP-02',
    routeId: 'route-station-road',
    status: 'active',
    deathCount: 0,
    currentLadderIndex: 0,
    respawnRemainingSec: 0,
    activeServiceSecondsWithoutIncident: 0,
    peaceRadiusMeters: 35,
    position: { x: -65.0, y: 0.1, z: 45.0 }
  },
  {
    id: 'officer-cooper',
    name: 'Deputy Cooper',
    badgeNumber: 'DEP-03',
    routeId: 'route-gallows-square',
    status: 'active',
    deathCount: 0,
    currentLadderIndex: 0,
    respawnRemainingSec: 0,
    activeServiceSecondsWithoutIncident: 0,
    peaceRadiusMeters: 35,
    position: { x: -10.0, y: 0.1, z: -15.0 }
  },
  {
    id: 'officer-barnes',
    name: 'Deputy Barnes',
    badgeNumber: 'DEP-04',
    routeId: 'route-outskirts-alleys',
    status: 'active',
    deathCount: 0,
    currentLadderIndex: 0,
    respawnRemainingSec: 0,
    activeServiceSecondsWithoutIncident: 0,
    peaceRadiusMeters: 35,
    position: { x: 15.0, y: 0.1, z: 30.0 }
  }
];

export const DEFAULT_CONSTRUCTION_WORKERS: ConstructionWorkerDef[] = [
  {
    id: 'worker-jack-zimmermann',
    name: 'Jack "The Hammer" Zimmermann',
    role: 'carpenter',
    assetSlug: 'worker_carpenter'
  },
  {
    id: 'worker-arthur-vance',
    name: 'Arthur Vance',
    role: 'foreman',
    assetSlug: 'worker_foreman'
  },
  {
    id: 'worker-ned-higgins',
    name: 'Ned Higgins',
    role: 'helper',
    assetSlug: 'worker_helper'
  }
];

export const DEFAULT_UNDERTAKER: UndertakerState = {
  id: 'undertaker-silas-graves',
  name: 'Silas Graves (Undertaker)',
  status: 'idle',
  activeTicketId: null
};

export function createInitialBuildingHealthMap(): Record<string, number> {
  const map: Record<string, number> = {};
  for (const id of ALL_VALENTINE_BUILDING_IDS) {
    map[id] = 100;
  }
  return map;
}

export function createInitialBuildingCleanlinessMap(): Record<string, number> {
  const map: Record<string, number> = {};
  for (const id of ALL_VALENTINE_BUILDING_IDS) {
    map[id] = 100;
  }
  return map;
}

export const DEFAULT_TOWN_SIMULATION_STATE: TownSimulationState = {
  version: 1,
  timestamp: 0,
  police: {
    protectionLevel: 100,
    officers: DEFAULT_POLICE_OFFICERS.map(o => ({ ...o, position: { ...o.position } })),
    respawnLadderMinutes: [...RESPAWN_INTERVAL_LADDER_MINUTES]
  },
  chaos: {
    chaosLevel: 0,
    penalties: {
      policePenalty: 0,
      drunkNpcPenalty: 0,
      aggressiveNpcPenalty: 0,
      specialFiguresPenalty: 0
    },
    activeSpecialFigures: []
  },
  buildings: {
    buildingHealth: createInitialBuildingHealthMap(),
    buildingCleanliness: createInitialBuildingCleanlinessMap(),
    repairQueue: [],
    repairTeam: {
      workers: DEFAULT_CONSTRUCTION_WORKERS.map(w => ({ ...w })),
      activeTicketId: null,
      workProgressSeconds: 0,
      requiredSeconds: 0,
      status: 'idle'
    }
  },
  trade: {
    tradeIndex: 100,
    deliveryWagon: {
      status: 'idle',
      currentRoute: 'station_to_general_store',
      nextDeliverySeconds: 180, // 3 minutes
      destinationShop: 'general-store',
      cargoTypes: ['groceries', 'flour', 'canned_beans']
    },
    trainDelivery: {
      status: 'waiting',
      nextTrainSeconds: 600, // 10 minutes
      unloadingDurationSeconds: 45,
      unloadingRemainingSeconds: 0,
      cargoManifest: ['whiskey_barrels', 'medicine_crates', 'contraband_chest', 'iron_tools']
    },
    prices: {
      regularGoodsMultiplier: 1.0,
      contrabandMultiplier: 2.5
    }
  },
  social: {
    socialHarmony: 100,
    venueVisitors: {
      smithfieldsSaloon: 3,
      keanesSaloon: 2,
      cinemaTent: 3
    },
    trainPassengersQueue: 0,
    drunkCount: 0,
    aggressiveCount: 0,
    aggressionThreshold: 40
  },
  cleanliness: {
    mountWasteCount: 0,
    townCleanliness: 100,
    corpseCount: 0,
    dirtyDishesCount: 0,
    verminCount: 0,
    corpseQueue: [],
    undertaker: { ...DEFAULT_UNDERTAKER }
  }
};
