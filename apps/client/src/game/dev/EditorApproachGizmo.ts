import {
  BufferGeometry,
  Color,
  ConeGeometry,
  DoubleSide,
  Group,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshBasicMaterial,
  RingGeometry,
  Vector3,
} from 'three';
import type { ApproachAnchor } from '@rdo-rpg/world-contracts';
import type { Position } from '../buildings/BuildingTypes';

export class EditorApproachGizmo extends Group {
  private ringMesh: Mesh;
  private pointerMesh: Mesh;
  private connectionLine: Line;
  private ringMaterial: MeshBasicMaterial;
  private pointerMaterial: MeshBasicMaterial;
  private lineMaterial: LineBasicMaterial;

  constructor() {
    super();
    this.name = 'editor-approach-gizmo';
    this.visible = false;
    this.renderOrder = 950;

    const cyanColor = new Color('#06b6d4');
    this.ringMaterial = new MeshBasicMaterial({
      color: cyanColor,
      side: DoubleSide,
      transparent: true,
      opacity: 0.8,
      depthTest: false,
    });

    this.pointerMaterial = new MeshBasicMaterial({
      color: new Color('#22d3ee'),
      transparent: true,
      opacity: 0.95,
      depthTest: false,
    });

    this.lineMaterial = new LineBasicMaterial({
      color: new Color('#0891b2'),
      transparent: true,
      opacity: 0.6,
      depthTest: false,
    });

    // Ring on floor level representing approach tolerance area
    const ringGeo = new RingGeometry(0.28, 0.35, 24);
    ringGeo.rotateX(-Math.PI / 2);
    this.ringMesh = new Mesh(ringGeo, this.ringMaterial);
    this.add(this.ringMesh);

    // Arrow pointer showing the facing orientation
    const coneGeo = new ConeGeometry(0.12, 0.28, 12);
    coneGeo.rotateX(Math.PI / 2);
    this.pointerMesh = new Mesh(coneGeo, this.pointerMaterial);
    this.pointerMesh.position.set(0, 0.05, 0.25);
    this.add(this.pointerMesh);

    // Connecting line from furniture center to approach anchor
    const lineGeo = new BufferGeometry().setFromPoints([
      new Vector3(0, 0, 0),
      new Vector3(0, 0, 0),
    ]);
    this.connectionLine = new Line(lineGeo, this.lineMaterial);
    this.add(this.connectionLine);
  }

  setFromAnchor(anchor: ApproachAnchor, objectPosition: Position): void {
    this.visible = true;
    this.position.set(anchor.position.x, anchor.position.y + 0.02, anchor.position.z);
    this.rotation.y = anchor.yaw ?? 0;

    // Relative vector from anchor to object center for connection line
    const relX = objectPosition.x - anchor.position.x;
    const relY = objectPosition.y - (anchor.position.y + 0.02);
    const relZ = objectPosition.z - anchor.position.z;

    // Line from local origin (0, 0, 0) in world-space rotation
    const invCos = Math.cos(-(anchor.yaw ?? 0));
    const invSin = Math.sin(-(anchor.yaw ?? 0));
    const localLineEndX = relX * invCos - relZ * invSin;
    const localLineEndZ = relX * invSin + relZ * invCos;

    const points = [
      new Vector3(0, 0.02, 0),
      new Vector3(localLineEndX, relY, localLineEndZ),
    ];
    this.connectionLine.geometry.setFromPoints(points);
  }

  hide(): void {
    this.visible = false;
  }

  dispose(): void {
    this.ringMesh.geometry.dispose();
    this.pointerMesh.geometry.dispose();
    this.connectionLine.geometry.dispose();
    this.ringMaterial.dispose();
    this.pointerMaterial.dispose();
    this.lineMaterial.dispose();
  }
}
