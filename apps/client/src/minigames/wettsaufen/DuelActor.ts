import { Bone, Euler, Group, MathUtils, Quaternion, Vector3 } from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CowboyAvatar } from '../../game/player/CowboyAvatar';
import type { DrunkardState } from './WettsaufenRules';

type Outcome = 'perfect' | 'good' | 'miss';
interface Joints { upper: Bone; lower: Bone; hand: Bone; head: Bone; spine: Bone }

export class DuelActor {
  readonly avatar: CowboyAvatar;
  readonly vessel = new Group();
  private readonly rest = new Map<Bone, Quaternion>();
  private readonly shoulder = new Vector3();
  private readonly elbow = new Vector3();
  private readonly wrist = new Vector3();
  private readonly target = new Vector3();
  private readonly direction = new Vector3();
  private readonly bend = new Vector3();
  private readonly origin = new Vector3();
  private readonly from = new Vector3();
  private readonly to = new Vector3();
  private readonly rotation = new Quaternion();
  private readonly parentRotation = new Quaternion();
  private readonly vesselRotation = new Euler();
  private readonly mouth = new Vector3();
  private readonly table = new Vector3();
  private readonly lifted = new Vector3();
  private readonly grip = new Vector3();
  private readonly fingerDirection = new Vector3();
  private readonly fingerJoints: { bone: Bone; next: Bone }[] = [];
  private middleFinger?: Bone;
  private joints?: Joints;
  private sipStarted = -10;
  private quality: Outcome = 'good';
  private intensity = 0;
  private collapse = 0;
  private state: DrunkardState = { name: '', energy: 100, intoxication: 0, drinksConsumed: 0 };

  constructor(loader: GLTFLoader, url: string, private readonly x: number, private readonly yaw: number,
    private readonly rig: { prepare?: (actor: Group) => void; mouthHeight?: number } = {}) {
    this.avatar = new CowboyAvatar(async () => {
      const model = (await loader.loadAsync(url)).scene;
      rig.prepare?.(model);
      return model;
    });
    this.avatar.setPosition({ x, y: 0, z: 0 });
    this.avatar.root.rotation.y = yaw;
    this.table.set(x - .22, .99, .47);
    this.vessel.position.copy(this.table);
    void this.avatar.ready.then(() => {
      const joint = (name: string) => {
        let match: Bone | undefined;
        this.avatar.root.traverse(node => {
          if (node instanceof Bone && node.name.replace(/^mixamorig:?/i, '').split('_')[0] === name) match = node;
        });
        return match;
      };
      const upper = joint('RightArm'), lower = joint('RightForeArm'), hand = joint('RightHand');
      const head = joint('Head'), spine = joint('Spine2');
      if (upper && lower && hand && head && spine) {
        this.joints = { upper, lower, hand, head, spine };
        for (const bone of Object.values(this.joints)) this.rest.set(bone, bone.quaternion.clone());
        this.middleFinger = joint('RightHandMiddle1');
        for (const finger of ['Index', 'Middle', 'Ring', 'Pinky']) {
          for (const segment of [1, 2, 3]) {
            const bone = joint('RightHand' + finger + segment);
            const next = joint('RightHand' + finger + (segment + 1));
            if (!bone || !next) continue;
            this.rest.set(bone, bone.quaternion.clone());
            this.fingerJoints.push({ bone, next });
          }
        }
      }
    });
  }

  get hasRig(): boolean { return this.joints !== undefined; }

  setState(state: DrunkardState): void {
    this.state = state;
    if (state.drinksConsumed === 0) {
      this.sipStarted = -10;
      this.intensity = this.collapse = 0;
    }
  }

  sip(time: number, quality: Outcome): void {
    this.sipStarted = time;
    this.quality = quality;
  }

