import { BUILDINGS } from '../buildings/BuildingRegistry';
import type { BuildingDefinition, FloorDefinition, RoomLayout } from '../buildings/BuildingTypes';
import { draftFor, type RoomDraft } from './RoomDraft';
import { getDefaultFloorClassification, getDefaultRoomIdForFixture } from './EditorRooms';

export interface EditorLocation {
  buildingId: string;
  floorId: string;
  exteriorAreaId?: string;
}

export function getEditorStorageKey(buildingId: string, floorId: string): string {
  return `rdo-world-editor-draft-${buildingId}-${floorId}`;
}

export function getLegacyStorageKeys(buildingId: string, floorId: string): string[] {
  return [
    `rdo-room-editor-${buildingId}-${floorId}-v4`,
    `rdo-room-editor-${buildingId}-${floorId}`,
  ];
}

const HOTEL_VERANDA_LAYOUT: RoomLayout = {
  key: 'hotel-veranda',
  placementId: 'hotel-veranda',
  frontDirection: 1,
  x: -312.0,
  floorY: 117.1,
  z: -768.0,
  width: 8.15,
  depth: 2.85,
  doorX: -312.0,
  doorWidth: 1.2,
  rampStart: -769.5,
  rampLow: 116.3,
  front: -768.0,
  porch: {
    x: -312.0,
    z: -768.0,
    width: 8.15,
    depth: 2.85,
    solidDeck: true,
    stairs: [
      {
        id: 'veranda-main-stair',
        from: { x: -312.0, y: 116.3, z: -770.0 },
        to: { x: -312.0, y: 117.1, z: -768.5 },
        width: 1.6,
        role: 'connector',
      },
    ],
  },
  fixtures: [
    {
      id: 'veranda-bench-1',
      kind: 'bench',
      position: { x: -314.5, y: 117.1, z: -768.0 },
      size: { x: 1.8, y: 0.85, z: 0.65 },
      yaw: 0,
      color: '#5c4033',
      collision: true,
      roomId: 'hotel-veranda-porch',
    },
    {
      id: 'veranda-barrel-1',
      kind: 'barrel',
      position: { x: -309.5, y: 117.1, z: -768.0 },
      size: { x: 0.65, y: 0.95, z: 0.65 },
      yaw: 0,
      color: '#8b5a2b',
      collision: true,
      roomId: 'hotel-veranda-porch',
    },
  ],
};

const HOTEL_VERANDA_FLOOR: FloorDefinition = {
  id: 'veranda',
  label: 'Außenbereich: Hotel-Veranda',
  layout: HOTEL_VERANDA_LAYOUT,
};

export class EditorNavigation {
  private currentBuildingId: string;
  private currentFloorId: string;
  private currentExteriorAreaId?: string;

  constructor(initialLocation: EditorLocation = { buildingId: 'hotel', floorId: 'upper' }) {
    this.currentBuildingId = initialLocation.buildingId;
    this.currentFloorId = initialLocation.floorId;
    this.currentExteriorAreaId = initialLocation.exteriorAreaId;
  }

  getCurrentLocation(): EditorLocation {
    return {
      buildingId: this.currentBuildingId,
      floorId: this.currentFloorId,
      exteriorAreaId: this.currentExteriorAreaId,
    };
  }

  getStorageKey(): string {
    return getEditorStorageKey(this.currentBuildingId, this.currentFloorId);
  }

  saveDraft(draft: RoomDraft): void {
    try {
      const key = getEditorStorageKey(this.currentBuildingId, this.currentFloorId);
      localStorage.setItem(key, JSON.stringify(draft));
    } catch (error) {
      console.warn('Entwurf konnte nicht in localStorage gespeichert werden:', error);
    }
  }

  loadDraft(building: BuildingDefinition, floorId: string): RoomDraft {
    const primaryKey = getEditorStorageKey(building.id, floorId);
    const legacyKeys = getLegacyStorageKeys(building.id, floorId);
    const candidateKeys = [primaryKey, ...legacyKeys];

    for (const key of candidateKeys) {
      try {
        const saved = localStorage.getItem(key);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (
            parsed &&
            parsed.schemaVersion === 1 &&
            parsed.buildingId === building.id &&
            parsed.floorId === floorId
          ) {
            // Migration: Fehlende Raum-Kategorisierung oder Room-Ids anreichern
            let migrated = false;
            if (!parsed.floorClassification) {
              parsed.floorClassification = getDefaultFloorClassification(building.id, floorId);
              migrated = true;
            }

            // Wenn es aus einem Legacy-Key stammt, unter dem neuen Key abspeichern
            if (key !== primaryKey || migrated) {
              try {
                localStorage.setItem(primaryKey, JSON.stringify(parsed));
              } catch {
                // Ignore storage write error
              }
            }

            return parsed;
          }
        }
      } catch {
        // Ignoriere defekte lokale Stände
      }
    }

    return draftFor(building, floorId);
  }

  getAvailableBuildings(): Array<{ id: string; label: string }> {
    const list: Array<{ id: string; label: string }> = [];
    if (BUILDINGS.byId.has('hotel')) {
      list.push({ id: 'hotel', label: 'Saints Hotel' });
    }
    if (BUILDINGS.byId.has('smithfields-saloon')) {
      list.push({ id: 'smithfields-saloon', label: 'Smithfield’s Saloon' });
    }
    return list;
  }

  getAvailableFloors(buildingId = this.currentBuildingId): Array<{ id: string; label: string }> {
    const building = BUILDINGS.byId.get(buildingId);
    if (!building) return [];

    const floors = building.floors.map(floor => ({
      id: floor.id,
      label: floor.label || floor.id,
    }));

    if (buildingId === 'hotel') {
      floors.push({
        id: 'veranda',
        label: 'Außenbereich: Hotel-Veranda',
      });
    }

    return floors;
  }

  switchLocation(
    buildingId: string,
    floorId: string,
    onBeforeSwitch?: () => void
  ): {
    building: BuildingDefinition;
    floor: FloorDefinition;
    draft: RoomDraft;
  } {
    const rawBuilding = BUILDINGS.byId.get(buildingId);
    if (!rawBuilding) throw new Error(`Gebäude nicht gefunden: ${buildingId}`);

    // Klone das Building-Objekt, falls wir virtuelle Floors anhängen
    let building = rawBuilding;
    let floor = rawBuilding.floors.find(f => f.id === floorId);

    if (!floor && buildingId === 'hotel' && floorId === 'veranda') {
      floor = HOTEL_VERANDA_FLOOR;
      building = {
        ...rawBuilding,
        floors: [...rawBuilding.floors, HOTEL_VERANDA_FLOOR],
      };
    }

    if (!floor) throw new Error(`Stockwerk nicht gefunden: ${floorId}`);

    // Rufe Cleanup vor dem Umschalten auf
    if (onBeforeSwitch) {
      try {
        onBeforeSwitch();
      } catch (error) {
        console.warn('Fehler bei Cleanup vor Stockwerkwechsel:', error);
      }
    }

    this.currentBuildingId = buildingId;
    this.currentFloorId = floorId;
    this.currentExteriorAreaId = floorId === 'veranda' ? 'hotel-veranda' : undefined;

    const draft = this.loadDraft(building, floorId);
    return { building, floor, draft };
  }
}
