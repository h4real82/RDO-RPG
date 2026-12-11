import {
  BufferGeometry,
  Color,
  ConeGeometry,
  DoubleSide,
  Group,
  Line,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  Plane,
  Raycaster,
  RingGeometry,
  SphereGeometry,
  Vector3
} from 'three';
import type { Position } from '../buildings/BuildingTypes';
import type { RoomFixture } from './RoomDraft';

export interface InteractionZoneData {
  radius: number;
  yaw: number;
  actionType: string;
  centerOffset?: { x: number; z: number };
}

export type ZoneHandleType = 'zone-radius' | 'zone-yaw';

export interface ZoneDragState {
  handleType: ZoneHandleType;
  startRayPoint: Vector3;
  initialRadius: number;
  initialYaw: number;
}

export class EditorInteractionZoneGizmo extends Group {
  private discMesh: Mesh;
  private ringMesh: Mesh;
  private radiusHandle: Mesh;
  private pointerMesh: Mesh;
  private connectionLine: Line;

  private discMaterial: MeshBasicMaterial;
  private ringMaterial: MeshBasicMaterial;
  private handleMaterial: MeshBasicMaterial;
  private pointerMaterial: MeshBasicMaterial;
  private lineMaterial: LineBasicMaterial;
  private activeMaterial: MeshBasicMaterial;

  private currentFixture: RoomFixture | null = null;
  private zoneData: InteractionZoneData = {
    radius: 1.2,
    yaw: 0,
    actionType: 'use',
    centerOffset: { x: 0, z: 0 }
  };

  private dragPlane = new Plane(new Vector3(0, 1, 0), 0);
  private planeIntersect = new Vector3();
  private activeHandle: ZoneHandleType | null = null;

  constructor() {
    super();
    this.name = 'editor-interaction-zone-gizmo';
    this.renderOrder = 960;
    this.visible = false;

    // Materials
    this.discMaterial = new MeshBasicMaterial({
      color: new Color('#06b6d4'),
      transparent: true,
      opacity: 0.18,
      depthTest: false,
      side: DoubleSide
    });

    this.ringMaterial = new MeshBasicMaterial({
      color: new Color('#22d3ee'),
      transparent: true,
      opacity: 0.85,
      depthTest: false,
      side: DoubleSide
    });

    this.handleMaterial = new MeshBasicMaterial({
      color: new Color('#facc15'),
      transparent: true,
      opacity: 0.95,
      depthTest: false
    });

    this.pointerMaterial = new MeshBasicMaterial({
      color: new Color('#38bdf8'),
      transparent: true,
      opacity: 0.95,
      depthTest: false
    });

    this.lineMaterial = new LineBasicMaterial({
      color: new Color('#0891b2'),
      transparent: true,
      opacity: 0.6,
      depthTest: false
    });

    this.activeMaterial = new MeshBasicMaterial({
      color: new Color('#ffffff'),
      depthTest: false
    });

    // Filled Disc
    const discGeo = new RingGeometry(0.01, 1.2, 32);
    discGeo.rotateX(-Math.PI / 2);
    this.discMesh = new Mesh(discGeo, this.discMaterial);
    this.add(this.discMesh);

    // Outer Ring
    const ringGeo = new RingGeometry(1.15, 1.2, 32);
    ringGeo.rotateX(-Math.PI / 2);
    this.ringMesh = new Mesh(ringGeo, this.ringMaterial);
    this.add(this.ringMesh);

    // Draggable Radius Handle on perimeter
    const handleGeo = new SphereGeometry(0.12, 16, 16);
    this.radiusHandle = new Mesh(handleGeo, this.handleMaterial);
    this.radiusHandle.position.set(1.2, 0.05, 0);
    this.radiusHandle.userData.handleType = 'zone-radius';
    this.add(this.radiusHandle);

    // Directional Pointer Arrow
    const coneGeo = new ConeGeometry(0.14, 0.35, 16);
    coneGeo.rotateX(Math.PI / 2);
    this.pointerMesh = new Mesh(coneGeo, this.pointerMaterial);
    this.pointerMesh.position.set(0, 0.05, 1.3);
    this.pointerMesh.userData.handleType = 'zone-yaw';
    this.add(this.pointerMesh);

    // Center connecting line
    const lineGeo = new BufferGeometry().setFromPoints([
      new Vector3(0, 0, 0),
      new Vector3(0, 0, 0)
    ]);
    this.connectionLine = new Line(lineGeo, this.lineMaterial);
    this.add(this.connectionLine);
  }

