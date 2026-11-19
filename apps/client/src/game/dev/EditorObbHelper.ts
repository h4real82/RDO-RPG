import { BufferAttribute, BufferGeometry, Color, LineBasicMaterial, LineSegments } from 'three';
import type { RoomFixture } from './RoomDraft';
import { fixtureToObb3D, type Obb3D } from './ObbMath';

const VALID_COLOR = new Color('#ffc962');
const INVALID_COLOR = new Color('#ff4444');

function createUnitBoxLineGeometry(): BufferGeometry {
  const geometry = new BufferGeometry();
  // Einheitsbox von -0.5 bis +0.5 (12 Linien = 24 Vertices)
  const vertices = new Float32Array([
    // Boden (y = -0.5)
    -0.5, -0.5, -0.5,  0.5, -0.5, -0.5,
     0.5, -0.5, -0.5,  0.5, -0.5,  0.5,
     0.5, -0.5,  0.5, -0.5, -0.5,  0.5,
    -0.5, -0.5,  0.5, -0.5, -0.5, -0.5,
    // Decke (y = 0.5)
    -0.5,  0.5, -0.5,  0.5,  0.5, -0.5,
     0.5,  0.5, -0.5,  0.5,  0.5,  0.5,
     0.5,  0.5,  0.5, -0.5,  0.5,  0.5,
    -0.5,  0.5,  0.5, -0.5,  0.5, -0.5,
    // Vertikale Kanten
    -0.5, -0.5, -0.5, -0.5,  0.5, -0.5,
     0.5, -0.5, -0.5,  0.5,  0.5, -0.5,
     0.5, -0.5,  0.5,  0.5,  0.5,  0.5,
    -0.5, -0.5,  0.5, -0.5,  0.5,  0.5
  ]);
  geometry.setAttribute('position', new BufferAttribute(vertices, 3));
  return geometry;
}

export class EditorObbHelper extends LineSegments {
  private lineMaterial: LineBasicMaterial;

  constructor() {
    const geometry = createUnitBoxLineGeometry();
    const material = new LineBasicMaterial({
      color: VALID_COLOR.clone(),
      depthTest: false,
      transparent: true,
      opacity: 0.85
    });
    super(geometry, material);
    this.lineMaterial = material;
    this.renderOrder = 999;
  }

  setFromObb(obb: Obb3D, invalid = false): void {
    this.position.set(obb.center.x, obb.center.y, obb.center.z);
    this.rotation.set(0, obb.yaw, 0);
    this.scale.set(
      Math.max(0.001, obb.halfSize.x * 2),
      Math.max(0.001, obb.halfSize.y * 2),
      Math.max(0.001, obb.halfSize.z * 2)
    );
    this.lineMaterial.color.copy(invalid ? INVALID_COLOR : VALID_COLOR);
    this.visible = true;
    this.updateMatrix();
    this.updateMatrixWorld();
  }

  setFromFixture(fixture: RoomFixture, invalid = false): void {
    this.setFromObb(fixtureToObb3D(fixture), invalid);
  }

  dispose(): void {
    this.geometry.dispose();
    this.lineMaterial.dispose();
  }
}
