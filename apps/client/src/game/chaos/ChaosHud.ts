import { Vector3, Camera } from 'three';
import './ChaosStyles.css';

export interface ChaosHudCallbacks {
  onPickUpGizmo?: () => void;
  onRequestGSG9?: () => void;
  onFecesAction?: (action: 'pickup' | 'throw' | 'dunk_face') => void;
}

/**
 * Interactive Overlays and HUD elements for the RDO-RPG Chaos Ecosystem (V5.0)
 */
export class ChaosHud {
  private root: HTMLElement;
  private catCounterEl: HTMLElement | null = null;
  private careBearHudEl: HTMLElement | null = null;
  private careBearBadgeEl: HTMLElement | null = null;
  private gizmoPromptEl: HTMLButtonElement | null = null;
  private fecesPromptEl: HTMLButtonElement | null = null;
  private smartphoneModalEl: HTMLElement | null = null;
  private tacticalMarkersContainer: HTMLElement | null = null;
  private tacticalMarkerElements = new Map<string, HTMLElement>();

  private isSmartphoneOpen: boolean = false;
  private gsg9Dispatched: boolean = false;

  constructor(
    root: HTMLElement,
    private callbacks: ChaosHudCallbacks = {}
  ) {
    this.root = root;
    this.createDomElements();
  }

  private createDomElements(): void {
    // 1. Cat Spiral Counter (Saloon)
    const catEl = document.createElement('div');
    catEl.className = 'rdo-cat-spiral-counter';
    catEl.hidden = true;
    catEl.innerHTML = `
      <div class="rdo-cat-timer-ring">🐱</div>
      <div>
        <div style="font-weight: bold;">Saloon-Katzen: <span id="rdo-cat-count">0</span>/16</div>
        <small id="rdo-cat-sub" style="opacity: 0.8; font-size: 11px;">Keine Überbevölkerung</small>
      </div>
    `;
    this.root.appendChild(catEl);
    this.catCounterEl = catEl;

    // 2. Care Bear Neon Aura HUD
    const careBearBorder = document.createElement('div');
    careBearBorder.className = 'rdo-neon-middle-finger-hud';
    careBearBorder.hidden = true;
    this.root.appendChild(careBearBorder);
    this.careBearHudEl = careBearBorder;

    const careBearBadge = document.createElement('div');
    careBearBadge.className = 'rdo-care-bear-badge';
    careBearBadge.hidden = true;
    careBearBadge.innerHTML = `🖕 CARE BEAR: FUCK-YOU-BEAM AKTIV`;
    this.root.appendChild(careBearBadge);
    this.careBearBadgeEl = careBearBadge;

    // 3. Gizmo Sobriety Coma Interaction Prompt
    const gizmoPrompt = document.createElement('button');
    gizmoPrompt.type = 'button';
    gizmoPrompt.className = 'rdo-chaos-prompt';
    gizmoPrompt.hidden = true;
    gizmoPrompt.innerHTML = `<kbd>F</kbd> Gizmo aufnehmen ("Mache ihn zum Monster!")`;
    gizmoPrompt.addEventListener('click', (e) => {
      try {
        e.preventDefault();
        this.callbacks.onPickUpGizmo?.();
      } catch (err) {
        console.error('[ChaosHud] onPickUpGizmo error:', err);
      }
    });
    this.root.appendChild(gizmoPrompt);
    this.gizmoPromptEl = gizmoPrompt;

    // 4. Feces Action Prompt
    const fecesPrompt = document.createElement('button');
    fecesPrompt.type = 'button';
    fecesPrompt.className = 'rdo-chaos-prompt';
    fecesPrompt.hidden = true;
    fecesPrompt.innerHTML = `<kbd>F</kbd> Kot aufheben`;
    fecesPrompt.addEventListener('click', (e) => {
      try {
        e.preventDefault();
        this.callbacks.onFecesAction?.('pickup');
      } catch (err) {
        console.error('[ChaosHud] fecesPrompt error:', err);
      }
    });
    this.root.appendChild(fecesPrompt);
    this.fecesPromptEl = fecesPrompt;

    // 5. Tactical Markers Container
    const markersContainer = document.createElement('div');
    markersContainer.style.cssText = 'position: absolute; inset: 0; pointer-events: none; z-index: 10002;';
    this.root.appendChild(markersContainer);
    this.tacticalMarkersContainer = markersContainer;
  }