  attachFixture(fixture: RoomFixture, floorY: number, customZone?: Partial<InteractionZoneData>, worldPosition?: Position): void {
    this.currentFixture = fixture;
    this.dragPlane.set(new Vector3(0, 1, 0), -floorY);

    if (customZone) {
      this.zoneData = {
        radius: customZone.radius ?? 1.2,
        yaw: customZone.yaw ?? (fixture.yaw ?? 0),
        actionType: customZone.actionType ?? 'use',
        centerOffset: customZone.centerOffset ?? { x: 0, z: 0 }
      };
    } else {
      // Standard-Berechnung abhängig von Objektgröße
      const defaultRadius = Math.max(0.7, Math.hypot(fixture.size.x, fixture.size.z) / 2 + 0.4);
      this.zoneData = {
        radius: Math.round(defaultRadius * 10) / 10,
        yaw: fixture.yaw ?? 0,
        actionType: 'use',
        centerOffset: { x: 0, z: 0 }
      };
    }

    this.visible = true;
    if (worldPosition) {
      this.position.set(worldPosition.x, floorY + 0.02, worldPosition.z);
    }
    this.updateGeometry(floorY);
  }

  detach(): void {
    this.currentFixture = null;
    this.visible = false;
    this.activeHandle = null;
  }

  getZoneData(): InteractionZoneData {
    return { ...this.zoneData };
  }

  updateGeometry(floorY = this.position.y): void {
    if (!this.currentFixture) return;

    const fixture = this.currentFixture;
    const offset = this.zoneData.centerOffset ?? { x: 0, z: 0 };
    const centerX = fixture.position.x + offset.x;
    const centerZ = fixture.position.z + offset.z;

    this.position.set(centerX, floorY + 0.02, centerZ);
    this.rotation.y = this.zoneData.yaw;

    const r = Math.max(0.4, Math.min(4.0, this.zoneData.radius));

    // Update disc & ring scale
    this.discMesh.scale.set(r / 1.2, 1, r / 1.2);
    this.ringMesh.scale.set(r / 1.2, 1, r / 1.2);

    // Position radius handle
    this.radiusHandle.position.set(r, 0.05, 0);

    // Position pointer arrow
    this.pointerMesh.position.set(0, 0.05, r + 0.15);

    // Connection line to fixture center
    const relX = fixture.position.x - centerX;
    const relZ = fixture.position.z - centerZ;
    this.connectionLine.geometry.setFromPoints([
      new Vector3(0, 0.01, 0),
      new Vector3(relX, 0.01, relZ)
    ]);
  }

  intersectRay(raycaster: Raycaster): { handleType: ZoneHandleType; point: Vector3 } | null {
    if (!this.visible || !this.currentFixture) return null;

    const candidates = [this.radiusHandle, this.pointerMesh];
    const hits = raycaster.intersectObjects(candidates, false);
    if (!hits.length) return null;

    const first = hits[0];
    const handleType = first.object.userData.handleType as ZoneHandleType;
    if (!handleType) return null;

    return { handleType, point: first.point };
  }

  startDrag(handleType: ZoneHandleType, raycaster: Raycaster): ZoneDragState | null {
    if (!this.currentFixture) return null;
    this.activeHandle = handleType;

    const hit = raycaster.ray.intersectPlane(this.dragPlane, this.planeIntersect);
    const startPoint = hit ? hit.clone() : this.position.clone();

    if (handleType === 'zone-radius') {
      this.radiusHandle.material = this.activeMaterial;
    } else if (handleType === 'zone-yaw') {
      this.pointerMesh.material = this.activeMaterial;
    }

    return {
      handleType,
      startRayPoint: startPoint,
      initialRadius: this.zoneData.radius,
      initialYaw: this.zoneData.yaw
    };
  }

  updateDrag(drag: ZoneDragState, raycaster: Raycaster, snap = true): Partial<InteractionZoneData> | null {
    const hit = raycaster.ray.intersectPlane(this.dragPlane, this.planeIntersect);
    if (!hit) return null;

    if (drag.handleType === 'zone-radius') {
      const dist = Math.hypot(hit.x - this.position.x, hit.z - this.position.z);
      let nextR = Math.max(0.4, Math.min(4.0, dist));
      if (snap) {
        nextR = Math.round(nextR * 10) / 10;
      }
      this.zoneData.radius = nextR;
      this.updateGeometry(this.position.y);
      return { radius: nextR };
    }

    if (drag.handleType === 'zone-yaw') {
      const angle = Math.atan2(hit.x - this.position.x, hit.z - this.position.z);
      let nextYaw = angle;
      if (snap) {
        const step = Math.PI / 12; // 15 Grad
        nextYaw = Math.round(nextYaw / step) * step;
      }
      this.zoneData.yaw = nextYaw;
      this.updateGeometry(this.position.y);
      return { yaw: nextYaw };
    }

    return null;
  }

  endDrag(): void {
    this.radiusHandle.material = this.handleMaterial;
    this.pointerMesh.material = this.pointerMaterial;
    this.activeHandle = null;
  }

  dispose(): void {
    this.discMesh.geometry.dispose();
    this.ringMesh.geometry.dispose();
    this.radiusHandle.geometry.dispose();
    this.pointerMesh.geometry.dispose();
    this.connectionLine.geometry.dispose();

    this.discMaterial.dispose();
    this.ringMaterial.dispose();
    this.handleMaterial.dispose();
    this.pointerMaterial.dispose();
    this.lineMaterial.dispose();
    this.activeMaterial.dispose();
  }
}
