import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  Plane,
  Raycaster,
  SphereGeometry,
  TorusGeometry,
  Vector3
} from 'three';
import type { Position } from '../buildings/BuildingTypes';
import { canMoveFixture, canResizeFixture, canRotateFixture, type RoomFixture } from './RoomDraft';

export type GizmoMode = 'transform' | 'rotate';

export type GizmoHandleType =
  | 'yaw'
  | 'elevation'
  | 'scale-0'
  | 'scale-1'
  | 'scale-2'
  | 'scale-3'
  | 'rotate-0'
  | 'rotate-1'
  | 'rotate-2'
  | 'rotate-3';

export interface GizmoDragState {
  handleType: GizmoHandleType;
  startRayPoint: Vector3;
  initialPosition: Position;
  initialYaw: number;
  initialSize: Position;
}

export class TransformGizmo extends Group {
  private mode: GizmoMode = 'transform';

  private yawGroup: Group;
  private yawRing: Mesh;
  private yawPointer: Mesh;
  private elevationGroup: Group;
  private elevationCone: Mesh;
  private elevationShaft: Mesh;
  private scaleGroup: Group;
  private scaleHandles: Mesh[] = [];
  private rotateGroup: Group;
  private rotateHandles: Mesh[] = [];

  private yawMaterial: MeshBasicMaterial;
  private elevationMaterial: MeshBasicMaterial;
  private scaleMaterial: MeshBasicMaterial;
  private rotateMaterial: MeshBasicMaterial;
  private activeMaterial: MeshBasicMaterial;

  private activeHandle: GizmoHandleType | null = null;
  private currentFixture: RoomFixture | null = null;
  private dragPlane = new Plane();
  private planeIntersect = new Vector3();

  constructor() {
    super();
    this.name = 'editor-transform-gizmo';
    this.renderOrder = 1000;

    // Materialien
    this.yawMaterial = new MeshBasicMaterial({ color: new Color('#3b82f6'), depthTest: false, transparent: true, opacity: 0.9 });
    this.elevationMaterial = new MeshBasicMaterial({ color: new Color('#10b981'), depthTest: false, transparent: true, opacity: 0.9 });
    this.scaleMaterial = new MeshBasicMaterial({ color: new Color('#f59e0b'), depthTest: false, transparent: true, opacity: 0.9 });
    this.rotateMaterial = new MeshBasicMaterial({ color: new Color('#eab308'), depthTest: false, transparent: true, opacity: 0.95 });
    this.activeMaterial = new MeshBasicMaterial({ color: new Color('#ffffff'), depthTest: false, transparent: true, opacity: 1.0 });

    // Yaw Ring (Torus im XZ-Raum + Richtungszeiger)
    this.yawGroup = new Group();
    this.yawGroup.name = 'gizmo-yaw-group';
    const torusGeom = new TorusGeometry(1.2, 0.035, 8, 32);
    torusGeom.rotateX(Math.PI / 2);
    this.yawRing = new Mesh(torusGeom, this.yawMaterial);
    this.yawRing.name = 'gizmo-yaw-ring';
    this.yawRing.userData.handleType = 'yaw';

    const pointerGeom = new ConeGeometry(0.12, 0.3, 12);
    pointerGeom.rotateX(Math.PI / 2);
    pointerGeom.translate(0, 0, 1.35);
    this.yawPointer = new Mesh(pointerGeom, this.yawMaterial);
    this.yawPointer.name = 'gizmo-yaw-pointer';
    this.yawPointer.userData.handleType = 'yaw';

    this.yawGroup.add(this.yawRing, this.yawPointer);
    this.add(this.yawGroup);

    // Elevations-Pfeil (oben entlang +Y)
    this.elevationGroup = new Group();
    this.elevationGroup.name = 'gizmo-elevation-group';
    const shaftGeom = new CylinderGeometry(0.025, 0.025, 0.5, 8);
    shaftGeom.translate(0, 0.25, 0);
    this.elevationShaft = new Mesh(shaftGeom, this.elevationMaterial);
    this.elevationShaft.name = 'gizmo-elevation-shaft';
    this.elevationShaft.userData.handleType = 'elevation';

    const coneGeom = new ConeGeometry(0.1, 0.25, 12);
    coneGeom.translate(0, 0.6, 0);
    this.elevationCone = new Mesh(coneGeom, this.elevationMaterial);
    this.elevationCone.name = 'gizmo-elevation-cone';
    this.elevationCone.userData.handleType = 'elevation';

    this.elevationGroup.add(this.elevationShaft, this.elevationCone);
    this.add(this.elevationGroup);

    // Skalierungs-Handles (4 Ecken: Boxen)
    this.scaleGroup = new Group();
    this.scaleGroup.name = 'gizmo-scale-group';
    const handleGeom = new BoxGeometry(0.12, 0.12, 0.12);
    for (let i = 0; i < 4; i++) {
      const handle = new Mesh(handleGeom.clone(), this.scaleMaterial);
      const handleType: GizmoHandleType = `scale-${i}` as GizmoHandleType;
      handle.name = `gizmo-${handleType}`;
      handle.userData.handleType = handleType;
      handle.userData.cornerIndex = i;
      this.scaleHandles.push(handle);
      this.scaleGroup.add(handle);
    }
    this.add(this.scaleGroup);

    // Rotations-Handles (4 Ecken: Sphären im Rotate-Modus)
    this.rotateGroup = new Group();
    this.rotateGroup.name = 'gizmo-rotate-group';
    const sphereGeom = new SphereGeometry(0.14, 16, 16);
    for (let i = 0; i < 4; i++) {
      const sphere = new Mesh(sphereGeom.clone(), this.rotateMaterial);
      const handleType: GizmoHandleType = `rotate-${i}` as GizmoHandleType;
      sphere.name = `gizmo-${handleType}`;
      sphere.userData.handleType = handleType;
      sphere.userData.cornerIndex = i;
      this.rotateHandles.push(sphere);
      this.rotateGroup.add(sphere);
    }
    this.rotateGroup.visible = false;
    this.add(this.rotateGroup);

    this.visible = false;
  }

