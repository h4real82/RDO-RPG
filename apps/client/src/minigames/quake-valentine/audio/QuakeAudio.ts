import type { QuakePickupKind, QuakeWeaponId } from '../types';

/**
 * Procedural Web Audio SFX engine for Quake Valentine Edition.
 * Zero external audio assets required; cleanly disposes its AudioContext.
 */
export class QuakeAudio {
  private ctx?: AudioContext;
  private master?: GainNode;
  private noiseBuffer?: AudioBuffer;
  private lastLgAt = 0;
  muted = false;

  async enable(): Promise<void> {
    if (typeof AudioContext === 'undefined') return;
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.38;
        this.master.connect(this.ctx.destination);
        this.noiseBuffer = this.buildNoiseBuffer(this.ctx);
      }
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
    } catch {
      /* Audio remains optional when blocked by browser autoplay policy. */
    }
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.6);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.master) {
      this.master.gain.value = this.muted ? 0 : 0.38;
    }
    return this.muted;
  }

  private ready(): { ctx: AudioContext; out: GainNode } | undefined {
    if (this.muted || !this.ctx || !this.master || this.ctx.state !== 'running') return undefined;
    return { ctx: this.ctx, out: this.master };
  }

  /** Damage-scaled Q3 hit-beep: light ticks are crisp & high, heavy hits are low & resonant. */
  playHitBeep(damage: number, killed = false): void {
    const r = this.ready();
    if (!r) return;
    const now = r.ctx.currentTime;
    const clamped = Math.max(5, Math.min(120, damage));
    const freq = 1080 - ((clamped - 5) / 115) * 680;
    const osc = r.ctx.createOscillator();
    const gain = r.ctx.createGain();
    osc.type = killed ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (killed) osc.frequency.exponentialRampToValueAtTime(freq * 1.35, now + 0.09);
    gain.gain.setValueAtTime(0.32, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (killed ? 0.14 : 0.075));
    osc.connect(gain);
    gain.connect(r.out);
    osc.start(now);
    osc.stop(now + 0.16);
    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        /* ignore */
      }
    };
  }

  playWeaponFire(weaponId: QuakeWeaponId, quad = false): void {
    const r = this.ready();
    if (!r) return;
    const now = r.ctx.currentTime;

    if (weaponId === 5 && now - this.lastLgAt < 0.065) return;
    if (weaponId === 5) this.lastLgAt = now;

    if (quad) {
      const qOsc = r.ctx.createOscillator();
      const qGain = r.ctx.createGain();
      qOsc.type = 'sawtooth';
      qOsc.frequency.setValueAtTime(110, now);
      qOsc.frequency.exponentialRampToValueAtTime(52, now + 0.18);
      qGain.gain.setValueAtTime(0.28, now);
      qGain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      qOsc.connect(qGain);
      qGain.connect(r.out);
      qOsc.start(now);
      qOsc.stop(now + 0.2);
    }

    switch (weaponId) {
      case 1:
        this.tone(r.ctx, r.out, 'sawtooth', 180, 110, 0.14, 0.22);
        break;
      case 2:
        this.noiseBurst(r.ctx, r.out, 1400, 0.055, 0.18);
        this.tone(r.ctx, r.out, 'square', 220, 90, 0.05, 0.14);
        break;
      case 3:
        this.noiseBurst(r.ctx, r.out, 900, 0.2, 0.36);
        this.tone(r.ctx, r.out, 'triangle', 150, 48, 0.18, 0.32);
        break;
      case 4:
        this.noiseBurst(r.ctx, r.out, 650, 0.22, 0.3);
        this.tone(r.ctx, r.out, 'sawtooth', 240, 62, 0.24, 0.28);
        break;
      case 5:
        this.tone(r.ctx, r.out, 'sawtooth', 340 + Math.random() * 90, 220, 0.07, 0.16);
        break;
      case 6:
        this.tone(r.ctx, r.out, 'sawtooth', 1240, 140, 0.42, 0.34);
        this.tone(r.ctx, r.out, 'sine', 620, 90, 0.55, 0.24);
        this.noiseBurst(r.ctx, r.out, 2200, 0.12, 0.22);
        break;
    }
  }

  playExplosion(): void {
    const r = this.ready();
    if (!r) return;
    this.noiseBurst(r.ctx, r.out, 420, 0.45, 0.42);
    this.tone(r.ctx, r.out, 'sine', 120, 32, 0.42, 0.45);
  }

  playJumpPad(): void {
    const r = this.ready();
    if (!r) return;
    this.tone(r.ctx, r.out, 'triangle', 180, 760, 0.28, 0.32);
    this.tone(r.ctx, r.out, 'sine', 340, 980, 0.22, 0.2);
  }

  playPickup(kind: QuakePickupKind): void {
    const r = this.ready();
    if (!r) return;
    if (kind === 'quad_damage') {
      this.tone(r.ctx, r.out, 'sawtooth', 140, 420, 0.45, 0.34);
      this.tone(r.ctx, r.out, 'sine', 280, 840, 0.45, 0.24);
      return;
    }
    if (kind.startsWith('weapon_')) {
      this.tone(r.ctx, r.out, 'square', 330, 660, 0.16, 0.22);
      return;
    }
    this.tone(r.ctx, r.out, 'sine', 520, 880, 0.14, 0.2);
  }

  playRespawn(): void {
    const r = this.ready();
    if (!r) return;
    this.tone(r.ctx, r.out, 'sine', 260, 1040, 0.32, 0.22);
  }

  private tone(
    ctx: AudioContext,
    out: GainNode,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    durationSec: number,
    volume: number
  ): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + durationSec);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
    osc.onended = () => {
      try {
        osc.disconnect();
        gain.disconnect();
      } catch {
        /* ignore */
      }
    };
  }

  private noiseBurst(
    ctx: AudioContext,
    out: GainNode,
    cutoffHz: number,
    durationSec: number,
    volume: number
  ): void {
    if (!this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffHz, now);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    src.start(now);
    src.stop(now + durationSec + 0.02);
    src.onended = () => {
      try {
        src.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        /* ignore */
      }
    };
  }

  dispose(): void {
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
    }
    this.ctx = undefined;
    this.master = undefined;
    this.noiseBuffer = undefined;
  }
}
