import { matchesShortcut } from '@rdo-rpg/shared';
import { isDetachedTarget, isEditableTarget } from '../input/InputTarget';
import type { HudMinimapSettings } from '../../app/AppSettings';
import {
  isTacticalLayer,
  isTacticalPreset,
  tacticalFilterPresets,
  tacticalLayerGroups,
  tacticalLayers,
  type TacticalFilterPreset,
  type TacticalLayer,
} from './TacticalLayerControls';
import { selectionKey } from './TacticalSelection';
import { filterInspectorObjects, type TacticalObject } from './TacticalInspector';
import './TacticalMap.css';

interface Actions {
  canOpen(): boolean;
  capture(): void;
  pan(x: number, y: number): void;
  orbit(deltaAzimuth: number, deltaElevation: number): void;
  resetView(): void;
  zoom(factor: number, x?: number, y?: number): void;
  pick(x: number, y: number): void;
  routeAt(x: number, y: number): void;
  toggleLayer(layer: TacticalLayer, visible: boolean): void;
  applyPreset(preset: TacticalFilterPreset): Record<TacticalLayer, boolean>;
  inspect?(key: string): void;
  routeSelection?(): void;
  routeCentre?(x: number, y: number): void;
  clearRoute?(): void;
  readHudSettings?(): HudMinimapSettings;
  toggleHudEnabled?(): void;
  cycleHudDisplayMode?(): void;
  adjustHudZoom?(delta: number): void;
}

type Point = { x: number; y: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const angle = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x);

export class TacticalMapView {
  private readonly events = new AbortController();
  private readonly element = document.createElement('div');
  private readonly dialog: HTMLElement;
  private readonly closeButton: HTMLButtonElement;
  private readonly compassNeedle: SVGElement;
  private readonly status: HTMLElement;
  private readonly selection: HTMLElement;
  private readonly selectionBadge: HTMLElement;
  private readonly searchInput: HTMLInputElement;
  private readonly objectList: HTMLElement;
  private readonly objects: HTMLSelectElement;
  private readonly routeButton: HTMLButtonElement;
  private readonly heatmapLegend: HTMLElement;
  private readonly filtersPanel: HTMLElement;
  private readonly filtersToggle: HTMLButtonElement;
  private allObjects: readonly TacticalObject[] = [];
  private selectedObject?: TacticalObject;
  private routeSupported = false;
  private objectSignature = '';
  private readonly pointers = new Map<number, Point>();
  private primaryButton = 0;
  private dragged = false;
  private start?: Point;
  private lastTwistAngle?: number;
  private opener?: HTMLElement;
  private lost = false;
  private unavailable = false;
  private hudEnabled = false;
  readonly surface: HTMLElement;

