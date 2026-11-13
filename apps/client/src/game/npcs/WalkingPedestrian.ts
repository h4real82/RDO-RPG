import {
  BoxGeometry,
  CircleGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SphereGeometry,
  type Material
} from 'three';
import { disposeObjectResources } from '../world/ResourceDisposer';

/**
 * Standing/walking variants for the Valentine ladies.
 *
 * The delivered Tripo source models (`interiors/hotel/hotel-lobby-woman.glb`,
 * `interiors/sheriff/anime-girl-prisoner.glb`) only exist in a seated pose and are
 * kept untouched in their rooms. A seated static mesh cannot be re-posed into a
 * walk cycle, so these pedestrians are authored gameplay geometry with a
 * procedural gait (hip/knee/shoulder swing, torso counter rotation, bob) plus a
 * blended sitting pose for boarding the barn-find.
 *
 * Provenance: authored geometry + authored palette; no claim of an original
 * walking animation asset.
 */
export type PedestrianPose = 'stand' | 'walk' | 'sit';
export type PedestrianStyle = 'dress' | 'prisoner';

export interface PedestrianPalette {
  dress: string;
  shawl: string;
  skin: string;
  hair: string;
  boots: string;
}

export const PEDESTRIAN_PALETTES: Record<PedestrianStyle, PedestrianPalette> = {
  dress: { dress: '#6f4a55', shawl: '#8b6f52', skin: '#c9a184', hair: '#3b2a22', boots: '#2b2119' },
  prisoner: { dress: '#6a6f78', shawl: '#565b63', skin: '#c08f70', hair: '#5a3a26', boots: '#2a2723' }
};

/** Hip height of the standing figure in metres (before the per-instance scale). */
export const HIP_HEIGHT = 0.92;
/** How far the hips drop when the figure sits down on a car seat. */
export const SEAT_DROP = 0.42;
const STANDING_HEIGHT = 1.78;

export interface PedestrianOptions {
  style?: PedestrianStyle;
  /** Final body height in metres. */
  height?: number;
  palette?: Partial<PedestrianPalette>;
}

export interface PedestrianState {
  pose: PedestrianPose;
  speed: number;
  gait: number;
  sitting: number;
  phase: number;
  height: number;
  provenance: 'authored-gameplay';
}

interface Rig {
  hips: Group;
  torso: Group;
  head: Group;
  shoulder: [Group, Group];
  elbow: [Group, Group];
  hip: [Group, Group];
  knee: [Group, Group];
  skirt?: Group;
}

export class WalkingPedestrian {
  readonly root = new Group();
  readonly state: PedestrianState;
  private readonly rig: Rig;
  private readonly height: number;
  private gait = 0;
  private sitting = 0;
  private phase = 0;
  private speed = 0;
  private pose: PedestrianPose = 'stand';
  private disposed = false;

  constructor(options: PedestrianOptions = {}) {
    const style = options.style ?? 'dress';
    const palette = { ...PEDESTRIAN_PALETTES[style], ...(options.palette ?? {}) };
    this.height = Number.isFinite(options.height) && (options.height ?? 0) > 0.6 ? (options.height as number) : 1.68;
    this.root.name = `pedestrian-${style}`;
    this.root.userData.classification = 'authored-gameplay';
    this.root.userData.provenance = 'authored-standing-walking-variant';
    this.root.userData.sourceSeatedModel = style === 'prisoner'
      ? 'interiors/sheriff/anime-girl-prisoner.glb'
      : 'interiors/hotel/hotel-lobby-woman.glb';
    this.rig = this.build(style, palette);
    this.root.scale.setScalar(this.height / STANDING_HEIGHT);
    this.state = {
      pose: 'stand', speed: 0, gait: 0, sitting: 0, phase: 0, height: this.height, provenance: 'authored-gameplay'
    };
  }

  /** Values other than 0 only make sense with a matching `setPose('walk')`. */
  setLocomotion(speedMetersPerSecond: number): void {
    this.speed = Number.isFinite(speedMetersPerSecond) ? Math.max(0, Math.min(4.2, speedMetersPerSecond)) : 0;
  }

  setPose(pose: PedestrianPose): void {
    this.pose = pose;
  }

  /** 0 standing, 1 fully seated. */
  get sitBlend(): number {
    return this.sitting;
  }

