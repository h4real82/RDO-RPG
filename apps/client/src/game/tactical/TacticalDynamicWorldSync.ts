import type { SessionPublication } from '@rdo-rpg/shared';
import type {
  DraftChangeSet,
  InteractionDefinition,
  ObjectPlacement,
  RoomDefinition,
  WorldManifest,
  WorldPlacement,
} from '@rdo-rpg/world-contracts';

export interface DynamicEditorObject {
  id: string;
  targetId: string;
  label: string;
  catalogId: string;
  position: { x: number; y: number; z: number };
  yaw: number;
  size: { x: number; y: number; z: number };
  roomId?: string;
  wallMounted: boolean;
  provenance: 'authored-gameplay';
  source: 'world-editor';
  syncState: 'added' | 'updated';
}

export interface DynamicRoomOverlay {
  id: string;
  targetId: string;
  buildingId?: string;
  floorId: string;
  name: string;
  category: string;
  polygon: readonly (readonly [number, number])[];
  colorHint?: string;
  doorways?: readonly { edgeIndex: number; tStart: number; tEnd: number }[];
}

export interface DynamicInteractionMarker {
  id: string;
  targetId: string;
  label: string;
  position: { x: number; y: number; z: number };
  source: 'world-editor';
}

export interface PlacementTransformDelta {
  placementId: string;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  deltaYaw: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  source: 'manifest-override';
}

export interface DynamicWorldSnapshot {
  revision: string;
  editorObjects: readonly DynamicEditorObject[];
  removedPlacementIds: ReadonlySet<string>;
  transformedPlacements: ReadonlyMap<string, PlacementTransformDelta>;
  rooms: readonly DynamicRoomOverlay[];
  interactions: readonly DynamicInteractionMarker[];
}

