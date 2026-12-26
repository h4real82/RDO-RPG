import './app/AppShell.css';
import './app/AdminViews.css';
import { mountAssetManager, escapeHtml } from './app/AdminAssetManager';

const root = document.getElementById('asset-manager-standalone-root');

function resolveMainAppUrl(): string {
  const configured = (import.meta.env.VITE_MAIN_APP_URL as string | undefined)?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  const { hostname, protocol, origin } = window.location;
  if (hostname === 'assets-alpha.rdo-rpg.de') return `${protocol}//alpha.rdo-rpg.de`;
  if (hostname === 'assets-staging.rdo-rpg.de') return `${protocol}//staging.rdo-rpg.de`;
  return origin;
}

function renderGate(title: string, message: string, mainUrl: string): void {
  if (!root) return;
  root.innerHTML = `
    <div class="app-overlay">
      <div class="app-page" style="max-width:680px;margin:6rem auto;padding:2rem;border:1px solid var(--line);background:#181411;">
        <div class="app-eyebrow">RDO-RPG · Asset-Manager</div>
        <h1 class="app-ledger-title" style="text-align:left;">${escapeHtml(title)}</h1>
        <p class="app-lead">${escapeHtml(message)}</p>
        <div style="display:flex;gap:12px;margin-top:1.5rem;">
          <a class="primary" style="display:inline-flex;align-items:center;min-height:44px;padding:0 18px;text-decoration:none;" href="${escapeHtml(mainUrl)}/?view=app-concept&screen=admin">
            ← Zur Haupt-App (Anmelden)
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
  const initialAssetId = params.get('assetId') || params.get('asset') || null;
  const profileId = params.get('profile') || null;

  try {
    const meRes = await fetch('/api/me', {
      credentials: 'include',
      headers: { Accept: 'application/json' },
    });
    if (!meRes.ok) {
      renderGate(
        'Anmeldung erforderlich',
        'Bitte melde dich zuerst mit einem Admin-Konto in der Haupt-App an. Über die geteilte Sitzung bist du hier anschließend automatisch angemeldet.',
        mainUrl
      );
      return;
    }
    const meData = await meRes.json().catch(() => null);
    const profile = meData?.profile;
    const isAllowed = Boolean(profile && (profile.isOwner || profile.role === 'admin' || profile.role === 'gamemaster'));
    if (!isAllowed) {
      renderGate(
        'Zugriff verweigert',
        'Der eigenständige Asset-Manager ist nur für Administratoren, Owner und berechtigte Teammitglieder freigegeben.',
        mainUrl
      );
      return;
    }

    root.innerHTML = `
      <div class="app-admin-fullscreen" style="min-height:100dvh;display:flex;flex-direction:column;">
        <div class="app-admin-fullscreen-bar">
          <button type="button" id="am-standalone-exit">Manager Beenden</button>
          <span class="app-admin-fullscreen-meta">
            ASSET-MANAGER · GLOBAL${profileId ? ` · Profil-Kontext: ${escapeHtml(profileId)}` : ''}
          </span>
        </div>
        <div class="app-admin-fullscreen-body" style="flex:1;padding:18px 24px;background:#141210;">
          <div id="admin-assets-mount"></div>
        </div>
      </div>
    `;

    const exitBtn = document.getElementById('am-standalone-exit');
    exitBtn?.addEventListener('click', () => {
      try {
        window.close();
        // If browser blocks closing a tab not opened by script, fall back to main app
        setTimeout(() => {
          if (!window.closed) {
            window.location.assign(`${mainUrl}/?view=app-concept&screen=admin`);
          }
        }, 120);
      } catch {
        window.location.assign(`${mainUrl}/?view=app-concept&screen=admin`);
      }
    });

    const mountEl = document.getElementById('admin-assets-mount');
    if (mountEl) {
      mountAssetManager(mountEl, {
        initialAssetId,
        onNavigate: (targetScreen, navParams) => {
          const qs = new URLSearchParams({ view: 'app-concept', screen: targetScreen });
          if (navParams?.assetId) qs.set('assetId', navParams.assetId);
          if (profileId) qs.set('profile', profileId);
          window.open(`${mainUrl}/?${qs.toString()}`, '_blank', 'noopener,noreferrer');
        },
      });
    }
  } catch (err) {
    renderGate(
      'Verbindung fehlgeschlagen',
      err instanceof Error ? err.message : 'Das Asset-Manager-Backend ist derzeit nicht erreichbar.',
      mainUrl
    );
  }
}

void boot();
