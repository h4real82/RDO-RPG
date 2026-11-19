import type { LocalGame } from '../types';

export interface ImportedGameOptions {
  id: string;
  title: string;
  src: string;
  description?: string;
  /** Only local, reviewed map exports need this for loading local GLBs. */
  allowSameOrigin?: boolean;
}

const MESSAGE_PREFIX = 'rdo-imported-minigame:';

/** One disposable browsing context owns every imported timer, WebGL scene and sound. */
export function createImportedGame(parent: HTMLElement, options: ImportedGameOptions): LocalGame {
  if (!/^\/minigames\/gemini\/[a-z0-9-]+\.html$/.test(options.src)) {
    throw new Error('Der Spiel-Export muss aus dem lokalen Minigame-Verzeichnis kommen.');
  }
  let panel: HTMLElement | undefined;
  let frame: HTMLIFrameElement | undefined;
  let events: AbortController | undefined;
  let previousFocus: HTMLElement | null = null;
  let previousOverflow = '';
  let disposed = false;

  const close = (): void => {
    events?.abort();
    events = undefined;
    if (frame) {
      // Navigation tears down the child realm even if another reference retains the node.
      frame.src = 'about:blank';
      frame.remove();
      frame = undefined;
    }
    if (panel) {
      panel.remove();
      panel = undefined;
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
      previousFocus = null;
    }
  };

  return {
    get isOpen() { return Boolean(panel?.isConnected); },
    open(): void {
      if (disposed || panel?.isConnected || !parent?.isConnected) return;
      close();
      previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      events = new AbortController();
      const signal = events.signal;
      panel = document.createElement('section');
      panel.className = 'rdo-imported-minigame';
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'true');
      panel.setAttribute('aria-label', options.title);
      panel.dataset.gameId = options.id;
      Object.assign(panel.style, {
        position: 'fixed', inset: '0', zIndex: '10000', display: 'flex', flexDirection: 'column',
        boxSizing: 'border-box', maxWidth: 'none', padding: '0', border: '0', borderRadius: '0',
        background: '#100d0a', color: '#f5e8ce', isolation: 'isolate'
      });
      const header = document.createElement('header');
      Object.assign(header.style, {
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px',
        padding: '7px 12px', flex: '0 0 auto', borderBottom: '1px solid #6c5031',
        font: '12px/1.4 system-ui, sans-serif'
      });
      const notice = document.createElement('span');
      notice.textContent = `${options.title} · ${options.description ?? 'Eigenständiges Übungsspiel · Spielgeld bleibt in diesem Export'}`;
      const closeButton = document.createElement('button');
      closeButton.type = 'button';
      closeButton.textContent = 'Schließen (Esc)';
      Object.assign(closeButton.style, {
        color: '#f5e8ce', background: '#332518', border: '1px solid #a77d49', borderRadius: '4px',
        padding: '5px 10px', cursor: 'pointer', flexShrink: '0'
      });
      header.append(notice, closeButton);
      frame = document.createElement('iframe');
      frame.title = options.title;
      frame.src = options.src;
      frame.setAttribute('sandbox', options.allowSameOrigin ? 'allow-scripts allow-same-origin' : 'allow-scripts');
      frame.setAttribute('allow', 'fullscreen *; autoplay *');
      frame.allowFullscreen = true;
      frame.referrerPolicy = 'no-referrer';
      Object.assign(frame.style, { width: '100%', minHeight: '0', flex: '1 1 auto', border: '0' });
      panel.append(header, frame);
      parent.append(panel);

      closeButton.addEventListener('click', event => {
        try {
          if (!event || !panel?.isConnected || !closeButton.isConnected) return;
          event.preventDefault();
          close();
        } catch (error) { console.error('Imported game close failed.', error); }
      }, { signal });
      frame.addEventListener('load', event => {
        try {
          if (!event || !panel?.isConnected || !frame?.isConnected) return;
          frame.focus();
        } catch (error) { console.error('Imported game focus failed.', error); }
      }, { signal });
      document.addEventListener('focusin', event => {
        try {
          if (!event || !panel?.isConnected || !(event.target instanceof Node)) return;
          if (!panel.contains(event.target)) closeButton.focus();
        } catch (error) { console.error('Imported game focus boundary failed.', error); }
      }, { signal });
      window.addEventListener('message', event => {
        try {
          if (!event || !panel?.isConnected || !frame?.contentWindow || event.source !== frame.contentWindow) return;
          if (!event.data || typeof event.data !== 'object') return;
          if (event.data.type === `${MESSAGE_PREFIX}close`) close();
        } catch (error) { console.error('Imported game message failed.', error); }
      }, { signal });
      window.addEventListener('keydown', event => {
        try {
          if (!event || !panel?.isConnected) return;
          if (event.key === 'Escape') {
            event.preventDefault(); event.stopImmediatePropagation(); close(); return;
          }
          // Child keyboard events stay in the iframe; host controls must also stay modal.
          event.stopImmediatePropagation();
          if (event.key === 'Tab' && event.shiftKey && document.activeElement === closeButton) {
            event.preventDefault(); frame?.focus();
          }
        } catch (error) { console.error('Imported game keyboard failed.', error); }
      }, { capture: true, signal });
      closeButton.focus();
    },
    dispose(): void { disposed = true; close(); }
  };
}
