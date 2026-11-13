import { Bone, BoxGeometry, Mesh, MeshStandardMaterial, Quaternion, Vector3, type Group } from 'three';
import { SaloonService } from './SaloonService';
import { mixamoJoint, relaxMixamoArms } from './SmartMeshPose';
import type { FlirtCue } from './SaloonFlirtShot';
import { bartenderFollowThrough } from './BartenderSkin';

/** Layer a reaching arm over the baked idle, using the counter surface as the contact plane. */
export class BartenderMotion {
  private readonly cloth = new Mesh(
    new BoxGeometry(.17, .012, .135), new MeshStandardMaterial({ color: '#c9b795', roughness: 1 }),
  );
  private readonly shoulder = new Vector3();
  private readonly elbow = new Vector3();
  private readonly wrist = new Vector3();
  private readonly target = new Vector3();
  private readonly direction = new Vector3();
  private readonly bend = new Vector3();
  private readonly aimOrigin = new Vector3();
  private readonly aimFrom = new Vector3();
  private readonly aimTo = new Vector3();
  private readonly rotation = new Quaternion();
  private readonly worldRotation = new Quaternion();
  private readonly parentRotation = new Quaternion();
  private readonly actorRotation = new Quaternion();
  private readonly axis = new Vector3();
  private readonly pose = new Map<Bone, Quaternion>();
  private readonly service: SaloonService;
  private stride = 0;
  private strideWeight = 0;
  private torsoLean = 0;
  private torsoVelocity = 0;
  private readonly spine?: Bone;
  private readonly waist?: Bone;
  private readonly index: (Bone | undefined)[];
  private readonly secondaryMotion: (weight: number) => void;
  private readonly head?: Bone;
  private readonly thighs: (Bone | undefined)[];
  private readonly calves: (Bone | undefined)[];
  private readonly leftArm: (Bone | undefined)[];

  static attach(actor: Group): BartenderMotion | undefined {
    const mixamo = mixamoJoint(actor, 'RightArm');
    const upper = mixamo ?? actor.getObjectByName('R_Upperarm');
    const lower = mixamoJoint(actor, 'RightForeArm') ?? actor.getObjectByName('R_Forearm');
    const hand = mixamoJoint(actor, 'RightHand') ?? actor.getObjectByName('R_Hand');
    if (!(upper instanceof Bone) || !(lower instanceof Bone) || !(hand instanceof Bone) || !actor.parent) return;
    if (mixamo) relaxMixamoArms(actor);
    return new BartenderMotion(actor, upper, lower, hand, new SaloonService(actor.parent as Group, actor));
  }

  private constructor(private readonly actor: Group, private readonly upper: Bone,
    private readonly lower: Bone, private readonly hand: Bone, service: SaloonService) {
    this.service = service;
    const bone = (name: string, mixamo: string) => {
      const joint = mixamoJoint(actor, mixamo) ?? actor.getObjectByName(name);
      return joint instanceof Bone ? joint : undefined;
    };
    this.spine = bone('Spine02', 'Spine2');
    this.waist = mixamoJoint(actor, 'Spine1');
    this.index = [mixamoJoint(actor, 'RightHandIndex1'), mixamoJoint(actor, 'RightHandIndex2')];
    this.secondaryMotion = bartenderFollowThrough(actor);
    this.head = bone('Head', 'Head');
    this.thighs = [bone('L_Thigh', 'LeftUpLeg'), bone('R_Thigh', 'RightUpLeg')];
    this.calves = [bone('L_Calf', 'LeftLeg'), bone('R_Calf', 'RightLeg')];
    this.leftArm = [bone('L_Upperarm', 'LeftArm'), bone('L_Forearm', 'LeftForeArm'), bone('L_Hand', 'LeftHand')];
    for (const joint of [upper, lower, this.spine, this.waist, this.head, ...this.index, ...this.thighs, ...this.calves, ...this.leftArm]) {
      if (joint) this.pose.set(joint, joint.quaternion.clone());
    }
    this.cloth.name = 'bartender-counter-cloth';
    this.cloth.visible = false;
    actor.parent?.add(this.cloth);
  }

  get atCounter(): boolean { return this.service.atCounter; }
  get serviceState() { return this.service.state; }

  restorePose(): void {
    for (const [joint, base] of this.pose) joint.quaternion.copy(base);
  }

