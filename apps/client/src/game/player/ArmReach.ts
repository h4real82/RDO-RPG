import { MathUtils, Quaternion, Vector3, type Bone } from 'three';

/** Two-bone reach with an explicit elbow direction. The character's root is untouched. */
export class ArmReach {
  private readonly shoulder = new Vector3();
  private readonly elbow = new Vector3();
  private readonly wrist = new Vector3();
  private readonly direction = new Vector3();
  private readonly bend = new Vector3();
  private readonly origin = new Vector3();
  private readonly from = new Vector3();
  private readonly to = new Vector3();
  private readonly rotation = new Quaternion();
  private readonly parentRotation = new Quaternion();

  constructor(private readonly upper: Bone, private readonly lower: Bone, private readonly hand: Bone) {}

  update(target: Vector3, weight: number, bendDirection?: Vector3): number {
    this.upper.getWorldPosition(this.shoulder);
    this.lower.getWorldPosition(this.elbow);
    this.hand.getWorldPosition(this.wrist);
    const a = this.shoulder.distanceTo(this.elbow), b = this.elbow.distanceTo(this.wrist);
    const raw = this.direction.subVectors(target, this.shoulder).length();
    if (raw < .001 || Math.min(a, b) < .001) return this.wrist.distanceTo(target);
    this.direction.divideScalar(raw);
    const distance = MathUtils.clamp(raw, Math.abs(a - b) + .001, a + b - .001);
    const along = (a * a - b * b + distance * distance) / (2 * distance);
    if (bendDirection) this.bend.copy(bendDirection);
    else this.bend.set(0, -1, 0);
    this.bend.addScaledVector(this.direction, -this.bend.dot(this.direction)).normalize();
    this.elbow.copy(this.shoulder).addScaledVector(this.direction, along)
      .addScaledVector(this.bend, Math.sqrt(Math.max(0, a * a - along * along)));
    this.aim(this.upper, this.lower, this.elbow, weight);
    this.aim(this.lower, this.hand, target, weight);
    return this.hand.getWorldPosition(this.wrist).distanceTo(target);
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
