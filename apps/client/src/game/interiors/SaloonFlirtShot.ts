import { MathUtils, PerspectiveCamera, Vector3, type Bone, type Group, type Vector3Like } from 'three';
import { mixamoJoint } from './SmartMeshPose';

export interface FlirtCue {
  actor: Group;
  role: 'bartender' | 'sheriff';
  greeting: number;
  reply: number;
  hop: number;
  followThrough: number;
  lean: number;
  beckon: number;
  reach: number;
  approaching?: boolean;
  reachTarget: Vector3;
  caption: string;
}

function gesture(time: number, start: number, duration: number): number {
  const progress = MathUtils.clamp((time - start) / duration, 0, 1);
  return Math.sin(Math.PI * progress) ** 2;
}

export class SaloonFlirtShot {
  readonly camera = new PerspectiveCamera(42, 1, .06, 75);
  readonly bartender = new Vector3();
  private readonly midpoint = new Vector3();
  private readonly forward = new Vector3();
  private readonly side = new Vector3();
  private elapsed = 0;
  private actor?: Group;
  private role: FlirtCue['role'] = 'bartender';
  private chest?: Bone;
  private honkTime?: number;
  private approachTime?: number;
  private shoulderTouched = false;
  private audio?: AudioContext;
  private horn?: OscillatorNode;
  private readonly contact = new Vector3();
  private sounded = false;

  start(actor: Group, role: FlirtCue['role'] = 'bartender'): void {
    this.actor = actor;
    this.role = role;
    this.chest = mixamoJoint(actor, 'Spine2');
    this.elapsed = 0;
  }

  requestApproach(): void {
    if (this.role !== 'sheriff' || this.approachTime !== undefined) return;
    this.approachTime = 0;
    this.shoulderTouched = false;
  }

  confirmShoulderTouch(): void {
    this.shoulderTouched = true;
  }

  requestHonk(): void {
    if (!this.actor?.parent || this.honkTime !== undefined) return;
    this.honkTime = 0;
    this.sounded = false;
    if (typeof AudioContext === 'undefined') return;
    try {
      this.audio ??= new AudioContext();
      void this.audio.resume().catch(() => undefined);
    } catch {
      // The scene can still play on browsers with sound disabled.
    }
  }

  stop(): void {
    this.actor = undefined;
    this.chest = undefined;
    this.honkTime = undefined;
    this.approachTime = undefined;
    if (this.horn) { this.horn.stop(); this.horn = undefined; }
  }

  dispose(): void {
    this.stop();
    void this.audio?.close().catch(() => undefined);
  }

  confirmContact(reached: boolean | undefined): void {
    if (!reached || this.sounded || this.honkTime === undefined || this.honkTime < 1.52) return;
    this.sounded = true;
    this.playHorn();
  }

  private playHorn(): void {
    if (this.audio?.state !== 'running') return;
    const audio = this.audio, now = audio.currentTime;
    const horn = audio.createOscillator(), volume = audio.createGain();
    this.horn = horn;
    horn.type = 'triangle';
    horn.frequency.setValueAtTime(310, now);
    horn.frequency.exponentialRampToValueAtTime(189, now + .18);
    volume.gain.setValueAtTime(.001, now);
    volume.gain.exponentialRampToValueAtTime(.20, now + .025);
    volume.gain.exponentialRampToValueAtTime(.001, now + .23);
    horn.connect(volume).connect(audio.destination);
    horn.start(now);
    horn.stop(now + .25);
    horn.onended = () => {
      horn.disconnect();
      volume.disconnect();
      if (this.horn === horn) this.horn = undefined;
    };
  }

