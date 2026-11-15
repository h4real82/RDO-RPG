/**
 * Procedural Web Audio Engine for RDO-RPG Chaos Ecosystem (V5.0)
 * Provides zero-external-dependency, low-latency spatial and synthesized audio cues:
 * - "YEEEHA!" vocal shout
 * - Chemical water trough detonation & concussive blast
 * - Concussion tinnitus sine-wave ringing (4.2 kHz)
 * - Metallic trash can rattling in saloon alley
 * - Comic cat devour crunch & deep belch
 * - Wet feces throw & face-dunk squelches
 * - Modern GSG9 tactical radio alert & suppressed bursts
 */
export class ChaosAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private isMuted: boolean = false;

  constructor() {
    // AudioContext will be lazily created or resumed on first user interaction
  }

  private initContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(0.85, this.ctx.currentTime);
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return this.ctx;
    } catch (err) {
      console.warn('[ChaosAudioEngine] Web Audio initialization deferred:', err);
      return null;
    }
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(muted ? 0 : 0.85, this.ctx.currentTime);
    }
  }

  /**
   * "YEEEHA!" Vocal Shout
   * Synthesized pitch sweep rising from 280Hz up to 720Hz with vocal harmonics and formant filtering
   */
  public playYeeha(): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc.type = 'sawtooth';
      // Pitch trajectory for "YEEE-HA!"
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(740, now + 0.35);
      osc.frequency.setValueAtTime(740, now + 0.42);
      osc.frequency.exponentialRampToValueAtTime(380, now + 0.85);

      // Vocal formant bandpass
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1400, now);
      filter.Q.setValueAtTime(2.5, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.7, now + 0.1);
      gain.gain.setValueAtTime(0.65, now + 0.45);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + 0.92);
    } catch (err) {
      console.error('[ChaosAudioEngine] playYeeha error:', err);
    }
  }

  /**
   * Chemical Water Trough Detonation
   * Massive sub-bass punch + lowpass filtered noise explosion + sharp wood snap
   */
  public playTroughExplosion(): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;

      // 1. Sub-bass boom
      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      subOsc.type = 'sine';
      subOsc.frequency.setValueAtTime(95, now);
      subOsc.frequency.exponentialRampToValueAtTime(22, now + 1.2);
      subGain.gain.setValueAtTime(1.0, now);
      subGain.gain.exponentialRampToValueAtTime(0.001, now + 1.4);
      subOsc.connect(subGain);
      subGain.connect(this.masterGain);
      subOsc.start(now);
      subOsc.stop(now + 1.45);

      // 2. Filtered noise explosion body
      const bufferSize = ctx.sampleRate * 1.5;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }

      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600, now);
      filter.frequency.exponentialRampToValueAtTime(80, now + 1.2);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.9, now);
      noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 1.3);

      whiteNoise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(this.masterGain);
      whiteNoise.start(now);
      whiteNoise.stop(now + 1.35);

      // 3. Wood snap / debris splinter
      const snapOsc = ctx.createOscillator();
      const snapGain = ctx.createGain();
      snapOsc.type = 'triangle';
      snapOsc.frequency.setValueAtTime(620, now);
      snapOsc.frequency.exponentialRampToValueAtTime(110, now + 0.15);
      snapGain.gain.setValueAtTime(0.8, now);
      snapGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      snapOsc.connect(snapGain);
      snapGain.connect(this.masterGain);
      snapOsc.start(now);
      snapOsc.stop(now + 0.2);
    } catch (err) {
      console.error('[ChaosAudioEngine] playTroughExplosion error:', err);
    }
  }

  /**
   * Concussion Shockwave Tinnitus (4.2 kHz)
   * High-pitched pure sine wave slowly fading out over durationMs
   */
  public playTinnitusStun(durationMs = 4000): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const durationSec = durationMs / 1000;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(4200, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.35, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

      osc.connect(gain);
      gain.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + durationSec + 0.05);
    } catch (err) {
      console.error('[ChaosAudioEngine] playTinnitusStun error:', err);
    }
  }

  /**
   * Metallic Trash Can Rattle & Saloon Door Breach
   * Complex FM synthesis creating a metallic clang and rattling reverberation in the back alley
   */
  public playTrashCanRattle(): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;

      // FM Modulator -> Carrier
      const carrier = ctx.createOscillator();
      const modulator = ctx.createOscillator();
      const modGain = ctx.createGain();
      const mainGain = ctx.createGain();

      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(440, now);
      carrier.frequency.exponentialRampToValueAtTime(180, now + 0.6);

      modulator.type = 'square';
      modulator.frequency.setValueAtTime(190, now);
      modGain.gain.setValueAtTime(380, now);
      modGain.gain.exponentialRampToValueAtTime(20, now + 0.5);

      modulator.connect(modGain);
      modGain.connect(carrier.frequency);

      mainGain.gain.setValueAtTime(0.7, now);
      mainGain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);

      carrier.connect(mainGain);
      mainGain.connect(this.masterGain);

      modulator.start(now);
      carrier.start(now);
      modulator.stop(now + 0.72);
      carrier.stop(now + 0.72);
    } catch (err) {
      console.error('[ChaosAudioEngine] playTrashCanRattle error:', err);
    }
  }

  /**
   * Comic Cat Devour Crunch
   */
  public playCatDevourCrunch(): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(320, now);
      osc.frequency.linearRampToValueAtTime(140, now + 0.22);

      gain.gain.setValueAtTime(0.6, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

      osc.connect(gain);
      gain.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + 0.26);
    } catch (err) {
      console.error('[ChaosAudioEngine] playCatDevourCrunch error:', err);
    }
  }

  /**
   * Loud Resonant Comic Belch ("Null Problemo!")
   */
  public playBelch(): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(84, now);
      osc.frequency.linearRampToValueAtTime(52, now + 0.75);

      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(450, now);
      filter.Q.setValueAtTime(3.0, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.8, now + 0.05);
      gain.gain.setValueAtTime(0.7, now + 0.5);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + 0.82);
    } catch (err) {
      console.error('[ChaosAudioEngine] playBelch error:', err);
    }
  }

  /**
   * Squelchy Feces Impact & Face Dunk Sound
   */
  public playFecesSquelch(): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(75, now + 0.28);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(600, now);

      gain.gain.setValueAtTime(0.85, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + 0.32);
    } catch (err) {
      console.error('[ChaosAudioEngine] playFecesSquelch error:', err);
    }
  }

  /**
   * GSG9 Smartphone / Dispatch Alert & Radio Chirp
   */
  public playGSG9RadioAlert(): void {
    if (this.isMuted) return;
    const ctx = this.initContext();
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;

      // Two-tone modern tactical dispatcher beep
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(880, now); // A5

      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1174, now + 0.12); // D6

      gain.gain.setValueAtTime(0.4, now);
      gain.gain.setValueAtTime(0.01, now + 0.11);
      gain.gain.setValueAtTime(0.4, now + 0.12);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      osc1.connect(gain);
      osc2.connect(gain);
      gain.connect(this.masterGain);

      osc1.start(now);
      osc1.stop(now + 0.11);
      osc2.start(now + 0.12);
      osc2.stop(now + 0.36);
    } catch (err) {
      console.error('[ChaosAudioEngine] playGSG9RadioAlert error:', err);
    }
  }

  public dispose(): void {
    try {
      if (this.ctx && this.ctx.state !== 'closed') {
        void this.ctx.close();
      }
    } catch (err) {
      console.warn('[ChaosAudioEngine] dispose error:', err);
    } finally {
      this.ctx = null;
      this.masterGain = null;
    }
  }
}
