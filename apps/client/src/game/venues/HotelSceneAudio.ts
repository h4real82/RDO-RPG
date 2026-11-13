/**
 * Fully procedural audio for the hotel room scene: cloth rustle, bed rhythm,
 * muffled moans, the loud "YEEHA!" and the banknote throw. Everything is
 * optional - browsers with blocked or missing audio simply stay silent.
 */
export class HotelSceneAudio {
  private context?: AudioContext;
  private master?: GainNode;
  private noise?: AudioBuffer;
  private act?: { gain: GainNode; sources: AudioScheduledSourceNode[] };
  private voice?: SpeechSynthesisVoice;
  private voiceListener = false;
  private disposed = false;

  enable(): void {
    const context = this.ready();
    if (context?.state === 'suspended') void context.resume().catch(() => undefined);
    this.watchVoices();
  }

  /** Speech voices arrive asynchronously in most browsers. */
  private watchVoices(): void {
    if (this.voiceListener || typeof window === 'undefined' || !window.speechSynthesis) return;
    this.voiceListener = true;
    try {
      window.speechSynthesis.addEventListener?.('voiceschanged', () => {
        this.voice = undefined;
        this.pickMaleVoice();
      });
    } catch { /* optional */ }
  }

  /** Picks a deep male voice for the cowboy's shout. */
  private pickMaleVoice(): SpeechSynthesisVoice | undefined {
    if (this.voice) return this.voice;
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    let voices: SpeechSynthesisVoice[] = [];
    try { voices = window.speechSynthesis.getVoices?.() ?? []; } catch { return; }
    if (!voices.length) return;
    const preferred = [
      /microsoft\s+(david|george|mark|ryan|guy|hans|stefan|klaus|conrad|christoph)/i,
      /google\s+(uk english male|us english male|deutsch)/i,
      /\b(david|alex|daniel|fred|ralph|hans|stefan|mark|george|james|male)\b/i,
    ];
    for (const pattern of preferred) {
      const match = voices.find(voice => pattern.test(voice.name));
      if (match) { this.voice = match; return match; }
    }
    const fallback = voices.find(voice => /de[-_]DE/i.test(voice.lang)
      && !/female|frau|weiblich|hedda|katja|zira|samantha|victoria|anna|marlene/i.test(voice.name))
      ?? voices.find(voice => !/female|frau|weiblich|hedda|katja|zira|samantha|victoria|anna|marlene/i.test(voice.name));
    this.voice = fallback;
    return fallback;
  }

  private ready(): AudioContext | undefined {
    if (this.disposed || typeof AudioContext === 'undefined') return;
    try {
      this.context ??= new AudioContext();
      return this.context;
    } catch {
      return;
    }
  }

  private output(context: AudioContext): GainNode {
    if (!this.master) {
      this.master = context.createGain();
      this.master.gain.value = .9;
      // Gentle bus compression keeps claps, moans and the shout glued together
      // and prevents clipping on the louder climax.
      try {
        const compressor = context.createDynamicsCompressor();
        compressor.threshold.value = -18;
        compressor.knee.value = 12;
        compressor.ratio.value = 4;
        compressor.attack.value = .003;
        compressor.release.value = .25;
        this.master.connect(compressor).connect(context.destination);
      } catch {
        this.master.connect(context.destination);
      }
    }
    return this.master;
  }

