import { AnimationMixer, Box3, Group, LoopOnce, PointLight, type AnimationAction, type Object3D } from 'three';
import type { ModelAssetCache } from '../world/ModelAssetCache';

export const GUNSMITH_ASSET = 'interiors/npcs/arthur-gunsmith.glb';
type Lease = Awaited<ReturnType<ModelAssetCache['acquire']>>;

export class GunsmithActor {
  private lease?: Lease;
  private readonly root = new Group();
  private mixer?: AnimationMixer;
  private idle?: AnimationAction;
  private greet?: AnimationAction;
  private handover?: AnimationAction;
  private gesture?: AnimationAction;
  private near = false;
  private disposed = false;

  constructor(private readonly fallback: Object3D, assets: ModelAssetCache) {
    void this.load(assets);
  }

  private async load(assets: ModelAssetCache): Promise<void> {
    let lease: Lease | undefined;
    try {
      lease = await assets.acquire(GUNSMITH_ASSET);
      if (this.disposed || !this.fallback.parent) return;
      const idle = lease.animations.find(clip => clip.name === 'Idle');
      const greet = lease.animations.find(clip => clip.name === 'Greet');
      const handover = lease.animations.find(clip => clip.name === 'Handover');
      const bounds = new Box3().setFromObject(lease.instance);
      if (!idle || !greet || !handover || bounds.isEmpty()) throw new Error('Arthur’s rig or clips are incomplete.');

      const mixer = new AnimationMixer(lease.instance);
      this.idle = mixer.clipAction(idle).play();
      this.greet = mixer.clipAction(greet).setLoop(LoopOnce, 1);
      this.handover = mixer.clipAction(handover).setLoop(LoopOnce, 1);
      this.greet.clampWhenFinished = true;
      this.handover.clampWhenFinished = true;
      this.mixer = mixer;

      this.root.name = 'original-gunsmith-npc';
      this.root.userData.sourceAsset = GUNSMITH_ASSET;
      this.root.userData.provenance = 'authored-gameplay';
      this.root.userData.keepOpaque = true;
      this.root.userData.actorGesture = 'Idle';
      this.root.position.copy(this.fallback.position);
      this.root.rotation.copy(this.fallback.rotation);
      lease.instance.position.y -= bounds.min.y;
      const counterFill = new PointLight('#f4d2a1', 2.4, 1.7);
      counterFill.position.set(-.18, 1.78, .52);
      this.root.add(lease.instance, counterFill);
      this.fallback.parent.add(this.root);
      this.fallback.visible = false;
      this.lease = lease;
      lease = undefined;
    } catch (error) {
      if (!this.disposed) console.warn('[GunsmithActor] Keeping the fallback vendor.', error);
    } finally {
      lease?.dispose();
    }
  }

  update(delta: number, nearby: boolean): void {
    if (!this.mixer || !this.root.parent?.visible) {
      this.near = false;
      return;
    }
    if (nearby && !this.near && !this.gesture) this.play(this.greet);
    this.near = nearby;
    this.mixer.update(delta);
    if (this.gesture && this.gesture.time >= this.gesture.getClip().duration) {
      this.gesture.fadeOut(.16);
      this.idle?.reset().fadeIn(.16).play();
      this.gesture = undefined;
      this.root.userData.actorGesture = 'Idle';
    }
  }

  passGoods(): void {
    this.play(this.handover);
  }

  private play(action?: AnimationAction): void {
    if (!action || !this.root.parent?.visible) return;
    if (this.gesture !== action) (this.gesture ?? this.idle)?.fadeOut(.14);
    this.gesture = action.reset().fadeIn(.14).play();
    this.root.userData.actorGesture = action.getClip().name;
  }

  dispose(): void {
    this.disposed = true;
    this.mixer?.stopAllAction();
    this.root.removeFromParent();
    this.root.clear();
    if (this.lease) this.fallback.visible = true;
    this.lease?.dispose();
    this.lease = undefined;
  }
}
