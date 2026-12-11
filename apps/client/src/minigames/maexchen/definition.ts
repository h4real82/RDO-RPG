import { MaexchenGame } from './MaexchenGame';
import type { LocalGame } from '../types';

export function create(parent: HTMLElement): LocalGame {
  let game: MaexchenGame | undefined;
  let panel: HTMLElement | undefined;
  let previousFocus: HTMLElement | null = null;
  const close = () => {
    game?.dispose();
    game = undefined;
    panel?.remove();
    panel = undefined;
    if (previousFocus?.isConnected) previousFocus.focus();
    previousFocus = null;
  };

  return {
    get isOpen() { return Boolean(panel?.isConnected); },
    open() {
      if (panel || !parent?.isConnected) return;
      previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      panel = document.createElement('section');
      panel.dataset.gameId = 'maexchen';
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'true');
      panel.setAttribute('aria-label', 'Valentine Mäxchen');
      panel.tabIndex = -1;
      Object.assign(panel.style, {
        position: 'fixed', inset: '0', zIndex: '10000', overflow: 'auto', maxWidth: 'none',
        padding: '0', border: '0', borderRadius: '0', background: '#120d09',
      });
      const dialog = panel;
      dialog.addEventListener('keydown', event => {
        try {
          if (event?.key !== 'Escape' || panel !== dialog || !dialog.isConnected) return;
          event.stopPropagation();
          close();
        } catch (error) { console.error('Mäxchen konnte nicht geschlossen werden.', error); }
      });
      parent.append(panel);
      game = new MaexchenGame(panel, close);
      panel.focus();
    },
    dispose: close,
  };
}

export default function launchMaexchen(container: HTMLElement, options?: { onExit?: () => void }) {
  const game = new MaexchenGame(container, options?.onExit);
  return {
    dispose: () => game.dispose()
  };
}

