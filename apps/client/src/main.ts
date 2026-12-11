import { isDetachedTarget } from './game/input/InputTarget';

function showStartupError(message: string): void {
  try {
    const panel = document.createElement('section');
    panel.setAttribute('role', 'alert');
    panel.setAttribute('aria-live', 'assertive');
    panel.tabIndex = -1;
    const text = document.createElement('p');
    text.textContent = message;
    const closeButton = document.createElement('button');
    closeButton.type = 'button';
    closeButton.textContent = 'Schließen';
    panel.append(text, closeButton);
    closeButton?.addEventListener('click', (event) => {
      try {
        if (!event || !panel.isConnected || isDetachedTarget(event)) return;
        panel.remove();
      } catch (error) {
        console.error('Could not close the startup error panel.', error);
      }
    });
    document.body.appendChild(panel);
    panel.focus();
  } catch (error) {
    console.error('Could not render the startup error panel.', error);
  }
}

try {
  const root = document.getElementById('game-container');
  if (!root) throw new Error('Game root is required');
  const query = new URLSearchParams(window.location.search);
  const view = query.get('view');
  document.getElementById('dev-app-entry')?.remove();
  if (import.meta.env.DEV && view === 'inspector') {
    void import('./game/dev/MapInspector').then(({ startMapInspector }) => startMapInspector(root)).then((dispose) => {
      if (import.meta.hot) import.meta.hot.dispose(dispose);
    }).catch((error) => {
      console.error('Could not start DEV map inspector.', error);
      showStartupError(`Karteninspektor konnte nicht starten: ${String(error)}`);
    });
  } else {
    void import('./app/AppShell').then(({startAppShell})=>startAppShell(root)).then((dispose)=> {
      if(import.meta.hot) import.meta.hot.dispose(dispose);
    }).catch((error)=>showStartupError(`App konnte nicht starten: ${String(error)}`));
  }
} catch (error) {
  console.error('Could not start the game.', error);
  showStartupError('Der lokale Spielstart ist fehlgeschlagen. Bitte Seite neu laden.');
}
