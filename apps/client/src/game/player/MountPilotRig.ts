import { Bone, MathUtils, Quaternion, Vector3, type AnimationClip, type Group, type Object3D } from 'three';
import { mountGaitBlend, type MountRigPose } from './MountPilot';
import { mountAnimationProfiles, type MountAnimationProfile } from '@rdo-rpg/shared';
import type { HorseIdleAction, IdleActionFrame } from './IdleActionLoop';
import { ShireMountRig } from './ShireMountRig';

export type MountRig = Pick<MountPilotRig, 'contacts' | 'saddleWorld' | 'reinOrigins' | 'riderLean' | 'riderBounce' | 'update'> & {
  readonly animation?: string;
  strideAtSpeed?(speed: number): number;
  dispose?(): void;
};

export function createPlayerMountRig(root: Group, id: string, animations: AnimationClip[]): MountRig {
  const contacts = mountAnimationProfiles[id];
  return id === 'horse-04' ? new ShireMountRig(root, contacts, animations) : new MountPilotRig(root, contacts);
}

const legNames = [
  ['upperarm_l', 'lowerarm_l', 'hand_l'], ['upperarm_r', 'lowerarm_r', 'hand_r'],
  ['thigh_l', 'calf_l', 'foot_l'], ['thigh_r', 'calf_r', 'foot_r'],
] as const;
const felineOffsets: Readonly<Record<string, readonly number[]>> = {
  walk: [0, .5, .75, .25], trot: [0, .5, .5, 0],
  canter: [0, .13, .50, .63], gallop: [0, .08, .50, .58],
};

interface HorseLeg {
  rest: { bone: Bone; rotation: Quaternion }[];
}

export class MountPilotRig {
  private readonly legs: HorseLeg[];
  private readonly saddle: Object3D;
  private readonly chest: Object3D;
  private readonly chestScale: Vector3;
  private readonly head: Object3D;
  private readonly headRotation: Quaternion;
  private readonly pelvis: Object3D;
  private readonly pelvisPosition: Vector3;
  private readonly tail: { bone: Object3D; rest: Quaternion; raise: Vector3; swing: Vector3 }[];
  private readonly bend = new Vector3();
  private readonly axis = new Vector3(1, 0, 0);
  private readonly turn = new Quaternion();
  private breathTime = 0;

  readonly saddleWorld = new Vector3();
  readonly reinOrigins = { left: new Vector3(), right: new Vector3() };
  riderLean = 0;
  riderBounce = 0;

  constructor(readonly root: Group, readonly contacts: MountAnimationProfile = mountAnimationProfiles['horse-01']) {
    const required = (name: string) => {
      const node = root.getObjectByName(name);
      if (!node) throw new Error(`Reittier: Gelenk ${name} fehlt.`);
      return node;
    };
    this.saddle = required('mount_seat');
    this.chest = required('spine_03');
    this.chestScale = this.chest.scale.clone();
    this.head = required('neck_01');
    this.headRotation = this.head.quaternion.clone();
    this.pelvis = required('pelvis');
    this.pelvisPosition = this.pelvis.position.clone();
    root.updateWorldMatrix(true, true);
    this.tail = ['tail_01', 'tail_02'].map(name => {
      const bone = required(name);
      const inverseParent = bone.parent?.getWorldQuaternion(new Quaternion()).invert() ?? new Quaternion();
      return {
        bone, rest: bone.quaternion.clone(),
        raise: new Vector3(1, 0, 0).applyQuaternion(inverseParent),
        swing: new Vector3(0, 1, 0).applyQuaternion(inverseParent),
      };
    });
    this.legs = legNames.map(names => {
      const bones = names.map(name => required(name));
      if (!bones.every((bone): bone is Bone => bone instanceof Bone)) throw new Error('Thirty-Thirty: ungültige Beinkette.');
      const [upper, lower] = bones;
      return {
        rest: bones.map(bone => ({ bone, rotation: bone.quaternion.clone() })),
      };
    });
  }

