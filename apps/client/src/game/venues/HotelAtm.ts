import {
  BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PointLight, SphereGeometry,
} from 'three';
import { createDynamiteModel } from '../interiors/DynamiteModel';
import { disposeObjectResources } from '../world/ResourceDisposer';
import { DYNAMITE } from '../economy/Dynamite';
import { HOTEL_ATM_REWARD, LocalAccountStore } from '../economy/LocalAccountStore';
import { formatCoins, WalletService } from '../economy/WalletService';
import { LocalGameDay } from '../economy/LocalGameDay';

const sessionDay = new Map<string,string>();
const sessionStorage = {
  getItem(key: string): string | null { return sessionDay.get(key) ?? null; },
  setItem(key: string,value: string): void { sessionDay.set(key,value); },
};

const FUSE_SECONDS = 2.5;
const REPAIR_SECONDS = 5;

export class HotelAtm {
  private readonly notice = document.createElement('p');
  private readonly fx = new Group();
  private readonly box = new BoxGeometry();
  private readonly sphere = new SphereGeometry(1, 10, 7);
  private readonly flash = new PointLight('#ff9d48', 0, 7);
  private readonly charge = createDynamiteModel(true);
  private readonly ember = this.charge.getObjectByName('dynamite-ember');
  private readonly smokeMaterial = new MeshBasicMaterial({
    color: '#635952', transparent: true, depthWrite: false,
  });
  private readonly debrisMaterial = new MeshStandardMaterial({ color: '#52615b', metalness: .45 });
  private readonly sparkMaterial = new MeshBasicMaterial({ color: '#ffbf65' });
  private readonly smoke = Array.from({ length: 6 }, () => new Mesh(this.sphere, this.smokeMaterial));
  private readonly particles = Array.from({ length: 16 }, (_, i) => {
    const spark = i < 10;
    const mesh = new Mesh(this.box, spark ? this.sparkMaterial : this.debrisMaterial);
    mesh.scale.set(spark ? .02 : .08, spark ? .13 : .05, spark ? .02 : .09);
    return { mesh, angle: i * 2.39996, speed: 1 + (i % 5) * .23, lift: 1.3 + (i % 4) * .39 };
  });
  private phase: 'ready' | 'fuse' | 'damaged' = 'ready';
  private elapsed = 0;
  private audio?: AudioContext;
  private faceplate?: Mesh;
  private screen?: Mesh;
  private clock: LocalGameDay;

  constructor(parent: HTMLElement, atm: Group, private readonly changed: () => void) {
    // Daily ATM progress is transient until it is backed by the account wallet.
    this.clock = new LocalGameDay(sessionStorage);
    this.faceplate = atm.getObjectByName('atm-faceplate') as Mesh | undefined;
    this.screen = atm.getObjectByName('atm-screen') as Mesh | undefined;
    this.fx.position.set(0, .9, .42);
    this.charge.scale.setScalar(.86);
    this.charge.rotation.z = .12;
    this.fx.add(this.flash, this.charge, ...this.smoke, ...this.particles.map(p => p.mesh));
    this.fx.visible = false;
    atm.add(this.fx);
    this.notice.className = 'rdo-hotel-atm-notice';
    this.notice.setAttribute('role', 'status');
    this.notice.hidden = true;
    parent.append(this.notice);
  }

  get remaining(): number { return LocalAccountStore.hotelAtmRemaining(this.clock.day); }
  get busy(): boolean { return this.phase !== 'ready'; }
  get canDetonate(): boolean {
    return !this.busy && WalletService.canPurchaseLocalItems && this.remaining > 0
      && LocalAccountStore.hasItem(DYNAMITE.itemId);
  }

  start(): boolean {
    if (!this.canDetonate) return false;
    this.phase = 'fuse';
    this.elapsed = 0;
    this.updateEffects(true);
    this.unlockAudio();
    return true;
  }