  constructor(root: HTMLElement, canvas: HTMLCanvasElement, private readonly actions: Actions) {
    this.element.className = 'tactical-map';
    this.element.dataset.tacticalMode = 'compact';
    this.element.dataset.hudEnabled = 'false';
    this.element.dataset.hudShape = 'rounded-rect';
    this.element.dataset.hudPosition = 'bottom-left';
    this.element.innerHTML = `
      <div class="tactical-map__surface" aria-hidden="true"></div>
      <div class="tactical-map__briefing" role="dialog" aria-modal="true" aria-label="Valentine · Taktikkarte" hidden>
        <header class="tactical-map__bar">
          <div class="tactical-map__title">
            <span class="tactical-map__bracket" aria-hidden="true"></span>
            <h2>VALENTINE <span>· TAKTIKKARTE</span></h2>
          </div>
          <div class="tactical-map__bar-actions">
            <button type="button" class="tactical-map__compass" data-tactical-reset title="Nord-Ausrichtung zurücksetzen (N)" aria-label="Nord-Ausrichtung zurücksetzen">
              <svg viewBox="0 0 36 36" width="28" height="28" aria-hidden="true">
                <circle cx="18" cy="18" r="15" fill="none" stroke="currentColor" stroke-opacity="0.45" stroke-width="1.2"/>
                <g data-compass-needle>
                  <polygon points="18,4 22,18 18,15 14,18" fill="#ffd073"/>
                  <polygon points="18,32 22,18 18,21 14,18" fill="#6ee8f5" fill-opacity="0.55"/>
                </g>
              </svg>
            </button>
            <button type="button" class="tactical-map__filters-toggle" data-filters-toggle aria-expanded="true">Filter</button>
            <button type="button" data-tactical-close>Schließen</button>
          </div>
        </header>

        <aside class="tactical-map__sidebar" data-filters-panel>
          <div class="tactical-map__presets" role="group" aria-label="Filter-Voreinstellungen">
            ${Object.entries(tacticalFilterPresets).map(([id, preset]) =>
              `<button type="button" data-preset="${id}">${preset.label}</button>`).join('')}
          </div>
          <input type="search" class="tactical-map__search" data-tactical-search placeholder="Ort, Gebäude, Objekt …" aria-label="Kartenobjekte suchen">
          ${tacticalLayerGroups.map(group => `
            <fieldset class="tactical-map__group">
              <legend>${group.label}</legend>
              ${group.layers.map(layer => {
                const checked = layer === 'heatmap' ? '' : ' checked';
                return `<label><input type="checkbox" data-layer="${layer}" aria-label="${tacticalLayers[layer]}"${checked}> ${tacticalLayers[layer]}</label>`;
              }).join('')}
            </fieldset>`).join('')}
          <div class="tactical-map__legend" data-heatmap-legend hidden>
            <span>Aktivität</span>
            <i aria-hidden="true"></i>
            <small>gering → hoch</small>
          </div>
          <label class="tactical-map__select-wrap">Objektliste
            <select data-tactical-objects aria-label="Kartenobjekt"></select>
          </label>
          <div class="tactical-map__list" data-tactical-list aria-label="Gefilterte Objekte"></div>
        </aside>

        <aside class="tactical-map__inspector" data-inspector-panel>
          <div class="tactical-map__inspector-head">
            <span class="tactical-map__badge" data-selection-badge hidden></span>
            <output data-tactical-selection></output>
          </div>
          <div class="tactical-map__route-controls">
            <button type="button" data-route-selection hidden>Route hierher</button>
            <button type="button" data-route-centre>Ziel in Mitte</button>
            <button type="button" data-route-clear>Route löschen</button>
          </div>
          <output data-tactical-route="briefing" aria-live="polite"></output>
        </aside>

        <div class="tactical-map__zoom-controls" aria-label="Ansicht">
          <button type="button" data-rotate="-0.35" aria-label="Nach links drehen" title="Links drehen (Q)">↺</button>
          <button type="button" data-rotate="0.35" aria-label="Nach rechts drehen" title="Rechts drehen (E)">↻</button>
          <button type="button" data-zoom="1.25" aria-label="Vergrößern">+</button>
          <button type="button" data-zoom="0.8" aria-label="Verkleinern">−</button>
        </div>
        <p class="tactical-map__hint">Linksklick: Auswahl · Ziehen: Verschieben · Rechtsklick-Ziehen / Q·E: Drehen · Doppelklick: Route · N: Nord</p>
      </div>
      <p class="tactical-map__status" role="status" hidden></p>`;
    this.surface = this.element.querySelector<HTMLElement>('.tactical-map__surface')!;
    this.dialog = this.element.querySelector<HTMLElement>('[role=dialog]')!;
    this.closeButton = this.dialog.querySelector<HTMLButtonElement>('[data-tactical-close]')!;
    this.compassNeedle = this.dialog.querySelector<SVGElement>('[data-compass-needle]')!;
    this.status = this.element.querySelector<HTMLElement>('[role=status]')!;
    this.selection = this.dialog.querySelector<HTMLElement>('[data-tactical-selection]')!;
    this.selectionBadge = this.dialog.querySelector<HTMLElement>('[data-selection-badge]')!;
    this.searchInput = this.dialog.querySelector<HTMLInputElement>('[data-tactical-search]')!;
    this.objectList = this.dialog.querySelector<HTMLElement>('[data-tactical-list]')!;
    this.objects = this.dialog.querySelector<HTMLSelectElement>('[data-tactical-objects]')!;
    this.routeButton = this.dialog.querySelector<HTMLButtonElement>('[data-route-selection]')!;
    this.heatmapLegend = this.dialog.querySelector<HTMLElement>('[data-heatmap-legend]')!;
    this.filtersPanel = this.dialog.querySelector<HTMLElement>('[data-filters-panel]')!;
    this.filtersToggle = this.dialog.querySelector<HTMLButtonElement>('[data-filters-toggle]')!;

    this.setObjects([], undefined, false);
    root.append(this.element);

    this.listen(this.element, 'click', (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const button = event.target.closest('button');
      if (!button) return;
      if (button === this.closeButton) this.close();
      else if (button === this.routeButton) this.actions.routeSelection?.();
      else if (button.hasAttribute('data-tactical-reset')) this.actions.resetView();
      else if (button.hasAttribute('data-filters-toggle')) {
        const nextHidden = !this.filtersPanel.hidden;
        this.filtersPanel.hidden = nextHidden;
        this.filtersToggle.setAttribute('aria-expanded', String(!nextHidden));
      } else if (button.hasAttribute('data-route-centre')) this.pickCentre();
      else if (button.hasAttribute('data-route-clear')) this.actions.clearRoute?.();
      else if (button.dataset.preset && isTacticalPreset(button.dataset.preset)) {
        const state = this.actions.applyPreset(button.dataset.preset);
        this.syncLayerCheckboxes(state);
      } else if (button.dataset.inspectKey) {
        this.actions.inspect?.(button.dataset.inspectKey);
      } else if (this.isOpen && button.dataset.rotate) {
        this.actions.orbit(Number(button.dataset.rotate), 0);
      } else if (this.isOpen && button.dataset.zoom) {
        this.actions.zoom(Number(button.dataset.zoom));
      }
    });

    this.listen(this.dialog, 'change', (event: Event) => {
      if (event.target instanceof HTMLInputElement && isTacticalLayer(event.target.dataset.layer)) {
        const layer = event.target.dataset.layer;
        this.actions.toggleLayer(layer, event.target.checked);
        if (layer === 'heatmap') this.heatmapLegend.hidden = !event.target.checked;
      } else if (event.target === this.objects) {
        this.actions.inspect?.(this.objects.value);
      }
    });

    this.listen(this.searchInput, 'input', () => this.renderObjectList());
    this.listen(window, 'keydown', (event: KeyboardEvent) => this.keyDown(event), { capture: true });

    this.listen(this.surface, 'wheel', (event: WheelEvent) => {
      if (!this.isOpen || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? this.surface.clientHeight : 1);
      this.actions.zoom(Math.exp(-Math.max(-260, Math.min(260, delta)) * 0.0018), event.clientX, event.clientY);
    }, { passive: false });

    this.listen(this.surface, 'contextmenu', (event: MouseEvent) => {
      if (this.isOpen) event.preventDefault();
    });

    this.listen(this.surface, 'dblclick', (event: MouseEvent) => {
      if (!this.isOpen) return;
      event.preventDefault();
      this.actions.routeAt(event.clientX, event.clientY);
    });

    this.listen(this.surface, 'pointerdown', (event: PointerEvent) => {
      if (!this.isOpen || this.pointers.size >= 2) return;
      if (![0, 1, 2].includes(event.button)) return;
      this.surface.setPointerCapture(event.pointerId);
      const point = { x: event.clientX, y: event.clientY };
      if (this.pointers.size === 0) this.primaryButton = event.button;
      this.pointers.set(event.pointerId, point);
      this.dragged = this.pointers.size > 1;
      if (!this.dragged) this.start = point;
      if (this.pointers.size === 2) {
        const pts = [...this.pointers.values()];
        this.lastTwistAngle = angle(pts[0], pts[1]);
      }
    });

    this.listen(this.surface, 'pointermove', (event: PointerEvent) => this.pointerMove(event));
    this.listen(this.surface, 'pointerup', (event: PointerEvent) => {
      if (this.pointers.has(event.pointerId) && !this.dragged) {
        if (event.button === 2) this.actions.routeAt(event.clientX, event.clientY);
        else this.actions.pick(event.clientX, event.clientY);
      }
      this.release(event.pointerId);
    });
    for (const type of ['pointercancel', 'lostpointercapture']) {
      this.listen(this.surface, type, (event: PointerEvent) => this.release(event.pointerId));
    }

    this.listen(canvas, 'webglcontextlost', (event: Event) => {
      event.preventDefault();
      this.lost = true;
      this.updateStatus();
    });
    this.listen(canvas, 'webglcontextrestored', () => {
      this.lost = false;
      this.updateStatus();
    });
  }