  performFlirt(cue: FlirtCue): void {
    for (const [joint, base] of this.pose) base.copy(joint.quaternion);
    this.cloth.visible = false;
    this.actor.userData.counterGesture = 'flirting';
    this.offset(this.waist, .37 * cue.lean);
    this.offset(this.spine, .13 * cue.reply + .16 * cue.lean + cue.followThrough, -.13 * cue.reply);
    this.offset(this.head, -.08 * cue.reply - .33 * cue.lean, .19 * cue.reply + .10 * cue.beckon);
    this.offset(this.upper, -.65 * cue.reply - .56 * cue.beckon, -.18 * cue.reply - .19 * cue.beckon);
    this.offset(this.lower, -.72 * cue.reply - 1.05 * cue.beckon);
    for (const finger of this.index) this.offset(finger, .65 * cue.beckon);
    const room = this.actor.parent;
    const [leftUpper, leftLower, leftHand] = this.leftArm;
    if (room && leftUpper && leftLower && leftHand && cue.lean > .001) {
      const position = this.actor.position;
      this.target.set(position.x + .42, position.y + 1.01, position.z - .24);
      this.reach(room.localToWorld(this.target), cue.lean, leftUpper, leftLower, leftHand);
    }
    this.secondaryMotion(cue.followThrough * 3);
    for (const joint of this.thighs) this.offset(joint, -.85 * cue.hop);
    for (const joint of this.calves) this.offset(joint, 1.9 * cue.hop);
    if (leftHand) this.service.carry(leftHand.getWorldPosition(this.wrist));
  }

  update(seconds: number, delta: number, player: Vector3, visitorNear: boolean, greetingSeconds: number): void {
    const room = this.actor.parent;
    if (!room) return;
    for (const [joint, base] of this.pose) base.copy(joint.quaternion);
    delta = Math.min(delta, .08);
    this.service.update(delta, room.worldToLocal(player), visitorNear);
    this.service.face(delta);
    const { phase, elapsed, holding } = this.service.action;
    const p = this.actor.position;
    const cycle = seconds % 8;
    const wiping = this.atCounter && !visitorNear && cycle < 3.3;
    const greeting = this.atCounter && greetingSeconds > 0 ? Math.sin(Math.PI * greetingSeconds / .65) : 0;
    const work = phase === 'cleaning' || phase === 'collecting';
    const contact = this.service.contact;
    this.cloth.visible = phase === 'polishing' || phase === 'cleaning' || (wiping && cycle > .35 && cycle < 2.95);
    this.actor.userData.counterGesture = wiping ? 'wiping' : greeting > 0 ? 'greeting' : phase;

    // Let the torso follow reaching and walking with a small spring delay.
    const reachLean = work ? .10 : wiping ? .045 : greeting * .08;
    this.torsoVelocity += (reachLean - this.torsoLean) * 50 * delta;
    this.torsoVelocity *= Math.exp(-8 * delta);
    this.torsoLean += this.torsoVelocity * delta;
    this.strideWeight += (Number(this.service.walking) - this.strideWeight) * (1 - Math.exp(-12 * delta));
    if (this.service.walking) this.stride += delta * 9;
    const swing = Math.sin(this.stride);
    this.secondaryMotion(Math.sin(this.stride * 2 - .8) * .64 * this.strideWeight);
    this.offset(this.spine, this.torsoLean, -.09 * greeting + swing * .045 * this.strideWeight);
    this.offset(this.head, -.05 * greeting, .12 * greeting);
    for (const [i, side] of [-1, 1].entries()) {
      const step = swing * side;
      this.offset(this.thighs[i], step * .39 * this.strideWeight);
      this.offset(this.calves[i], -Math.max(0, -step) * .43 * this.strideWeight);
    }
    this.offset(this.upper, swing * .19 * this.strideWeight);
    this.offset(this.leftArm[0], -swing * .19 * this.strideWeight);

    if (work && contact) {
      this.target.copy(contact);
      if (phase === 'cleaning') {
        const sweep = Math.sin(elapsed * 8) * .14;
        this.target.x += Math.cos(this.actor.rotation.y) * sweep;
        this.target.z -= Math.sin(this.actor.rotation.y) * sweep;
        this.cloth.position.copy(this.target);
        this.cloth.rotation.y = this.actor.rotation.y + sweep;
      }
      this.target.y += phase === 'cleaning' ? .055 : .09;
      this.reach(room.localToWorld(this.target), Math.min(1, elapsed / .22));
    } else if (wiping) {
      const sweep = Math.sin(cycle * Math.PI * 1.55);
      this.cloth.position.set(p.x + .30, p.y + .99, p.z + .15 + .13 * sweep);
      this.cloth.rotation.y = sweep * .18;
      this.target.copy(this.cloth.position);
      this.target.y += .055;
      this.reach(room.localToWorld(this.target), Math.min(1, cycle / .35, (3.3 - cycle) / .35));
    } else if (greeting > 0) {
      this.target.set(p.x + .30, p.y + 1.37, p.z + .25);
      this.reach(room.localToWorld(this.target), greeting * .9);
    }

    const [leftUpper, leftLower, leftHand] = this.leftArm;
    if (holding && leftUpper && leftLower && leftHand) {
      const yaw = this.actor.rotation.y, forward = phase === 'unloading' ? .27 + Math.min(.17, elapsed * .26) : .27;
      const height = phase === 'unloading' ? 1.14 - Math.min(.1, elapsed * .14) : 1.10;
      this.target.set(p.x + Math.sin(yaw) * forward + Math.cos(yaw) * .24, p.y + height,
        p.z + Math.cos(yaw) * forward - Math.sin(yaw) * .24);
      this.reach(room.localToWorld(this.target), .93, leftUpper, leftLower, leftHand);
      this.service.carry(leftHand.getWorldPosition(this.wrist));
      if (phase === 'polishing') {
        this.target.copy(this.wrist);
        room.worldToLocal(this.target);
        this.target.y += .03 + .035 * Math.sin(elapsed * 11);
        this.target.x += .045 * Math.cos(elapsed * 11);
        this.cloth.position.copy(this.target);
        this.cloth.rotation.y = yaw + elapsed * 2;
        this.reach(room.localToWorld(this.target), .94);
      }
    }
  }

