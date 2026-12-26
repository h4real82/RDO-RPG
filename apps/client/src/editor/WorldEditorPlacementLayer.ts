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
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { ObjectPlacement } from '@rdo-rpg/world-contracts';
import type { AdminAssetRecord } from '@rdo-rpg/shared';
import { disposeObjectResources } from '../game/world/ResourceDisposer';

export interface EditorPlacedObject {
  id: string;
  assetId: string;
  assetSlug: string;
  name: string;
  modelUrl: string;
  area: 'outdoor' | 'interior';
  targetKey: string; // 'outdoor' or `${buildingId}:${floorId}`
  roomId?: string;
  surface: 'ground' | 'floor' | 'wall';
  position: { x: number; y: number; z: number };
  rotationYaw: number;
  scale: number;
}

export function createPlacementId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `plc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Computes a stable yaw angle aligning a prop's +Z axis with a hit wall normal (or 0 on floors). */
export function computePlacementYawFromNormal(normal?: { x: number; y: number; z: number } | null): number {
  if (!normal) return 0;
  if (Math.abs(normal.y) > 0.7) return 0;
  return Math.atan2(normal.x, normal.z);
}

export function createPlacementRecord(params: {
  asset: Pick<AdminAssetRecord, 'id' | 'slug' | 'name' | 'modelPath'>;
  area: 'outdoor' | 'interior';
  targetKey: string;
  surface: 'ground' | 'floor' | 'wall';
  position: { x: number; y: number; z: number };
  normal?: { x: number; y: number; z: number } | null;
  roomId?: string;
  rotationYaw?: number;
  scale?: number;
}): EditorPlacedObject {
  const modelUrl = params.asset.modelPath || '';
  return {
    id: createPlacementId(),
    assetId: params.asset.id,
    assetSlug: params.asset.slug || params.asset.id,
    name: params.asset.name,
    modelUrl,
    area: params.area,
    targetKey: params.targetKey,
    roomId: params.roomId,
    surface: params.surface,
    position: {
      x: Number(params.position.x.toFixed(3)),
      y: Number(params.position.y.toFixed(3)),
      z: Number(params.position.z.toFixed(3)),
    },
    rotationYaw: params.rotationYaw ?? computePlacementYawFromNormal(params.normal),
    scale: Math.max(0.1, Math.min(10, params.scale ?? 1)),
  };
}

export function filterPlacementsForContext(
  placements: readonly EditorPlacedObject[],
  area: 'outdoor' | 'interior',
  targetKey: string
): EditorPlacedObject[] {
  return placements.filter(p => p.area === area && p.targetKey === targetKey);
}

export function toContractPlacement(p: EditorPlacedObject): ObjectPlacement {
  return {
    id: p.id,
    catalogId: p.assetSlug || p.assetId,
    position: { x: p.position.x, y: p.position.y, z: p.position.z },
    yaw: p.rotationYaw,
    size: { x: p.scale, y: p.scale, z: p.scale },
    elevation: p.position.y,
    targetId: p.targetKey,
    roomId: p.roomId,
    materialAssignments: {},
    collisionProfile: 'solid',
    wallMounted: p.surface === 'wall',
    keepOpaque: false,
    provenance: {
      source: 'authored-gameplay',
      ...(p.modelUrl ? { originalAssetPath: p.modelUrl } : {}),
    },
    classification: 'authored-gameplay',
  };
}

export function fromContractPlacement(p: ObjectPlacement): EditorPlacedObject | null {
  const area = p.targetId === 'outdoor' ? 'outdoor' : 'interior';
  const surface = p.wallMounted ? 'wall' : (area === 'outdoor' ? 'ground' : 'floor');
  const modelUrl = p.provenance?.originalAssetPath ?? '';
  return {
    id: p.id,
    assetId: p.catalogId,
    assetSlug: p.catalogId,
    name: p.catalogId,
    modelUrl,
    area,
    targetKey: p.targetId,
    roomId: p.roomId,
    surface,
    position: { ...p.position },
    rotationYaw: p.yaw ?? 0,
    scale: p.size?.x ?? 1,
  };
}

export interface WorldEditorPlacementLayer {
  readonly group: Group;
  readonly pickMeshes: Mesh[];
  sync(placements: readonly EditorPlacedObject[], selectedId: string | null): void;
  setHover(placementId: string | null): void;
  dispose(): void;
}

interface MountedPlacementEntry {
  record: EditorPlacedObject;
  wrapper: Group;
  modelHolder: Group;
  pickMesh: Mesh;
  hoverWire: LineSegments;
  selectWire: LineSegments;
  loadedUrl: string;
}

/**
 * Three.js layer instantiating approved Meshopt-compressed GLB assets with
 * grounded minY alignment, stable ObjectPlacement IDs, hover/selection wires,
 * and deterministic disposal.
 */
export function createWorldEditorPlacementLayer(layerName = 'world-editor-placements'): WorldEditorPlacementLayer {
  const group = new Group();
  group.name = layerName;

  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  const templateCache = new Map<string, Promise<Group>>();
  const entries = new Map<string, MountedPlacementEntry>();
  const pickMeshes: Mesh[] = [];
  let hoveredId: string | null = null;
  let selectedId: string | null = null;
  let disposed = false;

  const pickMat = new MeshBasicMaterial({ visible: false });
  const fallbackGeo = new BoxGeometry(0.8, 0.8, 0.8);
  const fallbackMat = new MeshBasicMaterial({ color: '#f59e0b', wireframe: true });
  const hoverEdgeMat = new LineBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.9 });
  const selectEdgeMat = new LineBasicMaterial({ color: '#2563eb', transparent: true, opacity: 1.0 });

  function loadTemplate(url: string): Promise<Group> {
    let pending = templateCache.get(url);
    if (!pending) {
      pending = loader.loadAsync(url).then(gltf => {
        const scene = gltf.scene;
        const box = new Box3().setFromObject(scene);
        if (Number.isFinite(box.min.y)) {
          scene.position.y -= box.min.y;
        }
        const normalized = new Group();
        normalized.add(scene);
        return normalized;
      });
      templateCache.set(url, pending);
    }
    return pending;
  }

  function updateWireframeBounds(entry: MountedPlacementEntry): void {
    const box = new Box3().setFromObject(entry.modelHolder);
    if (box.isEmpty()) return;
    const size = new Vector3();
    const center = new Vector3();
    box.getSize(size);
    box.getCenter(center);
    entry.wrapper.worldToLocal(center);

    const sx = Math.max(0.25, size.x);
    const sy = Math.max(0.25, size.y);
    const sz = Math.max(0.25, size.z);
    const nextGeo = new BoxGeometry(sx, sy, sz);
    const nextEdges = new EdgesGeometry(nextGeo);

    entry.pickMesh.geometry.dispose();
    entry.pickMesh.geometry = nextGeo;
    entry.pickMesh.position.copy(center);

    entry.hoverWire.geometry.dispose();
    entry.hoverWire.geometry = nextEdges;
    entry.hoverWire.position.copy(center);

    entry.selectWire.geometry = nextEdges;
    entry.selectWire.position.copy(center);
  }

  function syncPickArray(): void {
    pickMeshes.length = 0;
    for (const entry of entries.values()) {
      pickMeshes.push(entry.pickMesh);
    }
  }

  function syncWireVisibility(): void {
    for (const [id, entry] of entries) {
      entry.hoverWire.visible = id === hoveredId && id !== selectedId;
      entry.selectWire.visible = id === selectedId;
    }
  }

  function mountEntry(record: EditorPlacedObject): MountedPlacementEntry {
    const wrapper = new Group();
    wrapper.name = `placement-${record.id}`;
    const modelHolder = new Group();
    wrapper.add(modelHolder);

    // Lightweight placeholder until GLB resolves
    const placeholder = new Mesh(fallbackGeo, fallbackMat);
    placeholder.position.y = 0.4;
    modelHolder.add(placeholder);

    const boxGeo = new BoxGeometry(0.9, 0.9, 0.9);
    const edgeGeo = new EdgesGeometry(boxGeo);
    const pickMesh = new Mesh(boxGeo, pickMat);
    pickMesh.position.y = 0.45;
    pickMesh.userData.placementId = record.id;
    wrapper.add(pickMesh);

    const hoverWire = new LineSegments(edgeGeo, hoverEdgeMat);
    hoverWire.position.y = 0.45;
    hoverWire.visible = false;
    wrapper.add(hoverWire);

    const selectWire = new LineSegments(edgeGeo, selectEdgeMat);
    selectWire.position.y = 0.45;
    selectWire.visible = false;
    wrapper.add(selectWire);

    const entry: MountedPlacementEntry = {
      record: { ...record, position: { ...record.position } },
      wrapper,
      modelHolder,
      pickMesh,
      hoverWire,
      selectWire,
      loadedUrl: record.modelUrl,
    };

    wrapper.position.set(record.position.x, record.position.y, record.position.z);
    wrapper.rotation.y = record.rotationYaw;
    wrapper.scale.setScalar(record.scale);
    group.add(wrapper);
    entries.set(record.id, entry);

    if (record.modelUrl) {
      void loadTemplate(record.modelUrl)
        .then(tpl => {
          if (disposed || !entries.has(record.id)) return;
          const clone = tpl.clone(true);
          entry.modelHolder.clear();
          entry.modelHolder.add(clone);
          // Recompute bounds at unit scale in local space
          const savedScale = entry.wrapper.scale.x;
          entry.wrapper.scale.setScalar(1);
          entry.wrapper.updateMatrixWorld(true);
          updateWireframeBounds(entry);
          entry.wrapper.scale.setScalar(savedScale);
          entry.wrapper.updateMatrixWorld(true);
        })
        .catch(err => {
          console.warn(`Failed to load placement GLB ${record.modelUrl}`, err);
        });
    }

    return entry;
  }

  return {
    group,
    pickMeshes,
    sync(placements, nextSelectedId) {
      if (disposed) return;
      selectedId = nextSelectedId;
      const keep = new Set<string>();
      for (const rec of placements) {
        keep.add(rec.id);
        let entry = entries.get(rec.id);
        if (!entry || entry.loadedUrl !== rec.modelUrl) {
          if (entry) {
            group.remove(entry.wrapper);
            entry.pickMesh.geometry.dispose();
            entry.hoverWire.geometry.dispose();
            entries.delete(rec.id);
          }
          entry = mountEntry(rec);
        } else {
          entry.record = { ...rec, position: { ...rec.position } };
          entry.wrapper.position.set(rec.position.x, rec.position.y, rec.position.z);
          entry.wrapper.rotation.y = rec.rotationYaw;
          entry.wrapper.scale.setScalar(rec.scale);
        }
      }
      for (const [id, entry] of entries) {
        if (keep.has(id)) continue;
        group.remove(entry.wrapper);
        entry.pickMesh.geometry.dispose();
        entry.hoverWire.geometry.dispose();
        entries.delete(id);
      }
      syncPickArray();
      syncWireVisibility();
    },
    setHover(placementId) {
      if (hoveredId === placementId) return;
      hoveredId = placementId;
      syncWireVisibility();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const entry of entries.values()) {
        group.remove(entry.wrapper);
        entry.pickMesh.geometry.dispose();
        entry.hoverWire.geometry.dispose();
      }
      entries.clear();
      pickMeshes.length = 0;
      for (const pending of templateCache.values()) {
        void pending.then(tpl => disposeObjectResources(tpl)).catch(() => { /* noop */ });
      }
      templateCache.clear();
      pickMat.dispose();
      fallbackGeo.dispose();
      fallbackMat.dispose();
      hoverEdgeMat.dispose();
      selectEdgeMat.dispose();
      group.clear();
    },
  };
}
