import type {
  RoomCategory,
  FloorClassification,
  RoomDefinition,
} from '@rdo-rpg/world-contracts';
import type { RoomDraft } from './RoomDraft';

export const HOTEL_UPPER_ROOMS: RoomDefinition[] = [
  {
    id: 'hotel-upper-hall',
    numericId: 1,
    name: 'Flur & Treppenpodest',
    category: 'hallway' as RoomCategory,
    floorId: 'upper',
    buildingId: 'hotel',
    colorHint: '#3b82f6',
    polygon: [
      [-320.0, -775.0],
      [-314.0, -775.0],
      [-314.0, -760.0],
      [-320.0, -760.0],
    ],
  },
  {
    id: 'hotel-upper-bedroom',
    numericId: 2,
    name: 'Schlafzimmer',
    category: 'bedroom' as RoomCategory,
    floorId: 'upper',
    buildingId: 'hotel',
    colorHint: '#10b981',
    polygon: [
      [-330.0, -775.0],
      [-320.0, -775.0],
      [-320.0, -768.0],
      [-330.0, -768.0],
    ],
  },
  {
    id: 'hotel-upper-bath',
    numericId: 3,
    name: 'Badezimmer',
    category: 'bathroom' as RoomCategory,
    floorId: 'upper',
    buildingId: 'hotel',
    colorHint: '#06b6d4',
    polygon: [
      [-330.0, -768.0],
      [-324.0, -768.0],
      [-324.0, -760.0],
      [-330.0, -760.0],
    ],
  },
  {
    id: 'hotel-upper-lounge',
    numericId: 4,
    name: 'Lounge & TV-Ecke',
    category: 'lounge' as RoomCategory,
    floorId: 'upper',
    buildingId: 'hotel',
    colorHint: '#f59e0b',
    polygon: [
      [-324.0, -768.0],
      [-320.0, -768.0],
      [-320.0, -760.0],
      [-324.0, -760.0],
    ],
  },
];

export const SALOON_GROUND_ROOMS: RoomDefinition[] = [
  {
    id: 'saloon-ground-bar',
    numericId: 1,
    name: 'Thekenbereich',
    category: 'bar' as RoomCategory,
    floorId: 'ground',
    buildingId: 'saloon',
    colorHint: '#8b5cf6',
  },
  {
    id: 'saloon-ground-main',
    numericId: 2,
    name: 'Gastraum & Tische',
    category: 'dining' as RoomCategory,
    floorId: 'ground',
    buildingId: 'saloon',
    colorHint: '#ec4899',
  },
  {
    id: 'saloon-ground-back',
    numericId: 3,
    name: 'Hinterzimmer & Treppe',
    category: 'service' as RoomCategory,
    floorId: 'ground',
    buildingId: 'saloon',
    colorHint: '#64748b',
  },
];

export const HOTEL_VERANDA_ROOMS: RoomDefinition[] = [
  {
    id: 'hotel-veranda-porch',
    numericId: 1,
    name: 'Veranda & Freitreppe',
    category: 'porch' as RoomCategory,
    floorId: 'ground',
    buildingId: 'hotel',
    exteriorAreaId: 'hotel-veranda',
    colorHint: '#84cc16',
  },
];

export const HOTEL_UPPER_FIXTURE_ROOM_MAPPING: Record<string, string> = {
  // Raum 1: Flur & Treppenpodest
  'upper-room-divide-north': 'hotel-upper-hall',
  'upper-room-divide-south': 'hotel-upper-hall',
  'upper-hall-north': 'hotel-upper-hall',
  'upper-hall-center': 'hotel-upper-hall',
  'upper-hall-rug': 'hotel-upper-hall',
  'upper-hall-lamp': 'hotel-upper-hall',

  // Raum 2: Schlafzimmer
  'deluxe-room-carpet': 'hotel-upper-bedroom',
  'deluxe-nightstand': 'hotel-upper-bedroom',
  'deluxe-bedside-lamp': 'hotel-upper-bedroom',
  'deluxe-bed': 'hotel-upper-bedroom',
  'deluxe-wardrobe': 'hotel-upper-bedroom',
  'upper-bedroom-table': 'hotel-upper-bedroom',
  'upper-bedroom-chair-west': 'hotel-upper-bedroom',
  'upper-bedroom-chair-east': 'hotel-upper-bedroom',
  'hotel-upper-picture': 'hotel-upper-bedroom',
  'upper-bedroom-glassfront': 'hotel-upper-bedroom',

  // Raum 3: Bad
  'room-washstand': 'hotel-upper-bath',
  'hotel-toilet': 'hotel-upper-bath',
  'hotel-whirlpool': 'hotel-upper-bath',
  'room-mirror': 'hotel-upper-bath',
  'upper-bath-window': 'hotel-upper-bath',

  // Raum 4: Lounge
  'room-dresser': 'hotel-upper-lounge',
  'room-armchair': 'hotel-upper-lounge',
  'hotel-upper-sofa': 'hotel-upper-lounge',
  'hotel-upper-lounge-picture': 'hotel-upper-lounge',
  'hotel-lounge-tv': 'hotel-upper-lounge',
  'upper-lounge-window': 'hotel-upper-lounge',
};