  private offset(bone: Bone | undefined, pitch: number, roll = 0): void {
    if (!bone || (pitch === 0 && roll === 0)) return;
    this.actor.getWorldQuaternion(this.actorRotation);
    bone.getWorldQuaternion(this.worldRotation).invert().multiply(this.actorRotation);
    this.axis.set(1, 0, 0).applyQuaternion(this.worldRotation);
    bone.quaternion.multiply(this.rotation.setFromAxisAngle(this.axis, pitch));
    this.axis.set(0, 0, 1).applyQuaternion(this.worldRotation);
    bone.quaternion.multiply(this.rotation.setFromAxisAngle(this.axis, roll));
  }

  private reach(target: Vector3, weight: number, upper = this.upper, lower = this.lower, hand = this.hand): void {
    upper.getWorldPosition(this.shoulder);
    lower.getWorldPosition(this.elbow);
    hand.getWorldPosition(this.wrist);
    const upperLength = this.elbow.distanceTo(this.shoulder);
    const lowerLength = this.wrist.distanceTo(this.elbow);
    const fullDistance = this.direction.subVectors(target, this.shoulder).length();
    if (fullDistance < .001 || upperLength < .001 || lowerLength < .001) return;
    this.direction.divideScalar(fullDistance);
    const distance = Math.max(Math.abs(upperLength - lowerLength) + .001,
      Math.min(fullDistance, upperLength + lowerLength - .001));
    const along = (upperLength ** 2 - lowerLength ** 2 + distance ** 2) / (2 * distance);
    this.bend.set(0, -1, 0);
    this.bend.addScaledVector(this.direction, -this.bend.dot(this.direction)).normalize();
    this.elbow.copy(this.shoulder).addScaledVector(this.direction, along)
      .addScaledVector(this.bend, Math.sqrt(Math.max(0, upperLength ** 2 - along ** 2)));
    this.aim(upper, lower, this.elbow, weight);
    this.aim(lower, hand, target, weight);
  }

  private aim(bone: Bone, child: Bone, destination: Vector3, weight: number): void {
    if (!bone.parent) return;
    bone.getWorldPosition(this.aimOrigin);
    child.getWorldPosition(this.aimFrom).sub(this.aimOrigin).normalize();
    this.aimTo.subVectors(destination, this.aimOrigin).normalize();
    this.rotation.setFromUnitVectors(this.aimFrom, this.aimTo).multiply(bone.getWorldQuaternion(this.worldRotation));
    bone.parent.getWorldQuaternion(this.parentRotation).invert().multiply(this.rotation);
    bone.quaternion.slerp(this.parentRotation, weight);
    bone.updateWorldMatrix(false, true);
  }

  dispose(): void {
    this.service.dispose();
    this.cloth.removeFromParent();
    this.cloth.geometry.dispose();
    this.cloth.material.dispose();
  }
}
