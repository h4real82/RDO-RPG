import { Group, Quaternion, Vector3, type Object3D } from 'three';
import { disposeObjectResources } from '../world/ResourceDisposer';

export const MOUNTED_REINS_ASSET = '/runtime/player-models/props/mounted-reins.glb';
const forward = new Vector3(0, 0, 1);
const direction = new Vector3();
const rotation = new Quaternion();

export interface MountedReinAnchors {
  left: Vector3;
  right: Vector3;
}

export class MountedReins {
  private readonly left: Object3D;
  private readonly right: Object3D;

  constructor(readonly root: Group) {
    const required = (name: string) => {
      const node = root.getObjectByName(name);
      if (!node) throw new Error(`Zügelmodell: ${name} fehlt.`);
      return node;
    };
    this.left = required('left-rein');
    this.right = required('right-rein');
    this.root.visible = false;
  }

  update(origins: MountedReinAnchors, hands: MountedReinAnchors | undefined): void {
    if (!hands) { this.root.visible = false; return; }
    this.root.visible = true;
    this.place(this.left, origins.left, hands.left);
    this.place(this.right, origins.right, hands.right);
  }

  hide(): void { this.root.visible = false; }

  dispose(): void {
    this.root.removeFromParent();
    disposeObjectResources(this.root);
  }

  private place(rein: Object3D, start: Vector3, hand: Vector3): void {
    direction.subVectors(hand, start);
    const length = Math.max(.05, direction.length());
    rotation.setFromUnitVectors(forward, direction.normalize());
    rein.position.copy(start);
    rein.quaternion.copy(rotation);
    rein.scale.set(1, 1, length);
  }
}