  /**
   * Updates Cat Spiral Saloon Counter
   */
  public updateCatSpiral(catCount: number, timerSeconds: number, isSaloonContext: boolean): void {
    if (!this.catCounterEl) return;

    if (!isSaloonContext && catCount === 0) {
      this.catCounterEl.hidden = true;
      return;
    }

    this.catCounterEl.hidden = false;
    const countSpan = this.catCounterEl.querySelector('#rdo-cat-count');
    const subSpan = this.catCounterEl.querySelector('#rdo-cat-sub');
    if (countSpan) countSpan.textContent = String(catCount);

    if (catCount >= 16) {
      this.catCounterEl.classList.add('critical');
      const remainingSec = Math.max(0, Math.ceil(300 - timerSeconds));
      if (subSpan) subSpan.textContent = `🚨 ALF-Ankunft in: ${remainingSec}s!`;
    } else {
      this.catCounterEl.classList.remove('critical');
      if (subSpan) subSpan.textContent = `${catCount >= 10 ? 'Katzenansammlung hoch' : 'Normaler Betrieb'}`;
    }
  }

  /**
   * Toggles Care Bear Neon Aura HUD
   */
  public setCareBearActive(active: boolean): void {
    if (this.careBearHudEl) this.careBearHudEl.hidden = !active;
    if (this.careBearBadgeEl) this.careBearBadgeEl.hidden = !active;
  }

  /**
   * Updates 3D world-to-screen projection for Gizmo Coma Prompt
   */
  public updateGizmoPrompt(
    gizmoPos: Vector3 | null,
    playerPos: Vector3,
    camera: Camera,
    isComatose: boolean
  ): void {
    if (!this.gizmoPromptEl) return;

    if (!gizmoPos || !isComatose) {
      this.gizmoPromptEl.hidden = true;
      return;
    }

    const dist = playerPos.distanceTo(gizmoPos);
    if (dist > 3.5) {
      this.gizmoPromptEl.hidden = true;
      return;
    }

    const proj = gizmoPos.clone();
    proj.y += 0.85; // Project above Gizmo
    proj.project(camera);

    if (proj.z < -1 || proj.z > 1) {
      this.gizmoPromptEl.hidden = true;
      return;
    }

    const rect = this.root.getBoundingClientRect();
    const x = ((proj.x + 1) * rect.width) / 2;
    const y = ((-proj.y + 1) * rect.height) / 2;

    this.gizmoPromptEl.hidden = false;
    this.gizmoPromptEl.style.left = `${x}px`;
    this.gizmoPromptEl.style.top = `${y}px`;
  }

  /**
   * Updates Feces Prompt on counter / player hand
   */
  public updateFecesPrompt(
    fecesPos: Vector3 | null,
    playerPos: Vector3,
    camera: Camera,
    isEquipped: boolean
  ): void {
    if (!this.fecesPromptEl) return;

    if (isEquipped) {
      this.fecesPromptEl.hidden = false;
      this.fecesPromptEl.innerHTML = `<kbd>L-Klick</kbd> Kot werfen · <kbd>F</kbd> Gesicht eintunken`;
      this.fecesPromptEl.style.left = '50%';
      this.fecesPromptEl.style.top = '88%';
      return;
    }

    if (!fecesPos) {
      this.fecesPromptEl.hidden = true;
      return;
    }

    const dist = playerPos.distanceTo(fecesPos);
    if (dist > 2.8) {
      this.fecesPromptEl.hidden = true;
      return;
    }

    const proj = fecesPos.clone();
    proj.y += 0.4;
    proj.project(camera);

    const rect = this.root.getBoundingClientRect();
    const x = ((proj.x + 1) * rect.width) / 2;
    const y = ((-proj.y + 1) * rect.height) / 2;

    this.fecesPromptEl.hidden = false;
    this.fecesPromptEl.innerHTML = `<kbd>F</kbd> Kot aufheben`;
    this.fecesPromptEl.style.left = `${x}px`;
    this.fecesPromptEl.style.top = `${y}px`;
  }

