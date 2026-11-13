import { isDetachedTarget } from '../input/InputTarget';
import './Venues.css';

export function text<K extends keyof HTMLElementTagNameMap>(tag: K, value: string, parent: HTMLElement) {
  const el = document.createElement(tag);
  el.textContent = value;
  parent.append(el);
  return el;
}

export class VenueDialog {
  readonly panel = document.createElement('section');
  readonly content = document.createElement('div');
  readonly status: HTMLElement;
  private readonly events = new AbortController();
  private readonly previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  private closed = false;

  constructor(
    parent: HTMLElement,
    title: string,
    private readonly onClose: () => void = () => {},
    closeLabel = 'Zurück zum Raum',
  ) {
    this.panel.className = 'rdo-venue';
    this.panel.setAttribute('role', 'dialog');
    this.panel.setAttribute('aria-modal', 'true');
    this.panel.setAttribute('aria-label', title);
    const paper = document.createElement('div');
    paper.className = 'rdo-venue__paper';
    this.panel.append(paper);
    text('small', 'VALENTINE · ' + title.toUpperCase(), paper);
    text('h2', title, paper);
    paper.append(this.content);
    this.status = text('p', '', paper);
    this.status.setAttribute('role', 'status');
    this.status.setAttribute('aria-live', 'polite');
    this.button(closeLabel, () => this.close(), paper);
    parent.append(this.panel);

    window.addEventListener(
      'keydown',
      (event) => {
        try {
          if (!event || this.closed || !this.panel.isConnected || event.defaultPrevented || isDetachedTarget(event)) return;
          if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
          if (event.key === 'Escape') {
            event.preventDefault();
            event.stopImmediatePropagation();
            this.close();
            return;
          }
          if (event.key === 'Tab') {
            const all = Array.from(this.panel.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),a[href]'));
            if (!all.length) return;
            const current = all.indexOf(document.activeElement as HTMLElement);
            const next = (current + (event.shiftKey ? -1 : 1) + all.length) % all.length;
            event.preventDefault();
            event.stopImmediatePropagation();
            all[next]?.focus();
          }
        } catch (error) {
          console.error('Venue keyboard failed.', error);
        }
      },
      { capture: true, signal: this.events.signal }
    );
    this.panel.tabIndex = -1;
    this.panel.focus();
  }

  button(label: string, run: () => void | Promise<void>, parent = this.content) {
    const el = text('button', label, parent);
    el.type = 'button';
    el.addEventListener(
      'click',
      (event) => {
        try {
          if (!event || this.closed || !el.isConnected || !this.panel.contains(el) || el.disabled || event.defaultPrevented || isDetachedTarget(event)) return;
          event.preventDefault();
          void Promise.resolve(run()).catch(() => {
            if (!this.closed && this.status.isConnected) this.status.textContent = 'Aktion fehlgeschlagen. Bitte erneut versuchen.';
          });
        } catch {
          if (!this.closed && this.status.isConnected) this.status.textContent = 'Aktion fehlgeschlagen. Bitte erneut versuchen.';
        }
      },
      { signal: this.events.signal }
    );
    return el;
  }

  input(label: string, type: string, value: string) {
    const wrapper = text('label', label, this.content),
      el = document.createElement('input');
    el.type = type;
    el.value = value;
    wrapper.append(el);
    return el;
  }

  listen(target: EventTarget, name: string, run: (event: Event) => void) {
    target.addEventListener(
      name,
      (event) => {
        try {
          if (!event || this.closed || !this.panel.isConnected || event.defaultPrevented || isDetachedTarget(event)) return;
          run(event);
        } catch (error) {
          console.error('Venue control failed.', error);
        }
      },
      { signal: this.events.signal }
    );
  }

  get isOpen() {
    return !this.closed;
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    this.events.abort();
    this.panel.remove();
    try {
      this.onClose();
    } catch (error) {
      console.error('Venue onClose failed.', error);
    }
    if (this.previous?.isConnected) {
      try {
        this.previous.focus();
      } catch (error) {
        console.error('Venue focus restoration failed.', error);
      }
    }
  }
}
