import { isDetachedTarget, isEditableTarget } from '../input/InputTarget';
import { isTacticalLayer, tacticalLayers, type TacticalLayer } from './TacticalLayerControls';
import { selectionKey } from './TacticalSelection';
import type { TacticalObject } from './TacticalInspector';
import './TacticalMap.css';

interface Actions {
  canOpen(): boolean;
  capture(): void;
  pan(x: number, y: number): void;
  zoom(factor: number, x?: number, y?: number): void;
  pick(x: number, y: number): void;
  toggleLayer(layer: TacticalLayer, visible: boolean): void;
  inspect?(key: string): void;
  routeSelection?(): void;
  routeCentre?(x: number, y: number): void;
  clearRoute?(): void;
}

type Point = { x: number; y: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

export class TacticalMapView {
  private readonly events = new AbortController();
  private readonly element = document.createElement('div');
  private readonly dialog: HTMLElement;
  private readonly button: HTMLButtonElement;
  private readonly closeButton: HTMLButtonElement;
  private readonly status: HTMLElement;
  private readonly selection: HTMLElement;
  private readonly objects: HTMLSelectElement;
  private readonly routeButton: HTMLButtonElement;
  private objectSignature = '';
  private readonly pointers = new Map<number, Point>();
  private dragged = false;
  private start?: Point;
  private opener?: HTMLElement;
  private lost = false;
  private unavailable = false;
  readonly surface: HTMLElement;

  constructor(root: HTMLElement, canvas: HTMLCanvasElement, private readonly actions: Actions) {
    this.element.className = 'tactical-map';
    this.element.dataset.tacticalMode = 'compact';
    this.element.innerHTML = `
      <div class="tactical-map__surface" aria-hidden="true"></div>
      <button type="button" class="tactical-map__open" data-tactical-open aria-haspopup="dialog"
        aria-keyshortcuts="L">Taktikkarte <kbd>L</kbd></button>
      <div class="tactical-map__briefing" role="dialog" aria-modal="true" aria-label="Valentine · Taktikkarte" hidden>
        <header class="tactical-map__bar">
          <h2>Valentine <span>· Taktikkarte</span></h2>
          <button type="button" data-tactical-close>Schließen <kbd>Esc</kbd></button>
        </header>
        <div class="tactical-map__tools">
          <button type="button" data-zoom="1.25" aria-label="Vergrößern">+</button>
          <button type="button" data-zoom="0.8" aria-label="Verkleinern">−</button>
          ${Object.entries(tacticalLayers).map(([layer, label]) =>
            `<label><input type="checkbox" data-layer="${layer}" aria-label="${label.slice(2)}" checked> ${label}</label>`).join('')}
          <label>Objekt <select data-tactical-objects aria-label="Kartenobjekt"></select></label>
          <button type="button" data-route-selection hidden>Zum Eingang</button>
          <button type="button" data-route-centre aria-keyshortcuts="R">Ziel in Kartenmitte <kbd>R</kbd></button>
          <button type="button" data-route-clear aria-keyshortcuts="Delete">Route löschen <kbd>Entf</kbd></button>
          <output data-tactical-selection></output>
          <output data-tactical-route="briefing" aria-live="polite"></output>
        </div>
      </div>
      <output data-tactical-route="compact" class="tactical-route-compact"></output>
      <p class="tactical-map__status" role="status" hidden></p>`;
    this.surface = this.element.querySelector<HTMLElement>('.tactical-map__surface')!;
    this.dialog = this.element.querySelector<HTMLElement>('[role=dialog]')!;
    this.button = this.element.querySelector<HTMLButtonElement>('[data-tactical-open]')!;
    this.closeButton = this.dialog.querySelector<HTMLButtonElement>('[data-tactical-close]')!;
    this.status = this.element.querySelector<HTMLElement>('[role=status]')!;
    this.selection = this.dialog.querySelector<HTMLElement>('[data-tactical-selection]')!;
    this.objects = this.dialog.querySelector<HTMLSelectElement>('[data-tactical-objects]')!;
    this.routeButton = this.dialog.querySelector<HTMLButtonElement>('[data-route-selection]')!;
    this.setObjects([], undefined, false);
    root.append(this.element);
    this.listen(this.element, 'click', (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const button = event.target.closest('button');
      if (button === this.button) this.open(this.button);
      else if (button === this.closeButton) this.close();
      else if (button === this.routeButton) this.actions.routeSelection?.();
      else if (button?.hasAttribute('data-route-centre')) this.pickCentre();
      else if (button?.hasAttribute('data-route-clear')) this.actions.clearRoute?.();
      else if (this.isOpen && button?.dataset.zoom) this.actions.zoom(Number(button.dataset.zoom));
    });
    this.listen(this.dialog, 'change', (event: Event) => {
      if (event.target instanceof HTMLInputElement && isTacticalLayer(event.target.dataset.layer)) {
        this.actions.toggleLayer(event.target.dataset.layer, event.target.checked);
      } else if (event.target === this.objects) {
        this.actions.inspect?.(this.objects.value);
      }
    });
    this.listen(window, 'keydown', (event: KeyboardEvent) => this.keyDown(event), { capture: true });
    this.listen(this.surface, 'wheel', (event: WheelEvent) => {
      if (!this.isOpen || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? this.surface.clientHeight : 1);
      this.actions.zoom(Math.exp(-Math.max(-260, Math.min(260, delta)) * .0018), event.clientX, event.clientY);
    }, { passive: false });
    this.listen(this.surface, 'pointerdown', (event: PointerEvent) => {
      if (!this.isOpen || event.button !== 0 || this.pointers.size >= 2) return;
      this.surface.setPointerCapture(event.pointerId);
      const point = { x: event.clientX, y: event.clientY };
      this.pointers.set(event.pointerId, point);
      this.dragged = this.pointers.size > 1;
      if (!this.dragged) this.start = point;
    });
    this.listen(this.surface, 'pointermove', (event: PointerEvent) => this.pointerMove(event));
    this.listen(this.surface, 'pointerup', (event: PointerEvent) => {
      if (this.pointers.has(event.pointerId) && !this.dragged) this.actions.pick(event.clientX, event.clientY);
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
    this.lost = canvas.getContext('webgl2')?.isContextLost?.() ?? false;
    this.updateStatus();
  }

  get isOpen(): boolean { return !this.dialog.hidden; }
  get graphicsLost(): boolean { return this.lost; }

  setReducedMotion(reduced: boolean): void {
    const value = reduced ? 'reduced' : 'full';
    if (this.element.dataset.tacticalMotion !== value) this.element.dataset.tacticalMotion = value;
  }

  setObjects(objects: readonly TacticalObject[], selected: TacticalObject | undefined, route: boolean): void {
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
    this.routeButton.hidden = !route || !selected?.route;
  }

  setRoute(text: string, status: string): void {
    for (const output of Array.from(this.element.querySelectorAll<HTMLOutputElement>('[data-tactical-route]'))) {
      if (output.textContent !== text) output.textContent = text;
      if (output.dataset.routeStatus !== status) output.dataset.routeStatus = status;
    }
  }

  private pickCentre(): void {
    const rect = this.surface.getBoundingClientRect();
    (this.actions.routeCentre ?? this.actions.pick)(rect.left + rect.width / 2, rect.top + rect.height / 2);
  }

  setUnavailable(): void {
    this.unavailable = true;
    this.updateStatus();
  }

  close(): void {
    if (!this.isOpen) return;
    this.dialog.hidden = true;
    this.button.hidden = false;
    this.element.dataset.tacticalMode = 'compact';
    for (const id of this.pointers.keys()) this.release(id);
    (this.opener?.isConnected ? this.opener : this.button).focus();
    this.opener = undefined;
  }

  dispose(): void {
    this.close();
    this.events.abort();
    this.element.remove();
  }

  private open(trigger?: HTMLElement): boolean {
    if (this.isOpen || !this.element.isConnected || !this.actions.canOpen()) return false;
    this.opener = trigger ?? (document.activeElement instanceof HTMLElement && document.activeElement !== document.body
      ? document.activeElement : this.button);
    this.actions.capture();
    this.button.hidden = true;
    this.dialog.hidden = false;
    this.element.dataset.tacticalMode = 'briefing';
    this.closeButton.focus();
    return true;
  }

  private keyDown(event: KeyboardEvent): void {
    if (event.defaultPrevented || isDetachedTarget(event) || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    if (!this.isOpen) {
      if (event.key.toLowerCase() !== 'l' || event.repeat || isEditableTarget(event.target)
        || isEditableTarget(document.activeElement) || !this.open()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    event.stopImmediatePropagation();
    if (event.target === this.objects && !['Tab', 'Escape'].includes(event.key)) return;
    switch (event.key) {
      case 'Escape':
      case 'l':
      case 'L':
        if (!event.repeat) this.close();
        break;
      case 'Tab': {
        const controls = Array.from(this.dialog.querySelectorAll<HTMLElement>('button:not([hidden]):not(:disabled), input:not(:disabled), select:not(:disabled)'));
        const current = controls.indexOf(document.activeElement as HTMLElement);
        const next = current < 0 ? 0 : (current + (event.shiftKey ? -1 : 1) + controls.length) % controls.length;
        controls[next]?.focus();
        break;
      }
      case 'ArrowLeft': this.actions.pan(-42, 0); break;
      case 'ArrowRight': this.actions.pan(42, 0); break;
      case 'ArrowUp': this.actions.pan(0, -42); break;
      case 'ArrowDown': this.actions.pan(0, 42); break;
      case '+':
      case '=': this.actions.zoom(1.25); break;
      case '-': this.actions.zoom(.8); break;
      case 'r':
      case 'R':
        if (!event.repeat) this.pickCentre();
        break;
      case 'Delete':
        if (!event.repeat) this.actions.clearRoute?.();
        break;
      case 'Enter':
      case ' ': return; // Native button and checkbox activation.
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
    }
    const scale = other ? .5 : 1;
    this.actions.pan((previous.x - point.x) * scale, (previous.y - point.y) * scale);
  }

  private release(id: number): void {
    this.pointers.delete(id);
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
      catch (error) { console.error('Taktikkarten-Eingabe fehlgeschlagen.', error); }
    }, { ...options, signal: this.events.signal });
  }
}