  private noiseBuffer(context: AudioContext): AudioBuffer {
    if (this.noise) return this.noise;
    const length = Math.floor(context.sampleRate * 1.2);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let index = 0; index < length; index++) data[index] = Math.random() * 2 - 1;
    this.noise = buffer;
    return buffer;
  }

  /** Filtered noise burst used for cloth, bed creaks and paper. */
  private burst(context: AudioContext, target: AudioNode, at: number,
    frequency: number, q: number, volume: number, decay: number): void {
    const source = context.createBufferSource();
    source.buffer = this.noiseBuffer(context);
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = frequency;
    band.Q.value = q;
    const gain = context.createGain();
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(.0002, volume), at + .03);
    gain.gain.exponentialRampToValueAtTime(.0001, at + decay);
    source.connect(band).connect(gain).connect(target);
    source.start(at);
    source.stop(at + decay + .02);
  }

  rustle(strength = 1): void {
    const context = this.ready();
    if (!context || context.state !== 'running') return;
    this.burst(context, this.output(context), context.currentTime, 1650, .7, .1 * strength, .34);
  }

  thump(): void {
    const context = this.ready();
    if (!context || context.state !== 'running') return;
    const now = context.currentTime;
    this.burst(context, this.output(context), now, 320, 1.1, .12, .28);
    const body = context.createOscillator();
    const gain = context.createGain();
    body.type = 'sine';
    body.frequency.setValueAtTime(96, now);
    body.frequency.exponentialRampToValueAtTime(52, now + .22);
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(.09, now + .02);
    gain.gain.exponentialRampToValueAtTime(.0001, now + .3);
    body.connect(gain).connect(this.output(context));
    body.start(now);
    body.stop(now + .32);
  }

  /** Starts the rhythmic bed, claps and moans for the given duration (seconds). */
  startAct(seconds: number, hard = false, climax = true): void {
    const context = this.ready();
    if (!context) return;
    if (context.state === 'suspended') void context.resume().catch(() => undefined);
    this.stopAct();
    const now = context.currentTime;
    const gain = context.createGain();
    gain.gain.value = 1;
    gain.connect(this.output(context));
    const sources: AudioScheduledSourceNode[] = [];
    const rumble = context.createOscillator();
    const rumbleGain = context.createGain();
    rumble.type = 'triangle';
    rumble.frequency.setValueAtTime(hard ? 96 : 84, now);
    rumbleGain.gain.value = hard ? .024 : .018;
    rumble.connect(rumbleGain).connect(gain);
    rumble.start(now);
    rumble.stop(now + seconds + .5);
    sources.push(rumble);
    // Harder second half: faster, louder claps and harder bed creaks.
    const beat = hard ? .5 : .74;
    for (let time = 0, index = 0; time < seconds - .2; time += beat, index++) {
      this.burst(context, gain, now + time, 210, 1.1, hard ? .05 : .036, hard ? .14 : .17);
      this.clap(context, gain, now + time + .04, hard || index % 4 === 0);
    }
    for (let time = .8, index = 0; time < seconds - 1.3; time += hard ? 1.1 : 1.5, index++) {
      this.moan(context, gain, now + time, hard ? 1.45 : 1.15, false, index);
    }
    // She climaxes just before the cowboy's shout.
    if (climax) this.moan(context, gain, now + Math.max(1, seconds - 1.05), 2.0, true, 0);
    this.act = { gain, sources };
  }

  /** Broadband skin-on-skin clap: filtered noise plus a short low body. */
  private clap(context: AudioContext, target: AudioNode, at: number, accent: boolean): void {
    const source = context.createBufferSource();
    source.buffer = this.noiseBuffer(context);
    const high = context.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = 850;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = accent ? 1850 : 2350;
    band.Q.value = .65;
    const gain = context.createGain();
    const peak = accent ? .21 : .14;
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + .004);
    gain.gain.exponentialRampToValueAtTime(.0001, at + (accent ? .12 : .085));
    source.connect(high).connect(band).connect(gain).connect(target);
    source.start(at, Math.random() * .4);
    source.stop(at + .16);
    const body = context.createOscillator();
    const bodyGain = context.createGain();
    body.type = 'sine';
    body.frequency.setValueAtTime(118, at);
    body.frequency.exponentialRampToValueAtTime(64, at + .07);
    bodyGain.gain.setValueAtTime(.0001, at);
    bodyGain.gain.exponentialRampToValueAtTime(accent ? .055 : .033, at + .008);
    bodyGain.gain.exponentialRampToValueAtTime(.0001, at + .09);
    body.connect(bodyGain).connect(target);
    body.start(at);
    body.stop(at + .1);
  }

  private moan(context: AudioContext, target: AudioNode, at: number, intensity: number,
    climax: boolean, index: number): void {
    if (climax) {
      this.vowel(context, target, at, {
        pitch: [320, 560, 660, 520, 330],
        formants: [880, 1500, 3050],
        gain: intensity,
        duration: 1.35,
        vibrato: .03,
        breath: .012,
      });
      return;
    }
    const base = 190 + (index % 3) * 20;
    this.vowel(context, target, at, {
      pitch: [base, base + 95, base + 50, base - 15],
      formants: index % 2 === 0 ? [700, 1150, 2800] : [520, 900, 2550],
      gain: intensity,
      duration: .95,
      vibrato: .02,
      breath: .008,
    });
  }

  /** Formant voice: a glottal sawtooth shaped by three vowel formants. */
  private vowel(context: AudioContext, target: AudioNode, at: number, options: {
    pitch: readonly number[];
    formants: readonly [number, number, number];
    gain: number;
    duration: number;
    vibrato: number;
    breath: number;
  }): void {
    const voice = context.createOscillator();
    voice.type = 'sawtooth';
    voice.frequency.setValueAtTime(options.pitch[0], at);
    for (let index = 1; index < options.pitch.length; index++) {
      voice.frequency.linearRampToValueAtTime(options.pitch[index],
        at + options.duration * index / (options.pitch.length - 1));
    }
    const mix = context.createGain();
    mix.gain.value = 1;
    const envelope = context.createGain();
    const attack = Math.min(.12, options.duration * .18);
    envelope.gain.setValueAtTime(.0001, at);
    envelope.gain.exponentialRampToValueAtTime(options.gain, at + attack);
    envelope.gain.setValueAtTime(options.gain, at + options.duration * .62);
    envelope.gain.exponentialRampToValueAtTime(.0001, at + options.duration);
    const levels = [1, .62, .3];
    options.formants.forEach((frequency, index) => {
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = frequency;
      filter.Q.value = 7 + index * 3;
      const level = context.createGain();
      level.gain.value = levels[index];
      voice.connect(filter).connect(level).connect(mix);
    });
    mix.connect(envelope).connect(target);
    const vibrato = context.createOscillator();
    const vibratoGain = context.createGain();
    vibrato.type = 'sine';
    vibrato.frequency.value = 5.4;
    vibratoGain.gain.value = options.pitch[0] * options.vibrato;
    vibrato.connect(vibratoGain).connect(voice.frequency);
    voice.start(at);
    voice.stop(at + options.duration + .02);
    vibrato.start(at);
    vibrato.stop(at + options.duration + .02);
    if (options.breath > 0) {
      const breath = context.createBufferSource();
      breath.buffer = this.noiseBuffer(context);
      const filter = context.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 1400;
      const gain = context.createGain();
      gain.gain.setValueAtTime(.0001, at);
      gain.gain.exponentialRampToValueAtTime(options.breath, at + .06);
      gain.gain.exponentialRampToValueAtTime(.0001, at + options.duration);
      breath.connect(filter).connect(gain).connect(envelope);
      breath.start(at);
      breath.stop(at + options.duration + .02);
    }
  }

  stopAct(): void {
    const act = this.act;
    if (!act) return;
    this.act = undefined;
    for (const source of act.sources) {
      try { source.stop(); } catch { /* already stopped */ }
    }
    try { act.gain.disconnect(); } catch { /* disconnected */ }
  }

  /** Energetic "YEE-HAW": male speech layer plus a driven two-syllable formant shout. */
  yeehaw(): void {
    try {
      const speech = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
      if (speech && typeof SpeechSynthesisUtterance !== 'undefined') {
        const utterance = new SpeechSynthesisUtterance('Yeehaw!');
        const voice = this.pickMaleVoice();
        if (voice) {
          utterance.voice = voice;
          utterance.lang = voice.lang;
        }
        utterance.rate = .92;
        utterance.pitch = .3;
        utterance.volume = 1;
        speech.cancel();
        speech.speak(utterance);
      }
    } catch { /* speech is a bonus */ }
    const context = this.ready();
    if (!context || context.state !== 'running') return;
    const now = context.currentTime;
    const output = this.output(context);
    // Soft saturation adds the chest/energy of a real shout.
    const shaper = context.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let index = 0; index < curve.length; index++) {
      const x = (index / (curve.length - 1)) * 2 - 1;
      curve[index] = Math.tanh(2.6 * x);
    }
    shaper.curve = curve;
    shaper.oversample = '2x';
    const shout = context.createGain();
    shout.gain.value = .85;
    shaper.connect(shout).connect(output);
    // "YEE" (bright, rising) …
    this.vowel(context, shaper, now, {
      pitch: [300, 560, 640],
      formants: [330, 2250, 3000],
      gain: 1.5,
      duration: .3,
      vibrato: .02,
      breath: .015,
    });
    // … then "HAW" (deep, falling) with full energy.
    this.vowel(context, shaper, now + .28, {
      pitch: [640, 560, 320, 200],
      formants: [780, 1180, 2800],
      gain: 2.0,
      duration: .9,
      vibrato: .04,
      breath: .02,
    });
  }

  money(): void {
    const context = this.ready();
    if (!context || context.state !== 'running') return;
    const now = context.currentTime;
    const output = this.output(context);
    for (let index = 0; index < 4; index++) {
      this.burst(context, output, now + index * .09, 2400 + index * 320, .8, .06, .2);
    }
    for (let index = 0; index < 3; index++) {
      const at = now + .1 + index * .12;
      const coin = context.createOscillator();
      const gain = context.createGain();
      coin.type = 'sine';
      coin.frequency.setValueAtTime(1250 + index * 260, at);
      gain.gain.setValueAtTime(.0001, at);
      gain.gain.exponentialRampToValueAtTime(.035, at + .01);
      gain.gain.exponentialRampToValueAtTime(.0001, at + .14);
      coin.connect(gain).connect(output);
      coin.start(at);
      coin.stop(at + .16);
    }
  }

  dispose(): void {
    this.disposed = true;
    this.stopAct();
    try { window.speechSynthesis?.cancel(); } catch { /* no speech */ }
    try { this.master?.disconnect(); } catch { /* disconnected */ }
    this.master = undefined;
    this.noise = undefined;
    const context = this.context;
    this.context = undefined;
    if (context) void context.close().catch(() => undefined);
  }
}

