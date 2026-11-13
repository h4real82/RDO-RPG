import { CanvasTexture, DoubleSide, Group, Mesh, MeshStandardMaterial, PlaneGeometry, Vector3, type Object3D } from 'three';

/** Draws a small 1899-style dollar bill into a canvas texture. */
function makeBillTexture(): { material: MeshStandardMaterial; map?: CanvasTexture } {
  const material = new MeshStandardMaterial({ color: '#ffffff', roughness: .82, metalness: 0,
    side: DoubleSide, emissive: '#1a2410', emissiveIntensity: .35 });
  if (typeof document === 'undefined') return { material };
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const context = canvas.getContext('2d');
  if (!context) return { material };
  context.fillStyle = '#4a6b2a';
  context.fillRect(0, 0, 128, 64);
  context.fillStyle = '#2f4518';
  context.fillRect(3, 3, 122, 58);
  context.fillStyle = '#f1e7c9';
  context.fillRect(9, 9, 110, 46);
  context.fillStyle = '#4a6b2a';
  context.beginPath();
  context.arc(64, 32, 15, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = '#f1e7c9';
  context.font = 'bold 11px Georgia';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText('$10', 64, 32);
  context.fillStyle = '#2f4518';
  context.font = 'bold 9px Georgia';
  context.fillText('$10', 17, 14);
  context.fillText('$10', 111, 52);
  context.fillText('VALENTINE', 64, 56);
  const map = new CanvasTexture(canvas);
  map.anisotropy = 4;
  material.map = map;
  return { material, map };
}

/** Banknotes thrown onto the mattress after the private scene. */
export class HotelMoneyThrow {
  private readonly notes: { mesh: Mesh; from: Vector3; to: Vector3; delay: number; spin: number }[] = [];
  private readonly geometry = new PlaneGeometry(.24, .12);
  private readonly material: MeshStandardMaterial;
  private readonly map?: CanvasTexture;
  private readonly position = new Vector3();

  private readonly layer = new Group();

  constructor(scene: Object3D, floor?: Object3D) {
    this.layer.name = 'hotel-banknotes';
    scene.add(this.layer);
    // Keep the world-space throw anchors and inherit the floor's visibility.
    floor?.attach(this.layer);
    const bill = makeBillTexture();
    this.material = bill.material;
    this.map = bill.map;
  }

  throwFrom(from: Vector3, targets: readonly Vector3[]): void {
    this.clear();
    for (const [index, to] of targets.entries()) {
      const mesh = new Mesh(this.geometry, this.material);
      mesh.name = 'hotel-banknote';
      mesh.position.copy(from);
      this.layer.add(mesh);
      this.notes.push({ mesh, from: from.clone(), to: to.clone(), delay: index * .06, spin: index * .8 });
    }
  }

  /** progress 0..1 of the whole throw; each note flutters and lands flat. */
  update(progress: number): void {
    for (const note of this.notes) {
      const local = Math.max(0, Math.min(1, (progress - note.delay) / Math.max(.001, 1 - note.delay)));
      this.position.copy(note.from).lerp(note.to, local);
      this.position.y += Math.sin(Math.PI * local) * .45;
      note.mesh.position.copy(this.position);
      if (local >= 1) {
        note.mesh.rotation.set(-Math.PI / 2, 0, note.spin * .3);
      } else {
        note.mesh.rotation.set(-Math.PI / 2 * local, Math.PI * 2 * local, note.spin * Math.sin(Math.PI * local));
      }
    }
  }

  clear(): void {
    for (const note of this.notes) note.mesh.removeFromParent();
    this.notes.length = 0;
  }

  dispose(): void {
    this.clear();
    this.layer.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
    this.map?.dispose();
  }
}
