import { ALL_WEAPON_IDS, WEAPON_CATALOG } from '../weapons/WeaponCatalog';
import type { ArenaActorState, KillFeedEntry, QuakeMatchPhase } from '../types';

export interface HudCallbacks {
  onResumePointerLock(): void;
  onStartMatch(): void;
  onToggleMute(): boolean;
  onExitArena(): void;
  exitLabel?: string;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export class QuakeHud {
  readonly root: HTMLDivElement;
  private readonly damageVig: HTMLDivElement;
  private readonly quadVig: HTMLDivElement;
  private readonly crosshair: HTMLDivElement;
  private readonly phasePill: HTMLSpanElement;
  private readonly timerEl: HTMLSpanElement;
  private readonly scoreEl: HTMLSpanElement;
  private readonly modeEl: HTMLSpanElement;
  private readonly killFeedEl: HTMLDivElement;
  private readonly announcerEl: HTMLDivElement;
  private readonly countdownEl: HTMLDivElement;
  private readonly weaponSlots = new Map<number, HTMLDivElement>();
  private readonly armorEl: HTMLSpanElement;
  private readonly healthEl: HTMLSpanElement;
  private readonly ammoEl: HTMLSpanElement;
  private readonly weaponNameEl: HTMLSpanElement;

  private readonly overlayEl: HTMLDivElement;
  private readonly overlayTitle: HTMLHeadingElement;
  private readonly overlayDesc: HTMLParagraphElement;
  private readonly scoreboardBody: HTMLTableSectionElement;
  private readonly resumeBtn: HTMLButtonElement;
  private readonly startMatchBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;
  private readonly exitBtn: HTMLButtonElement;

  private readonly loadingEl: HTMLDivElement;
  private readonly loadingText: HTMLParagraphElement;

  private hitMarkerTimer = 0;
  private announcerTimer = 0;
  private lastKillFeedSig = '';

  constructor(parent: HTMLElement, private readonly callbacks: HudCallbacks) {
    this.root = document.createElement('div');
    this.root.className = 'qv-arena';
    this.root.innerHTML = `
      <div class="qv-damage-vignette"></div>
      <div class="qv-quad-vignette"></div>
      <div class="qv-crosshair"></div>
      <div class="qv-top-bar">
        <span class="qv-phase-pill">WARMUP</span>
        <span class="qv-timer">10:00</span>
        <span class="qv-score-chip">Frags 0 / 20</span>
        <span class="qv-score-chip qv-mode-chip">SOLO BOTS</span>
      </div>
      <div class="qv-killfeed"></div>
      <div class="qv-announcer-banner" hidden></div>
      <div class="qv-countdown-center" hidden></div>
      <div class="qv-bottom-hud">
        <div class="qv-weapons-bar"></div>
        <div class="qv-vitals-row">
          <div class="qv-vital"><span class="qv-vital-label">ARMOR</span><span class="qv-vital-value qv-armor">0</span></div>
          <div class="qv-vital"><span class="qv-vital-label">HEALTH</span><span class="qv-vital-value qv-health">100</span></div>
          <div class="qv-vital"><span class="qv-vital-label qv-wname">MG</span><span class="qv-vital-value qv-ammo">100</span></div>
        </div>
      </div>
      <div class="qv-overlay">
        <div class="qv-card">
          <h2 class="qv-ov-title">Quake Valentine Edition</h2>
          <p class="qv-ov-desc">Sektor A & B (Bahnhof bis Hauptstraße & Kirche). WASD bewegen · Leertaste Springen/Strafe-Jump · Maus Zielen & Schießen · 1–6 / Mausrad Waffen · Tab Scoreboard.</p>
          <table class="qv-scoreboard-table">
            <thead><tr><th>#</th><th>Kämpfer</th><th>Frags</th><th>Deaths</th><th>Rail%</th></tr></thead>
            <tbody class="qv-sb-body"></tbody>
          </table>
          <div class="qv-btn-row">
            <button type="button" class="qv-btn primary qv-btn-resume">Ins Gefecht (PointerLock)</button>
            <button type="button" class="qv-btn qv-btn-start">Match starten (3s)</button>
            <button type="button" class="qv-btn qv-btn-mute">Ton: An</button>
            <button type="button" class="qv-btn qv-btn-exit">${callbacks.exitLabel ?? 'Arena verlassen (2,5D-Welt)'}</button>
          </div>
        </div>
      </div>
      <div class="qv-loading-box">
        <h2>Quake Valentine Edition</h2>
        <p class="qv-loading-status">Arena Sektor A + B wird geladen …</p>
        <button type="button" class="qv-btn qv-btn-cancel-load">Abbrechen</button>
      </div>
    `;
    parent.appendChild(this.root);

    this.damageVig = this.root.querySelector('.qv-damage-vignette')!;
    this.quadVig = this.root.querySelector('.qv-quad-vignette')!;
    this.crosshair = this.root.querySelector('.qv-crosshair')!;
    this.phasePill = this.root.querySelector('.qv-phase-pill')!;
    this.timerEl = this.root.querySelector('.qv-timer')!;
    this.scoreEl = this.root.querySelector('.qv-score-chip')!;
    this.modeEl = this.root.querySelector('.qv-mode-chip')!;
    this.killFeedEl = this.root.querySelector('.qv-killfeed')!;
    this.announcerEl = this.root.querySelector('.qv-announcer-banner')!;
    this.countdownEl = this.root.querySelector('.qv-countdown-center')!;
    this.armorEl = this.root.querySelector('.qv-armor')!;
    this.healthEl = this.root.querySelector('.qv-health')!;
    this.ammoEl = this.root.querySelector('.qv-ammo')!;
    this.weaponNameEl = this.root.querySelector('.qv-wname')!;

    this.overlayEl = this.root.querySelector('.qv-overlay')!;
    this.overlayTitle = this.root.querySelector('.qv-ov-title')!;
    this.overlayDesc = this.root.querySelector('.qv-ov-desc')!;
    this.scoreboardBody = this.root.querySelector('.qv-sb-body')!;
    this.resumeBtn = this.root.querySelector('.qv-btn-resume')!;
    this.startMatchBtn = this.root.querySelector('.qv-btn-start')!;
    this.muteBtn = this.root.querySelector('.qv-btn-mute')!;
    this.exitBtn = this.root.querySelector('.qv-btn-exit')!;

    this.loadingEl = this.root.querySelector('.qv-loading-box')!;
    this.loadingText = this.root.querySelector('.qv-loading-status')!;

    const bar = this.root.querySelector('.qv-weapons-bar')!;
    for (const id of ALL_WEAPON_IDS) {
      const slot = document.createElement('div');
      slot.className = 'qv-weapon-slot';
      slot.textContent = `${id} ${WEAPON_CATALOG[id].code}`;
      bar.appendChild(slot);
      this.weaponSlots.set(id, slot);
    }

    this.resumeBtn.addEventListener('click', () => this.callbacks.onResumePointerLock());
    this.startMatchBtn.addEventListener('click', () => this.callbacks.onStartMatch());
    this.muteBtn.addEventListener('click', () => {
      const muted = this.callbacks.onToggleMute();
      this.muteBtn.textContent = muted ? 'Ton: Aus' : 'Ton: An';
    });
    this.exitBtn.addEventListener('click', () => this.callbacks.onExitArena());
    this.root.querySelector('.qv-btn-cancel-load')!.addEventListener('click', () => this.callbacks.onExitArena());
  }

  setLoading(loading: boolean, message?: string): void {
    this.loadingEl.hidden = !loading;
    if (message) this.loadingText.textContent = message;
  }

  triggerHitMarker(): void {
    this.hitMarkerTimer = 0.14;
  }

  showAnnouncerBanner(text: string): void {
    this.announcerEl.textContent = text;
    this.announcerEl.hidden = false;
    this.announcerTimer = 2.0;
  }

  update(
    dt: number,
    phase: QuakeMatchPhase,
    timeRemainingSec: number,
    countdownSec: number,
    postMatchRemainingSec: number,
    fragLimit: number,
    modeLabel: string,
    local: ArenaActorState,
    allActors: ArenaActorState[],
    killFeed: KillFeedEntry[],
    pointerLocked: boolean,
    tabHeld: boolean,
    winnerName: string
  ): void {
    if (this.hitMarkerTimer > 0) {
      this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    }
    this.crosshair.classList.toggle('hit', this.hitMarkerTimer > 0);

    if (this.announcerTimer > 0) {
      this.announcerTimer = Math.max(0, this.announcerTimer - dt);
      if (this.announcerTimer <= 0) this.announcerEl.hidden = true;
    }

    this.damageVig.style.opacity = local.damageFlashSec > 0 ? String(Math.min(1, local.damageFlashSec * 3.5)) : '0';
    this.quadVig.style.opacity = local.quadRemainingSec > 0 ? '0.75' : '0';

    const phaseLabel =
      phase === 'QUEUE_WARMUP'
        ? 'WARMUP'
        : phase === 'COUNTDOWN'
          ? 'BEREIT'
          : phase === 'ACTIVE'
            ? 'DEATHMATCH'
            : 'POST MATCH';
    this.phasePill.textContent = phaseLabel;
    this.timerEl.textContent =
      phase === 'POST_MATCH'
        ? `${Math.ceil(postMatchRemainingSec)}s`
        : phase === 'QUEUE_WARMUP'
          ? 'WARMUP'
          : formatClock(timeRemainingSec);
    this.scoreEl.textContent = `Frags ${local.frags} / ${fragLimit}`;
    this.modeEl.textContent = modeLabel;

    if (phase === 'COUNTDOWN') {
      this.countdownEl.hidden = false;
      this.countdownEl.textContent = String(Math.max(1, Math.ceil(countdownSec)));
    } else if (!local.alive && phase === 'ACTIVE') {
      this.countdownEl.hidden = false;
      this.countdownEl.textContent = `RESPAWN ${Math.ceil(local.respawnRemainingSec)}`;
    } else {
      this.countdownEl.hidden = true;
    }

    // Vitals
    this.armorEl.textContent = String(Math.ceil(local.armor));
    this.armorEl.style.color = local.armor >= 100 ? '#ef4444' : local.armor > 0 ? '#eab308' : '#6b7280';

    const hp = Math.ceil(local.health);
    this.healthEl.textContent = String(hp);
    this.healthEl.style.color = hp > 100 ? '#38bdf8' : hp >= 50 ? '#fde047' : '#ef4444';

    const wSpec = WEAPON_CATALOG[local.activeWeapon];
    this.weaponNameEl.textContent = wSpec.shortName;
    this.ammoEl.textContent = wSpec.usesAmmo ? String(local.ammo[local.activeWeapon]) : '∞';

    for (const id of ALL_WEAPON_IDS) {
      const slot = this.weaponSlots.get(id)!;
      slot.classList.toggle('owned', local.ownedWeapons.has(id));
      slot.classList.toggle('active', local.activeWeapon === id);
    }

    // Killfeed
    const sig = killFeed.map((k) => k.id).join(',');
    if (sig !== this.lastKillFeedSig) {
      this.lastKillFeedSig = sig;
      this.killFeedEl.replaceChildren();
      for (const entry of killFeed) {
        const row = document.createElement('div');
        row.className = 'qv-killfeed-row';
        const b = document.createElement('b');
        b.textContent = entry.attacker;
        row.append(b, ` [${entry.weapon}] ${entry.victim}`);
        this.killFeedEl.appendChild(row);
      }
    }

    // Overlay / Scoreboard
    const showOverlay = !pointerLocked || tabHeld || phase === 'POST_MATCH';
    this.overlayEl.hidden = !showOverlay;
    if (showOverlay) {
      if (phase === 'POST_MATCH') {
        this.overlayTitle.textContent = `Match beendet · Sieger: ${winnerName || 'Unentschieden'}`;
        this.overlayDesc.textContent = `Nächstes Warmup startet in ${Math.ceil(postMatchRemainingSec)} Sekunden …`;
      } else if (tabHeld && pointerLocked) {
        this.overlayTitle.textContent = 'Scoreboard · Quake Valentine';
        this.overlayDesc.textContent = 'Sektor A + B · Fraglimit ' + fragLimit;
      } else {
        this.overlayTitle.textContent = 'Quake Valentine Edition · Sektor A & B';
        this.overlayDesc.textContent =
          'WASD Laufen · Leertaste Springen (Strafe-Jump) · Maus Zielen & Schießen · 1–6 / Mausrad Waffen · [F3] Match starten · [ESC] Pause';
      }

      this.startMatchBtn.hidden = phase !== 'QUEUE_WARMUP';
      this.resumeBtn.hidden = phase === 'POST_MATCH' || (tabHeld && pointerLocked);

      const sorted = [...allActors].sort((a, b) => b.frags - a.frags || a.deaths - b.deaths);
      this.scoreboardBody.replaceChildren();
      sorted.forEach((a, i) => {
        const tr = document.createElement('tr');
        const railPct = a.railShots > 0 ? `${Math.round((a.railHits / a.railShots) * 100)}%` : '-';
        for (const text of [String(i + 1), a.isBot ? `${a.username} [BOT]` : a.username, String(a.frags), String(a.deaths), railPct]) {
          const td = document.createElement('td');
          td.textContent = text;
          tr.appendChild(td);
        }
        if (a.id === local.id) tr.style.color = '#fde047';
        this.scoreboardBody.appendChild(tr);
      });
    }
  }

  dispose(): void {
    this.root.remove();
  }
}
