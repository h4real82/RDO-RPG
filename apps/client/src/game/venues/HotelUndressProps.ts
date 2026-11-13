import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3, type Object3D } from 'three';

/**
 * Discarded clothing bundles: the jeans and the dress land on the floor while
 * the real GLB characters keep their shape and get their clothing recoloured to
 * skin by the hotel nudity tint. This keeps the "the clothes are off" beat
 * readable through the mosaic without replacing the source models.
 */
export class HotelUndressProps {
  private readonly garments = new Group();
  private readonly denim = new MeshStandardMaterial({ color: '#3d4c63', roughness: .94 });
  private readonly dress = new MeshStandardMaterial({ color: '#e9e4d6', roughness: .92 });

  constructor(private readonly scene: Object3D) {
    this.garments.name = 'hotel-garments';
    scene.add(this.garments);
  }

  /** Dropped clothing bundle: reads as "the jeans are off" through the mosaic. */
  drop(kind: 'denim' | 'skirt', at: Vector3): void {
    this.remove(kind);
    const bundle = new Group();
    bundle.name = `garment-${kind}`;
    bundle.position.copy(at);
    const material = kind === 'denim' ? this.denim : this.dress;
    const parts = kind === 'denim'
      ? [[.2, .06, .14], [.16, .05, .11], [.08, .04, .09]]
      : [[.22, .07, .16], [.15, .05, .12], [.1, .03, .08]];
    parts.forEach(([width, height, depth], index) => {
      const mesh = new Mesh(new BoxGeometry(width, height, depth), material);
      mesh.position.set((index - 1) * .07, height * .5 + .012, (index % 2 ? .05 : -.04));
      mesh.rotation.y = index * 1.1;
      bundle.add(mesh);
    });
    this.garments.add(bundle);
  }

  remove(kind: 'denim' | 'skirt'): void {
    for (const child of [...this.garments.children]) {
      if (child.name !== `garment-${kind}`) continue;
      child.removeFromParent();
      child.traverse(object => { if (object instanceof Mesh) object.geometry.dispose(); });
    }
  }

  clear(): void {
    for (const child of [...this.garments.children]) {
      child.removeFromParent();
      child.traverse(object => { if (object instanceof Mesh) object.geometry.dispose(); });
    }
  }

  dispose(): void {
    this.clear();
    this.garments.removeFromParent();
    this.denim.dispose();
    this.dress.dispose();
  }
}
