import {
  Box3,
  BoxGeometry,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from 'three';
import { BUILDINGS } from '../game/buildings/BuildingRegistry';
import type { BuildingDefinition, FloorDefinition } from '../game/buildings/BuildingTypes';
import { toWorld } from '../game/buildings/RoomTransform';

export interface EditorBuildingRecord {
  id: string;
  name: string;
  floorCount: number;
  floors: FloorDefinition[];
  definition: BuildingDefinition;
  center: Vector3; // world-space OBB center
  size: Vector3;   // local (unrotated) OBB dimensions
  yaw: number;     // building rotation around Y matching RoomTransform.toWorld
  bounds: Box3;    // world-space fallback bounds (for camera/search)
  minFloorY: number;
}

export interface BuildingPickLayer {
  readonly group: Group;
  readonly pickMeshes: Mesh[];
  readonly records: EditorBuildingRecord[];
  readonly byId: Map<string, EditorBuildingRecord>;
  setHover(buildingId: string | null): void;
  setSelected(buildingId: string | null): void;
  dispose(): void;
}

/**
 * Computes an oriented bounding box (OBB) aligned with the building's true yaw
 * from BuildingRegistry / RoomTransform so selection wireframes run flush along
 * the real building walls instead of appearing twisted in world axes.
 */
function computeBuildingObb(building: BuildingDefinition): {
  bounds: Box3;
  center: Vector3;
  size: Vector3;
  yaw: number;
  minFloorY: number;
} | null {
  if (!building.floors.length) return null;
  const primaryLayout = building.floors[0].layout;
  const yaw = primaryLayout.yaw ?? 0;

  let minLX = Infinity;
  let maxLX = -Infinity;
  let minLZ = Infinity;
  let maxLZ = -Infinity;
  let minFloorY = Infinity;
  let maxTopY = -Infinity;
  const worldBounds = new Box3();

  for (const floor of building.floors) {
    const layout = floor.layout;
    const wallH = layout.wallHeight ?? 3.0;
    minFloorY = Math.min(minFloorY, layout.floorY);
    maxTopY = Math.max(maxTopY, layout.floorY + wallH);

    const points = layout.footprint && layout.footprint.length >= 3
      ? layout.footprint
      : [
          { x: layout.x - layout.width / 2, z: layout.z - layout.depth / 2 },
          { x: layout.x + layout.width / 2, z: layout.z - layout.depth / 2 },
          { x: layout.x + layout.width / 2, z: layout.z + layout.depth / 2 },
          { x: layout.x - layout.width / 2, z: layout.z + layout.depth / 2 },
        ];

    for (const pt of points) {
      // Track bounds in the building's unrotated room frame (relative to primaryLayout center)
      minLX = Math.min(minLX, pt.x);
      maxLX = Math.max(maxLX, pt.x);
      minLZ = Math.min(minLZ, pt.z);
      maxLZ = Math.max(maxLZ, pt.z);

      const worldPt = toWorld(layout, { x: pt.x, y: layout.floorY, z: pt.z });
      worldBounds.expandByPoint(new Vector3(worldPt.x, layout.floorY, worldPt.z));
      worldBounds.expandByPoint(new Vector3(worldPt.x, layout.floorY + wallH, worldPt.z));
    }
  }

  if (!Number.isFinite(minLX) || worldBounds.isEmpty()) return null;

  const padTopY = Math.max(maxTopY + 1.4, minFloorY + 3.4);
  const padMinY = minFloorY - 0.3;
  const size = new Vector3(
    Math.max(1, maxLX - minLX),
    Math.max(2, padTopY - padMinY),
    Math.max(1, maxLZ - minLZ)
  );
  const localCenter = {
    x: (minLX + maxLX) / 2,
    y: (padMinY + padTopY) / 2,
    z: (minLZ + maxLZ) / 2,
  };
  const rotatedCenter = toWorld(primaryLayout, localCenter);
  const center = new Vector3(rotatedCenter.x, rotatedCenter.y, rotatedCenter.z);

  worldBounds.max.y = Math.max(worldBounds.max.y, padTopY);
  worldBounds.min.y = Math.min(worldBounds.min.y, padMinY);

  return { bounds: worldBounds, center, size, yaw, minFloorY };
}

/** Builds metadata records for all playable buildings in BuildingRegistry (Single Source of Truth). */
export function collectEditorBuildings(definitions: readonly BuildingDefinition[] = BUILDINGS.playable): EditorBuildingRecord[] {
  const records: EditorBuildingRecord[] = [];
  for (const def of definitions) {
    const info = computeBuildingObb(def);
    if (!info) continue;
    records.push({
      id: def.id,
      name: def.name,
      floorCount: def.floors.length,
      floors: def.floors,
      definition: def,
      center: info.center,
      size: info.size,
      yaw: info.yaw,
      bounds: info.bounds,
      minFloorY: info.minFloorY,
    });
  }
  return records;
}

/** Creates oriented invisible raycast pick volumes + aligned hover/selected wireframes for every building. */
export function createBuildingPickLayer(records: readonly EditorBuildingRecord[] = collectEditorBuildings()): BuildingPickLayer {
  const group = new Group();
  group.name = 'world-editor-building-picks';
  const pickMeshes: Mesh[] = [];
  const byId = new Map<string, EditorBuildingRecord>();
  const hoverBoxes = new Map<string, LineSegments>();
  const selectBoxes = new Map<string, LineSegments>();

  const pickMat = new MeshBasicMaterial({ visible: false });
  const hoverEdgeMat = new LineBasicMaterial({ color: '#93c5fd', transparent: true, opacity: 0.9 });
  const selectEdgeMat = new LineBasicMaterial({ color: '#1d4ed8', transparent: true, opacity: 1.0 });
  const hoverFillMat = new MeshBasicMaterial({
    color: '#60a5fa',
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
  });
  const selectFillMat = new MeshBasicMaterial({
    color: '#2563eb',
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  const hoverFills = new Map<string, Mesh>();
  const selectFills = new Map<string, Mesh>();

  for (const rec of records) {
    byId.set(rec.id, rec);
    const geo = new BoxGeometry(rec.size.x, rec.size.y, rec.size.z);
    const mesh = new Mesh(geo, pickMat);
    mesh.position.copy(rec.center);
    mesh.rotation.y = rec.yaw;
    mesh.userData.buildingId = rec.id;
    group.add(mesh);
    pickMeshes.push(mesh);

    const edges = new EdgesGeometry(geo);
    const hoverWire = new LineSegments(edges, hoverEdgeMat);
    hoverWire.position.copy(rec.center);
    hoverWire.rotation.y = rec.yaw;
    hoverWire.visible = false;
    group.add(hoverWire);
    hoverBoxes.set(rec.id, hoverWire);

    const hoverFill = new Mesh(geo, hoverFillMat);
    hoverFill.position.copy(rec.center);
    hoverFill.rotation.y = rec.yaw;
    hoverFill.visible = false;
    hoverFill.renderOrder = 2;
    group.add(hoverFill);
    hoverFills.set(rec.id, hoverFill);

    const selectWire = new LineSegments(edges, selectEdgeMat);
    selectWire.position.copy(rec.center);
    selectWire.rotation.y = rec.yaw;
    selectWire.visible = false;
    group.add(selectWire);
    selectBoxes.set(rec.id, selectWire);

    const selectFill = new Mesh(geo, selectFillMat);
    selectFill.position.copy(rec.center);
    selectFill.rotation.y = rec.yaw;
    selectFill.visible = false;
    selectFill.renderOrder = 2;
    group.add(selectFill);
    selectFills.set(rec.id, selectFill);
  }

  let hoveredId: string | null = null;
  let selectedId: string | null = null;

  const syncVisibility = () => {
    for (const [id, wire] of hoverBoxes) {
      const show = id === hoveredId && id !== selectedId;
      wire.visible = show;
      const fill = hoverFills.get(id);
      if (fill) fill.visible = show;
    }
    for (const [id, wire] of selectBoxes) {
      const show = id === selectedId;
      wire.visible = show;
      const fill = selectFills.get(id);
      if (fill) fill.visible = show;
    }
  };

  return {
    group,
    pickMeshes,
    records: [...records],
    byId,
    setHover(buildingId) {
      if (hoveredId === buildingId) return;
      hoveredId = buildingId;
      syncVisibility();
    },
    setSelected(buildingId) {
      if (selectedId === buildingId) return;
      selectedId = buildingId;
      syncVisibility();
    },
    dispose() {
      const disposedGeos = new Set<object>();
      for (const mesh of pickMeshes) {
        if (!disposedGeos.has(mesh.geometry)) {
          disposedGeos.add(mesh.geometry);
          mesh.geometry.dispose();
        }
      }
      for (const wire of hoverBoxes.values()) {
        if (!disposedGeos.has(wire.geometry)) {
          disposedGeos.add(wire.geometry);
          wire.geometry.dispose();
        }
      }
      pickMat.dispose();
      hoverEdgeMat.dispose();
      selectEdgeMat.dispose();
      hoverFillMat.dispose();
      selectFillMat.dispose();
      group.clear();
    },
  };
}