function stableHash(input: string): string {
  let hash = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

function placementDelta(base: WorldPlacement, effective: WorldPlacement): PlacementTransformDelta | undefined {
  const offsetX = effective.position.x - base.position.x;
  const offsetY = effective.position.y - base.position.y;
  const offsetZ = effective.position.z - base.position.z;
  const deltaYaw = effective.rotation.y - base.rotation.y;
  const scaleX = base.scale.x ? effective.scale.x / base.scale.x : 1;
  const scaleY = base.scale.y ? effective.scale.y / base.scale.y : 1;
  const scaleZ = base.scale.z ? effective.scale.z / base.scale.z : 1;
  const changed = Math.abs(offsetX) > 1e-3 || Math.abs(offsetY) > 1e-3 || Math.abs(offsetZ) > 1e-3
    || Math.abs(deltaYaw) > 1e-3
    || Math.abs(scaleX - 1) > 1e-3 || Math.abs(scaleY - 1) > 1e-3 || Math.abs(scaleZ - 1) > 1e-3;
  if (!changed) return undefined;
  return {
    placementId: effective.id,
    offsetX,
    offsetY,
    offsetZ,
    deltaYaw,
    scaleX,
    scaleY,
    scaleZ,
    source: 'manifest-override',
  };
}

function normalizeEditorObject(targetId: string, placement: ObjectPlacement, syncState: 'added' | 'updated'): DynamicEditorObject {
  const x = Number.isFinite(placement.position?.x) ? placement.position.x : 0;
  const y = Number.isFinite(placement.elevation) ? placement.elevation
    : (Number.isFinite(placement.position?.y) ? placement.position.y : 0);
  const z = Number.isFinite(placement.position?.z) ? placement.position.z : 0;
  const sx = Math.max(0.4, Math.min(40, Number.isFinite(placement.size?.x) ? placement.size.x : 1));
  const sy = Math.max(0.4, Math.min(40, Number.isFinite(placement.size?.y) ? placement.size.y : 1));
  const sz = Math.max(0.4, Math.min(40, Number.isFinite(placement.size?.z) ? placement.size.z : 1));
  const yaw = Number.isFinite(placement.yaw) ? placement.yaw : 0;
  return {
    id: placement.id,
    targetId,
    label: placement.catalogId || placement.id,
    catalogId: placement.catalogId,
    position: { x, y, z },
    yaw,
    size: { x: sx, y: sy, z: sz },
    roomId: placement.roomId,
    wallMounted: Boolean(placement.wallMounted),
    provenance: 'authored-gameplay',
    source: 'world-editor',
    syncState,
  };
}

function normalizeRoom(targetId: string, room: RoomDefinition): DynamicRoomOverlay | undefined {
  if (!Array.isArray(room.polygon) || room.polygon.length < 3) return undefined;
  return {
    id: room.id,
    targetId,
    buildingId: room.buildingId,
    floorId: room.floorId,
    name: room.name || room.id,
    category: room.category || 'generic',
    polygon: room.polygon.map(([px, pz]) => [px, pz] as const),
    colorHint: room.colorHint,
    doorways: room.doorways?.map(d => ({ edgeIndex: d.edgeIndex, tStart: d.tStart, tEnd: d.tEnd })),
  };
}

function normalizeInteraction(targetId: string, interaction: InteractionDefinition): DynamicInteractionMarker | undefined {
  const raw = interaction as unknown as {
    id?: string;
    label?: string;
    name?: string;
    position?: { x?: number; y?: number; z?: number };
    anchor?: { x?: number; y?: number; z?: number };
  };
  const pos = raw.position ?? raw.anchor;
  if (!raw.id || !pos || !Number.isFinite(pos.x) || !Number.isFinite(pos.z)) return undefined;
  return {
    id: raw.id,
    targetId,
    label: raw.label || raw.name || raw.id,
    position: { x: pos.x!, y: Number.isFinite(pos.y) ? pos.y! : 0, z: pos.z! },
    source: 'world-editor',
  };
}

function applyChangeSet(
  targetId: string,
  changes: DraftChangeSet,
  editorObjects: Map<string, DynamicEditorObject>,
  removed: Set<string>,
  rooms: Map<string, DynamicRoomOverlay>,
  interactions: Map<string, DynamicInteractionMarker>,
): void {
  const placements = changes.placements;
  if (placements) {
    for (const id of placements.removed ?? []) {
      removed.add(id);
      editorObjects.delete(id);
    }
    for (const item of placements.added ?? []) {
      removed.delete(item.id);
      editorObjects.set(item.id, normalizeEditorObject(targetId, item, 'added'));
    }
    for (const item of placements.updated ?? []) {
      removed.delete(item.id);
      editorObjects.set(item.id, normalizeEditorObject(targetId, item, 'updated'));
    }
  }
  for (const roomDef of changes.rooms?.definitions ?? []) {
    const overlay = normalizeRoom(targetId, roomDef);
    if (overlay) rooms.set(`${targetId}:${overlay.id}`, overlay);
  }
  if (changes.interactions) {
    for (const id of changes.interactions.removed ?? []) interactions.delete(id);
    for (const item of [...(changes.interactions.added ?? []), ...(changes.interactions.updated ?? [])]) {
      const marker = normalizeInteraction(targetId, item);
      if (marker) interactions.set(marker.id, marker);
    }
  }
}

/**
 * Computes a live, dynamically synced tactical overlay from the effective world manifest
 * and any published World-Editor revisions (`DraftChangeSet`). Never invents geometry
 * or mutates original manifests.
 */
export function buildDynamicWorldSnapshot(params: {
  sourceManifest?: WorldManifest;
  effectiveManifest: WorldManifest;
  publications?: ReadonlyMap<string, SessionPublication> | readonly SessionPublication[];
  liveChangeSets?: readonly { targetId: string; changes: DraftChangeSet }[];
}): DynamicWorldSnapshot {
  const { sourceManifest, effectiveManifest, publications, liveChangeSets } = params;
  const editorObjects = new Map<string, DynamicEditorObject>();
  const removedPlacementIds = new Set<string>();
  const transformedPlacements = new Map<string, PlacementTransformDelta>();
  const rooms = new Map<string, DynamicRoomOverlay>();
  const interactions = new Map<string, DynamicInteractionMarker>();

  if (sourceManifest) {
    const baseById = new Map(sourceManifest.placements.map(p => [p.id, p]));
    const effectiveById = new Map(effectiveManifest.placements.map(p => [p.id, p]));
    for (const [id, base] of baseById) {
      const eff = effectiveById.get(id);
      if (!eff) {
        removedPlacementIds.add(id);
      } else {
        const delta = placementDelta(base, eff);
        if (delta) transformedPlacements.set(id, delta);
      }
    }
  }

  const pubList: SessionPublication[] = !publications
    ? []
    : publications instanceof Map
      ? [...publications.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, p]) => p)
      : [...publications];

  for (const pub of pubList) {
    if (pub?.changes) {
      applyChangeSet(pub.targetId, pub.changes, editorObjects, removedPlacementIds, rooms, interactions);
    }
  }

  for (const live of liveChangeSets ?? []) {
    if (live?.changes) {
      applyChangeSet(live.targetId, live.changes, editorObjects, removedPlacementIds, rooms, interactions);
    }
  }

  const signature = JSON.stringify({
    v: effectiveManifest.version,
    p: pubList.map(pub => [pub.targetId, pub.id]),
    t: [...transformedPlacements.keys()].sort(),
    r: [...removedPlacementIds].sort(),
    o: [...editorObjects.values()].map(o => [o.id, o.position, o.yaw, o.size, o.syncState]).sort(),
    rm: [...rooms.keys()].sort(),
    in: [...interactions.keys()].sort(),
  });

  return {
    revision: `dyn-${stableHash(signature)}`,
    editorObjects: [...editorObjects.values()].sort((a, b) => a.id.localeCompare(b.id)),
    removedPlacementIds,
    transformedPlacements,
    rooms: [...rooms.values()].sort((a, b) => a.id.localeCompare(b.id)),
    interactions: [...interactions.values()].sort((a, b) => a.id.localeCompare(b.id)),
  };
}