  update(deltaSeconds: number): void {
    if (this.disposed) return;
    const dt = Number.isFinite(deltaSeconds) ? Math.max(0, Math.min(0.1, deltaSeconds)) : 0;
    if (dt === 0) return;

    const moving = this.pose === 'walk' ? Math.max(this.speed, 1.15) : this.speed;
    const gaitTarget = this.pose === 'sit' ? 0 : moving > 0.05 ? 1 : 0;
    const sitTarget = this.pose === 'sit' ? 1 : 0;
    this.gait += (gaitTarget - this.gait) * (1 - Math.exp(-9 * dt));
    this.sitting += (sitTarget - this.sitting) * (1 - Math.exp(-8 * dt));

    // One cycle is two steps; a 1.35 m stride keeps feet and forward speed plausible.
    if (moving > 0.05) this.phase = (this.phase + dt * Math.PI * 2 * Math.min(2.6, moving / 1.35)) % (Math.PI * 2);

    const stride = Math.sin(this.phase);
    const gait = this.gait;
    const sit = this.sitting;
    const swing = 0.55 * gait;
    const bob = 0.022 * Math.abs(Math.cos(this.phase)) * gait;

    this.rig.hips.position.y = HIP_HEIGHT - SEAT_DROP * sit + bob;
    this.rig.hips.rotation.x = -0.06 * gait + 0.05 * sit;
    this.rig.torso.rotation.y = stride * 0.07 * gait;
    this.rig.torso.rotation.x = 0.05 * gait + 0.04 * sit;
    this.rig.head.rotation.y = -stride * 0.05 * gait;

    // Legs: forward swing on the leading side, knee bends on the trailing lift.
    this.rig.hip[0].rotation.x = stride * swing - 1.42 * sit;
    this.rig.hip[1].rotation.x = -stride * swing - 1.42 * sit;
    this.rig.knee[0].rotation.x = Math.max(0, Math.sin(this.phase + Math.PI * 0.5)) * 0.85 * gait + 1.42 * sit;
    this.rig.knee[1].rotation.x = Math.max(0, Math.sin(this.phase + Math.PI * 1.5)) * 0.85 * gait + 1.42 * sit;

    // Arms swing opposite to the legs and rest in the lap while seated.
    this.rig.shoulder[0].rotation.x = -stride * 0.42 * gait - 0.34 * sit;
    this.rig.shoulder[1].rotation.x = stride * 0.42 * gait - 0.34 * sit;
    this.rig.elbow[0].rotation.x = -0.16 * gait - 0.42 * sit;
    this.rig.elbow[1].rotation.x = -0.16 * gait - 0.42 * sit;
    if (this.rig.skirt) this.rig.skirt.rotation.x = -0.16 * gait - 0.72 * sit;

    this.state.pose = this.pose;
    this.state.speed = moving;
    this.state.gait = gait;
    this.state.sitting = sit;
    this.state.phase = this.phase;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    disposeObjectResources(this.root);
    this.root.clear();
    this.root.removeFromParent();
  }

