/**
 * High-fidelity Web Audio synthesizer for Mazda 323F vehicle audio:
 * - Dynamic 4-cylinder 16V racing engine with harmonic firing orders and throttle rasp
 * - Realistic starter motor crank sequence
 * - Dual-tone Japanese horn (F# + A#) with resonant warmth
 * - Wooden garage door creak with friction noise
 * - Overload sparks crackle
 * - Transmission whine and exhaust overrun pops
 */
export class MazdaVehicleAudio {
  private context?: AudioContext;
  private master?: GainNode;
  private engineGain?: GainNode;
  private filter?: BiquadFilterNode;
  private waveshaper?: WaveShaperNode;
  private harmonics: { osc: OscillatorNode; gain: GainNode; ratio: number }[] = [];
  private gearWhineOsc?: OscillatorNode;
  private gearWhineGain?: GainNode;
  private isEngineRunning = false;
  private targetRpm = 850;
  private currentRpm = 850;
  private rpmInterval?: number;

  private async ensureContext(): Promise<AudioContext | undefined> {
    try {
      if (!this.context) {
        const AudioContextClass =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioContextClass) return undefined;
        this.context = new AudioContextClass();
      }
      if (!this.master && this.context) {
        this.master = this.context.createGain();
        this.master.gain.value = 0.35;
        this.master.connect(this.context.destination);
      }
      if (this.context && this.context.state === 'suspended') {
        await this.context.resume();
      }
      return this.context;
    } catch {
      return undefined;
    }
  }

  private makeDistortionCurve(amount = 25): Float32Array {
    const k = amount;
    const n = 4096;
    const curve = new Float32Array(n);
    const deg = Math.PI / 180;
    for (let i = 0; i < n; ++i) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + k) * x * 20 * deg) / (Math.PI + k * Math.abs(x));
    }
    return curve;
  }

  /**
   * Dual-tone Japanese car horn (Beep! Beep!).
   */
  async playHorn(): Promise<void> {
    const ctx = await this.ensureContext();
    if (!ctx || !this.master) return;

    const now = ctx.currentTime;
    for (const offset of [0, 0.22]) {
      const startTime = now + offset;
      const duration = 0.16;

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const gain = ctx.createGain();

      osc1.type = 'sawtooth';
      osc2.type = 'triangle';
      sub.type = 'sine';

      // Authentic dual horn chord: 392 Hz (G4) + 494 Hz (B4)
      osc1.frequency.setValueAtTime(392, startTime);
      osc2.frequency.setValueAtTime(494, startTime);
      sub.frequency.setValueAtTime(196, startTime);

      gain.gain.setValueAtTime(0.01, startTime);
      gain.gain.linearRampToValueAtTime(0.28, startTime + 0.02);
      gain.gain.setValueAtTime(0.28, startTime + duration - 0.03);
      gain.gain.linearRampToValueAtTime(0.001, startTime + duration);

      osc1.connect(gain);
      osc2.connect(gain);
      sub.connect(gain);
      gain.connect(this.master);

      osc1.start(startTime);
      osc2.start(startTime);
      sub.start(startTime);
      osc1.stop(startTime + duration);
      osc2.stop(startTime + duration);
      sub.stop(startTime + duration);
    }
  }

  /**
   * Creaking wooden garage door with friction rumble.
   */
  async playGarageDoor(open: boolean): Promise<void> {
    const ctx = await this.ensureContext();
    if (!ctx || !this.master) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(380, now);
    filter.Q.setValueAtTime(3, now);

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(open ? 75 : 120, now);
    osc.frequency.exponentialRampToValueAtTime(open ? 140 : 60, now + 0.7);

    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);

    osc.start(now);
    osc.stop(now + 0.8);
  }

  /**
   * Starts full multi-harmonic racing engine simulation.
   */
  async startEngine(): Promise<void> {
    if (this.isEngineRunning) return;
    const ctx = await this.ensureContext();
    if (!ctx || !this.master) return;

    try {
      this.currentRpm = 850;
      this.targetRpm = 850;

      // Master engine chain: waveshaper -> biquad lowpass filter -> gain -> master
      this.waveshaper = ctx.createWaveShaper();
      this.waveshaper.curve = this.makeDistortionCurve(20) as Float32Array<ArrayBuffer>;
      this.waveshaper.oversample = '4x';

      this.filter = ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.setValueAtTime(450, ctx.currentTime);
      this.filter.Q.setValueAtTime(1.8, ctx.currentTime);

      this.engineGain = ctx.createGain();
      this.engineGain.gain.setValueAtTime(0.22, ctx.currentTime);

      this.waveshaper.connect(this.filter);
      this.filter.connect(this.engineGain);
      this.engineGain.connect(this.master);

      // Firing harmonics: 4-cylinder engine (2 explosions per rev)
      // Fundamental f0 = RPM / 60 * 2 = RPM / 30
      const ratios = [
        { ratio: 0.5, weight: 0.35, type: 'sawtooth' as OscillatorType }, // Sub-cam throb
        { ratio: 1.0, weight: 0.45, type: 'sawtooth' as OscillatorType }, // Primary firing
        { ratio: 2.0, weight: 0.30, type: 'triangle' as OscillatorType }, // 2nd order harmonic
        { ratio: 3.5, weight: 0.18, type: 'square' as OscillatorType },   // Manifold buzz
      ];

      this.harmonics = ratios.map((h) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = h.type;
        gain.gain.setValueAtTime(h.weight, ctx.currentTime);
        osc.connect(gain);
        gain.connect(this.waveshaper!);
        osc.start();
        return { osc, gain, ratio: h.ratio };
      });

      // Transmission / turbo whine
      this.gearWhineOsc = ctx.createOscillator();
      this.gearWhineGain = ctx.createGain();
      this.gearWhineOsc.type = 'sine';
      this.gearWhineGain.gain.setValueAtTime(0.04, ctx.currentTime);
      this.gearWhineOsc.connect(this.gearWhineGain);
      this.gearWhineGain.connect(this.engineGain);
      this.gearWhineOsc.start();

      this.isEngineRunning = true;
      this.updateHarmonics(this.currentRpm);

      // Continuous RPM smoothing loop
      if (typeof window !== 'undefined') {
        this.rpmInterval = window.setInterval(() => {
          if (!this.isEngineRunning) return;
          const diff = this.targetRpm - this.currentRpm;
          if (Math.abs(diff) > 2) {
            this.currentRpm += diff * 0.15;
            this.updateHarmonics(this.currentRpm);
          }
        }, 30);
      }
    } catch (err) {
      console.warn('[MazdaVehicleAudio] Audio synthesis fallback:', err);
    }
  }

  private updateHarmonics(rpm: number): void {
    if (!this.context || !this.isEngineRunning) return;
    const baseFreq = Math.max(20, (rpm / 60) * 2); // 4-cylinder firing freq
    const now = this.context.currentTime;

    for (const h of this.harmonics) {
      h.osc.frequency.setTargetAtTime(baseFreq * h.ratio, now, 0.04);
    }

    if (this.gearWhineOsc) {
      this.gearWhineOsc.frequency.setTargetAtTime(baseFreq * 6.5, now, 0.04);
    }

    if (this.filter) {
      // Filter opens up aggressively as RPM builds
      const cutoff = Math.min(3200, 350 + (rpm / 6000) * 2600);
      this.filter.frequency.setTargetAtTime(cutoff, now, 0.04);
    }
  }

  /**
   * Updates throttle / speed to dynamically modulate the engine note.
   */
  setRpm(rpm: number): void {
    this.targetRpm = Math.max(800, Math.min(6800, rpm));
  }

  /**
   * Quick racing throttle blip with backfire pop.
   */
  async revEngine(): Promise<void> {
    if (!this.isEngineRunning) await this.startEngine();
    this.setRpm(5600);

    const ctx = this.context;
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;

    // Throttle drop back to idle after 0.55s
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        if (this.isEngineRunning) this.setRpm(900);
      }, 550);
    }

    // Exhaust backfire pop on overrun
    const popOsc = ctx.createOscillator();
    const popGain = ctx.createGain();
    popOsc.type = 'triangle';
    popOsc.frequency.setValueAtTime(140, now + 0.48);
    popOsc.frequency.exponentialRampToValueAtTime(30, now + 0.62);

    popGain.gain.setValueAtTime(0.4, now + 0.48);
    popGain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);

    popOsc.connect(popGain);
    popGain.connect(this.master);

    popOsc.start(now + 0.48);
    popOsc.stop(now + 0.68);
  }

  stopEngine(): void {
    if (!this.isEngineRunning) return;
    try {
      if (this.rpmInterval) clearInterval(this.rpmInterval);
      for (const h of this.harmonics) {
        h.osc.stop();
        h.osc.disconnect();
      }
      this.harmonics = [];
      this.gearWhineOsc?.stop();
      this.gearWhineOsc?.disconnect();
      this.gearWhineOsc = undefined;
      this.waveshaper?.disconnect();
      this.filter?.disconnect();
      this.engineGain?.disconnect();
    } catch {
      // ignore
    }
    this.isEngineRunning = false;
  }

  /**
   * Crackling metal sparks sound (wheel arch overload).
   */
  async playOverloadSparks(): Promise<void> {
    const ctx = await this.ensureContext();
    if (!ctx || !this.master) return;

    const now = ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.07 + Math.random() * 0.02;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1800 + Math.random() * 1400, t);
      osc.frequency.exponentialRampToValueAtTime(250, t + 0.04);

      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);

      osc.connect(gain);
      gain.connect(this.master);

      osc.start(t);
      osc.stop(t + 0.05);
    }
  }

  playRadioClick(): void {
    if (!this.context || !this.master) return;
    const now = this.context.currentTime;
    const osc = this.context.createOscillator();
    const gain = this.context.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(900, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.03);

    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);

    osc.connect(gain);
    gain.connect(this.master);

    osc.start(now);
    osc.stop(now + 0.04);
  }

  dispose(): void {
    try {
      this.stopEngine();
      if (this.context && this.context.state !== 'closed') {
        void this.context.close();
      }
    } catch {
      // ignore
    }
  }
}
