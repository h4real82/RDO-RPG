import type { AnnouncerCue } from '../types';

const CUE_TEXT: Record<AnnouncerCue, string> = {
  THREE: 'Three',
  TWO: 'Two',
  ONE: 'One',
  FIGHT: 'Fight!',
  QUAD_DAMAGE: 'Quad Damage!',
  IMPRESSIVE: 'Impressive!',
  EXCELLENT: 'Excellent!',
  TAKEN_LEAD: 'You have taken the lead!',
};

/**
 * Quake 2-inspired deep gravelly announcer combining low-pitched Web Speech
 * synthesis with an industrial metallic Web Audio backing stinger.
 */
export class QuakeAnnouncer {
  private ctx?: AudioContext;
  private master?: GainNode;
  private disposed = false;
  private muted = false;
  private lastSpokenAt = new Map<AnnouncerCue, number>();

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master) {
      this.master.gain.value = muted ? 0 : 0.3;
    }
    if (muted && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
    }
  }

  async enable(): Promise<void> {
    if (this.disposed || typeof AudioContext === 'undefined') return;
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.3;
        this.master.connect(this.ctx.destination);
      }
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
    } catch {
      /* ignore */
    }
  }

  announce(cue: AnnouncerCue): void {
    if (this.disposed || this.muted) return;
    const nowMs = performance.now();
    const prev = this.lastSpokenAt.get(cue) ?? 0;
    if (nowMs - prev < 1100) return;
    this.lastSpokenAt.set(cue, nowMs);

    this.playIndustrialStinger(cue);
    this.speakDeepQuake2(CUE_TEXT[cue]);
  }

  private playIndustrialStinger(cue: AnnouncerCue): void {
    if (!this.ctx || !this.master || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const isMajor = cue === 'FIGHT' || cue === 'QUAD_DAMAGE' || cue === 'TAKEN_LEAD';
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(isMajor ? 92 : 118, now);
    osc.frequency.exponentialRampToValueAtTime(isMajor ? 46 : 74, now + (isMajor ? 0.35 : 0.18));

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(420, now);

    gain.gain.setValueAtTime(isMajor ? 0.32 : 0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isMajor ? 0.38 : 0.2));

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    osc.start(now);
    osc.stop(now + 0.4);
    osc.onended = () => {
      try {
        osc.disconnect();
        filter.disconnect();
        gain.disconnect();
      } catch {
        /* ignore */
      }
    };
  }

  private speakDeepQuake2(text: string): void {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const synth = window.speechSynthesis;
      if (synth.speaking) {
        synth.cancel();
      }
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'en-US';
      // Deep gravelly Quake 2-inspired pitch & pacing
      utter.pitch = 0.36;
      utter.rate = 0.88;
      utter.volume = 0.92;
      const voices = synth.getVoices();
      const deepEnglish =
        voices.find((v) => /en/i.test(v.lang) && /david|mark|george|daniel|male|guy/i.test(v.name)) ??
        voices.find((v) => /en/i.test(v.lang));
      if (deepEnglish) utter.voice = deepEnglish;
      synth.speak(utter);
    } catch {
      /* SpeechSynthesis is optional across browsers. */
    }
  }

  dispose(): void {
    this.disposed = true;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* ignore */
      }
    }
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
    }
    this.ctx = undefined;
    this.master = undefined;
  }
}
