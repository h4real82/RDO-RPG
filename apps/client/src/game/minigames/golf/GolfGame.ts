import {
  CLUBS,
  SURFACES,
  VALENTINE_HOLES,
  calculateLaunchVelocity,
  stepBallPhysics,
  checkHoleCup,
  getScoreName,
  type BallState,
  type ClubType,
  type HoleDefinition,
  type WindState,
} from './GolfRules';
import './GolfGame.css';

export interface GolfGameOptions {
  onFinish?: (totalStrokes: number, scoreToPar: number) => void;
  onClose?: () => void;
}

type SwingState = 'aiming' | 'charging_power' | 'timing_snap' | 'ball_in_flight' | 'hole_complete';

export class GolfGame {
  private container: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;

  // State
  private currentHoleIndex = 0;
  private currentHole: HoleDefinition;
  private ball: BallState;
  private wind: WindState;
  private strokesThisHole = 0;
  private holeScores: number[] = [];
  private selectedClub: ClubType = 'driver';
  private aimYawRad = 0; // Relative to tee-to-pin angle
  private swingState: SwingState = 'aiming';

  // Swing Meter Values
  private swingPower = 0;
  private swingPowerDir = 1;
  private snapAccuracy = 0;
  private snapCursorPos = 1.0;
  private animFrameId: number | null = null;
  private lastTime = 0;

  // Ball trail for visual flight tracking
  private ballTrail: { x: number; y: number; z: number }[] = [];

  // DOM Elements
  private holeTitleEl!: HTMLElement;
  private holeSubEl!: HTMLElement;
  private parEl!: HTMLElement;
  private distPinEl!: HTMLElement;
  private strokeEl!: HTMLElement;
  private scoreEl!: HTMLElement;
  private windSpeedEl!: HTMLElement;
  private windArrowEl!: HTMLElement;
  private lieBadgeEl!: HTMLElement;
  private clubNameEl!: HTMLElement;
  private clubYardsEl!: HTMLElement;
  private meterFillEl!: HTMLElement;
  private meterCursorEl!: HTMLElement;
  private meterPromptEl!: HTMLElement;
  private bannerEl!: HTMLElement;
  private bannerTitleEl!: HTMLElement;
  private bannerSubEl!: HTMLElement;
  private scorecardModalEl: HTMLDivElement | null = null;

  // Web Audio Context
  private audioCtx: AudioContext | null = null;

  constructor(private parent: HTMLElement, private options: GolfGameOptions = {}) {
    this.currentHole = VALENTINE_HOLES[0];
    this.wind = {
      speedMph: 8 + Math.floor(Math.random() * 8),
      directionRad: (Math.random() * 360 * Math.PI) / 180,
    };
    this.ball = {
      x: this.currentHole.teePos.x,
      y: this.currentHole.teePos.y,
      z: this.currentHole.teePos.z,
      vx: 0,
      vy: 0,
      vz: 0,
      inMotion: false,
      lieSurface: 'tee',
    };

    this.container = document.createElement('div');
    this.container.className = 'rdo-golf';

    this.buildUI();
    this.parent.append(this.container);

    this.canvas = this.container.querySelector('.rdo-golf__canvas') as HTMLCanvasElement;
    this.ctx = this.canvas?.getContext('2d') ?? null;

    this.setupListeners();
    this.aimAtPin();
    this.updateHUD();

    this.lastTime = performance.now();
    this.animLoop = this.animLoop.bind(this);
    this.animFrameId = requestAnimationFrame(this.animLoop);
  }