  private build(style: PedestrianStyle, palette: PedestrianPalette): Rig {
    const cloth = new MeshStandardMaterial({ color: palette.dress, roughness: 0.88, metalness: 0 });
    const shawl = new MeshStandardMaterial({ color: palette.shawl, roughness: 0.92, metalness: 0 });
    const skin = new MeshStandardMaterial({ color: palette.skin, roughness: 0.78, metalness: 0 });
    const hair = new MeshStandardMaterial({ color: palette.hair, roughness: 0.95, metalness: 0 });
    const boots = new MeshStandardMaterial({ color: palette.boots, roughness: 0.85, metalness: 0 });

    const add = (
      parent: Group,
      geometry: BoxGeometry | CylinderGeometry | SphereGeometry,
      material: Material,
      x: number,
      y: number,
      z: number,
      name: string
    ): Mesh => {
      const mesh = new Mesh(geometry, material);
      mesh.name = name;
      mesh.position.set(x, y, z);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      parent.add(mesh);
      return mesh;
    };

    const hips = new Group();
    hips.name = 'pedestrian-hips';
    hips.position.y = HIP_HEIGHT;
    this.root.add(hips);

    const torso = new Group();
    torso.name = 'pedestrian-torso';
    hips.add(torso);

    add(hips, new BoxGeometry(0.30, 0.20, 0.20), cloth, 0, 0.02, 0, 'pedestrian-pelvis');
    add(torso, new BoxGeometry(0.32, 0.42, 0.19), cloth, 0, 0.23, 0, 'pedestrian-torso-mesh');
    add(torso, new BoxGeometry(0.335, 0.16, 0.205), shawl, 0, 0.33, 0, 'pedestrian-bodice');
    add(torso, new CylinderGeometry(0.052, 0.058, 0.08, 10), skin, 0, 0.47, 0, 'pedestrian-neck');

    const head = new Group();
    head.name = 'pedestrian-head';
    head.position.y = 0.47;
    torso.add(head);
    add(head, new BoxGeometry(0.175, 0.21, 0.185), skin, 0, 0.11, 0, 'pedestrian-head-mesh');
    add(head, new SphereGeometry(0.105, 12, 10), hair, 0, 0.13, -0.03, 'pedestrian-hair');
    add(head, new SphereGeometry(0.062, 10, 8), hair, 0, 0.185, -0.10, 'pedestrian-hair-bun');
    if (style === 'dress') {
      add(head, new CylinderGeometry(0.19, 0.19, 0.018, 14), shawl, 0, 0.215, 0, 'pedestrian-hat-brim');
      add(head, new CylinderGeometry(0.10, 0.115, 0.09, 14), cloth, 0, 0.26, 0, 'pedestrian-hat-crown');
    }

    const shoulder: [Group, Group] = [new Group(), new Group()];
    const elbow: [Group, Group] = [new Group(), new Group()];
    [-1, 1].forEach((side, index) => {
      const joint = shoulder[index];
      joint.name = `pedestrian-shoulder-${side < 0 ? 'left' : 'right'}`;
      joint.position.set(side * 0.185, 0.38, 0);
      torso.add(joint);
      add(joint, new BoxGeometry(0.085, 0.27, 0.09), cloth, 0, -0.135, 0, 'pedestrian-upper-arm');
      const hinge = elbow[index];
      hinge.position.y = -0.27;
      joint.add(hinge);
      add(hinge, new BoxGeometry(0.075, 0.25, 0.08), style === 'dress' ? cloth : shawl, 0, -0.125, 0, 'pedestrian-forearm');
      add(hinge, new BoxGeometry(0.07, 0.09, 0.075), skin, 0, -0.285, 0, 'pedestrian-hand');
    });

    const hipJoint: [Group, Group] = [new Group(), new Group()];
    const knee: [Group, Group] = [new Group(), new Group()];
    [-1, 1].forEach((side, index) => {
      const joint = hipJoint[index];
      joint.name = `pedestrian-hip-${side < 0 ? 'left' : 'right'}`;
      joint.position.set(side * 0.085, -0.02, 0);
      hips.add(joint);
      add(joint, new BoxGeometry(0.115, 0.42, 0.135), style === 'dress' ? boots : shawl, 0, -0.21, 0, 'pedestrian-thigh');
      const hinge = knee[index];
      hinge.position.y = -0.42;
      joint.add(hinge);
      add(hinge, new BoxGeometry(0.10, 0.40, 0.115), style === 'dress' ? boots : cloth, 0, -0.20, 0, 'pedestrian-shin');
      add(hinge, new BoxGeometry(0.10, 0.10, 0.21), boots, 0, -0.39, 0.045, 'pedestrian-boot');
    });

    let skirt: Group | undefined;
    if (style === 'dress') {
      skirt = new Group();
      skirt.name = 'pedestrian-skirt';
      skirt.position.y = -0.04;
      hips.add(skirt);
      add(skirt, new CylinderGeometry(0.175, 0.30, 0.52, 14, 1, true), cloth, 0, -0.24, 0, 'pedestrian-skirt-mesh');
    }

    const shadow = new Mesh(
      new CircleGeometry(0.30, 18),
      new MeshBasicMaterial({ color: '#1d150e', transparent: true, opacity: 0.22, depthWrite: false })
    );
    shadow.name = 'pedestrian-ground-shadow';
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.012;
    this.root.add(shadow);

    return { hips, torso, head, shoulder, elbow, hip: hipJoint, knee, skirt };
  }
}
