import './editor/WorldEditor.css';
import { mountWorldEditorApp } from './editor/WorldEditorApp';

function escapeHtml(str: unknown): string {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveMainAppUrl(): string {
  const configured = (import.meta.env.VITE_MAIN_APP_URL as string | undefined)?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  const { hostname, protocol, origin } = window.location;
  if (hostname === 'world-editor-alpha.rdo-rpg.de') return `${protocol}//alpha.rdo-rpg.de`;
  if (hostname === 'world-editor-staging.rdo-rpg.de') return `${protocol}//staging.rdo-rpg.de`;
  return origin;
}

const root = document.getElementById('world-editor-standalone-root');

function renderAuthGate(title: string, message: string, mainUrl: string): void {
  if (!root) return;
  root.innerHTML = `
    <div class="we-gate">
      <div class="we-gate-card">
        <div class="we-gate-eyebrow">RDO-RPG · World-Editor</div>
        <h1>${escapeHtml(title)}</h1>
        <p>${escapeHtml(message)}</p>
        <div class="we-gate-actions">
          <a class="we-btn-primary" href="${escapeHtml(mainUrl)}/?view=app-concept&amp;screen=admin">
            Anmelden
          </a>
        </div>
      </div>
    </div>
  `;
}

async function boot(): Promise<void> {
  if (!root) return;
  const mainUrl = resolveMainAppUrl();
  const params = new URLSearchParams(window.location.search);
  const profileName = params.get('profile') || 'Standard';
  const targetId = params.get('targetId') || 'valentine-main';
  const initialAssetId = params.get('assetId') || params.get('asset') || null;
  const initialBuilding = params.get('building') || null;
  const initialFloor = params.get('floor') || null;

  try {
    const meRes = await fetch('/api/me', {
      credentials: 'include',
      headers: { Accept: 'application/json' },
    });
    if (!meRes.ok) {
      renderAuthGate(
        'Anmeldung erforderlich',
        'Bitte melde dich mit einem berechtigten Konto an, um den World-Editor zu öffnen.',
        mainUrl
      );
      return;
    }
    const meData = await meRes.json().catch(() => null);
    const profile = meData?.profile;
    const isAllowed = Boolean(
      profile && (profile.isOwner || profile.role === 'admin' || profile.role === 'gamemaster')
    );
    if (!isAllowed) {
      renderAuthGate(
        'Zugriff verweigert',
        'Der eigenständige World-Editor ist nur für Administratoren, Owner und Gamemaster freigegeben.',
        mainUrl
      );
      return;
    }

    const app = mountWorldEditorApp(root, {
      profileName,
      targetId,
      initialAssetId,
      initialBuilding,
      initialFloor,
      onExit: () => {
        try {
          window.close();
        } catch {
          // Standalone windows close via browser; no back-link between modules.
        }
      },
    });

    window.addEventListener('beforeunload', () => {
      try {
        app.dispose();
      } catch {
        // Ignore teardown errors on unload.
      }
    });
  } catch (err) {
    renderAuthGate(
      'Verbindung fehlgeschlagen',
      err instanceof Error ? err.message : 'Das World-Editor-Backend ist derzeit nicht erreichbar.',
      mainUrl
    );
  }
}

void boot();
