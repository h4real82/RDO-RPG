import { Bone, Group, Quaternion, Vector3 } from 'three';
import { ArmReach } from '../player/ArmReach';

export function mixamoJoint(actor: Group, name: string): Bone | undefined {
  let joint: Bone | undefined;
  actor.traverse(object => {
    if (object instanceof Bone && /^mixamorig:?/i.test(object.name)
      && object.name.replace(/^mixamorig:?/i, '') === name) joint = object;
  });
  return joint;
}

/** Aim the actual bone-to-child segment. Joint axes vary between the three exports. */
function aim(joint: Bone, child: Bone, direction: Vector3): void {
  const parent = joint.parent;
  if (!parent || direction.lengthSq() < 1e-8) return;
  const current = child.getWorldPosition(new Vector3()).sub(joint.getWorldPosition(new Vector3()));
  if (current.lengthSq() < 1e-8) return;
  joint.quaternion.copy(parent.getWorldQuaternion(new Quaternion()).invert()
    .multiply(new Quaternion().setFromUnitVectors(current.normalize(), direction.normalize()))
    .multiply(joint.getWorldQuaternion(new Quaternion())));
  joint.updateWorldMatrix(false, true);
}

export function relaxMixamoArms(actor: Group): void {
  const orientation = actor.getWorldQuaternion(new Quaternion());
  for (const [side, sign] of [['Left', 1], ['Right', -1]] as const) {
    const upper = mixamoJoint(actor, side + 'Arm');
    const lower = mixamoJoint(actor, side + 'ForeArm');
    const hand = mixamoJoint(actor, side + 'Hand');
    if (!upper || !lower || !hand) continue;
    aim(upper, lower, new Vector3(sign * .18, -1, -.04).applyQuaternion(orientation));
    aim(lower, hand, new Vector3(sign * .08, -1, .24).applyQuaternion(orientation));
  }
}

type Limb = readonly [Bone, Bone, Bone];

export class SmartMeshPose {
  private readonly rest = new Map<Bone, Quaternion>();
  private readonly hips: Bone;
  private readonly head: Bone;
  private readonly spine: Bone;
  private readonly arms: readonly [Limb, Limb];
  private readonly legs: readonly [Limb, Limb];
  private readonly hipsAtRest: Vector3;
  private readonly hipHeight: number;
  private readonly cigaretteGrip?: Bone;
  private readonly rightReach: ArmReach;
  private readonly leftReach: ArmReach;

  static attach(actor: Group): SmartMeshPose | undefined {
    const bone = (name: string) => mixamoJoint(actor, name);
    const limb = (...names: [string, string, string]): Limb | undefined => {
      const [upper, lower, end] = names.map(bone);
      return upper && lower && end ? [upper, lower, end] : undefined;
    };
    const hips = bone('Hips'), head = bone('Head'), spine = bone('Spine2');
    const leftArm = limb('LeftArm', 'LeftForeArm', 'LeftHand');
    const rightArm = limb('RightArm', 'RightForeArm', 'RightHand');
    const leftLeg = limb('LeftUpLeg', 'LeftLeg', 'LeftFoot');
    const rightLeg = limb('RightUpLeg', 'RightLeg', 'RightFoot');
    if (!hips || !head || !spine || !leftArm || !rightArm || !leftLeg || !rightLeg) return;
    return new SmartMeshPose(actor, hips, head, spine, [leftArm, rightArm], [leftLeg, rightLeg]);
  }

  private constructor(private readonly actor: Group, hips: Bone, head: Bone, spine: Bone,
    arms: readonly [Limb, Limb], legs: readonly [Limb, Limb]) {
    this.hips = hips;
    this.head = head;
    this.spine = spine;
    this.arms = arms;
    this.rightReach = new ArmReach(...arms[1]);
    this.leftReach = new ArmReach(...arms[0]);
    this.legs = legs;
    this.cigaretteGrip = mixamoJoint(actor, 'RightHandIndex2');
    relaxMixamoArms(actor);
    for (const bone of [hips, head, spine, ...arms.flat(), ...legs.flat()]) this.rest.set(bone, bone.quaternion.clone());
    this.hipsAtRest = hips.position.clone();
    this.hipHeight = hips.getWorldPosition(new Vector3()).y - actor.getWorldPosition(new Vector3()).y;
  }