export const SALOON_GROUND_FIXTURE_ROOM_MAPPING: Record<string, string> = {
  // Raum 1: Theke
  'bar-counter': 'saloon-ground-bar',
  'bar-back-shelf': 'saloon-ground-bar',
  'beer-pumps': 'saloon-ground-bar',

  // Raum 2: Gastraum
  'table-rear': 'saloon-ground-main',
  'table-center': 'saloon-ground-main',
  'table-uno': 'saloon-ground-main',
  'table-maexchen': 'saloon-ground-main',
  'saloon-piano': 'saloon-ground-main',
  'piano-rug': 'saloon-ground-main',

  // Raum 3: Hinterzimmer
  'darts-cabinet': 'saloon-ground-back',
};

export function getRoomsForLocation(buildingId: string, floorId: string): RoomDefinition[] {
  if (buildingId === 'hotel' && floorId === 'upper') {
    return HOTEL_UPPER_ROOMS;
  }
  if (buildingId === 'saloon' && floorId === 'ground') {
    return SALOON_GROUND_ROOMS;
  }
  if (buildingId === 'hotel' && floorId === 'veranda') {
    return HOTEL_VERANDA_ROOMS;
  }
  return [];
}

export function getDefaultFloorClassification(buildingId: string, floorId: string): FloorClassification {
  if (buildingId === 'hotel' && floorId === 'upper') {
    return 'hotel-guest-rooms';
  }
  if (buildingId === 'hotel' && floorId === 'ground') {
    return 'hotel-lobby';
  }
  if (buildingId === 'saloon') {
    return 'saloon-public';
  }
  if (floorId === 'veranda' || buildingId === 'exterior') {
    return 'outdoor-veranda';
  }
  return 'generic';
}

export function getDefaultRoomIdForFixture(
  fixtureId: string,
  buildingId: string,
  floorId: string
): string | undefined {
  if (buildingId === 'hotel' && floorId === 'upper') {
    return HOTEL_UPPER_FIXTURE_ROOM_MAPPING[fixtureId];
  }
  if (buildingId === 'saloon' && floorId === 'ground') {
    return SALOON_GROUND_FIXTURE_ROOM_MAPPING[fixtureId];
  }
  return undefined;
}

export function getRoomColor(numericId: number): string {
  switch (numericId) {
    case 1:
      return '#3b82f6'; // Blau
    case 2:
      return '#10b981'; // Grün
    case 3:
      return '#06b6d4'; // Cyan
    case 4:
      return '#f59e0b'; // Bernstein
    default:
      return '#94a3b8'; // Schiefergrau
  }
}

export class EditorRoomManager {
  private currentBuildingId: string;
  private currentFloorId: string;
  private floorClassification: FloorClassification;

  constructor(buildingId = 'hotel', floorId = 'upper') {
    this.currentBuildingId = buildingId;
    this.currentFloorId = floorId;
    this.floorClassification = getDefaultFloorClassification(buildingId, floorId);
  }

  setLocation(buildingId: string, floorId: string): void {
    this.currentBuildingId = buildingId;
    this.currentFloorId = floorId;
    this.floorClassification = getDefaultFloorClassification(buildingId, floorId);
  }

  getRooms(): RoomDefinition[] {
    return getRoomsForLocation(this.currentBuildingId, this.currentFloorId);
  }

  getFloorClassification(): FloorClassification {
    return this.floorClassification;
  }

  setFloorClassification(classification: FloorClassification): void {
    this.floorClassification = classification;
  }

  getRoomById(id: string): RoomDefinition | undefined {
    return this.getRooms().find(r => r.id === id);
  }

  getRoomByNumericId(numericId: number): RoomDefinition | undefined {
    return this.getRooms().find(r => r.numericId === numericId);
  }
}