  update(pilot: MountRigPose,
    delta: number, idle?: IdleActionFrame<HorseIdleAction>): void {
    this.breathTime += delta;
    const { position, yaw, speed, phase, state, progress } = pilot;
    this.root.position.set(position.x, position.y, position.z);
    this.root.rotation.y = yaw;
    const { lower, upper, blend } = mountGaitBlend(speed);
    const mix = MathUtils.lerp;
    const wave = Math.sin(phase * Math.PI * 2);
    const breath = Math.sin(this.breathTime * Math.PI * .56);
    const activeTransfer = state === 'mounting' || state === 'dismounting' ? Math.sin(progress * Math.PI) : 0;
    const moving = Math.min(1, speed / 1.25);
    const bounce = mix(lower.riderBounce, upper.riderBounce, blend);
    this.chest.scale.copy(this.chestScale);
    this.chest.scale.x *= 1 + breath * .013;
    this.chest.scale.z *= 1 + breath * .018;
    this.pelvis.position.copy(this.pelvisPosition);
    this.pelvis.position.y += wave * bounce * .20 + activeTransfer * .012;
    this.head.quaternion.copy(this.headRotation)
      .multiply(this.turn.setFromAxisAngle(this.axis, breath * .022 + wave * moving * .08 + activeTransfer * .055));
    for (const [index, tail] of this.tail.entries()) {
      tail.bone.quaternion.copy(tail.rest);
      if (idle?.action === 'tail') {
        const sweep = Math.sin(idle.progress * Math.PI * 4 - index * .55) * Math.sin(idle.progress * Math.PI) * (.63 + index * .18);
        tail.bone.quaternion.premultiply(this.turn.setFromAxisAngle(tail.swing, sweep * idle.influence));
      } else if (idle?.action === 'waste') {
        const raise = MathUtils.smoothstep(idle.progress, .10, .42) * (1 - MathUtils.smoothstep(idle.progress, .72, 1));
        tail.bone.quaternion.premultiply(this.turn.setFromAxisAngle(tail.raise, raise * (index === 0 ? .69 : .36) * idle.influence));
      }
    }

    const sine = Math.sin(yaw), cosine = Math.cos(yaw);
    for (const [index, leg] of this.legs.entries()) {
      for (const pose of leg.rest) pose.bone.quaternion.copy(pose.rotation);
      const paw = idle?.action === 'paw' && index === 0 ? idle.progress : undefined;
      if (moving < .02 && paw === undefined) continue;
      const feline = this.contacts.anatomy === 'feline';
      const offset = feline
        ? mix(felineOffsets[lower.name]?.[index] ?? lower.offsets[index], felineOffsets[upper.name]?.[index] ?? upper.offsets[index], blend)
        : mix(lower.offsets[index], upper.offsets[index], blend);
      const cycle = paw === undefined ? Math.sin((phase + offset) * Math.PI * 2) : Math.sin(paw * Math.PI * 4);
      const influence = paw === undefined ? moving : idle?.influence ?? 0;
      this.poseGaitJoint(leg.rest[0], cycle * (feline ? .18 : .28) * influence);
      this.poseGaitJoint(leg.rest[1], Math.max(0, cycle) * (feline ? .26 : .38) * influence);
    }
    this.saddle.getWorldPosition(this.saddleWorld);
    this.saddleWorld.x += sine * this.contacts.seat.forward;
    this.saddleWorld.y += this.contacts.seat.up;
    this.saddleWorld.z += cosine * this.contacts.seat.forward;
    this.head.getWorldPosition(this.reinOrigins.left);
    this.reinOrigins.right.copy(this.reinOrigins.left);
    this.reinOrigins.left.x += sine * .16 + cosine * .055;
    this.reinOrigins.left.y -= .10;
    this.reinOrigins.left.z += cosine * .16 - sine * .055;
    this.reinOrigins.right.x += sine * .16 - cosine * .055;
    this.reinOrigins.right.y -= .10;
    this.reinOrigins.right.z += cosine * .16 + sine * .055;
    this.riderLean = mix(lower.riderLean, upper.riderLean, blend);
    this.riderBounce = wave * bounce * .42;
  }

  private poseGaitJoint(pose: HorseLeg['rest'][number], angle: number): void {
    const parent = pose.bone.parent;
    if (!parent) return;
    this.bend.set(1, 0, 0).applyQuaternion(parent.getWorldQuaternion(this.turn).invert());
    pose.bone.quaternion.copy(this.turn.setFromAxisAngle(this.bend, angle)).multiply(pose.rotation);
  }
}