  private axisRotation(bone: Bone, axis: Vector3, angle: number, orientation: Quaternion): void {
    axis.applyQuaternion(orientation).applyQuaternion(bone.getWorldQuaternion(new Quaternion()).invert());
    bone.quaternion.multiply(new Quaternion().setFromAxisAngle(axis, angle));
  }

  apply(time: number, stride: number, moving: boolean, seated: number, seatHeight: number,
    lying: number, mattressHeight: number, look: number, greeting: number, sip: number,
    gait = Number(moving), lean = 0, sheriff = false, open = 0, act = 0, kneel = 0): void {
    const kneeling = Math.max(0, Math.min(1, kneel));
    const lie = lying * (1 - kneeling);
    for (const [bone, rest] of this.rest) bone.quaternion.copy(rest);
    this.hips.position.copy(this.hipsAtRest);
    const orientation = this.actor.getWorldQuaternion(new Quaternion());
    const direction = (x: number, y: number, z: number) => new Vector3(x, y, z).applyQuaternion(orientation);
    const breath = Math.sin(time * 2.2);
    // Rhythmic intimate motion: hips roll and push while lying or kneeling.
    const pulse = Math.max(0, Math.min(1, act)) * Math.max(lie, kneeling);
    const thrust = Math.sin(time * 8.5) * pulse;
    this.axisRotation(this.hips, new Vector3(1, 0, 0), -Math.PI / 2 * lie + .055 * thrust, orientation);
    const pelvis = this.hips.getWorldPosition(new Vector3());
    pelvis.addScaledVector(direction(0, 0, 1), .05 * thrust);
    pelvis.y += (seatHeight + .07 - this.hipHeight) * seated
      + (mattressHeight + .12 - this.hipHeight) * lie
      + (mattressHeight + .45 - this.hipHeight) * kneeling;
    pelvis.y += breath * .004 + Math.abs(Math.sin(stride)) * .018 * gait;
    this.hips.parent?.worldToLocal(pelvis);
    this.hips.position.copy(pelvis);
    if (sheriff) {
      this.axisRotation(this.hips, new Vector3(0, 0, 1), .042 * Math.sin(stride) * gait, orientation);
      this.axisRotation(this.spine, new Vector3(0, 1, 0), -.105 * Math.sin(stride) * gait, orientation);
    }
    // Kneeling on all fours bends the upper body forward at the waist.
    this.axisRotation(this.spine, new Vector3(1, 0, 0),
      breath * .022 + .05 * greeting + .26 * lean + .09 * thrust + 1.30 * kneeling, orientation);
    this.axisRotation(this.head, new Vector3(0, 1, 0), look * (1 - lie), orientation);
    this.axisRotation(this.head, new Vector3(0, 0, 1), .13 * greeting, orientation);
    if (kneeling > .001) this.axisRotation(this.head, new Vector3(1, 0, 0), -.85 * kneeling, orientation);

    for (const [index, [upper, lower, foot]] of this.legs.entries()) {
      const step = Math.sin(stride + index * Math.PI) * gait;
      const side = index === 0 ? 1 : -1;
      if ((lie > .08 || kneeling > .08) && !sheriff) {
        const openAmount = Math.max(0, Math.min(1, open));
        const splay = side * (.06 + .40 * openAmount);
        const bend = .30 + .55 * openAmount + .07 * thrust;
        const thighLie = direction(splay, bend, 1).normalize();
        const shinLie = direction(-splay * .45, -bend * .9, 1).normalize();
        // Kneeling: thighs drop straight down, shins lie back along the mattress.
        const thighKneel = direction(side * .10, -.92, -.06).normalize();
        const shinKneel = direction(0, -.02, -1).normalize();
        const thighTarget = thighLie.lerp(thighKneel, kneeling).normalize();
        const shinTarget = shinLie.lerp(shinKneel, kneeling).normalize();
        const weight = Math.max(lie, kneeling);
        const thigh = lower.getWorldPosition(new Vector3()).sub(upper.getWorldPosition(new Vector3())).normalize();
        const shin = foot.getWorldPosition(new Vector3()).sub(lower.getWorldPosition(new Vector3())).normalize();
        aim(upper, lower, thigh.lerp(thighTarget, weight));
        aim(lower, foot, shin.lerp(shinTarget, weight));
      } else if (gait > .001 || seated > .001) {
        aim(upper, lower, direction(index === 0 ? .08 : -.08, -1 + .77 * seated, .48 * step + seated));
        aim(lower, foot, direction(0, -1, -.22 * seated - Math.max(0, step) * (sheriff ? .75 : .5)));
      }
    }
    for (const [index, [upper, lower, hand]] of this.arms.entries()) {
      const sign = index === 0 ? 1 : -1;
      const swing = -.27 * Math.sin(stride + index * Math.PI) * gait;
      if (kneeling > .001) {
        // Hands planted on the mattress in front of the shoulders, smoothly blended.
        const armRest = lower.getWorldPosition(new Vector3()).sub(upper.getWorldPosition(new Vector3())).normalize();
        const foreRest = hand.getWorldPosition(new Vector3()).sub(lower.getWorldPosition(new Vector3())).normalize();
        aim(upper, lower, armRest.lerp(direction(sign * .16, -.75, .55).normalize(), kneeling));
        aim(lower, hand, foreRest.lerp(direction(sign * .05, -.55, .78).normalize(), kneeling));
      } else if (lie > .001) {
        // Relaxed on her back: arms resting beside the body towards the feet.
        const armRest = lower.getWorldPosition(new Vector3()).sub(upper.getWorldPosition(new Vector3())).normalize();
        const foreRest = hand.getWorldPosition(new Vector3()).sub(lower.getWorldPosition(new Vector3())).normalize();
        aim(upper, lower, armRest.lerp(direction(sign * .28, -.30, .90).normalize(), lie));
        aim(lower, hand, foreRest.lerp(direction(sign * .10, -.45, .88).normalize(), lie));
      } else {
        aim(upper, lower, direction(sign * .19, -1, swing + .42 * seated));
        aim(lower, hand, direction(-sign * .13, -1 + .78 * seated, swing + .18 + seated));
      }
    }
    const raise = Math.max(sip, greeting * .78);
    if (raise > .001 && lie < .001 && kneeling < .001) this.raiseRightHand(raise, sip > .001, orientation);
  }