  update(player: Vector3Like, delta: number, aspect: number, reducedMotion: boolean): FlirtCue | undefined {
    if (!this.actor?.parent) return;
    const step = Math.min(delta, .1);
    this.elapsed = Math.min(8, this.elapsed + step);
    const time = this.elapsed;
    this.actor.getWorldPosition(this.bartender);
    this.forward.copy(this.bartender).sub(player);
    this.forward.y = 0;
    const separation = this.forward.length();
    if (separation < .01) this.forward.set(1, 0, 0);
    else this.forward.divideScalar(separation);
    this.side.set(-this.forward.z, 0, this.forward.x);
    const sheriff = this.role === 'sheriff';
    if (sheriff && this.actor.parent.getWorldPosition(this.contact).sub(player).dot(this.side) < 0) this.side.negate();
    this.midpoint.copy(player).lerp(this.bartender, .53);
    this.midpoint.y += 1.25;
    const dolly = reducedMotion ? 0 : .35 * (1 - MathUtils.smoothstep(time, 0, 1.3));
    const distance = Math.max(2.65, (separation + 1.45) / (Math.max(aspect, .38) * .72));
    this.camera.aspect = aspect;
    this.camera.position.copy(this.midpoint).addScaledVector(this.side, distance + dolly)
      .addScaledVector(this.forward, -.68);
    this.camera.position.y += .49;
    this.camera.lookAt(this.midpoint);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    if (sheriff) {
      const approach = this.approachTime;
      if (approach !== undefined) this.approachTime = approach + step < 5 ? approach + step : undefined;
      this.contact.copy(player).addScaledVector(this.forward, .13).addScaledVector(this.side, .16);
      this.contact.y += 1.42;
      return {
        actor: this.actor, role: this.role,
        greeting: gesture(time, .2, 1.5), reply: gesture(time, .85, 2.6), hop: 0, followThrough: 0,
        lean: approach === undefined ? .35 * gesture(time, 2.9, 3.8) : gesture(approach, 1.2, 3.8),
        beckon: gesture(time, 3.5, 2.1),
        approaching: approach !== undefined && approach < 3.7,
        reach: approach === undefined ? 0 : MathUtils.smoothstep(approach, 1.3, 2.5)
          * (1 - MathUtils.smoothstep(approach, 3.7, 4.8)),
        reachTarget: this.contact,
        caption: approach !== undefined ? this.shoulderTouched ? '„Jetzt bist du aber nah, Cowboy.“'
          : approach < 3.8 ? '„Komm näher. Darf ich?“ – „Gern.“' : '„Hier ist kaum Platz. Gehen wir ein Stück zur Seite?“'
          : time < 2 ? '„Na, Cowboy? Besuchst du mich?“' : '„Bleib noch einen Moment bei mir.“',
      };
    }
    if (this.honkTime !== undefined) {
      this.honkTime += step;
      if (this.honkTime >= 3) this.honkTime = undefined;
    }
    if (this.chest) this.chest.getWorldPosition(this.contact);
    else this.contact.copy(this.bartender).add(new Vector3(0, 1.21, 0));
    this.contact.addScaledVector(this.forward, -.115);
    this.contact.y -= .09;
    const honk = this.honkTime;
    const reach = honk === undefined ? 0 : MathUtils.smoothstep(honk, 1.02, 1.63) * (1 - MathUtils.smoothstep(honk, 1.89, 2.64));
    const landing = Math.max(0, time - 2.63);
    return {
      actor: this.actor,
      role: this.role,
      greeting: honk === undefined ? gesture(time, .25, 1.75) + .7 * gesture(time, 6.2, 1.4) : 0,
      reply: honk === undefined ? gesture(time, 1.34, 2.45) : 0,
      hop: honk === undefined ? (reducedMotion ? .035 : .125) * gesture(time, 2.12, .51) : 0,
      followThrough: reducedMotion ? 0 : .12 * Math.sin(landing * 26) * Math.exp(-landing * 6),
      lean: honk === undefined ? gesture(time, 3.0, 4.6) : gesture(honk, .18, 2.65),
      beckon: honk === undefined ? gesture(time, 4.1, 2.65) : gesture(honk, .05, 1.45),
      reach, reachTarget: this.contact,
      caption: honk !== undefined ? this.sounded ? '„Hup!“' : honk < 2.3 ? '„Na los, ich mach mit.“' : '„Komm etwas näher an den Tresen.“'
        : time < 1.6 ? '„Ist der Platz am Tresen noch frei?“'
        : time < 3.6 ? '„Für dich halte ich ihn frei.“' : time < 6.5
          ? '„Komm ein Stück näher.“' : '„Bleibst du noch auf ein Glas?“',
    };
  }
}
