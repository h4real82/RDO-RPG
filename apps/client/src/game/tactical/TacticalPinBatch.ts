import { Color, DynamicDrawUsage, InstancedMesh, Matrix4, MeshBasicMaterial, type BufferGeometry,
  type Group, type Raycaster, type Vector3 } from 'three';

export interface TacticalBatchPin {
  id: string;
  position: Vector3;
  scale: number;
  color: number;
}

export class TacticalPinBatch {
  private readonly material = new MeshBasicMaterial({ depthTest: false, depthWrite: false });
  private readonly transform = new Matrix4();
  private readonly color = new Color();
  private mesh?: InstancedMesh;
  private ids: readonly string[] = [];

  constructor(private readonly parent: Group, private readonly geometry: BufferGeometry, private readonly renderOrder: number) {}

  update(pins: readonly TacticalBatchPin[]): void {
    this.ids = pins.map(pin => pin.id);
    if (!pins.length) {
      if (this.mesh) this.mesh.count = 0;
      return;
    }
    if (!this.mesh || this.mesh.instanceMatrix.count < pins.length) {
      this.releaseMesh();
      this.mesh = new InstancedMesh(this.geometry, this.material, 2 ** Math.ceil(Math.log2(pins.length)));
      this.mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      this.mesh.frustumCulled = false;
      this.mesh.renderOrder = this.renderOrder;
      this.parent.add(this.mesh);
    }
    const mesh = this.mesh;
    mesh.count = pins.length;
    pins.forEach(({ position, scale, color }, index) => {
      mesh.setMatrixAt(index, this.transform.makeScale(scale, scale, scale).setPosition(position));
      mesh.setColorAt(index, this.color.set(color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.boundingSphere = null;
  }

  get visibleCount(): number { return this.parent.visible ? this.ids.length : 0; }

  pick(ray: Raycaster): string[] {
    if (!this.mesh?.count || !this.parent.visible) return [];
    return ray.intersectObject(this.mesh, false).flatMap(({ instanceId }) =>
      instanceId === undefined ? [] : [this.ids[instanceId]]);
  }

  dispose(): void {
    this.releaseMesh();
    this.geometry.dispose();
    this.material.dispose();
    this.ids = [];
  }

  private releaseMesh(): void {
    this.mesh?.removeFromParent();
    this.mesh?.dispose();
    this.mesh = undefined;
  }
}
