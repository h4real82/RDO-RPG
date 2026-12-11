import { BoxGeometry, Group, Mesh, MeshStandardMaterial } from 'three';

/** Seconds a full roll-up or roll-down takes. */
const ROLL_SECONDS = 0.9;

export interface ShedRollerDoorOptions {
  /** Clear opening width in room-local X. */
  width: number;
  /** Clear opening height below the lintel. */
  height: number;
  /** Room-local Z of the front wall plane. */
  frontLocalZ: number;
  /** World Y of the room floor (the room group itself sits at y = 0). */
  floorY: number;
  /** Room group world position/yaw, used to build a world-space collision proxy. */
  roomX: number;
  roomZ: number;
  roomYaw: number;
}

/**
 * Slatted roll-up garage door for the doctor-yard shed.
 *
 * A real roller shutter instead of two swinging leaves: the curtain coils up
 * under a drum housing, which clears the whole opening so the player can walk
 * in. The visible slats follow the room's local axes (they are added to the
 * room's interior group), while the collision proxy is a separate world-space
 * group so it can be added to / removed from the walk collision on demand.
 */
export class ShedRollerDoor {
  readonly group = new Group();
  readonly collider = new Group();
  private readonly curtain = new Group();
  private readonly materials: MeshStandardMaterial[] = [];
  private readonly colliderGeometry = new BoxGeometry(1, 1, 1);
  private readonly colliderMaterial = new MeshStandardMaterial({ visible: false });
  private progress = 0;
  private start = 0;
  private elapsed = 0;
  private target = 0;

  constructor(private readonly options: ShedRollerDoorOptions) {
    const { width, height, frontLocalZ, floorY } = options;
    this.group.name = 'garage-roller-door';
    this.group.userData.provenance = 'authored-gameplay';
    this.group.userData.sourceAsset = 'authored-gameplay/doctor-yard-map-shed/roller-door';

    const frameMaterial = this.material('#4b3a29', 0.75);
    const slatMaterial = this.material('#9b9184', 0.55, 0.35);
    const slatShade = this.material('#837a6d', 0.6, 0.3);

    // Drum housing above the lintel: the curtain visibly disappears into it.
    const housing = new Mesh(new BoxGeometry(width + 0.5, 0.4, 0.52), frameMaterial);
    housing.name = 'garage-roller-door-housing';
    housing.position.set(0, floorY + height + 0.2, frontLocalZ);
    this.group.add(housing);

    // Side guide rails keep the opening readable and hide the curtain edges.
    for (const side of [-1, 1]) {
      const guide = new Mesh(new BoxGeometry(0.14, height + 0.36, 0.34), frameMaterial);
      guide.name = `garage-roller-door-guide-${side}`;
      guide.position.set(side * (width / 2 + 0.07), floorY + (height + 0.36) / 2, frontLocalZ);
      this.group.add(guide);
    }

    // Curtain: slats hang downwards from the drum, so scaling the group on Y
    // coils them up into the housing.
    this.curtain.name = 'garage-roller-door-curtain';
    this.curtain.position.set(0, floorY + height, frontLocalZ);
    const slatHeight = height / 12;
    for (let index = 0; index < 12; index += 1) {
      const slat = new Mesh(new BoxGeometry(width - 0.04, slatHeight * 0.86, 0.08),
        index % 2 === 0 ? slatMaterial : slatShade);
      slat.name = `garage-roller-door-slat-${index}`;
      slat.position.set(0, -slatHeight * (index + 0.5), 0);
      this.curtain.add(slat);
    }
    this.group.add(this.curtain);

    this.buildCollider();
    this.applyProgress();
  }

  get isOpen(): boolean {
    return this.target === 1;
  }

  /** Records the wanted state; {@link update} animates towards it. */
  setOpen(open: boolean): void {
    const next = open ? 1 : 0;
    if (next === this.target) return;
    this.start = this.progress;
    this.elapsed = 0;
    this.target = next;
  }

  /** Jumps to the final pose (used when the scene is rebuilt or on first paint). */
  settle(): void {
    this.progress = this.target;
    this.start = this.target;
    this.elapsed = 0;
    this.applyProgress();
  }

  /** Smooth roll-up/roll-down that always finishes in {@link ROLL_SECONDS}. */
  update(deltaSeconds: number): void {
    if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return;
    if (this.progress === this.target) return;
    this.elapsed = Math.min(ROLL_SECONDS, this.elapsed + deltaSeconds);
    const t = this.elapsed / ROLL_SECONDS;
    const eased = t * t * (3 - 2 * t);
    this.progress = t >= 1 ? this.target : this.start + (this.target - this.start) * eased;
    this.applyProgress();
  }

  dispose(): void {
    this.group.traverse((object) => { if (object instanceof Mesh) object.geometry.dispose(); });
    this.collider.traverse((object) => { if (object instanceof Mesh) object.geometry.dispose(); });
    this.materials.forEach((material) => material.dispose());
    this.colliderGeometry.dispose();
    this.colliderMaterial.dispose();
    this.group.removeFromParent();
    this.collider.removeFromParent();
  }

  private material(color: string, roughness: number, metalness = 0): MeshStandardMaterial {
    const material = new MeshStandardMaterial({ color, roughness, metalness });
    material.userData.interiorRole = 'roller-door';
    this.materials.push(material);
    return material;
  }

  private applyProgress(): void {
    // 0 = fully closed curtain, 1 = coiled into the drum.
    this.curtain.scale.y = Math.max(0.04, 1 - this.progress * 0.96);
    this.curtain.visible = this.progress < 0.999;
  }

  /** World-space proxy matching the closed opening so walk collision stays honest. */
  private buildCollider(): void {
    const { width, height, frontLocalZ, floorY, roomX, roomZ, roomYaw } = this.options;
    this.collider.name = 'garage-roller-door-collider';
    this.collider.userData.provenance = 'authored-gameplay';
    this.collider.userData.sourceAsset = 'authored-gameplay/doctor-yard-map-shed/garage-door-collider';
    this.collider.position.set(roomX, 0, roomZ);
    this.collider.rotation.y = roomYaw;
    const mesh = new Mesh(this.colliderGeometry, this.colliderMaterial);
    mesh.name = 'garage-door-collider';
    mesh.scale.set(width, height, 0.24);
    mesh.position.set(0, floorY + height / 2, frontLocalZ);
    this.collider.add(mesh);
    this.collider.updateMatrixWorld(true);
  }
}