  tick(delta: number, activeFloor: boolean, playing: boolean): void {
    if (playing) this.clock.advance(delta);
    if (!this.busy) return;
    if (this.phase === 'fuse' && !activeFloor) {
      this.reset();
      return;
    }
    if (playing) this.elapsed += delta;
    if (this.phase === 'fuse' && this.elapsed >= FUSE_SECONDS) {
      this.clock.save();
      try {
        if (!WalletService.detonateLocalHotelAtm(this.clock.day)) {
          this.reset();
          return;
        }
      } catch (error) {
        console.warn('[HotelAtm] Could not save detonation.', error);
        this.reset();
        return;
      }
      this.phase = 'damaged';
      this.elapsed = 0;
      this.playBlast();
      this.changed();
    } else if (this.phase === 'damaged' && this.elapsed >= REPAIR_SECONDS) {
      this.reset();
      return;
    }
    this.updateEffects(activeFloor);
  }

  save(): void { this.clock.save(); }

  dispose(): void {
    this.save();
    this.reset();
    this.notice.remove();
    this.fx.removeFromParent();
    disposeObjectResources(this.charge);
    for (const resource of [this.box, this.sphere, this.smokeMaterial, this.debrisMaterial, this.sparkMaterial]) {
      resource.dispose();
    }
    if (this.audio) void this.audio.close().catch(() => {});
  }

  private reset(): void {
    this.phase = 'ready';
    this.elapsed = 0;
    this.updateEffects(false);
  }

  private updateEffects(activeFloor: boolean): void {
    const fuse = this.phase === 'fuse', damaged = this.phase === 'damaged', t = this.elapsed;
    this.notice.hidden = !activeFloor;
    if (activeFloor) {
      const message = fuse ? `Dynamit gezündet · ${Math.ceil(FUSE_SECONDS - t)} s · Abstand halten`
        : `+${formatCoins(HOTEL_ATM_REWARD)} Coins · Automat beschädigt`;
      if (this.notice.textContent !== message) this.notice.textContent = message;
    }
    if (this.faceplate) {
      this.faceplate.rotation.z = damaged ? -.18 : 0;
      this.faceplate.rotation.x = damaged ? .28 : 0;
    }
    if (this.screen) this.screen.visible = !damaged;
    this.fx.visible = activeFloor;
    if (!activeFloor) return;
    this.charge.visible = fuse;
    if (fuse) this.ember?.scale.setScalar(1 + .32 * Math.sin(t * 26));
    this.flash.intensity = fuse ? 1.4 + Math.sin(t * 22) * .8 : 45 * Math.exp(-t * 9);
    this.smokeMaterial.opacity = Math.max(0, .48 * (1 - t / 2.8));
    for (const [index, mesh] of this.smoke.entries()) {
      mesh.visible = damaged && t < 2.8;
      mesh.position.set(Math.cos(index * 2.4) * t * .18, t * (.35 + index * .045), .08 + Math.sin(index) * t * .14);
      mesh.scale.setScalar(.09 + t * (.15 + index * .019));
    }
    for (const [index, { mesh, angle, speed, lift }] of this.particles.entries()) {
      mesh.visible = damaged && t < (index < 10 ? .62 : 1.9);
      mesh.position.set(Math.cos(angle) * speed * t, Math.max(-.87, lift * t - 3.8 * t * t), Math.abs(Math.sin(angle)) * speed * t);
      mesh.rotation.set(angle + t * 8, t * 5, index + t * 7);
    }
  }

  private unlockAudio(): void {
    try {
      this.audio ??= new AudioContext();
      void this.audio.resume().catch(() => {});
    } catch {
      // Audio availability does not affect the detonation.
    }
  }

  private playBlast(): void {
    try {
      const audio = this.audio;
      if (audio?.state !== 'running') return;
      const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * .48), audio.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = (2 * Math.random() - 1) * Math.exp(-7 * i / samples.length);
      const noise = audio.createBufferSource(), low = audio.createBiquadFilter(), gain = audio.createGain();
      noise.buffer = buffer;
      low.type = 'lowpass';
      low.frequency.setValueAtTime(2800, audio.currentTime);
      low.frequency.exponentialRampToValueAtTime(100, audio.currentTime + .38);
      gain.gain.value = .38;
      noise.connect(low).connect(gain).connect(audio.destination);
      noise.start();
    } catch {
      // Keep the payout and visual effect even if the audio device fails.
    }
  }
}