  private buildUI(): void {
    this.container.innerHTML = `
      <div class="rdo-golf__viewport">
        <canvas class="rdo-golf__canvas"></canvas>

        <!-- Top Left Scorebug -->
        <div class="rdo-golf__scorebug rdo-golf__panel">
          <div class="rdo-golf__brand">
            <div class="rdo-golf__brand-sub">EA SPORTS</div>
            <div class="rdo-golf__brand-title">PGA OUTLAW</div>
          </div>
          <div class="rdo-golf__hole-info">
            <div class="rdo-golf__hole-title" id="golf-hole-title">LOCH 1 · MAIN ST.</div>
            <div class="rdo-golf__hole-sub" id="golf-hole-sub">Vom Bahnhof zum General Store</div>
          </div>
          <div class="rdo-golf__metrics">
            <div>
              <div class="rdo-golf__metric-val" id="golf-par">4</div>
              <div class="rdo-golf__metric-lbl">PAR</div>
            </div>
            <div>
              <div class="rdo-golf__metric-val" id="golf-dist-pin">164</div>
              <div class="rdo-golf__metric-lbl">PIN YDS</div>
            </div>
            <div>
              <div class="rdo-golf__metric-val" id="golf-stroke">1</div>
              <div class="rdo-golf__metric-lbl">SCHLAG</div>
            </div>
            <div>
              <div class="rdo-golf__metric-val" id="golf-score">E</div>
              <div class="rdo-golf__metric-lbl">SCORE</div>
            </div>
          </div>
        </div>

        <!-- Top Right Wind & Lie -->
        <div class="rdo-golf__wind-pod rdo-golf__panel">
          <div class="rdo-golf__wind-dial">
            <div class="rdo-golf__wind-arrow" id="golf-wind-arrow"></div>
          </div>
          <div>
            <div class="rdo-golf__wind-text"><span id="golf-wind-speed">8</span> MPH</div>
            <div class="rdo-golf__wind-lbl">WIND</div>
            <div class="rdo-golf__lie-badge" id="golf-lie-badge">TEE (100%)</div>
          </div>
        </div>

        <!-- Center Notification Banner -->
        <div class="rdo-golf__banner" id="golf-banner" style="display: none;">
          <div class="rdo-golf__banner-title" id="golf-banner-title">PERFEKTER TREFFER!</div>
          <div class="rdo-golf__banner-sub" id="golf-banner-sub">Carry: 172 YDS · Gerade Flugbahn</div>
        </div>

        <!-- Bottom Controls -->
        <div class="rdo-golf__footer">
          <!-- Club Card -->
          <div class="rdo-golf__club-card rdo-golf__panel">
            <div class="rdo-golf__club-header">
              <span class="rdo-golf__club-name" id="golf-club-name">1-Wood Driver</span>
              <span class="rdo-golf__club-yards" id="golf-club-yards">~240 YDS</span>
            </div>
            <div class="rdo-golf__club-nav">
              <button class="rdo-golf__btn" id="golf-btn-prev-club">◀ (Q)</button>
              <button class="rdo-golf__btn" id="golf-btn-next-club">(E) ▶</button>
              <button class="rdo-golf__btn" id="golf-btn-aim-pin">🎯 Pin</button>
            </div>
          </div>

          <!-- 3-Click Swing Meter -->
          <div class="rdo-golf__meter-box rdo-golf__panel">
            <div class="rdo-golf__meter-track">
              <div class="rdo-golf__meter-fill" id="golf-meter-fill"></div>
              <div class="rdo-golf__meter-sweetspot"></div>
              <div class="rdo-golf__meter-cursor" id="golf-meter-cursor"></div>
            </div>
            <div class="rdo-golf__meter-prompt" id="golf-meter-prompt">
              Klicken oder [Leertaste] drücken für Rückschwung
            </div>
          </div>

          <!-- Quick Tools -->
          <div class="rdo-golf__tools">
            <button class="rdo-golf__btn rdo-golf__panel" id="golf-btn-scorecard">📋 Scorecard</button>
            <button class="rdo-golf__btn rdo-golf__panel" id="golf-btn-mulligan">↺ Mulligan (R)</button>
            <button class="rdo-golf__btn rdo-golf__panel" id="golf-btn-close">✕ Beenden</button>
          </div>
        </div>
      </div>
    `;

    // Query Elements
    this.holeTitleEl = this.container.querySelector('#golf-hole-title')!;
    this.holeSubEl = this.container.querySelector('#golf-hole-sub')!;
    this.parEl = this.container.querySelector('#golf-par')!;
    this.distPinEl = this.container.querySelector('#golf-dist-pin')!;
    this.strokeEl = this.container.querySelector('#golf-stroke')!;
    this.scoreEl = this.container.querySelector('#golf-score')!;
    this.windSpeedEl = this.container.querySelector('#golf-wind-speed')!;
    this.windArrowEl = this.container.querySelector('#golf-wind-arrow')!;
    this.lieBadgeEl = this.container.querySelector('#golf-lie-badge')!;
    this.clubNameEl = this.container.querySelector('#golf-club-name')!;
    this.clubYardsEl = this.container.querySelector('#golf-club-yards')!;
    this.meterFillEl = this.container.querySelector('#golf-meter-fill')!;
    this.meterCursorEl = this.container.querySelector('#golf-meter-cursor')!;
    this.meterPromptEl = this.container.querySelector('#golf-meter-prompt')!;
    this.bannerEl = this.container.querySelector('#golf-banner')!;
    this.bannerTitleEl = this.container.querySelector('#golf-banner-title')!;
    this.bannerSubEl = this.container.querySelector('#golf-banner-sub')!;
  }