  get isOpen(): boolean { return this.element.dataset.tacticalMode === 'briefing'; }
  get graphicsLost(): boolean { return this.lost; }
  get isHudVisible(): boolean { return this.hudEnabled && !this.isOpen; }

  openFromMenu(trigger?: HTMLElement): boolean {
    return this.open(trigger);
  }

  applyHudSettings(settings: HudMinimapSettings): void {
    this.hudEnabled = settings.enabled;
    this.element.dataset.hudEnabled = String(settings.enabled);
    this.element.dataset.hudShape = settings.shape;
    this.element.dataset.hudPosition = settings.position;
    this.element.style.setProperty('--hud-minimap-opacity', String(settings.opacity / 100));
    this.element.style.setProperty('--hud-minimap-scale', String(settings.size / 100));
  }

  setCompass(azimuthRad: number): void {
    const deg = (-azimuthRad * 180) / Math.PI;
    this.compassNeedle.setAttribute('transform', `rotate(${deg.toFixed(1)} 18 18)`);
  }

  setReducedMotion(reduced: boolean): void {
    this.element.dataset.reducedMotion = String(reduced);
  }

  setObjects(objects: readonly TacticalObject[], selected: TacticalObject | undefined, route: boolean): void {
    this.allObjects = objects;
    this.selectedObject = selected;
    this.routeSupported = route;

    const options = objects.map(object => [selectionKey(object), object.label] as const);
    const signature = JSON.stringify(options);
    if (signature !== this.objectSignature) {
      const items = [['', 'Auswählen'], ...options].map(([key, label]) => {
        const option = document.createElement('option');
        option.value = key;
        option.textContent = label;
        return option;
      });
      this.objects.replaceChildren(...items);
      this.objectSignature = signature;
    }
    this.objects.value = selected ? selectionKey(selected) : '';
    const detail = selected?.detail ?? '';
    if (this.selection.textContent !== detail) this.selection.textContent = detail;
    if (selected?.badge) {
      this.selectionBadge.textContent = selected.badge;
      this.selectionBadge.hidden = false;
    } else {
      this.selectionBadge.hidden = true;
    }
    this.routeButton.hidden = !route || !selected?.route;
    this.renderObjectList();
  }

