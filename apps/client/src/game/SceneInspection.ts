import { Mesh, Object3D, SkinnedMesh, Vector3 } from 'three';
import type { TownSimulationState } from '@rdo-rpg/shared';

export interface SceneInspectionSelection {
  id: string;
  name: string;
  assetUrl?: string;
  revisionId?: string;
  position: { x: number; y: number; z: number };
  rigged: boolean;
  hasUvs: boolean;
  clips: string[];
  materials: string[];
  provenance?: string;
  state?: string;
  route?: { x: number; z: number }[];
  attachments?: { anchor: string; role: string; offset: { x: number; y: number; z: number } }[];
  wheels?: { node: string; axis: string; radius: number }[];
}

export interface SceneInspectionPerformance {
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  frameMs: number;
}

export interface SceneInspectionOptions {
  fixedCamera?: boolean;
  onSelection(selection: SceneInspectionSelection | null): void;
  onPerformance?(metrics: SceneInspectionPerformance): void;
  onDiagnostics?(messages: string[]): void;
  onSimulation?(state: Readonly<TownSimulationState>, controls: {
    damageBuilding(id: string, amount: number): number;
    reset(): void;
    dispatchWagon(): boolean;
  }): void;
}

export function inspectionRoot(object: Object3D): Object3D | undefined {
  let current: Object3D | null = object;
  let target: Object3D | undefined;
  while (current) {
    if (!current.visible) return undefined;
    if (!target && (current.userData.sceneInspection || current.userData.placementId || current.userData.sourceAsset)) {
      target = current;
    }
    current = current.parent;
  }
  return target;
}

export function inspectSceneObject(object: Object3D, revisionId?: string): SceneInspectionSelection | null {
  const root = inspectionRoot(object);
  if (!root) return null;
  const data = root.userData.sceneInspection as Partial<SceneInspectionSelection> | undefined;
  const materials = new Set<string>();
  let rigged = false;
  let hasUvs = true;
  let foundMesh = false;
  root.traverse(node => {
    if (node instanceof SkinnedMesh) rigged = true;
    if (!(node instanceof Mesh)) return;
    foundMesh = true;
    hasUvs &&= Boolean(node.geometry.getAttribute('uv'));
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      materials.add(material.name || material.type);
    }
  });
  const { x, y, z } = root.getWorldPosition(new Vector3());
  const id = data?.id ?? root.userData.placementId ?? root.name;
  if (!id) return null;
  return {
    id, name: data?.name ?? (root.name || id), assetUrl: data?.assetUrl ?? root.userData.sourceAsset,
    position: { x, y, z }, rigged, hasUvs: foundMesh && hasUvs, clips: data?.clips ?? [],
    materials: [...materials], provenance: data?.provenance ?? root.userData.provenance,
    revisionId: data?.revisionId ?? revisionId, state: data?.state, route: data?.route,
    attachments: data?.attachments, wheels: data?.wheels,
  };
}