  getMode(): GizmoMode {
    return this.mode;
  }

  setMode(mode: GizmoMode): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.updateTransform();
  }

  toggleMode(): GizmoMode {
    this.mode = this.mode === 'transform' ? 'rotate' : 'transform';
    this.updateTransform();
    return this.mode;
  }

  private currentWorldPosition?: Position;
  private currentWorldYaw?: number;

  attachFixture(fixture: RoomFixture, worldPosition?: Position, worldYaw?: number): void {
    this.currentFixture = fixture;
    this.currentWorldPosition = worldPosition;
    this.currentWorldYaw = worldYaw;
    this.visible = true;
    this.updateTransform(worldPosition, worldYaw);
  }

  detachFixture(): void {
    this.currentFixture = null;
    this.currentWorldPosition = undefined;
    this.currentWorldYaw = undefined;
    this.visible = false;
    this.activeHandle = null;
  }

  updateTransform(worldPosition = this.currentWorldPosition, worldYaw = this.currentWorldYaw): void {
    if (!this.currentFixture) return;
    this.currentWorldPosition = worldPosition;
    this.currentWorldYaw = worldYaw;
    const fixture = this.currentFixture;
    const halfY = fixture.size.y / 2;
    const pos = worldPosition ?? fixture.position;
    const centerY = pos.y + halfY;
    this.position.set(pos.x, centerY, pos.z);

    const yaw = worldYaw ?? (fixture.yaw ?? 0);
    this.rotation.set(0, yaw, 0);

    // Yaw Ring Sichtbarkeit und Dimension
    const radius = Math.max(0.6, Math.hypot(fixture.size.x, fixture.size.z) / 2 + 0.35);
    const ringScale = radius / 1.2;
    this.yawGroup.scale.set(ringScale, 1, ringScale);
    this.yawGroup.position.set(0, -halfY + 0.05, 0); // Knapp über dem Boden
    this.yawGroup.visible = canRotateFixture(fixture);

    // Elevation Pfeil
    this.elevationGroup.position.set(0, halfY + 0.1, 0);
    this.elevationGroup.visible = canMoveFixture(fixture);

    // Eckkoordinaten
    const hx = fixture.size.x / 2;
    const hz = fixture.size.z / 2;
    const cornerOffsets = [
      { x: hx, z: hz },
      { x: -hx, z: hz },
      { x: -hx, z: -hz },
      { x: hx, z: -hz }
    ];

    for (let i = 0; i < 4; i++) {
      this.scaleHandles[i].position.set(cornerOffsets[i].x, 0, cornerOffsets[i].z);
      this.rotateHandles[i].position.set(cornerOffsets[i].x, 0, cornerOffsets[i].z);
    }

    // Modus-Steuerung
    if (this.mode === 'rotate') {
      this.scaleGroup.visible = false;
      this.rotateGroup.visible = canRotateFixture(fixture);
    } else {
      this.scaleGroup.visible = canResizeFixture(fixture) || canMoveFixture(fixture);
      this.rotateGroup.visible = false;
    }
  }

  /**
   * Prüft Raycast gegen alle sichtbaren Gizmo-Komponenten.
   */
  intersectRay(raycaster: Raycaster): { handleType: GizmoHandleType; point: Vector3 } | null {
    if (!this.visible || !this.currentFixture) return null;

    const candidates: Mesh[] = [];
    if (this.yawGroup.visible) {
      candidates.push(this.yawRing, this.yawPointer);
    }
    if (this.elevationGroup.visible) {
      candidates.push(this.elevationCone, this.elevationShaft);
    }
    if (this.mode === 'transform' && this.scaleGroup.visible) {
      candidates.push(...this.scaleHandles);
    }
    if (this.mode === 'rotate' && this.rotateGroup.visible) {
      candidates.push(...this.rotateHandles);
    }

    const hits = raycaster.intersectObjects(candidates, false);
    if (!hits.length) return null;

    const first = hits[0];
    const handleType = first.object.userData.handleType as GizmoHandleType;
    if (!handleType) return null;

    return { handleType, point: first.point };
  }

  startDrag(handleType: GizmoHandleType, raycaster: Raycaster, cameraPosition: Vector3): GizmoDragState | null {
    if (!this.currentFixture) return null;
    this.activeHandle = handleType;

    // Bestimme Hilfsebene für Projektion
    if (handleType === 'yaw' || handleType.startsWith('scale') || handleType.startsWith('rotate')) {
      // Horizontale Ebene bei Gizmo-Position
      this.dragPlane.setFromNormalAndCoplanarPoint(new Vector3(0, 1, 0), this.position);
    } else if (handleType === 'elevation') {
      // Vertikale Ebene senkrecht zur Kamera-Blickrichtung
      const normal = new Vector3()
        .subVectors(cameraPosition, this.position);
      normal.y = 0;
      normal.normalize();
      if (normal.lengthSq() < 0.001) normal.set(0, 0, 1);
      this.dragPlane.setFromNormalAndCoplanarPoint(normal, this.position);
    }

    const hit = raycaster.ray.intersectPlane(this.dragPlane, this.planeIntersect);
    const startPoint = hit ? hit.clone() : this.position.clone();

    // Visuelles Feedback
    this.setHandleMaterial(handleType, this.activeMaterial);

    const pos = this.currentWorldPosition ?? this.currentFixture.position;
    const yaw = this.currentWorldYaw ?? (this.currentFixture.yaw ?? 0);
    return {
      handleType,
      startRayPoint: startPoint,
      initialPosition: { ...pos },
      initialYaw: yaw,
      initialSize: { ...this.currentFixture.size }
    };
  }

  updateDrag(drag: GizmoDragState, raycaster: Raycaster, snap = true): Partial<{ position: Position; yaw: number; size: Position }> | null {
    const hit = raycaster.ray.intersectPlane(this.dragPlane, this.planeIntersect);
    if (!hit) return null;

    if (drag.handleType === 'yaw' || drag.handleType.startsWith('rotate')) {
      // Berechne Drehwinkel im XZ-Raum bezogen auf Gizmo-Zentrum
      const startAngle = Math.atan2(drag.startRayPoint.x - this.position.x, drag.startRayPoint.z - this.position.z);
      const currentAngle = Math.atan2(hit.x - this.position.x, hit.z - this.position.z);
      const deltaYaw = currentAngle - startAngle;

      let nextYaw = drag.initialYaw + deltaYaw;
      if (snap) {
        // 15-Grad-Snapping (Math.PI / 12)
        const step = Math.PI / 12;
        nextYaw = Math.round(nextYaw / step) * step;
      }
      return { yaw: nextYaw };
    }

    if (drag.handleType === 'elevation') {
      const deltaY = hit.y - drag.startRayPoint.y;
      let nextY = drag.initialPosition.y + deltaY;
      if (snap) {
        // 5cm Snapping
        nextY = Math.round(nextY * 20) / 20;
      }
      return {
        position: {
          x: drag.initialPosition.x,
          y: nextY,
          z: drag.initialPosition.z
        }
      };
    }

    if (drag.handleType.startsWith('scale')) {
      // Berechne Abstand vom Zentrum
      const startDist = Math.hypot(drag.startRayPoint.x - this.position.x, drag.startRayPoint.z - this.position.z);
      const currentDist = Math.hypot(hit.x - this.position.x, hit.z - this.position.z);
      const factor = Math.max(0.2, currentDist / Math.max(0.01, startDist));

      let nextSizeX = drag.initialSize.x * factor;
      let nextSizeZ = drag.initialSize.z * factor;

      if (snap) {
        // 5cm Snapping
        nextSizeX = Math.max(0.1, Math.round(nextSizeX * 20) / 20);
        nextSizeZ = Math.max(0.1, Math.round(nextSizeZ * 20) / 20);
      }

      return {
        size: {
          x: nextSizeX,
          y: drag.initialSize.y,
          z: nextSizeZ
        }
      };
    }

    return null;
  }

  endDrag(): void {
    if (this.activeHandle) {
      this.resetHandleMaterials();
      this.activeHandle = null;
    }
  }

  private setHandleMaterial(handleType: GizmoHandleType, material: MeshBasicMaterial): void {
    if (handleType === 'yaw') {
      this.yawRing.material = material;
      this.yawPointer.material = material;
    } else if (handleType === 'elevation') {
      this.elevationCone.material = material;
      this.elevationShaft.material = material;
    } else if (handleType.startsWith('scale')) {
      const idx = Number(handleType.split('-')[1]);
      if (this.scaleHandles[idx]) this.scaleHandles[idx].material = material;
    } else if (handleType.startsWith('rotate')) {
      const idx = Number(handleType.split('-')[1]);
      if (this.rotateHandles[idx]) this.rotateHandles[idx].material = material;
    }
  }

  private resetHandleMaterials(): void {
    this.yawRing.material = this.yawMaterial;
    this.yawPointer.material = this.yawMaterial;
    this.elevationCone.material = this.elevationMaterial;
    this.elevationShaft.material = this.elevationMaterial;
    for (const h of this.scaleHandles) h.material = this.scaleMaterial;
    for (const h of this.rotateHandles) h.material = this.rotateMaterial;
  }

  dispose(): void {
    this.yawRing.geometry.dispose();
    this.yawPointer.geometry.dispose();
    this.elevationCone.geometry.dispose();
    this.elevationShaft.geometry.dispose();
    for (const h of this.scaleHandles) h.geometry.dispose();
    for (const h of this.rotateHandles) h.geometry.dispose();

    this.yawMaterial.dispose();
    this.elevationMaterial.dispose();
    this.scaleMaterial.dispose();
    this.rotateMaterial.dispose();
    this.activeMaterial.dispose();
  }
}
