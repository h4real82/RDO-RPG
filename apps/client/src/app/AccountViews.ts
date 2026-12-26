import { registrationChallengeField } from './RegistrationChallenge';
import type { AccountController } from './AccountController';
import { modelRoster } from './ModelRoster';
import { readPlayerModelSelection } from './PlayerModelSelection';
import { LocalAccountStore } from '../game/economy/LocalAccountStore';
import { UserSessionStore } from './UserSessionStore';
export const escapeAccount = (value: unknown): string => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const messages: Record<string, string> = { accounts_unavailable: 'Die Kontoverbindung ist derzeit nicht verfügbar. Dein Spielstand wird nicht zurückgesetzt.', account_banned: 'Dieses Konto ist gesperrt.', invalid_credentials: 'Die Anmeldedaten stimmen nicht. Verwende bei identischen Anzeigenamen deine E-Mail-Adresse.', password_length: 'Das neue Passwort benötigt 12 bis 128 Zeichen.', invalid_email: 'Bitte gib eine gültige E-Mail-Adresse ein.', password_mismatch: 'Die Passwörter stimmen nicht überein.', password_reset_unavailable: 'Die Passwort-Wiederherstellung ist derzeit nicht verfügbar.', challenge_unavailable: 'Die Sicherheitsprüfung ist derzeit nicht verfügbar.', challenge_required: 'Bitte schließe die Sicherheitsprüfung ab.', challenge_failed: 'Die Sicherheitsprüfung ist fehlgeschlagen. Bitte versuche es erneut.', storage_unavailable: 'Der Pferdename konnte nicht gespeichert werden. Der Browserspeicher ist nicht verfügbar.', mail_unavailable: 'Der E-Mail-Versand ist derzeit nicht verfügbar.', registration_failed: 'Das Konto konnte nicht erstellt werden. Bitte prüfe deine Eingaben.', verification_failed: 'Dieser Bestätigungslink ist ungültig oder abgelaufen.', discord_already_linked: 'Dieses Discord-Konto ist bereits mit einem anderen Spielerkonto verbunden.', discord_unavailable: 'Discord-Verknüpfung ist noch nicht konfiguriert.', rate_limited: 'Zu viele Versuche. Bitte warte kurz.', invalid_input: 'Bitte prüfe die eingegebenen Daten.', auth_cancelled: 'Die Anmeldung wurde abgebrochen.' };
const action = (id: string, label: string, disabled = false, primary = false) => `<button type="button" data-action="${id}"${disabled ? ' disabled' : ''}${primary ? ' class="primary"' : ''}>${label}</button>`;
function characterDirectory(c: AccountController): string {
  const owned = (c.state === 'authenticated' || c.state === 'unavailable') ? c.profile : null;
  let localProfile: ReturnType<typeof LocalAccountStore.getProfile> | null = null; try { localProfile = LocalAccountStore.getProfile(); } catch {/* Browser storage may be unavailable. */ }
  let horseName = 'Jolly Jumper'; try { horseName = window.localStorage.getItem('rdo-rpg:horse-name')?.trim() || 'Jolly Jumper'; } catch {/* Browser storage may be unavailable. */ }
  let storage: Storage | undefined;
  try { storage = window.localStorage; } catch { /* Browser storage may be unavailable. */ }
  const { characterId: selectedCharacter, horseId: selectedHorse } = readPlayerModelSelection(
    storage, owned?.id ?? 'guest', owned?.characterId ?? localProfile?.characterId,
  );
  const readOnly = c.state === 'unavailable' && Boolean(c.profile);
  const selectedCharSlot = modelRoster.find(s => s.id === selectedCharacter) ?? modelRoster.find(s => s.kind === 'characters');
  const selectedHorseSlot = modelRoster.find(s => s.id === selectedHorse) ?? modelRoster.find(s => s.kind === 'horses');
  const models = (label: string, sectionEyebrow: string) => {
    const kind = label === 'Spielfigur' ? 'characters' : 'horses';
    const selected = kind === 'characters' ? selectedCharacter : selectedHorse;
    const motionToggle = kind === 'characters'
      ? `<div class="app-model-motion"><button type="button" data-model-motion="${kind}" aria-pressed="false">⟳ Modelldrehung aktiv</button><small data-model-motion-status="${kind}" aria-live="polite" hidden></small></div>`
      : '';
    return `<div class="app-character-section-head"><span class="app-eyebrow">${sectionEyebrow}</span>${motionToggle}</div><div class="app-model-slots" data-model-kind="${kind}" role="group" aria-label="${label} auswählen">${modelRoster.filter(slot => slot.kind === kind).map(slot => `<button type="button" class="app-model-slot" data-model-id="${slot.id}" aria-pressed="${selected === slot.id}"${readOnly ? ' disabled' : ''}><span class="app-model-preview" aria-hidden="true"><img src="/runtime/player-model-previews/${slot.id}.webp" alt="" decoding="async"></span><small>${slot.label}</small><small data-model-status aria-live="polite"></small></button>`).join('')}</div>`;
  };
  return `<div class="app-character-directory">
    <section class="app-account-card app-customizer">
      ${readOnly ? '<p class="app-account-message" role="status">Verbindung unterbrochen: Letztes Profil wird schreibgeschützt angezeigt. Änderungen sind nach erneuter Verbindung möglich.</p>' : ''}
      <div class="app-customizer-section" style="border-top:0;padding-top:0;margin-top:0">
        ${readOnly
          ? `<span class="app-customizer-field-label">Dein Anzeigename</span><p><strong>${escapeAccount(owned?.displayName ?? '')}</strong></p>`
          : `<form data-local-character-form><label><span class="app-customizer-field-label">Dein Anzeigename</span><input name="displayName" maxlength="32" value="${escapeAccount(owned?.displayName ?? localProfile?.displayName ?? 'Lucky Luke')}" required></label><button type="submit" class="primary">Name speichern</button></form>`}
      </div>
      <div class="app-customizer-section">
        ${models('Spielfigur', 'Spielfigur (8 Rigged 3D-Modelle)')}
      </div>
      <div class="app-customizer-section">
        ${readOnly
          ? `<span class="app-customizer-field-label">Pferdename</span><p><strong>${escapeAccount(horseName)}</strong></p>`
          : `<form data-local-horse-form><label><span class="app-customizer-field-label">Pferdename</span><input name="horseName" maxlength="32" value="${escapeAccount(horseName)}" required></label><button type="submit">Pferdename speichern</button></form>`}
      </div>
      <div class="app-customizer-section">
        ${models('Pferd', 'Pferde-Modell (8 Rigged Mounts)')}
      </div>
    </section>
    <section class="app-account-card app-character-summary">
      <div class="app-turntable-stage">
        <div class="app-eyebrow" data-turntable-title>3D-Vorschau · ${escapeAccount((selectedCharSlot?.label ?? 'Lucky Luke').toUpperCase())}</div>
        <div class="app-turntable-canvas-wrap" data-model-turntable="characters" aria-hidden="true"></div>
        <div class="app-turntable-ring" aria-hidden="true"></div>
      </div>
      <div class="app-character-info-box">
        <div class="app-eyebrow">Registrierungsart</div>
        <h2>${owned ? 'Spielerkonto' : 'Gast-Konto (Lokal gespeichert)'}</h2>
        <p>${owned ? 'E-Mail · angemeldet · Synchronisierung aktiv' : 'Melde dich oben über Login / Account an, um Coins, Inventar und Discord-Status dauerhaft zu synchronisieren.'}</p>
      </div>
      <div class="app-character-info-box">
        <div class="app-eyebrow">Aktuelle Auswahl</div>
        <p>Spielfigur: <strong data-selected-char-label>${escapeAccount(selectedCharSlot?.label ?? 'Lucky Luke')}</strong></p>
        <p>Die Auswahl wird für dieses Profil im Browser gespeichert. Der Pferdename bleibt in diesem Browser.</p>
        <p>Reittier: <strong data-selected-horse-label>${escapeAccount(selectedHorseSlot?.label ?? 'Thirty-Thirty')}</strong> (${escapeAccount(horseName)})</p>
        <p data-model-selection-message role="status"></p>
      </div>
    </section>
  </div>`;
}
export function accountStatus(c: AccountController) { return `<p class="app-account-message" role="${c.error ? 'alert' : 'status'}" aria-live="polite">${c.error ? escapeAccount(messages[c.error] ?? 'Die Aktion ist fehlgeschlagen. Bitte versuche es erneut.') : c.busy ? 'Verbindung wird geprüft …' : escapeAccount(c.message)}</p>`; }
export function accountHeader(c: AccountController): string {
  const user = c.state === 'authenticated' && c.profile ? UserSessionStore.getUser() : null;
  const isLoggedIn = c.state === 'unavailable' ? Boolean(c.profile) : Boolean(c.state === 'authenticated' && c.profile);
  const displayName = user?.username ?? c.profile?.displayName ?? 'Outlaw';
  const role = (c.profile?.role ?? '').toUpperCase();
  const isOwner = Boolean(c.profile?.isOwner);
  const isAdmin = role === 'ADMIN' || role === 'SERVER_ADMIN' || role === 'GAMEMASTER' || role === 'OWNER';
  const roleSummary = c.state === 'unavailable' ? 'Offline' : isOwner && isAdmin ? 'OWNER · ADMIN' : isOwner ? 'OWNER' : isAdmin ? 'ADMIN' : 'SPIELERKONTO';

  if (isLoggedIn) {
    return `<div class="app-account-header-group">` +
      `<span class="app-eyebrow">Valentine · New Hanover</span>` +
      `<div class="app-account-logged-user">` +
      `<span class="app-account-avatar" aria-hidden="true">${escapeAccount(displayName.trim().charAt(0).toUpperCase() || 'V')}</span>` +
      `<span class="app-account-identity"><strong class="app-account-username">${escapeAccount(displayName)}</strong><span class="app-account-role">${roleSummary}</span></span>` +
      `<button type="button" class="app-quick-logout-btn" data-action="quick-logout" title="Abmelden" aria-label="Abmelden">Abmelden</button>` +
      `</div>` +
      `</div>`;
  }

  return `<div class="app-account-header-group">` +
    `<span class="app-eyebrow">Valentine · New Hanover</span>` +
    `<div class="app-account-guest-status">` +
    `<button type="button" class="app-login-trigger-btn" data-action="open-login-modal">Login / Account</button>` +
    `</div>` +
    `</div>`;
}
export function accountView(screen: string, c: AccountController, verificationType?: 'email' | 'recovery'): string {
  const e = escapeAccount, disabled = c.busy, available = c.capabilities.accounts === true;
  const heading = (label: string, body: string, eyebrow = 'The Valentine Chronicles · Spielerregister') => `<div class="app-eyebrow">${eyebrow}</div><h1>${label}</h1>${body ? `<p class="app-lead">${body}</p>` : ''}`;
  const field = (label: string, name: string, type = 'text', autocomplete = '', min = 1, placeholder = '') => `<label>${label}<input name="${name}" type="${type}" autocomplete="${autocomplete}"${placeholder ? ` placeholder="${placeholder}"` : ''} required minlength="${min}" maxlength="${type === 'email' || name === 'identifier' ? 254 : type === 'password' ? 128 : 80}"${disabled ? ' disabled' : ''}></label>`;
  const submit = (label: string) => `<button type="submit" class="primary"${disabled || !available ? ' disabled' : ''}>${label}</button>`;
  const back = () => action('back', 'Zurück');
  if (screen === 'character') {
    if (c.state === 'checking') return heading('Dein Charakter', 'Profil wird geladen …', 'Outlaw Verzeichnis · Profilprüfung') + characterDirectory(c) + accountStatus(c);
    if (c.state === 'unavailable') return heading('Dein Charakter', c.profile ? 'Die Kontoverbindung ist unterbrochen. Ein vorhandener Spielstand bleibt erhalten.' : '', 'Outlaw Verzeichnis · Gast-Modus') + characterDirectory(c) + accountStatus(c) + (c.profile ? action('account-retry', 'Erneut verbinden', disabled) : '');
    if (c.state !== 'authenticated' || !c.profile) return heading('Dein Charakter', '', 'Outlaw Verzeichnis · Gast-Modus') + characterDirectory(c) + accountStatus(c);
    const p = c.profile;
    return heading('Dein Charakter', '', 'Outlaw Verzeichnis · Spielerkonto') + accountStatus(c) + characterDirectory(c) + `<div class="app-profile-grid"><article class="app-account-card"><div class="app-profile-avatar" aria-hidden="true">◇</div><h2>${e(p.displayName)}</h2><p>Charakter gespeichert</p><form data-account-form="profile"><label>Anzeigename<input name="displayName" value="${e(p.displayName)}" maxlength="80" required></label>${submit('Namen speichern')}</form></article><article class="app-account-card"><div class="app-eyebrow">Bank of Valentine</div><h2>Coins-Konto</h2><div class="app-coin-balance">${e(p.coins)} <small>Coins</small></div><p>Accountgebunden · dauerhaft gespeichert</p>${action('account-history', 'Buchungen ansehen', disabled)}<div data-account-history></div></article><article class="app-account-card app-inventory-card"><div class="app-eyebrow">Deine Ausrüstung</div><h2>Inventar</h2>${p.inventory.length ? `<ul class="app-inventory-list">${p.inventory.map(i => `<li><span>${e(i.itemId)}</span><strong>× ${e(i.quantity)}</strong><small>Platz ${e(i.slot + 1)}</small></li>`).join('')}</ul>` : '<p>Dein Inventar ist leer.</p>'}<p class="app-note">Die lokale Solo-Vorschau verändert dieses Inventar nicht.</p></article><article class="app-account-card"><div class="app-eyebrow">Gemeinsam nach Valentine</div><h2>Discord</h2>${p.discord ? `<p>Verbunden mit <strong>${e(p.discord.name)}</strong></p><form data-account-form="unlink">${c.capabilities.password ? field('Zur Bestätigung dein Passwort', 'password', 'password', 'current-password', 1, 'Passwort') : '<p>Bitte bestätige die Aktion mit deinem Passwort.</p>'}${submit('Discord trennen')}</form>` : `<p>Verknüpfe dein Discord-Konto mit diesem Spielerkonto.</p>${action('account-discord', 'Discord verbinden', disabled || !c.capabilities.discordLink)}`}<p class="app-note">Die Verknüpfung gehört zum Spielerkonto. Einer Discord Activity trittst du separat über Discord bei.</p></article></div><div class="app-account-actions">${c.capabilities.password ? action('password-update', 'Passwort ändern', disabled) : ''}${action('account-logout', 'Abmelden', disabled)}${action('account-logout-all', 'Überall abmelden', disabled)}${back()}</div>`;
  }
  const mailForm = (mode: string, label: string) => `<section class="app-account-card app-auth-panel"><form data-account-form="${mode}">${field('E-Mail', 'email', 'email', 'email')}${submit(label)}</form></section>`;
  const resend = () => mailForm('resend', 'Bestätigung erneut anfordern');
  if (screen === 'verify') {
    if (!verificationType) return heading('Link ungültig', 'Öffne den vollständigen Link aus deiner E-Mail erneut.') + back();
    const recovery = verificationType === 'recovery';
    return heading(recovery ? 'Passwort zurücksetzen' : 'E-Mail bestätigen', 'Lege dein neues Passwort fest und bestätige den Link.') + accountStatus(c)
      + `<section class="app-account-card app-auth-panel"><form data-account-form="verify">${field('Neues Passwort', 'password', 'password', 'new-password', 12)}${field('Passwort bestätigen', 'confirmPassword', 'password', 'new-password', 12)}${submit(recovery ? 'Passwort zurücksetzen' : 'E-Mail bestätigen')}</form></section>`
      + (verificationType === 'email' && c.capabilities.emailVerification ? resend() : '') + back();
  }
  if (screen === 'password-reset') return heading('Passwort vergessen?', 'Fordere einen Link an dein Postfach an.')
    + accountStatus(c) + (c.capabilities.mailReady === false ? '<p>Der E-Mail-Versand ist derzeit nicht verfügbar.</p>' : '')
    + mailForm('password-reset', 'Link anfordern')
    + action('login', 'Zur Anmeldung') + back();
  if (c.state === 'verification-required') return heading('Prüfe dein Postfach', 'Wenn eine Registrierung möglich ist, erhältst du eine E-Mail zur Bestätigung.') + accountStatus(c) + resend() + action('login', 'Zur Anmeldung') + back();
  const mode = c.state === 'password-update' ? 'password-update' : screen;
  const register = mode === 'register', update = mode === 'password-update';
  const registrationNeedsEmail = register && c.capabilities.emailVerification;
  return heading(update ? 'Neues Passwort' : 'Willkommen in Valentine', update ? 'Lege ein neues Passwort fest. Danach meldest du dich erneut an.' : 'Ein Konto. Dein Charakter. Dein Weg nach Valentine.') + `<div class="app-account-layout"><aside class="app-account-card"><div class="app-eyebrow">Persistenz & Identität</div><h2>Ein Platz, der dir bleibt.</h2><p>Dein Charakter, dein Inventar und deine Coins gehören zu deinem Spielerkonto.</p><ul><li>Beim nächsten Besuch weiter anmelden</li><li>Inventar und Konto dauerhaft behalten</li><li>Discord unabhängig verknüpfen</li></ul><p class="app-note">Die Solo-Vorschau ist weiterhin ohne gespeicherten Fortschritt zugänglich.</p>${action('start', 'Ohne Speichern erkunden')}</aside><section class="app-account-card app-auth-panel" aria-label="Kontozugang">${!update ? `<nav class="app-auth-tabs" aria-label="Kontozugang">${action('login', 'Anmelden', disabled)}${action('register', 'Registrieren', disabled)}</nav>` : ''}${accountStatus(c)}${!available ? `<p class="app-note">Die Kontofunktion ist derzeit nicht erreichbar.</p>${action('account-retry', 'Verbindung erneut prüfen', disabled)}` : ''}<form data-account-form="${register ? 'register' : update ? 'password-update' : 'login'}">${register ? field('Anzeigename', 'displayName', 'text', 'nickname', 1, 'z. B. Outlaw') : ''}${register ? field('E-Mail', 'email', 'email', 'email', 1, 'name@beispiel.de') : ''}${!register && !update ? field('Konto oder E-Mail', 'identifier', 'text', 'username', 1, 'E-Mail-Adresse oder Benutzername') : ''}${update && c.capabilities.password && c.state !== 'password-update' ? field('Bisheriges Passwort', 'currentPassword', 'password', 'current-password', 1, 'Bisheriges Passwort') : ''}${registrationNeedsEmail ? '' : field(update ? 'Neues Passwort' : 'Passwort', 'password', 'password', register || update ? 'new-password' : 'current-password', register || update ? 12 : 1, 'Passwort')}${(register && !registrationNeedsEmail) || update ? field('Passwort bestätigen', 'confirmPassword', 'password', 'new-password', 12, 'Passwort wiederholen') : ''}${!update && !register ? '<label class="app-check"><input name="remember" type="checkbox" checked>Angemeldet bleiben</label>' : ''}${registrationNeedsEmail ? '<p class="app-note">Das Passwort legst du nach der E-Mail-Bestätigung fest.</p>' : register ? '<p class="app-note">Mindestens 12 Zeichen.</p>' : ''}${register ? registrationChallengeField(c.capabilities) : ''}${submit(register ? 'Konto erstellen' : update ? 'Passwort speichern' : 'Anmelden')}</form>${!register && !update && c.capabilities.emailVerification ? action('password-reset', 'Passwort vergessen?') : ''}${back()}</section></div>`;
}

export function modelCredits(): string {
  return `<details class="app-model-credits"><summary>Bild- und Modellnachweise</summary>${modelRoster.filter(slot => slot.id.endsWith('-01') && slot.author).map(slot => `<p><a href="${escapeAccount(slot.source)}" target="_blank" rel="noopener noreferrer">${escapeAccount(slot.label)}</a> · ${escapeAccount(slot.author)} · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a></p>`).join('')}<p>Varianten: Kleidung/Fell, Hut und Proportionen bearbeitet.</p></details>`;
}
