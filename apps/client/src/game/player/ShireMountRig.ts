import { AnimationClip, AnimationMixer, LoopOnce, MathUtils, Vector3, type AnimationAction, type Group } from 'three';
import type { MountAnimationProfile } from '@rdo-rpg/shared';
import type { HorseIdleAction, IdleActionFrame } from './IdleActionLoop';
import { mountGaitAtSpeed, mountGaitBlend, mountSeatBlend, type MountRigPose } from './MountPilot';

const gaitClips = { stand: 'Idle', walk: 'Walk', trot: 'Trot', canter: 'Canter', gallop: 'Gallop' } as const;
const idleClips = { paw: 'Paw', tail: 'Tail', waste: 'Waste' } as const;
const clipNames = [...Object.values(gaitClips), 'Mount', 'Dismount', ...Object.values(idleClips)] as const;
type ClipName = typeof clipNames[number];

/** Samples baked, in-place motion. The pilot owns speed, terrain and transfer completion. */
export class ShireMountRig {
  readonly saddleWorld = new Vector3();
  readonly reinOrigins = { left: new Vector3(), right: new Vector3() };
  riderLean = 0;
  riderBounce = 0;

  private readonly mixer: AnimationMixer;
  private readonly actions = new Map<ClipName, AnimationAction>();
  private readonly saddle;
  private readonly leftBit;
  private readonly rightBit;
  private idleSeconds = 0;

  constructor(private readonly root: Group, readonly contacts: MountAnimationProfile, clips: AnimationClip[]) {
    const socket = (name: string) => {
      const object = root.getObjectByName(name);
      if (!object) throw new Error(`Shire Rigify: Kontakt ${name} fehlt.`);
      return object;
    };
    this.saddle = socket('mount_seat');
    this.leftBit = socket('rein_left');
    this.rightBit = socket('rein_right');
    this.mixer = new AnimationMixer(root);
    for (const name of clipNames) {
      const clip = AnimationClip.findByName(clips, name);
      if (!clip?.tracks.length || !Number.isFinite(clip.duration) || clip.duration <= 0) {
        throw new Error(`Shire Rigify: Animation ${name} fehlt oder ist leer.`);
      }
      const action = this.mixer.clipAction(clip).setLoop(LoopOnce, 1).play();
      action.paused = true;
      this.actions.set(name, action);
    }
  }

  update(pose: MountRigPose, delta: number, idle?: IdleActionFrame<HorseIdleAction>): void {
    const { position, yaw, speed, phase, state, progress } = pose;
    this.root.position.set(position.x, position.y, position.z);
    this.root.rotation.y = yaw;
    const idleDuration = this.actions.get('Idle')!.getClip().duration;
    this.idleSeconds = (this.idleSeconds + delta) % idleDuration;
    for (const action of this.actions.values()) action.enabled = false;

    const { lower, upper, blend } = mountGaitBlend(speed);
    const gait = mountGaitAtSpeed(speed).name;
    if (state === 'mounting' || state === 'dismounting') {
      const mounting = state === 'mounting';
      const seated = pose.seatBlend ?? mountSeatBlend(mounting ? progress : 1 - progress);
      this.sample(mounting ? 'Mount' : 'Dismount', mounting ? seated : 1 - seated, 1);
    } else if (gait === 'stand') {
      const idleInfluence = idle ? MathUtils.clamp(idle.influence, 0, 1) : 0;
      this.sample('Idle', this.idleSeconds / idleDuration, 1 - idleInfluence);
      if (idle) this.sample(idleClips[idle.action], idle.progress, idleInfluence);
    } else {
      // Each bake fixes its own stance feet. Mixing different gaits would undo those contacts.
      this.sample(gaitClips[gait], phase, 1);
    }
    this.mixer.update(0);
    this.saddle.getWorldPosition(this.saddleWorld);
    this.leftBit.getWorldPosition(this.reinOrigins.left);
    this.rightBit.getWorldPosition(this.reinOrigins.right);
    this.riderLean = MathUtils.lerp(lower.riderLean, upper.riderLean, blend);
    this.riderBounce = Math.sin(phase * Math.PI * 2) * MathUtils.lerp(lower.riderBounce, upper.riderBounce, blend) * .42;
  }

  dispose(): void {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
  }

  strideAtSpeed(speed: number): number { return mountGaitAtSpeed(speed).stride; }

  get animation(): string | undefined {
    let active: ClipName | undefined;
    let weight = 0;
    for (const [name, action] of this.actions) {
      const current = action.getEffectiveWeight();
      if (current > weight) { active = name; weight = current; }
    }
    return active;
  }

  private sample(name: ClipName, phase: number, weight: number): void {
    if (weight <= 0) return;
    const action = this.actions.get(name)!;
    action.enabled = true;
    action.time = phase * action.getClip().duration;
    action.setEffectiveWeight(weight);
  }
}