  private setupListeners(): void {
    const handleSwingAction = () => {
      try {
        this.initAudio();
        if (this.swingState === 'aiming') {
          // Click 1: Start power charging
          this.swingState = 'charging_power';
          this.swingPower = 0;
          this.swingPowerDir = 1;
          this.meterPromptEl.textContent = 'Klicken zum Einrasten der Schlagkraft!';
        } else if (this.swingState === 'charging_power') {
          // Click 2: Lock power, start snap sweetspot cursor
          this.swingState = 'timing_snap';
          this.snapCursorPos = 1.0;
          this.meterPromptEl.textContent = 'Klicken im Sweetspot für präzisen Schlag!';
        } else if (this.swingState === 'timing_snap') {
          // Click 3: Execute shot!
          // Sweetspot is at 80% (0.80), snap accuracy in range -1..+1
          const error = (this.snapCursorPos - 0.80) / 0.15;
          this.snapAccuracy = Math.max(-1.0, Math.min(1.0, error));
          this.executeShot();
        } else if (this.swingState === 'hole_complete') {
          this.nextHole();
        }
      } catch (err) {
        console.error('Golf swing error:', err);
      }
    };

    // Click on viewport / meter
    const viewport = this.container.querySelector('.rdo-golf__viewport') as HTMLElement;
    viewport.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      if (target.closest('button')) return; // ignore UI buttons
      handleSwingAction();
    });

    // Keyboard controls
    const keyListener = (e: KeyboardEvent) => {
      try {
        if (!this.container.isConnected) return;
        const key = e.key.toLowerCase();
        if (key === ' ' || key === 'enter') {
          e.preventDefault();
          handleSwingAction();
        } else if (key === 'q' || key === 'arrowup') {
          e.preventDefault();
          this.cycleClub(-1);
        } else if (key === 'e' || key === 'arrowdown') {
          e.preventDefault();
          this.cycleClub(1);
        } else if (key === 'a' || key === 'arrowleft') {
          e.preventDefault();
          this.aimYawRad -= 0.04;
        } else if (key === 'd' || key === 'arrowright') {
          e.preventDefault();
          this.aimYawRad += 0.04;
        } else if (key === 'r') {
          e.preventDefault();
          this.mulligan();
        }
      } catch (err) {
        console.error('Golf keydown error:', err);
      }
    };
    window.addEventListener('keydown', keyListener);

    // Button listeners
    this.container.querySelector('#golf-btn-prev-club')?.addEventListener('click', () => this.cycleClub(-1));
    this.container.querySelector('#golf-btn-next-club')?.addEventListener('click', () => this.cycleClub(1));
    this.container.querySelector('#golf-btn-aim-pin')?.addEventListener('click', () => this.aimAtPin());
    this.container.querySelector('#golf-btn-scorecard')?.addEventListener('click', () => this.showScorecard());
    this.container.querySelector('#golf-btn-mulligan')?.addEventListener('click', () => this.mulligan());
    this.container.querySelector('#golf-btn-close')?.addEventListener('click', () => {
      if (this.options.onClose) this.options.onClose();
      this.dispose();
    });
  }

  private initAudio(): void {
    if (!this.audioCtx) {
      try {
        const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        this.audioCtx = new AudioCtor();
      } catch {
        // Audio unavailable
      }
    }
  }

  private playTone(freq: number, duration: number, type: OscillatorType = 'sine', volume: number = 0.1): void {
    if (!this.audioCtx) return;
    try {
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, this.audioCtx.currentTime);
      gain.gain.setValueAtTime(volume, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, this.audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start();
      osc.stop(this.audioCtx.currentTime + duration);
    } catch {
      // Audio playback suppressed
    }
  }

  private playSwingSound(): void {
    this.playTone(220, 0.12, 'sawtooth', 0.08);
    setTimeout(() => this.playTone(480, 0.18, 'triangle', 0.15), 50);
  }

  private playBounceSound(): void {
    this.playTone(160, 0.08, 'sine', 0.06);
  }

  private playCupSinkSound(): void {
    this.playTone(523, 0.15, 'sine', 0.12);
    setTimeout(() => this.playTone(659, 0.15, 'sine', 0.14), 100);
    setTimeout(() => this.playTone(784, 0.25, 'triangle', 0.16), 200);
  }

  private cycleClub(direction: number): void {
    const clubKeys = Object.keys(CLUBS) as ClubType[];
    const idx = clubKeys.indexOf(this.selectedClub);
    let nextIdx = idx + direction;
    if (nextIdx < 0) nextIdx = clubKeys.length - 1;
    if (nextIdx >= clubKeys.length) nextIdx = 0;
    this.selectedClub = clubKeys[nextIdx];
    this.updateHUD();
  }

  private aimAtPin(): void {
    const dx = this.currentHole.pinPos.x - this.ball.x;
    const dz = this.currentHole.pinPos.z - this.ball.z;
    this.aimYawRad = Math.atan2(dx, dz);
  }

  private executeShot(): void {
    this.strokesThisHole++;
    this.playSwingSound();

    const launch = calculateLaunchVelocity(
      this.selectedClub,
      this.swingPower,
      this.aimYawRad,
      this.snapAccuracy,
      this.ball.lieSurface
    );

    this.ball.vx = launch.vx;
    this.ball.vy = launch.vy;
    this.ball.vz = launch.vz;
    this.ball.inMotion = true;
    this.swingState = 'ball_in_flight';
    this.ballTrail = [{ x: this.ball.x, y: this.ball.y, z: this.ball.z }];

    // Quality Callout Banner
    const isPure = Math.abs(this.snapAccuracy) < 0.2;
    const isHook = this.snapAccuracy < -0.4;
    const isSlice = this.snapAccuracy > 0.4;

    this.bannerTitleEl.textContent = isPure
      ? 'PERFEKTER TREFFER!'
      : isHook
      ? 'HOOK / DRALL LINKS'
      : isSlice
      ? 'SLICE / DRALL RECHTS'
      : 'GUTER SCHWUNG';
    this.bannerSubEl.textContent = `Kraft: ${Math.round(this.swingPower)}% · Schläger: ${CLUBS[this.selectedClub].shortName}`;
    this.bannerEl.style.display = 'block';

    setTimeout(() => {
      this.bannerEl.style.display = 'none';
    }, 2800);

    this.updateHUD();
  }

  private updateHUD(): void {
    const dx = this.currentHole.pinPos.x - this.ball.x;
    const dz = this.currentHole.pinPos.z - this.ball.z;
    const distYards = Math.round(Math.hypot(dx, dz) * 1.0936);

    this.holeTitleEl.textContent = `LOCH ${this.currentHole.number} · ${this.currentHole.name.toUpperCase()}`;
    this.holeSubEl.textContent = this.currentHole.subname;
    this.parEl.textContent = String(this.currentHole.par);
    this.distPinEl.textContent = String(distYards);
    this.strokeEl.textContent = String(this.strokesThisHole + 1);

    // Running tournament score
    let totalScoreDiff = 0;
    for (let i = 0; i < this.holeScores.length; i++) {
      totalScoreDiff += this.holeScores[i] - VALENTINE_HOLES[i].par;
    }
    this.scoreEl.textContent =
      totalScoreDiff === 0 ? 'E' : totalScoreDiff > 0 ? `+${totalScoreDiff}` : `${totalScoreDiff}`;

    // Wind
    this.windSpeedEl.textContent = String(this.wind.speedMph);
    const deg = (this.wind.directionRad * 180) / Math.PI;
    this.windArrowEl.style.transform = `rotate(${deg}deg)`;

    // Lie
    this.lieBadgeEl.textContent = `${SURFACES[this.ball.lieSurface].name.toUpperCase()} (${Math.round(
      SURFACES[this.ball.lieSurface].powerMultiplier * 100
    )}%)`;

    // Club
    const cfg = CLUBS[this.selectedClub];
    this.clubNameEl.textContent = cfg.name;
    this.clubYardsEl.textContent = `~${cfg.typicalYards} YDS`;

    // Recommend putter if on green
    if (distYards < 18 && this.selectedClub !== 'putter' && this.strokesThisHole > 0) {
      this.selectedClub = 'putter';
      this.clubNameEl.textContent = CLUBS.putter.name;
      this.clubYardsEl.textContent = `~${CLUBS.putter.typicalYards} YDS`;
    }
  }

  private animLoop(time: number): void {
    const dt = Math.min(0.05, (time - this.lastTime) / 1000);
    this.lastTime = time;

    // Update Swing Meter Animations
    if (this.swingState === 'charging_power') {
      this.swingPower += this.swingPowerDir * dt * 90;
      if (this.swingPower >= 100) {
        this.swingPower = 100;
        this.swingPowerDir = -1;
      } else if (this.swingPower <= 10) {
        this.swingPower = 10;
        this.swingPowerDir = 1;
      }
      this.meterFillEl.style.width = `${this.swingPower}%`;
      this.meterCursorEl.style.left = `${this.swingPower}%`;
    } else if (this.swingState === 'timing_snap') {
      // Rapid cursor movement for snap timing
      this.snapCursorPos -= dt * 1.4;
      if (this.snapCursorPos <= 0) {
        this.snapCursorPos = 1.0; // cycle
      }
      this.meterCursorEl.style.left = `${this.snapCursorPos * 100}%`;
    }

    // Step Ball in Flight
    if (this.swingState === 'ball_in_flight' && this.ball.inMotion) {
      const step = stepBallPhysics(this.ball, this.wind, this.currentHole.teePos.y, dt);
      this.ball = step.ball;

      if (step.bounced) {
        this.playBounceSound();
      }

      this.ballTrail.push({ x: this.ball.x, y: this.ball.y, z: this.ball.z });
      if (this.ballTrail.length > 50) this.ballTrail.shift();

      // Check Cup Sink
      if (checkHoleCup(this.ball, this.currentHole.pinPos, 0.55) && Math.abs(this.ball.vy) < 1.0) {
        this.ball.inMotion = false;
        this.ball.x = this.currentHole.pinPos.x;
        this.ball.z = this.currentHole.pinPos.z;
        this.onHoleOut();
      } else if (step.stopped) {
        // Ball came to rest on the course
        this.onBallRested();
      }
    }

    this.renderCanvas();

    if (this.container.isConnected) {
      this.animFrameId = requestAnimationFrame(this.animLoop);
    }
  }

  private onBallRested(): void {
    this.swingState = 'aiming';
    this.swingPower = 0;
    this.meterFillEl.style.width = '0%';
    this.meterCursorEl.style.left = '0%';
    this.meterPromptEl.textContent = 'Klicken oder [Leertaste] drücken für den nächsten Schlag';

    // Surface calculation: check distance to road vs rough
    const distToPin = Math.hypot(
      this.currentHole.pinPos.x - this.ball.x,
      this.currentHole.pinPos.z - this.ball.z
    );
    if (distToPin <= this.currentHole.greenRadius) {
      this.ball.lieSurface = 'fairway'; // Green is treated as smooth fairway
    } else if (Math.abs(this.ball.x) < 25) {
      this.ball.lieSurface = 'fairway';
    } else {
      this.ball.lieSurface = Math.random() > 0.4 ? 'rough' : 'mud';
    }

    this.aimAtPin();
    this.updateHUD();
  }

  private onHoleOut(): void {
    this.swingState = 'hole_complete';
    this.playCupSinkSound();

    this.holeScores.push(this.strokesThisHole);
    const scoreName = getScoreName(this.strokesThisHole, this.currentHole.par);

    this.bannerTitleEl.textContent = `EINGELOCHT! ${scoreName}`;
    this.bannerSubEl.textContent = `Loch ${this.currentHole.number} mit ${this.strokesThisHole} Schlägen beendet! [Klick] für nächstes Loch`;
    this.bannerEl.style.display = 'block';

    this.meterPromptEl.textContent = 'Klicken zum Fortfahren …';
    this.updateHUD();
  }

  private nextHole(): void {
    this.bannerEl.style.display = 'none';

    if (this.currentHoleIndex + 1 < VALENTINE_HOLES.length) {
      this.currentHoleIndex++;
      this.currentHole = VALENTINE_HOLES[this.currentHoleIndex];
      this.strokesThisHole = 0;
      this.ball = {
        x: this.currentHole.teePos.x,
        y: this.currentHole.teePos.y,
        z: this.currentHole.teePos.z,
        vx: 0,
        vy: 0,
        vz: 0,
        inMotion: false,
        lieSurface: 'tee',
      };
      this.selectedClub = 'driver';
      this.swingState = 'aiming';
      this.ballTrail = [];
      this.aimAtPin();
      this.updateHUD();
    } else {
      // Tournament finished!
      this.showScorecard(true);
    }
  }

  private mulligan(): void {
    this.ball = {
      x: this.currentHole.teePos.x,
      y: this.currentHole.teePos.y,
      z: this.currentHole.teePos.z,
      vx: 0,
      vy: 0,
      vz: 0,
      inMotion: false,
      lieSurface: 'tee',
    };
    this.strokesThisHole = 0;
    this.swingState = 'aiming';
    this.ballTrail = [];
    this.aimAtPin();
    this.updateHUD();
  }

  private showScorecard(tournamentFinished: boolean = false): void {
    if (this.scorecardModalEl) {
      this.scorecardModalEl.remove();
    }

    const modal = document.createElement('div');
    modal.className = 'rdo-golf__modal-backdrop';

    let totalPar = 0;
    let totalStrokes = 0;

    let rowsHtml = '';
    for (let i = 0; i < VALENTINE_HOLES.length; i++) {
      const h = VALENTINE_HOLES[i];
      totalPar += h.par;
      const strokes = this.holeScores[i];
      const strokeText = strokes !== undefined ? String(strokes) : i === this.currentHoleIndex ? `${this.strokesThisHole}*` : '-';
      if (strokes !== undefined) totalStrokes += strokes;

      rowsHtml += `
        <tr>
          <td>Loch ${h.number}</td>
          <td>${h.name}</td>
          <td>${h.par}</td>
          <td>${strokeText}</td>
        </tr>
      `;
    }

    const totalDiff = totalStrokes - totalPar;
    const totalScoreText = totalStrokes === 0 ? 'E' : totalDiff >= 0 ? `+${totalDiff}` : `${totalDiff}`;

    modal.innerHTML = `
      <div class="rdo-golf__modal rdo-golf__panel">
        <div class="rdo-golf__modal-title">${tournamentFinished ? 'TURNIER-ABSCHLUSS' : 'SCORECARD'}</div>
        <table class="rdo-golf__table">
          <thead>
            <tr>
              <th>Loch</th>
              <th>Name</th>
              <th>Par</th>
              <th>Score</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
            <tr style="border-top: 2px solid #fbbf24; color: #fbbf24; font-weight: 800;">
              <td>TOTAL</td>
              <td>Valentine Outlaw</td>
              <td>${totalPar}</td>
              <td>${totalStrokes} (${totalScoreText})</td>
            </tr>
          </tbody>
        </table>
        <div style="display: flex; justify-content: center; gap: 12px;">
          <button class="rdo-golf__btn" id="golf-modal-close">${tournamentFinished ? 'Neues Turnier' : 'Schließen'}</button>
        </div>
      </div>
    `;

    modal.querySelector('#golf-modal-close')?.addEventListener('click', () => {
      modal.remove();
      this.scorecardModalEl = null;
      if (tournamentFinished) {
        if (this.options.onFinish) this.options.onFinish(totalStrokes, totalDiff);
        this.currentHoleIndex = 0;
        this.currentHole = VALENTINE_HOLES[0];
        this.holeScores = [];
        this.mulligan();
      }
    });

    this.container.appendChild(modal);
    this.scorecardModalEl = modal;
  }

  private renderCanvas(): void {
    if (!this.ctx || !this.canvas) return;

    // Resize canvas if needed
    const w = this.canvas.parentElement?.clientWidth || 800;
    const h = this.canvas.parentElement?.clientHeight || 500;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }

    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    // Origin center
    const cx = w / 2;
    const cy = h * 0.72;

    // Camera follow setup: look in aim direction
    const cosYaw = Math.cos(this.aimYawRad);
    const sinYaw = Math.sin(this.aimYawRad);
    const scale = Math.min(w, h) / 140; // pixel scale per meter

    // World to screen projection relative to ball position
    const project = (wx: number, wy: number, wz: number) => {
      const rx = wx - this.ball.x;
      const rz = wz - this.ball.z;
      const ry = wy - this.ball.y;

      // Rotate by aimYaw
      const forward = rx * sinYaw + rz * cosYaw;
      const right = rx * cosYaw - rz * sinYaw;

      // Perspective projection
      const depth = Math.max(4, 25 + forward);
      const projScale = (scale * 35) / depth;
      const sx = cx + right * projScale;
      const sy = cy - (ry * projScale * 1.5) - (forward * projScale * 0.4);

      return { x: sx, y: sy, depth, visible: forward > -10 };
    };

    // 1. Draw Horizon & Sky
    const skyGrad = ctx.createLinearGradient(0, 0, 0, cy);
    skyGrad.addColorStop(0, '#0c1524');
    skyGrad.addColorStop(0.7, '#1e293b');
    skyGrad.addColorStop(1, '#334155');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, cy);

    // Distant mountain silhouette
    ctx.fillStyle = '#172033';
    ctx.beginPath();
    ctx.moveTo(0, cy);
    ctx.lineTo(w * 0.2, cy - 40);
    ctx.lineTo(w * 0.4, cy - 25);
    ctx.lineTo(w * 0.6, cy - 55);
    ctx.lineTo(w * 0.85, cy - 30);
    ctx.lineTo(w, cy);
    ctx.closePath();
    ctx.fill();

    // 2. Ground plane
    const groundGrad = ctx.createLinearGradient(0, cy, 0, h);
    groundGrad.addColorStop(0, '#2d2417'); // Muddy dirt base
    groundGrad.addColorStop(0.4, '#3d301e');
    groundGrad.addColorStop(1, '#231b11');
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, cy, w, h - cy);

    // 3. Draw Valentine Road & Fairway ribbon
    const pinProj = project(this.currentHole.pinPos.x, this.currentHole.pinPos.y, this.currentHole.pinPos.z);
    const teeProj = project(this.currentHole.teePos.x, this.currentHole.teePos.y, this.currentHole.teePos.z);

    ctx.strokeStyle = 'rgba(168, 131, 88, 0.4)';
    ctx.lineWidth = 42 * (scale / 4);
    ctx.beginPath();
    ctx.moveTo(teeProj.x, teeProj.y);
    ctx.lineTo(pinProj.x, pinProj.y);
    ctx.stroke();

    // 4. Draw Aiming Guideline & Carry Arc
    if (this.swingState === 'aiming' || this.swingState === 'charging_power') {
      const clubCfg = CLUBS[this.selectedClub];
      const carryMeters = clubCfg.typicalYards * 0.9144;
      const targetX = this.ball.x + Math.sin(this.aimYawRad) * carryMeters;
      const targetZ = this.ball.z + Math.cos(this.aimYawRad) * carryMeters;
      const targetProj = project(targetX, this.ball.y, targetZ);

      // Trajectory dotted line
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(targetProj.x, targetProj.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Landing reticle circle
      ctx.strokeStyle = '#00e5ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(targetProj.x, targetProj.y, 16, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${clubCfg.typicalYards} YDS`, targetProj.x, targetProj.y - 20);
    }

    // 5. Draw Green & Pin Flag
    if (pinProj.visible) {
      // Green circle
      ctx.fillStyle = 'rgba(74, 222, 128, 0.35)';
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(pinProj.x, pinProj.y, 45, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Cup hole
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(pinProj.x, pinProj.y, 6, 3, 0, 0, Math.PI * 2);
      ctx.fill();

      // Flagpole
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(pinProj.x, pinProj.y);
      ctx.lineTo(pinProj.x, pinProj.y - 50);
      ctx.stroke();

      // Red Flag Banner
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.moveTo(pinProj.x, pinProj.y - 50);
      ctx.lineTo(pinProj.x + 22, pinProj.y - 42);
      ctx.lineTo(pinProj.x, pinProj.y - 34);
      ctx.closePath();
      ctx.fill();

      // Pin number label
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText(String(this.currentHole.number), pinProj.x + 7, pinProj.y - 40);
    }

    // 6. Draw Ball Trail
    if (this.ballTrail.length > 1) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < this.ballTrail.length; i++) {
        const pt = project(this.ballTrail[i].x, this.ballTrail[i].y, this.ballTrail[i].z);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
    }

    // 7. Draw Ball & Ground Shadow
    const ballProj = project(this.ball.x, this.ball.y, this.ball.z);
    const shadowProj = project(this.ball.x, this.currentHole.teePos.y, this.ball.z);

    // Shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.beginPath();
    ctx.ellipse(shadowProj.x, shadowProj.y, 8, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // White Golf Ball
    const ballRadius = Math.max(3, 7 * (35 / ballProj.depth));
    const ballGrad = ctx.createRadialGradient(
      ballProj.x - ballRadius * 0.3,
      ballProj.y - ballRadius * 0.3,
      ballRadius * 0.1,
      ballProj.x,
      ballProj.y,
      ballRadius
    );
    ballGrad.addColorStop(0, '#ffffff');
    ballGrad.addColorStop(0.7, '#e2e8f0');
    ballGrad.addColorStop(1, '#94a3b8');

    ctx.fillStyle = ballGrad;
    ctx.beginPath();
    ctx.arc(ballProj.x, ballProj.y, ballRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  public dispose(): void {
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.container.remove();
  }
}