  setRoute(text: string, status: string): void {
    for (const output of Array.from(this.element.querySelectorAll<HTMLOutputElement>('[data-tactical-route]'))) {
      if (output.textContent !== text) output.textContent = text;
      if (output.dataset.routeStatus !== status) output.dataset.routeStatus = status;
    }
  }

  setUnavailable(): void {
    this.unavailable = true;
    this.updateStatus();
  }

  close(): void {
    if (!this.isOpen) return;
    this.dialog.hidden = true;
    this.element.dataset.tacticalMode = 'compact';
    for (const id of this.pointers.keys()) this.release(id);
    if (this.opener?.isConnected) this.opener.focus();
    this.opener = undefined;
  }

  dispose(): void {
    this.close();
    this.events.abort();
    this.element.remove();
  }

  private renderObjectList(): void {
    const filtered = filterInspectorObjects(this.allObjects, this.searchInput.value).slice(0, 40);
    const selectedKey = this.selectedObject ? selectionKey(this.selectedObject) : '';
    const buttons = filtered.map(item => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.inspectKey = selectionKey(item);
      btn.className = selectionKey(item) === selectedKey ? 'is-selected' : '';
      btn.textContent = item.badge ? `[${item.badge}] ${item.label}` : item.label;
      return btn;
    });
    this.objectList.replaceChildren(...buttons);
  }

  private syncLayerCheckboxes(state: Record<TacticalLayer, boolean>): void {
    for (const input of Array.from(this.dialog.querySelectorAll<HTMLInputElement>('input[data-layer]'))) {
      const layer = input.dataset.layer;
      if (isTacticalLayer(layer)) input.checked = state[layer];
    }
    this.heatmapLegend.hidden = !state.heatmap;
  }

  private pickCentre(): void {
    const rect = this.surface.getBoundingClientRect();
    (this.actions.routeCentre ?? this.actions.pick)(rect.left + rect.width / 2, rect.top + rect.height / 2);
  }

  private open(trigger?: HTMLElement): boolean {
    if (this.isOpen || !this.element.isConnected || !this.actions.canOpen()) return false;
    this.opener = trigger ?? (document.activeElement instanceof HTMLElement && document.activeElement !== document.body
      ? document.activeElement : undefined);
    this.actions.capture();
    this.dialog.hidden = false;
    this.element.dataset.tacticalMode = 'briefing';
    this.closeButton.focus();
    return true;
  }

  private keyDown(event: KeyboardEvent): void {
    if (event.defaultPrevented || isDetachedTarget(event) || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    const shortcuts = this.actions.readHudSettings?.()?.shortcuts;
    const openKey = (shortcuts?.openBriefing ?? 'm').toLowerCase();
    const toggleHudKey = (shortcuts?.toggleHud ?? 'k').toLowerCase();
    const cycleHudKey = (shortcuts?.cycleHudDisplay ?? 'v').toLowerCase();
    const zoomInKey = (shortcuts?.hudZoomIn ?? ']').toLowerCase();
    const zoomOutKey = (shortcuts?.hudZoomOut ?? '[').toLowerCase();
    const matchBinding = (token: string) => token ? matchesShortcut(event, { key: token, code: token === '´' ? 'Equal' : undefined }) : false;

    if (!this.isOpen) {
      if (isEditableTarget(event.target) || isEditableTarget(document.activeElement) || event.repeat) return;
      if (matchBinding(openKey) && this.open()) {
        event.preventDefault();
        event.stopImmediatePropagation();
      } else if (matchBinding(toggleHudKey)) {
        this.actions.toggleHudEnabled?.();
        event.preventDefault();
      } else if (matchBinding(cycleHudKey)) {
        this.actions.cycleHudDisplayMode?.();
        event.preventDefault();
      } else if (matchBinding(zoomInKey)) {
        this.actions.adjustHudZoom?.(-20);
        event.preventDefault();
      } else if (matchBinding(zoomOutKey)) {
        this.actions.adjustHudZoom?.(20);
        event.preventDefault();
      }
      return;
    }

    event.stopImmediatePropagation();
    if (event.target === this.objects || event.target === this.searchInput) {
      if (!['Tab', 'Escape'].includes(event.key)) return;
    }
    if (matchBinding(openKey) && !event.repeat) {
      this.close();
      event.preventDefault();
      return;
    }
    switch (event.key) {
      case 'Escape':
        if (!event.repeat) this.close();
        break;
      case 'Tab': {
        const controls = Array.from(this.dialog.querySelectorAll<HTMLElement>(
          'button:not([hidden]):not(:disabled), input:not(:disabled), select:not(:disabled)',
        ));
        const current = controls.indexOf(document.activeElement as HTMLElement);
        const next = current < 0 ? 0 : (current + (event.shiftKey ? -1 : 1) + controls.length) % controls.length;
        controls[next]?.focus();
        break;
      }
      case 'ArrowLeft': case 'a': case 'A': this.actions.pan(-42, 0); break;
      case 'ArrowRight': case 'd': case 'D': this.actions.pan(42, 0); break;
      case 'ArrowUp': case 'w': case 'W': this.actions.pan(0, -42); break;
      case 'ArrowDown': case 's': case 'S': this.actions.pan(0, 42); break;
      case 'q': case 'Q': this.actions.orbit(-0.14, 0); break;
      case 'e': case 'E': this.actions.orbit(0.14, 0); break;
      case 'n': case 'N':
        if (!event.repeat) this.actions.resetView();
        break;
      case '+':
      case '=': this.actions.zoom(1.25); break;
      case '-': this.actions.zoom(0.8); break;
      case 'r':
      case 'R':
        if (!event.repeat) this.pickCentre();
        break;
      case 'Delete':
        if (!event.repeat) this.actions.clearRoute?.();
        break;
      case 'Enter':
      case ' ': return;
    }
    event.preventDefault();
  }

  private pointerMove(event: PointerEvent): void {
    const previous = this.pointers.get(event.pointerId);
    if (!previous) return;
    const point = { x: event.clientX, y: event.clientY };
    this.pointers.set(event.pointerId, point);
    this.dragged ||= !!this.start && distance(this.start, point) > 4;
    if (!this.dragged) return;
    const other = [...this.pointers].find(([id]) => id !== event.pointerId)?.[1];
    if (other) {
      const before = distance(previous, other);
      if (before > 4) this.actions.zoom(distance(point, other) / before, (point.x + other.x) / 2, (point.y + other.y) / 2);
      const nextTwist = angle(point, other);
      if (this.lastTwistAngle !== undefined) {
        const delta = nextTwist - this.lastTwistAngle;
        if (Math.abs(delta) > 0.002 && Math.abs(delta) < 1) {
          this.actions.orbit(-delta, 0);
        }
      }
      this.lastTwistAngle = nextTwist;
      const scale = 0.5;
      this.actions.pan((previous.x - point.x) * scale, (previous.y - point.y) * scale);
      return;
    }
    if (this.primaryButton === 1 || this.primaryButton === 2 || event.shiftKey) {
      this.actions.orbit((point.x - previous.x) * 0.008, (point.y - previous.y) * 0.006);
    } else {
      this.actions.pan(previous.x - point.x, previous.y - point.y);
    }
  }

  private release(id: number): void {
    this.pointers.delete(id);
    if (this.pointers.size < 2) this.lastTwistAngle = undefined;
    if (this.surface.hasPointerCapture?.(id)) this.surface.releasePointerCapture(id);
  }

  private updateStatus(): void {
    this.element.dataset.tacticalAvailable = String(!this.lost && !this.unavailable);
    this.status.hidden = !this.lost && !this.unavailable;
    this.status.textContent = this.lost ? 'Grafikverbindung unterbrochen. Die Taktikkarte wartet auf Wiederherstellung.'
      : this.unavailable ? 'Für diese Sitzung sind keine kompatiblen Kartendaten verfügbar.' : '';
  }

  private listen<T extends Event>(
    target: EventTarget, type: string, handler: (event: T) => void, options?: AddEventListenerOptions,
  ): void {
    target.addEventListener(type, event => {
      try { if (event && this.element.isConnected) handler(event as T); }
      catch (error) { console.error('Tactical map interaction failed.', error); }
    }, { ...options, signal: this.events.signal });
  }
}