  private raiseRightHand(weight: number, toMouth: boolean, orientation: Quaternion): void {
    const [upper, lower, hand] = this.arms[1];
    const shoulder = upper.getWorldPosition(new Vector3());
    const wrist = hand.getWorldPosition(new Vector3());
    const elbow = lower.getWorldPosition(new Vector3());
    const a = shoulder.distanceTo(elbow), b = elbow.distanceTo(wrist);
    const target = toMouth
      ? this.head.getWorldPosition(new Vector3()).add(new Vector3(-.025, -.065, .15).applyQuaternion(orientation))
      : shoulder.clone().add(new Vector3(-.24, .07, .19).applyQuaternion(orientation));
    wrist.lerp(target, weight);
    const direction = wrist.clone().sub(shoulder);
    if (direction.lengthSq() < 1e-8 || a < .001 || b < .001) return;
    const length = Math.max(Math.abs(a - b) + .001, Math.min(direction.length(), a + b - .001));
    direction.normalize();
    const bend = new Vector3(-1, -.8, 0).applyQuaternion(orientation);
    bend.addScaledVector(direction, -bend.dot(direction)).normalize();
    const projection = (a * a - b * b + length * length) / (2 * length);
    elbow.copy(shoulder).addScaledVector(direction, projection)
      .addScaledVector(bend, Math.sqrt(Math.max(0, a * a - projection * projection)));
    aim(upper, lower, elbow.sub(shoulder));
    aim(lower, hand, wrist.sub(lower.getWorldPosition(new Vector3())));
  }

  rightHand(atFingers = false): Vector3 {
    const joint = atFingers && this.cigaretteGrip ? this.cigaretteGrip : this.arms[1][2];
    return joint.getWorldPosition(new Vector3());
  }

  reach(target: Vector3, weight: number, left = false): number {
    return (left ? this.leftReach : this.rightReach).update(target, weight);
  }
}