  update(time: number, delta: number, vesselHeight: number, vesselRadius: number, reducedMotion: boolean): void {
    const age = time - this.sipStarted;
    const sway = reducedMotion ? .52 : 1;
    const blend = 1 - Math.exp(-delta * 5);
    this.intensity += (this.state.intoxication / 100 - this.intensity) * blend;
    this.collapse += (Number(this.state.energy <= 0 && age > 1.65) - this.collapse) * blend;
    const unsteady = this.intensity ** 1.35;
    const oscillation = Math.sin(time * 2.55 + this.x) + .33 * Math.sin(time * 5.1);
    const lift = MathUtils.smoothstep(age, .23, .76 + unsteady * .14) * (1 - MathUtils.smoothstep(age, 1.18, 1.82));
    const grasp = MathUtils.smoothstep(age, -.04, .23) * (1 - MathUtils.smoothstep(age, 1.82, 1.97));
    const cough = this.quality === 'miss' && age > .92 && age < 1.47 ? Math.sin((age - .92) * 28) * .09 : 0;
    const roll = unsteady * oscillation * .14 * sway;
    const root = this.avatar.root;
    root.position.set(this.x + roll * .26, -.06 * unsteady - .35 * this.collapse, 0);
    root.rotation.set(.12 * unsteady + .55 * this.collapse + cough, this.yaw + roll * .45, roll + .15 * this.collapse);
    this.vessel.position.copy(this.table);
    this.vessel.rotation.set(0, this.yaw, 0);
    const joints = this.joints;
    if (!joints) return;

    for (const [bone, base] of this.rest) bone.quaternion.copy(base);
    joints.spine.rotateX(.22 * unsteady + .24 * this.collapse + cough * 1.8);
    joints.head.rotateX(-.28 * lift + .22 * unsteady + .45 * this.collapse);
    joints.head.rotateZ(roll * .55);
    if (grasp <= .001) return;

    joints.head.getWorldPosition(this.mouth);
    this.mouth.x += Math.sin(this.yaw) * .125 + roll * .085;
    this.mouth.y += this.rig.mouthHeight ?? .075;
    this.mouth.z += Math.cos(this.yaw) * .125;
    this.vesselRotation.set(-lift * (1.05 + cough), this.yaw, roll * lift, 'YXZ');
    this.rotation.setFromEuler(this.vesselRotation);
    this.lifted.set(0, vesselHeight * .97, 0).applyQuaternion(this.rotation).negate().add(this.mouth);
    this.vessel.position.lerp(this.lifted, lift);
    this.vessel.quaternion.copy(this.rotation);
    this.grip.set(0, vesselHeight * .55, 0).applyQuaternion(this.rotation).add(this.vessel.position);
    this.target.set(-vesselRadius - .053, 0, .018).applyQuaternion(this.rotation).add(this.grip);
    this.fingerDirection.set(-vesselRadius * .72, 0, vesselRadius * .77).applyQuaternion(this.rotation).add(this.grip);
    this.lifted.set(vesselRadius * .56, 0, vesselRadius * .85).applyQuaternion(this.rotation).add(this.grip);
    this.reach(joints, grasp);
    if (this.middleFinger) this.aim(joints.hand, this.middleFinger, this.fingerDirection, grasp);
    for (const { bone, next } of this.fingerJoints) {
      next.getWorldPosition(this.target);
      this.target.lerp(this.lifted, .35);
      this.aim(bone, next, this.target, grasp);
    }
  }

  private reach({ upper, lower, hand }: Joints, weight: number): void {
    upper.getWorldPosition(this.shoulder);
    lower.getWorldPosition(this.elbow);
    hand.getWorldPosition(this.wrist);
    const a = this.shoulder.distanceTo(this.elbow), b = this.elbow.distanceTo(this.wrist);
    const raw = this.direction.subVectors(this.target, this.shoulder).length();
    if (raw < .001 || Math.min(a, b) < .001) return;
    this.direction.divideScalar(raw);
    const distance = MathUtils.clamp(raw, Math.abs(a - b) + .001, a + b - .001);
    const along = (a * a - b * b + distance * distance) / (2 * distance);
    this.bend.set(-.55, -1, -.28);
    this.bend.addScaledVector(this.direction, -this.bend.dot(this.direction)).normalize();
    this.elbow.copy(this.shoulder).addScaledVector(this.direction, along)
      .addScaledVector(this.bend, Math.sqrt(Math.max(0, a * a - along * along)));
    this.aim(upper, lower, this.elbow, weight);
    this.aim(lower, hand, this.target, weight);
  }

  private aim(bone: Bone, child: Bone, target: Vector3, weight: number): void {
    if (!bone.parent) return;
    bone.getWorldPosition(this.origin);
    child.getWorldPosition(this.from).sub(this.origin).normalize();
    this.to.subVectors(target, this.origin).normalize();
    bone.getWorldQuaternion(this.parentRotation);
    this.rotation.setFromUnitVectors(this.from, this.to).multiply(this.parentRotation);
    bone.parent.getWorldQuaternion(this.parentRotation).invert().multiply(this.rotation);
    bone.quaternion.slerp(this.parentRotation, weight);
  }
}