  /**
   * Displays or closes the modern Smartphone Dispatch Interface (Sheriff Office)
   */
  public openSmartphoneDispatch(gremlinActive: boolean): void {
    if (this.smartphoneModalEl) return;

    this.isSmartphoneOpen = true;
    const modal = document.createElement('div');
    modal.className = 'rdo-smartphone-modal';
    modal.innerHTML = `
      <div class="rdo-smartphone-frame">
        <div class="rdo-smartphone-notch">
          <div class="rdo-smartphone-speaker"></div>
          <div class="rdo-smartphone-camera"></div>
        </div>
        <div class="rdo-smartphone-screen">
          <div class="rdo-smartphone-header">
            <div class="rdo-smartphone-title">NOTRUF DISPATCH</div>
            <div class="rdo-smartphone-sub">Valentine Sheriff's Office · Secure Comm</div>
          </div>
          <div class="rdo-smartphone-body">
            <div class="rdo-smartphone-threat-badge">${gremlinActive ? '⚠️ BEDROHUNG: GREMLIN RAMPAGE' : 'STATUS: STREIFE VALENTINE'}</div>
            <div style="font-size: 13px; color: #cbd5e1; line-height: 1.4;">
              ${gremlinActive
                ? 'Ein außer Kontrolle geratener Gremlin terrorisiert die Ortschaft! Spezialeinsatzkommando anfordern?'
                : 'Spezialeinsatzkommando GSG9 steht für Gefahrenlagen auf Abruf bereit.'}
            </div>
            <button type="button" class="rdo-smartphone-call-btn" id="rdo-call-gsg9" title="GSG9 anrufen">
              📞
            </button>
            <div class="rdo-smartphone-status" id="rdo-call-status">
              Tippe auf den Hörer, um die GSG9 zu alarmieren.
            </div>
          </div>
          <div class="rdo-smartphone-footer">
            <button type="button" class="rdo-smartphone-close-btn" id="rdo-close-smartphone">Schließen</button>
          </div>
        </div>
      </div>
    `;

    const callBtn = modal.querySelector<HTMLButtonElement>('#rdo-call-gsg9');
    const statusText = modal.querySelector<HTMLElement>('#rdo-call-status');
    const closeBtn = modal.querySelector<HTMLButtonElement>('#rdo-close-smartphone');

    callBtn?.addEventListener('click', () => {
      try {
        if (this.gsg9Dispatched) {
          if (statusText) statusText.textContent = 'Tactical Team bereits im Einsatzbereich engagiert!';
          return;
        }
        this.gsg9Dispatched = true;
        if (statusText) statusText.innerHTML = '🚨 <b>Verbindung hergestellt!</b><br>GSG9 Taktiktrupp rückt über Nordstraße vor!';
        callBtn.style.background = '#334155';
        this.callbacks.onRequestGSG9?.();
      } catch (err) {
        console.error('[ChaosHud] GSG9 call error:', err);
      }
    });

    closeBtn?.addEventListener('click', () => {
      this.closeSmartphoneDispatch();
    });

    this.root.appendChild(modal);
    this.smartphoneModalEl = modal;
  }

  public closeSmartphoneDispatch(): void {
    if (this.smartphoneModalEl) {
      this.smartphoneModalEl.remove();
      this.smartphoneModalEl = null;
    }
    this.isSmartphoneOpen = false;
  }

  public get isPhoneOpen(): boolean {
    return this.isSmartphoneOpen;
  }

  /**
   * Updates in-world tactical squad labels above GSG9 operatives
   */
  public updateTacticalSquadMarkers(
    operatives: { id: string; role: string; position: Vector3 }[],
    camera: Camera
  ): void {
    if (!this.tacticalMarkersContainer) return;

    const seenIds = new Set<string>();

    for (const op of operatives) {
      seenIds.add(op.id);
      let el = this.tacticalMarkerElements.get(op.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'rdo-tactical-marker';
        this.tacticalMarkersContainer.appendChild(el);
        this.tacticalMarkerElements.set(op.id, el);
      }

      el.textContent = op.role === 'shield_pointman' ? '🛡️ GSG9 [SCHILD]' : '⚡ GSG9 [MP5]';

      const proj = op.position.clone();
      proj.y += 2.0; // above helmet
      proj.project(camera);

      if (proj.z < -1 || proj.z > 1) {
        el.hidden = true;
      } else {
        const rect = this.root.getBoundingClientRect();
        const x = ((proj.x + 1) * rect.width) / 2;
        const y = ((-proj.y + 1) * rect.height) / 2;
        el.hidden = false;
        el.style.left = `${x}px`;
        el.style.top = `${y}px`;
      }
    }

    // Clean up despawned operatives
    for (const [id, el] of this.tacticalMarkerElements.entries()) {
      if (!seenIds.has(id)) {
        el.remove();
        this.tacticalMarkerElements.delete(id);
      }
    }
  }

  public dispose(): void {
    this.closeSmartphoneDispatch();
    this.catCounterEl?.remove();
    this.careBearHudEl?.remove();
    this.careBearBadgeEl?.remove();
    this.gizmoPromptEl?.remove();
    this.fecesPromptEl?.remove();
    this.tacticalMarkersContainer?.remove();
    this.tacticalMarkerElements.clear();
  }
}
