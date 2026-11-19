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
  const isWorldEditorRoute = window.location.pathname === '/world-editor' || view === 'room-editor';

  if (import.meta.env.DEV && view !== 'app-concept' && !isWorldEditorRoute) {
    document.getElementById('dev-app-entry')?.removeAttribute('hidden');
  }

  if (isWorldEditorRoute) {
    void import('./app/EditorAccessController').then(async ({ EditorAccessController }) => {
      const editorAccess = EditorAccessController.getShared();
      const perms = await editorAccess.load();

      if (!perms) {
        if (import.meta.env.DEV) {
          console.warn('[WorldEditor] No active session found; falling back to DEV admin permissions.');
          const devPerms: any = {
            accountId: 'dev-admin',
            displayName: 'Dev Admin',
            roles: ['server_admin', 'owner'],
            highestRole: 'server_admin',
            assignments: [{ role: 'server_admin', targetId: null }],
            userOwnedTargets: ['valentine:hotel:upper', 'valentine:hotel:veranda', 'valentine:saloon:ground'],
            canAccessEditor: true,
            allowedActions: ['read', 'preview', 'draft:edit', 'placements:modify', 'geometry:modify', 'materials:modify', 'interactions:modify', 'submit', 'approve', 'publish', 'revert'],
          };
          const { startRoomEditor } = await import('./game/dev/RoomEditor');
          const dispose = startRoomEditor(root, {
            targetId: query.get('target') ?? 'valentine:hotel:upper',
            permissions: devPerms,
            initialAssetId: query.get('assetId') ?? undefined,
          });
          if (import.meta.hot) import.meta.hot.dispose(dispose);
          return;
        }
        window.location.assign('/?view=app-concept&account=login&return_to=' + encodeURIComponent(window.location.href));
        return;
      }

      if (!editorAccess.canAccessEditor) {
        root.innerHTML = `
          <div class="rdo-access-denied" role="alert" style="max-width: 600px; margin: 80px auto; padding: 32px; background: rgba(20, 15, 12, 0.95); border: 2px solid #a33; border-radius: 8px; color: #ebdcb9; font-family: serif; text-align: center;">
            <h1 style="color: #ff6b6b; font-size: 26px; margin-bottom: 16px;">Zugriff verweigert (403)</h1>
            <p style="font-size: 15px; line-height: 1.6; color: #d1c7b7;">
              Du besitzt keine Berechtigung für den Welteditor. Wende dich an die Administration oder bewirb dich an der Valentine Station als Baumeister.
            </p>
            <div style="margin-top: 24px; display: flex; gap: 12px; justify-content: center;">
              <a href="/?view=app-concept" style="display: inline-block; padding: 10px 22px; background: #d4af37; color: #111; text-decoration: none; font-weight: bold; border-radius: 4px; font-family: sans-serif;">Zum Hauptmenü</a>
            </div>
          </div>
        `;
        return;
      }

      const requestedTarget = query.get('target') ?? undefined;
      let targetId = requestedTarget;
      if (requestedTarget && !editorAccess.hasPermission('read', requestedTarget)) {
        targetId = editorAccess.userOwnedTargets[0] ?? 'valentine:hotel:upper';
      }

      const { startRoomEditor } = await import('./game/dev/RoomEditor');
      const dispose = startRoomEditor(root, {
        targetId,
        permissions: perms,
        initialAssetId: query.get('assetId') ?? undefined,
      });
      if (import.meta.hot) import.meta.hot.dispose(dispose);
    }).catch(error => {
      showStartupError('Raumeditor konnte nicht starten: ' + String(error));
    });
  } else if (!import.meta.env.DEV || view === 'app-concept') {
    void import('./app/AppShell').then(({startAppShell})=>startAppShell(root)).then((dispose)=> {
      if(import.meta.hot) import.meta.hot.dispose(dispose);
    }).catch((error)=>showStartupError(`App-Konzept konnte nicht starten: ${String(error)}`));
  } else if (import.meta.env.DEV && view === 'inspector') {
    void import('./game/dev/MapInspector').then(({ startMapInspector }) => startMapInspector(root)).then((dispose) => {
      if (import.meta.hot) import.meta.hot.dispose(dispose);
    }).catch((error) => {
      console.error('Could not start DEV map inspector.', error);
      showStartupError(`Karteninspektor konnte nicht starten: ${String(error)}`);
    });
  } else {
    void import('./map-preview').catch(()=>showStartupError('Der lokale Spielstart ist fehlgeschlagen. Bitte Seite neu laden.'));
  }
} catch (error) {
  console.error('Could not start the game.', error);
  showStartupError('Der lokale Spielstart ist fehlgeschlagen. Bitte Seite neu laden.');
}
