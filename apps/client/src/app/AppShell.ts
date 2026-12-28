import { mountRegistrationChallenge, registrationChallengeField } from './RegistrationChallenge';
import { FOOT_KEYS, footControlGuide, keyLabel } from '../game/input/FootControls';
import { version as clientVersion } from '../../package.json';
import { bootstrapGame, type GameBootstrapOptions, type GameSession } from '../game/bootstrap';
import { BUILDINGS } from '../game/buildings/BuildingRegistry';
import { MINIGAMES } from '../minigames/MinigameRegistry';
import { formatMinigameCatalogEntry, readMinigameGuide, type MinigameGuide } from '../minigames/MinigameGuide';
import './MinigameGuide.css';
import { AppSessionController } from './AppSessionController';
import {
  DEFAULT_VALENTINE_START_POINT, findValentineStartPoint, VALENTINE_START_POINTS, type ValentineStartPointId,
} from '../game/player/ValentineStartPoints';
import './StartPointPicker.css';
import { isDetachedTarget } from '../game/input/InputTarget';
import {
  SHORTCUT_GROUPS,
  formatShortcutLabel,
  getEditableShortcutGroups,
  getFixedShortcuts,
  getReferenceShortcutGroups,
  getShortcutsByGroup,
  normalizeShortcutEvent,
  resolveEffectiveBindings,
  validateShortcutBinding,
} from '@rdo-rpg/shared';
import {
  loadAppSettings,
  normalizeAppSettings,
  normalizeHudMinimapSettings,
  resetShortcutOverrides,
  saveAppSettings,
  syncHudShortcutsFromOverrides,
  type AppSettings,
  type HudMinimapSettings,
} from './AppSettings';
import './AppShell.css';
import { AccountController } from './AccountController';
import { LocalAccountStore } from '../game/economy/LocalAccountStore';
import { accountView, accountHeader, escapeAccount } from './AccountViews';
import { modelRoster } from './ModelRoster';
import { readPlayerModelSelection, storePlayerModelSelection } from './PlayerModelSelection';
import './AccountViews.css';
import { adminGatewayView, adminAssetsView, adminLogicView, adminAssetsPreviewView, adminLogicPreviewView, adminWorldEditorView, adminAdsView, adminFullscreenFrame } from './AdminViews';
import projectStatus from './project-status.json';
import { UserSessionStore } from './UserSessionStore';
import { SessionProfileClient } from './SessionProfileClient';
import { SaveMountWastePort } from './SaveMountWastePort';
import { playerClothingColors } from '@rdo-rpg/shared';
import type { CreateGameSaveRequest, GameMode, GameSave, PlayerPairJoinResult, PlayerPairSelection, SessionProfile, UpdateGameSaveRequest } from '@rdo-rpg/shared';
import type { PlayerSaveState } from '../game/ValentineRuntime';
import type { PairConnectionOptions, PlayerPairConnection } from '../game/sessions/PlayerPairConnection';

type Screen='directory'|'modes'|'game'|'system'|'settings'|'activities'|'status'|'about'|'roadmap'|'error'|'admin'|'admin-worldeditor'|'admin-assets'|'admin-logic'|'admin-ads'|string;
const ROADMAP_ITEMS = [
  { group: 'Welt erleben', title: 'Valentine erkunden', status: 'Spielbar', tone: 'ready', detail: 'Die lokale 2,5D-Welt begehen, Orte entdecken und den Startpunkt wählen.', next: 'Wege, Gebäude und Kollisionen abschnittsweise abnehmen.' },
  { group: 'Welt erleben', title: 'Bewegen und orientieren', status: 'Grundlage vorhanden', tone: 'partial', detail: 'Tastaturbewegung, Kamera, Interaktionen und Minikarte helfen bei der Orientierung.', next: 'Touch-Steuerung und vollständige Geländeabdeckung ergänzen.' },
  { group: 'Zusammen spielen', title: 'Konto und Charakter', status: 'Teilweise spielbar', tone: 'partial', detail: 'Konto, Profil, Inventar und Coins sind angelegt; die Vorschau speichert keinen Spielfortschritt.', next: 'Charaktermodelle und dauerhaften Spielstand verbinden.' },
  { group: 'Zusammen spielen', title: 'Private Mehrspieler-Sessions', status: 'Beitritt verfügbar', tone: 'partial', detail: 'Mit Einladung starten beide Spielermodelle gemeinsam in Valentine.', next: 'Gemeinsame Bewegung und Interaktionen anbinden.' },
  { group: 'Aktivitäten', title: 'Minispiele und gemeinsame Orte', status: 'In Arbeit', tone: 'partial', detail: 'Mehrere Spiele und Gebäudestationen sind vorhanden; Verfügbarkeit hängt vom konkreten Spielort ab.', next: 'Jede Variante auf Regeln, Teilnahme und Rückkehr in die Welt prüfen.' },
  { group: 'Aktivitäten', title: 'Pferderennen', status: 'Grundlage vorhanden', tone: 'partial', detail: 'Rennlogik und Streckeninhalte sind angelegt.', next: 'Rennen mit mehreren Teilnehmenden und kompletter Route abnehmen.' },
  { group: 'Fortschritt', title: 'Inventar, Bank und Besitz', status: 'Teilweise spielbar', tone: 'partial', detail: 'Konto, Inventar und Coin-Konto haben konkrete Ansichten und Serverbausteine.', next: 'Spielaktionen und gespeicherte Gegenstände durchgehend verbinden.' },
  { group: 'Fortschritt', title: 'Quests, Kampf und Jagd', status: 'Späterer Ausbau', tone: 'planned', detail: 'Diese Bereiche sind als spätere Spielsysteme vorgesehen, nicht Voraussetzung für die erste soziale Welt.', next: 'Gewünschten Umfang und Reihenfolge für einen ersten Spielablauf festlegen.' },
  { group: 'Betreiben und pflegen', title: 'Welteditor und Inhaltsverwaltung', status: 'Werkzeuge vorhanden', tone: 'ready', detail: 'Adminwerkzeuge verwalten Weltbereiche, Assets, Logik und Einstellungen.', next: 'Bearbeitungsabläufe und Freigabe vor Veröffentlichung prüfen.' },
  { group: 'Betreiben und pflegen', title: 'Moderation und Live-Betrieb', status: 'Eingeschränkt verfügbar', tone: 'partial', detail: 'Konten- und Betreiberwerkzeuge sind vorhanden; sensible Live-Funktionen sind rollenbeschränkt.', next: 'Berechtigungen, Servermetriken und Wiederverbindung gemeinsam abnehmen.' },
];
function roadmapView(): string {
  const groups = Array.from(new Set(ROADMAP_ITEMS.map(item => item.group)));
  let planned = new Set<string>();
  try { planned = new Set<string>(JSON.parse(window.localStorage.getItem('rdo-roadmap-plan-v1') ?? '[]')); } catch { /* Use an unmarked view when storage is blocked. */ }
  return `<header class="app-roadmap-intro"><span class="app-eyebrow">Planungsübersicht</span><h1>Die Grundfunktionen im Überblick</h1><p class="app-lead">Von der ersten Erkundung bis zum gemeinsamen Spiel: Hier siehst du, was bereits da ist und welcher nächste Schritt je Bereich ansteht.</p><p class="app-roadmap-key"><span>Spielbar</span><span>Teilweise vorhanden</span><span>Noch offen</span></p></header>${groups.map(group => `<section class="app-roadmap-group"><h2>${escapeAccount(group)}</h2><div class="app-roadmap-grid">${ROADMAP_ITEMS.filter(item => item.group === group).map(item => `<article class="app-roadmap-card"><div class="app-roadmap-card-top"><span class="app-roadmap-status ${item.tone}">${escapeAccount(item.status)}</span><button type="button" data-action="roadmap-plan" data-roadmap-plan="${escapeAccount(item.title)}" aria-pressed="${planned.has(item.title)}">${planned.has(item.title) ? 'Vorgemerkt' : 'Vormerken'}</button></div><h3>${escapeAccount(item.title)}</h3><p>${escapeAccount(item.detail)}</p><p class="app-roadmap-next"><strong>Nächster Schritt</strong>${escapeAccount(item.next)}</p></article>`).join('')}</div></section>`).join('')}<p class="app-roadmap-footnote">Die Markierungen sind deine persönliche Planung auf diesem Gerät. Sie ändern keine Projektstatus. Statusangaben fassen aktuelle Projektmodule und Planungsunterlagen zusammen; die vollständige Abnahme jeder Funktion ist damit nicht behauptet.</p>`;
}
function minigameLocations(): string {
  const guides = new Map<string, { title: string; guide: MinigameGuide; locations: string[] }>();
  const cards = BUILDINGS.playable.flatMap(building => {
    const games = building.actions.flatMap(action => {
      if (!action.gameId || !action.variantId || !action.label) return [];
      const floor = building.floors.find(candidate => candidate.id === action.floorId);
      if (!floor) return [];
      let variant: unknown;
      try {
        ({ variant } = MINIGAMES.resolve(action.gameId, action.variantId));
      } catch {
        return [];
      }
      const guide = readMinigameGuide(variant);
      if (guide) {
        const key = `${action.gameId}/${action.variantId}`;
        const location = `${building.name} · ${floor.label} · ${guide.spot}`;
        const entry = guides.get(key);
        if (entry) {
          if (!entry.locations.includes(location)) entry.locations.push(location);
        } else {
          guides.set(key, { title: action.label, guide, locations: [location] });
        }
        return [];
      }
      return [`<li><strong>${escapeAccount(action.label)}</strong> · ${escapeAccount(floor.label)}</li>`];
    });
    return games.length ? [`<article><h2>${escapeAccount(building.name)}</h2><ul>${games.join('')}</ul></article>`] : [];
  });
  const guideCards = Array.from(guides.values(), ({ title, guide, locations }) => `
    <article class="app-minigame-guide">
      <img src="${escapeAccount(guide.image)}" alt="" loading="lazy" width="900" height="600">
      <h2>${escapeAccount(title)}</h2>
      ${locations.map(location => `<p class="app-minigame-location">${escapeAccount(location)}</p>`).join('')}
      <p>${escapeAccount(guide.rule)}</p>
      <p>${escapeAccount(guide.controls)}</p>
    </article>`);
  if (!guideCards.length && !cards.length) return '<p>Zurzeit sind keine Minigames in Gebäuden verfügbar.</p>';
  const illustrated = guideCards.length ? `<div class="app-activity-grid">${guideCards.join('')}</div>` : '';
  const locations = cards.length ? `<div class="app-activity-grid">${cards.join('')}</div>` : '';
  return illustrated + locations;
}

function buildActivitiesView(selectedId: string): string {
  const details = MINIGAMES.all.map(game => {
    const locs: string[] = [];
    for (const b of BUILDINGS.playable) {
      for (const a of b.actions) {
        if (a.gameId === game.id) {
          const fl = b.floors.find(f => f.id === a.floorId);
          const loc = `${b.name}${fl ? ` · ${fl.label}` : ''}`;
          if (!locs.includes(loc)) locs.push(loc);
        }
      }
    }
    return formatMinigameCatalogEntry(game, locs);
  }).sort((a, b) => Number(a.planned) - Number(b.planned));
  const active = details.find(d => d.id === selectedId) ?? details[0];
  const worldKeys = [
    { key: 'WASD', desc: 'Bewegen' },
    { key: 'SHIFT', desc: 'Rennen (Außen)' },
    { key: 'F', desc: 'Interaktion / Reiten' },
    { key: 'TAB / ESC', desc: 'Menü / Pause' },
  ];
  return `
    <div class="app-eyebrow">Spielprinzip, Steuerung &amp; Spielorte</div>
    <h1 class="app-ledger-title" data-screen-heading tabindex="-1">Anleitung &amp; Minigames</h1>
    <div class="app-guide-top">
      <section class="app-guide-card">
        <h2>Spielprinzip &amp; Weltsteuerung</h2>
        <p class="app-note">Erkunde Valentine in 2,5D, verdiene Dollar im Saloon und reite mit deinem gewählten Pferd.</p>
        <div class="app-key-grid">${worldKeys.map(k => `<div class="app-key-chip"><kbd>${escapeAccount(k.key)}</kbd><span>${escapeAccount(k.desc)}</span></div>`).join('')}</div>
      </section>
      <section class="app-guide-card">
        <h2>Welt-Interaktionen in Valentine</h2>
        <div class="app-world-int-list">
          <div class="app-world-int-item"><strong>📻 Radiosender abspielen</strong><small>An Radios im Saloon oder Lager mit F den Sender wechseln, pausieren und Lautstärke regeln.</small></div>
          <div class="app-world-int-item"><strong>🎬 Kino-Zelt (Valentine Cinema)</strong><small>Am Kino-Zelt mit F eintreten, um Western- &amp; Stummfilm-Vorführungen direkt im Spiel anzusehen.</small></div>
        </div>
      </section>
    </div>
    <div class="app-eyebrow">Alle bekannten Minigames (Dynamisch aus MinigameRegistry · Eintrag wählen)</div>
    <div class="app-minigames-split">
      <div class="app-minigames-list" role="listbox" aria-label="Minigames">${details.map(d => `<button type="button" class="app-minigame-item${d.planned ? ' is-planned' : ''}" data-action="select-minigame" data-minigame-id="${escapeAccount(d.id)}" role="option" aria-selected="${d.id === active?.id}"><span>${d.id === active?.id ? '▸ ' : ''}${escapeAccount(d.title)}</span><span class="app-minigame-badge ${d.planned ? 'app-minigame-badge--planned' : 'app-minigame-badge--ready'}">${escapeAccount(d.statusLabel)}</span></button>`).join('')}</div>
      ${active ? `<article class="app-minigame-detail">
        <div class="app-minigame-detail-head">
          ${active.guide?.image ? `<img src="${escapeAccount(active.guide.image)}" alt="${escapeAccount(active.title)}" width="900" height="600">` : ''}
          <div>
            <div class="app-eyebrow">Ausgewähltes Minigame · <span class="app-minigame-badge ${active.planned ? 'app-minigame-badge--planned' : 'app-minigame-badge--ready'}">${escapeAccount(active.statusLabel)}</span></div>
            <h2>${escapeAccount(active.title)}</h2>
            <p class="app-minigame-location">${escapeAccount(active.locations.join(' · '))}</p>
            <p>${escapeAccount(active.rule)}</p>
          </div>
        </div>
        <div class="app-minigame-detail-controls">
          <div class="app-eyebrow">${active.planned ? 'Status' : `Steuerung &amp; Ablauf (${escapeAccount(active.title)})`}</div>
          ${active.planned
            ? '<p class="app-note">Dieses Minigame befindet sich noch in Vorbereitung und ist derzeit nicht im Spiel startbar.</p>'
            : `<div class="app-key-grid">${active.controls.split(/\s*·\s*/).filter(Boolean).map(part => {
                const m = part.match(/^([^=:]+)\s*[=:]\s*(.+)$/);
                return m ? `<div class="app-key-chip"><kbd>${escapeAccount(m[1].trim())}</kbd><span>${escapeAccount(m[2].trim())}</span></div>` : `<div class="app-key-chip"><span>${escapeAccount(part)}</span></div>`;
              }).join('')}</div>`}
        </div>
      </article>` : ''}
    </div>`;
}

function buildStatusView(accountService: string): string {
  return `
    <div class="app-eyebrow">Linear · Dynamische Meilensteine &amp; Changelog</div>
    <h1 class="app-ledger-title">Projektstand</h1>
    <section aria-label="Dienststatus"><h2>Dienststatus</h2><p role="status">Kontodienst: ${accountService}</p></section>
    <div class="app-status-open">
      <section class="app-status-col">
        <h2>Aktuelle Changelogs (Linear Issues)</h2>
        <div class="app-changelog-list">${projectStatus.changelogs.map(c => `<div class="app-changelog-item"><small>${escapeAccount(c.id)} · ${escapeAccount(c.tag)}</small><strong>${escapeAccount(c.title)}</strong><p>${escapeAccount(c.desc)}</p></div>`).join('')}</div>
      </section>
      <section class="app-status-col">
        <h2>Projektfortschrittsdiagramm (Linear)</h2>
        <div class="app-progress-bars">${projectStatus.milestones.map(m => `<div><div class="app-progress-row-head"><span>${escapeAccount(m.label)}</span><strong>${m.pct}%</strong></div><div class="app-progress-track"><div class="app-progress-fill ${escapeAccount(m.tone)}" style="width:${Math.max(4, Math.min(100, m.pct))}%"></div></div></div>`).join('')}</div>
        <h2>Pre-View: Kommende Neuerungen (Milestones)</h2>
        <div class="app-upcoming-list">${projectStatus.upcoming.map(u => `<div class="app-upcoming-item"><span>${escapeAccount(u.ms)}</span><div><strong>${escapeAccount(u.title)}</strong><small>${escapeAccount(u.text)}</small></div></div>`).join('')}</div>
      </section>
    </div>`;
}

/** Shared browser shell; unavailable online/activity states stay explicit. */
export function startAppShell(root: HTMLElement): ()=>void {
  if(!root) throw new Error('App root is required');
  let storage: Storage | undefined;
  try {storage=window.localStorage;} catch { /* In-memory settings remain usable. */ }
  const motionPreference=window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const systemReducedMotion=motionPreference?.matches ?? false;
  let settings=loadAppSettings(storage,systemReducedMotion), persisted=Boolean(storage);
  let screen: Screen='directory', disposed=false, renderGeneration=0, returnFocusAction='', nextFocusAction='';
  let selectedStart: ValentineStartPointId = DEFAULT_VALENTINE_START_POINT.id;
  let selectedMinigameId = MINIGAMES.all[0]?.id ?? 'blackjack';
  let stopEditorAssetCatalog: (() => void) | undefined;
  let stopModelSelectors:(()=>void)|undefined;
  let stopAssetManager:(()=>void)|undefined;
  let stopLogicConsole:(()=>void)|undefined;
  let stopWorldEditorViewport:(()=>void)|undefined;
  let activeAssetId: string | null = null;
  let activeNodeId: string | null = null;
  let pendingAdminScreen: Screen | undefined;
  const sessionClient = new SessionProfileClient();
  let soloProfile: SessionProfile | undefined;
  let soloSaves: GameSave[] = [];
  let soloLoading = false;
  let soloError = '';
  let selectedProfileId = '';
  let adminProfiles: SessionProfile[] = [];
  let adminDefaults: Record<GameMode, string> | undefined;
  let adminError = '';
  let adminBusy = false;
  let soloLoadKey = '';
  let adminLoadKey = '';
  let dashboardOrigin = '';
  let adsAllowed = false;
  let launchName = '';
  let launchRevision: SessionProfile['revision'] | undefined;
  let launchState: PlayerSaveState | undefined;
  let activeSave: GameSave | undefined;
  let activeSessionOwnerId: string | null = null;
  let saveMessage = '';
  let saveBusy = false;
  let pendingCreateRequest: CreateGameSaveRequest | undefined;
  let pendingUpdateRequest: { saveId: string; payload: UpdateGameSaveRequest } | undefined;
  let pendingDeleteSaveId: string | null = null;
  let pairLaunch: Extract<PairConnectionOptions, { mode: 'multiplayer' }> | { mode: 'discord' } | undefined;
  let pairInvite = '';
  let activeWastePort: SaveMountWastePort | undefined;
  let pairNetworkStatus = '';
  let modelConflict: {
    selection: PlayerPairSelection;
    result: Extract<PlayerPairJoinResult, { status: 'conflict' }>;
    choose(selection: PlayerPairSelection): void;
  } | undefined;
  const app=document.createElement('div');app.className='app-concept';
  const embers = Array.from({ length: 36 }, (_, i) => {
    const left = ((i * 37 + 11) % 98) + 1;
    const size = 1.6 + (i % 4) * 0.65;
    const dur = 10 + (i % 7) * 1.6;
    const delay = -((i * 1.7) % 14);
    const drift = ((i % 2 === 0 ? 1 : -1) * (12 + (i % 5) * 7));
    const color = i % 3 === 0 ? '#d22d19' : '#e68c1e';
    const alpha = 0.48 + (i % 4) * 0.12;
    return `<span class="app-ember" style="left:${left}%;width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;background:${color};box-shadow:0 0 ${Math.round(size * 3)}px ${color};--dur:${dur.toFixed(1)}s;--delay:${delay.toFixed(1)}s;--drift:${drift}px;--alpha:${alpha.toFixed(2)}"></span>`;
  }).join('');
  app.innerHTML=`<link rel="stylesheet" href="/runtime/valentine/frontier-ui/fonts.css"><div class="app-atmosphere" aria-hidden="true">${embers}</div><div class="app-world" aria-label="Valentine Solo-Vorschau"></div>
    <div class="app-concept-tag">VALENTINE <span>· ${import.meta.env.DEV ? 'ENTWICKLUNG' : 'LOKALE ERKUNDUNG'}</span></div>
    <button type="button" class="app-system-toggle" data-action="system" hidden>Menü <kbd>${keyLabel(FOOT_KEYS.menu)}</kbd></button>
    <section class="app-overlay" aria-label="Valentine Menü"></section>`;
  root.append(app);
  const world=app.querySelector<HTMLElement>('.app-world');
  const overlay=app.querySelector<HTMLElement>('.app-overlay');
  const menuButton=app.querySelector<HTMLButtonElement>('.app-system-toggle');
  if(!world || !overlay || !menuButton) {app.remove();throw new Error('App surfaces unavailable');}
  const accounts=new AccountController(()=>{if(!disposed)render();});
  const canAccessAdmin = (): boolean => {
    const profile = accounts.profile;
    const role = (profile?.role ?? '').toLowerCase();
    return accounts.state === 'authenticated' && Boolean(profile && (
      profile.isOwner || ['admin', 'server_admin', 'gamemaster', 'owner'].includes(role)
    ));
  };
  let tacticalMapApi: { open(): boolean; close(): void; readonly isOpen: boolean } | undefined;
  let settingsPanel: 'general' | 'shortcuts' = 'general';
  let capturingShortcutId: string | null = null;
  let fixedKeysOpen = false;
  let shortcutFeedback: { tone: 'ok' | 'error' | 'warn'; text: string } | null = null;
  const updateHudMinimapSettings = (patch: Partial<HudMinimapSettings>): void => {
    settings = normalizeAppSettings({
      ...settings,
      hudMinimap: {
        ...settings.hudMinimap,
        ...patch,
        shortcuts: patch.shortcuts ? { ...settings.hudMinimap.shortcuts, ...patch.shortcuts } : settings.hudMinimap.shortcuts,
      },
    }, systemReducedMotion);
    applySettings();
    persist();
  };
  const buildSettingsView = (): string => {
    const hm = settings.hudMinimap;
    const isShortcuts = settingsPanel === 'shortcuts';
    const effective = resolveEffectiveBindings(settings.shortcutOverrides);
    const editableGroups = getEditableShortcutGroups().map(group => {
      const rows = getShortcutsByGroup(group.id).map(def => {
        const binding = effective[def.id];
        const isCapturing = capturingShortcutId === def.id;
        const altNote = def.alternateKeys?.length
          ? ` <small class="app-sc-alt">(auch: ${def.alternateKeys.map(k => escapeAccount(formatShortcutLabel({ key: k }))).join(', ')})</small>`
          : '';
        return `<div class="app-shortcut-row">
          <div class="app-shortcut-meta">
            <strong>${escapeAccount(def.label)}${altNote}</strong>
            <span>${escapeAccount(def.description)}${def.hint ? ` <em>${escapeAccount(def.hint)}</em>` : ''}</span>
          </div>
          <div class="app-shortcut-actions">
            <button type="button" class="app-shortcut-keybtn${isCapturing ? ' is-capturing' : ''}" data-action="capture-shortcut" data-shortcut-capture="${escapeAccount(def.id)}" aria-pressed="${isCapturing}" aria-label="${escapeAccount(def.label)}: ${isCapturing ? 'Taste drücken' : formatShortcutLabel(binding)}">${isCapturing ? 'Taste drücken …' : `<kbd>${escapeAccount(formatShortcutLabel(binding))}</kbd>`}</button>
          </div>
        </div>`;
      }).join('');
      return `<section class="app-shortcut-group" aria-labelledby="sc-group-${escapeAccount(group.id)}">
        <div class="app-shortcut-group-head">
          <h3 id="sc-group-${escapeAccount(group.id)}">${escapeAccount(group.label)}</h3>
          <span class="app-shortcut-scope">${escapeAccount(group.scope === 'global' ? 'Global' : group.scope === 'world' ? 'Welt' : 'Fahrzeug')}</span>
        </div>
        <p class="app-shortcut-group-desc">${escapeAccount(group.description)}</p>
        <div class="app-shortcut-list">${rows}</div>
      </section>`;
    }).join('');
    const refGroups = getReferenceShortcutGroups().map(group => {
      const rows = getShortcutsByGroup(group.id).map(def => {
        const altNote = def.alternateKeys?.length
          ? ` / ${def.alternateKeys.map(k => escapeAccount(formatShortcutLabel({ key: k }))).join(' / ')}`
          : '';
        return `<div class="app-shortcut-row is-readonly">
          <div class="app-shortcut-meta">
            <strong>${def.badge ? `<span class="app-shortcut-badge">${escapeAccount(def.badge)}</span> ` : ''}${escapeAccount(def.label)}</strong>
            <span>${escapeAccount(def.description)}</span>
          </div>
          <div class="app-shortcut-actions"><kbd class="app-shortcut-readonly-key">${escapeAccount(formatShortcutLabel(def.defaultBinding))}${altNote}</kbd></div>
        </div>`;
      }).join('');
      return `<details class="app-shortcut-ref">
        <summary><span>${escapeAccount(group.label)}</span><span class="app-shortcut-scope">Nur Lesen</span></summary>
        <p class="app-shortcut-group-desc">${escapeAccount(group.description)}</p>
        <div class="app-shortcut-list">${rows}</div>
      </details>`;
    }).join('');
    const fixedItems = getFixedShortcuts().map(def => `<div class="app-fixed-key-item">
      <kbd>${escapeAccount(formatShortcutLabel(def.defaultBinding))}</kbd>
      <div><strong>${escapeAccount(def.label)}</strong><span>${escapeAccount(def.description)}</span></div>
    </div>`).join('');
    const fixedGroup = SHORTCUT_GROUPS.find(g => g.id === 'fixed');
    return `<div class="app-settings-head">
        <div>
          <div class="app-eyebrow">Dein Gerät, deine Ansicht</div>
          <h1 data-screen-heading tabindex="-1">Einstellungen</h1>
        </div>
      </div>
      <div class="app-settings-stage" data-panel="${settingsPanel}">
        <div class="app-settings-track">
          <div class="app-settings-panel app-settings-panel--general" aria-hidden="${isShortcuts}"${isShortcuts ? ' inert' : ''}>
            <div class="app-settings-card">
              <div class="app-settings-card-top">
                <h2>Allgemein &amp; Ansicht</h2>
                <button type="button" class="app-shortcuts-trigger" data-action="open-shortcuts">Shortcuts <span aria-hidden="true">&gt;</span></button>
              </div>
              <div class="app-settings">
                <label for="app-text-scale">Textgröße <output id="app-scale-value">${settings.uiScale}%</output></label>
                <input id="app-text-scale" data-setting="uiScale" type="range" min="100" max="150" step="25" value="${settings.uiScale}">
                <label for="app-mouse-sensitivity">Maus- und Touchempfindlichkeit <output id="app-mouse-value">${settings.mouseSensitivity}%</output></label>
                <input id="app-mouse-sensitivity" data-setting="mouseSensitivity" type="range" min="50" max="150" step="25" value="${settings.mouseSensitivity}">
                <label for="app-scroll-sensitivity">Scrollgeschwindigkeit der Kamera <output id="app-scroll-value">${settings.scrollSensitivity}%</output></label>
                <input id="app-scroll-sensitivity" data-setting="scrollSensitivity" type="range" min="50" max="150" step="25" value="${settings.scrollSensitivity}">
                <label for="app-pixel-ratio">Render-Auflösung: maximaler Gerätefaktor</label>
                <select id="app-pixel-ratio" data-setting="pixelRatioCap">${[1,1.5,2].map(v=>`<option value="${v}"${settings.pixelRatioCap===v?' selected':''}>${v}×${v===2?' · Standard':''}</option>`).join('')}</select>
                <label class="app-check"><input data-setting="reducedMotion" type="checkbox"${settings.reducedMotion?' checked':''}>Kamera- und Menüanimationen reduzieren</label>
                <hr>
                <h2>Taktikkarte &amp; HUD-Minikarte</h2>
                <label class="app-check"><input data-hud-setting="enabled" type="checkbox"${hm.enabled?' checked':''}>HUD-Minikarte im Spiel anzeigen (Opt-in)</label>
                <label for="hud-opacity">Deckkraft der Minikarte <output id="hud-opacity-value">${hm.opacity}%</output></label>
                <input id="hud-opacity" data-hud-setting="opacity" type="range" min="20" max="90" step="5" value="${hm.opacity}">
                <label for="hud-shape">Form der Minikarte</label>
                <select id="hud-shape" data-hud-setting="shape"><option value="rounded-rect"${hm.shape==='rounded-rect'?' selected':''}>Abgerundetes Rechteck · Standard</option><option value="circle"${hm.shape==='circle'?' selected':''}>Kreis</option><option value="chamfer"${hm.shape==='chamfer'?' selected':''}>Abgeschrägter Rahmen</option></select>
                <label for="hud-position">Position auf dem Bildschirm</label>
                <select id="hud-position" data-hud-setting="position"><option value="bottom-left"${hm.position==='bottom-left'?' selected':''}>Unten links · Standard</option><option value="bottom-right"${hm.position==='bottom-right'?' selected':''}>Unten rechts</option><option value="top-left"${hm.position==='top-left'?' selected':''}>Oben links</option><option value="top-right"${hm.position==='top-right'?' selected':''}>Oben rechts</option></select>
                <label for="hud-size">Größe der Minikarte <output id="hud-size-value">${hm.size}%</output></label>
                <input id="hud-size" data-hud-setting="size" type="range" min="70" max="160" step="10" value="${hm.size}">
                <label for="hud-zoom">Zoomlevel (Sichtbereich) <output id="hud-zoom-value">${hm.zoomLevel} m</output></label>
                <input id="hud-zoom" data-hud-setting="zoomLevel" type="range" min="60" max="240" step="20" value="${hm.zoomLevel}">
                <label for="hud-display-mode">Anzeigemodus</label>
                <select id="hud-display-mode" data-hud-setting="displayMode"><option value="minimal"${hm.displayMode==='minimal'?' selected':''}>Minimal</option><option value="navigation"${hm.displayMode==='navigation'?' selected':''}>Navigation · Standard</option><option value="full"${hm.displayMode==='full'?' selected':''}>Vollständig</option></select>
                <label for="hud-orientation">Kartenausrichtung</label>
                <select id="hud-orientation" data-hud-setting="orientation"><option value="north-up"${hm.orientation==='north-up'?' selected':''}>Nord oben</option><option value="heading-up"${hm.orientation==='heading-up'?' selected':''}>Blickrichtung oben</option></select>
                <label class="app-check"><input data-hud-setting="showPlayers" type="checkbox"${hm.showPlayers?' checked':''}>Spieler auf HUD anzeigen</label>
                <label class="app-check"><input data-hud-setting="showNpcs" type="checkbox"${hm.showNpcs?' checked':''}>NPCs auf HUD anzeigen</label>
                <label class="app-check"><input data-hud-setting="showActivities" type="checkbox"${hm.showActivities?' checked':''}>Minigames &amp; Ereignisse auf HUD anzeigen</label>
                <label class="app-check"><input data-hud-setting="showEditorObjects" type="checkbox"${hm.showEditorObjects?' checked':''}>World-Editor-Objekte auf HUD anzeigen</label>
                <p data-save-state role="status">${persisted?'Auf diesem Gerät gespeichert.':'Nur für diese Sitzung: Browser-Speicher nicht verfügbar.'}</p>
                ${button('reset-settings','Einstellungen zurücksetzen')}
              </div>
            </div>
          </div>
          <div class="app-settings-panel app-settings-panel--shortcuts" aria-hidden="${!isShortcuts}"${!isShortcuts ? ' inert' : ''}>
            <div class="app-settings-card app-shortcuts-card">
              <div class="app-shortcuts-header">
                <div>
                  <div class="app-eyebrow">Zentrale Tastenbelegung · Konfliktgeprüft</div>
                  <h2>Shortcuts</h2>
                </div>
                <button type="button" class="app-shortcuts-back" data-action="close-shortcuts" aria-label="Zurück zu Einstellungen" title="Zurück zu Einstellungen">&lt;</button>
              </div>
              <div class="app-shortcuts-toolbar">
                <button type="button" data-action="toggle-fixed-keys" aria-expanded="${fixedKeysOpen}">Feste Spieltasten</button>
                <button type="button" data-action="reset-shortcuts">Shortcuts zurücksetzen</button>
              </div>
              ${fixedKeysOpen ? `<section class="app-fixed-keys-panel" aria-label="Feste Spieltasten">
                <div class="app-fixed-keys-head">
                  <div>
                    <h3>${escapeAccount(fixedGroup?.label ?? 'Feste Spieltasten')}</h3>
                    <p>${escapeAccount(fixedGroup?.description ?? '')}</p>
                  </div>
                  <button type="button" data-action="toggle-fixed-keys" aria-label="Feste Spieltasten schließen">Schließen</button>
                </div>
                <div class="app-fixed-keys-grid">${fixedItems}</div>
              </section>` : ''}
              ${shortcutFeedback ? `<p class="app-shortcut-feedback is-${shortcutFeedback.tone}" role="${shortcutFeedback.tone === 'error' ? 'alert' : 'status'}">${escapeAccount(shortcutFeedback.text)}</p>` : ''}
              <p class="app-shortcut-hint">Klicke auf eine Taste, um sie neu zu belegen. <kbd>Esc</kbd> bricht ab · <kbd>Entf</kbd> hebt optionale Belegungen auf.</p>
              ${editableGroups}
              <div class="app-shortcut-ref-wrap">
                <div class="app-eyebrow">Kontext- und Referenzgruppen</div>
                ${refGroups}
              </div>
              <p data-save-state role="status">${persisted?'Auf diesem Gerät gespeichert.':'Nur für diese Sitzung: Browser-Speicher nicht verfügbar.'}</p>
            </div>
          </div>
        </div>
      </div>`;
  };
  const controller: AppSessionController=new AppSessionController(()=>{
    const prof=accounts.state==='authenticated'?accounts.profile:undefined;
    const modelSelection = readPlayerModelSelection(storage, prof?.id ?? 'guest',
      prof?.characterId ?? LocalAccountStore.getProfile().characterId);
    const bootstrapOptions: GameBootstrapOptions = {
    pixelRatioCap:settings.pixelRatioCap,runtimeOptions:{startPointId:selectedStart,newGame:true,profileRevision:launchRevision,initialPlayerState:launchState,
      onRestoreNotice:(notice)=>{saveMessage=notice;},onAccountChanged:()=>{void accounts.load();},
      isInputCaptured:()=>controller.inputCaptured,reducedMotion:()=>settings.reducedMotion,
      readHudMinimapSettings:()=>settings.hudMinimap,
      readShortcutOverrides:()=>settings.shortcutOverrides,
      updateHudMinimapSettings,
      onTacticalMapReady:(api)=>{tacticalMapApi=api;},
      mouseSensitivity:()=>settings.mouseSensitivity/100,scrollSensitivity:()=>settings.scrollSensitivity/100,
      ...modelSelection},
    };
    if (!pairLaunch) {
      activeWastePort = new SaveMountWastePort(sessionClient, activeSave?.id);
      const soloSessionId = typeof globalThis.crypto?.randomUUID === 'function' ? globalThis.crypto.randomUUID() : undefined;
      const soloName = prof?.displayName ?? LocalAccountStore.getProfile().displayName ?? 'Gast';
      const soloSaveId = activeSave?.id ?? null;
      const sendSoloBeat = () => {
        if (!soloSessionId || typeof fetch !== 'function') return;
        const st = controller.state === 'loading' || controller.state === 'paused' ? controller.state : 'playing';
        void fetch('/api/singleplayer/heartbeat', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId: soloSessionId, displayName: soloName, saveId: soloSaveId, state: st }),
        }).catch(() => {});
      };
      const sendSoloLeave = () => {
        if (!soloSessionId || typeof fetch !== 'function') return;
        void fetch('/api/singleplayer/leave', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
          body: JSON.stringify({ sessionId: soloSessionId }),
        }).catch(() => {});
      };
      sendSoloBeat();
      const beatTimer = soloSessionId ? window.setInterval(sendSoloBeat, 15000) : undefined;
      const inner = bootstrapGame(world, { ...bootstrapOptions, runtimeOptions: { ...bootstrapOptions.runtimeOptions, mountWaste: activeWastePort } });
      return {
        ...inner,
        dispose() {
          if (beatTimer !== undefined) window.clearInterval(beatTimer);
          sendSoloLeave();
          inner.dispose();
        },
      };
    }
    const launch = pairLaunch;
    const abort = new AbortController();
    let connection: PlayerPairConnection | undefined;
    let session: GameSession | undefined;
    const ready = (async () => {
      let connectionOptions: PairConnectionOptions;
      if (launch.mode === 'discord') {
        const { discordManager } = await import('../discord');
        await discordManager.initialize();
        if (!discordManager.isEmbedded || !discordManager.sdk?.instanceId || !discordManager.sessionTicket) {
          throw new Error(discordManager.errorMessage || 'Öffne Valentine als Discord-Aktivität und versuche es erneut.');
        }
        connectionOptions = { mode: 'discord', activityId: discordManager.sdk.instanceId, sessionTicket: discordManager.sessionTicket };
      } else connectionOptions = launch;
      abort.signal.throwIfAborted();
      const { PlayerPairConnection } = await import('../game/sessions/PlayerPairConnection');
      connection = await PlayerPairConnection.connect(connectionOptions, abort.signal);
      if (launch.mode === 'multiplayer' && launch.worldKey) {
        try { storage?.setItem(privateWorldStorageKey(), launch.worldKey); } catch { /* World continues for this connection. */ }
      }
      if (launch.mode === 'multiplayer') pairInvite = await connection.invite();
      let selection = modelSelection;
      for (;;) {
        const result = await connection.reserve(selection);
        if (result.status === 'reserved') {
          selection = { ...selection, characterVariantUrl: result.characterVariantUrl };
          break;
        }
        if (result.status !== 'conflict') throw new Error('Die Modellauswahl konnte nicht reserviert werden.');
        if (result.appearanceExhausted) throw new Error('In dieser Karteninstanz ist gerade keine freie Charaktervariante verfügbar.');
        selection = await new Promise<PlayerPairSelection>((resolve, reject) => {
          const cancel = () => {
            try { reject(new DOMException('Sessionbeitritt abgebrochen.', 'AbortError')); }
            catch (error) { reject(error); }
          };
          abort.signal.addEventListener('abort', cancel, { once: true });
          modelConflict = { selection, result, choose(value) {
            abort.signal.removeEventListener('abort', cancel);
            modelConflict = undefined;
            render();
            resolve(value);
          } };
          render();
        });
      }
      const profileRevision = await connection.profile();
      abort.signal.throwIfAborted();
      connection.observeConnection(status => {
        if (abort.signal.aborted) return;
        pairNetworkStatus = status === 'reconnecting' ? 'Verbindung wird wiederhergestellt …'
          : status === 'disconnected' ? 'Die Verbindung zur Sitzung ist abgelaufen.' : '';
        if (status !== 'connected') controller.pause();
        render();
      });
      session = bootstrapGame(world, { ...bootstrapOptions, runtimeOptions: {
        ...bootstrapOptions.runtimeOptions, ...selection, profileRevision, initialPlayerState: undefined,
        isInputCaptured: () => controller.inputCaptured || Boolean(pairNetworkStatus),
        pairConnection: connection,
      } });
      await session.ready;
    })();
    return {
      ready,
      setPixelRatioCap: cap => session?.setPixelRatioCap(cap),
      closeInteractionMenu: () => session?.closeInteractionMenu() ?? false,
      dispose() {
        abort.abort();
        modelConflict = undefined;
        pairInvite = '';
        pairNetworkStatus = '';
        connection?.dispose();
        session?.dispose();
      },
    };
  },()=> {
    screen=controller.state==='menu'?'directory':controller.state==='paused'?'system':controller.state==='playing'?'game':controller.state;
    if(controller.state==='paused' && controller.recoveryResult && !controller.recovering) nextFocusAction='recover';
    render();
  });
  const accountScreens=['character','login','register','password-update','password-reset','verify'];
  let verification:{tokenHash:string;type:'email'|'recovery'}|null=null;
  let isLoginModalOpen = false;
  let authModalTab: 'login' | 'register' = 'login';
  let loginModalError = '';
  let loginModalBusy = false;

  const button=(action: string,label: string,primary=false): string=>`<button type="button" data-action="${action}"${primary?' class="primary"':''}>${label}</button>`;
  const back=(): string=>button('back',controller.hasSession?'Zurück zum Systemmenü':'Zurück');
  const title=(eyebrow: string,heading: string,body: string): string=>`<div class="app-eyebrow">${eyebrow}</div><h1>${heading}</h1><p class="app-lead">${body}</p>`;
  const explainServiceError=(error:unknown):string=>{
    const failure=error as Error&{status?:number};
    if(failure.message==='manifest_unavailable')return 'Die archivierte Profilversion ist vorübergehend nicht verfügbar.';
    if(failure.status===503)return 'Der Session- und Spielstanddienst ist vorübergehend nicht verfügbar.';
    if(failure.message.includes('Prüfsumme')||failure.message.includes('Profilversion'))return 'Die gespeicherte Weltversion konnte nicht sicher geprüft werden.';
    if(failure.message==='account_changed')return 'Das angemeldete Konto hat sich geändert. Die Aktion wurde nicht übernommen.';
    if(failure.status===409)return 'Der Spielstand wurde zwischenzeitlich geändert. Lade die Spielstände neu und versuche es erneut.';
    if(failure.status===401)return 'Deine Anmeldung ist abgelaufen. Melde dich erneut an.';
    if(failure.status===404)return 'Der angeforderte Spielstand oder das Profil ist nicht mehr verfügbar.';
    if(failure.message==='Failed to fetch'||failure.message==='session_service_unavailable')return 'Der Anmeldeserver ist derzeit nicht erreichbar.';
    return failure.message||'Unbekannter Verbindungsfehler';
  };
  async function refreshSoloData(): Promise<void> {
    const identity = accounts.state === 'authenticated' ? accounts.profile?.id ?? null : null;
    soloLoading = true; soloError = ''; render();
    try {
      const profile = await sessionClient.default('singleplayer');
      const saves = identity ? await sessionClient.saves('singleplayer') : [];
      if (disposed || screen !== 'modes' || identity !== (accounts.state === 'authenticated' ? accounts.profile?.id ?? null : null)) return;
      soloProfile = profile; soloSaves = saves;
    } catch (error) {
      if (!disposed) soloError = explainServiceError(error);
    } finally { soloLoading = false; if (!disposed) render(); }
  }
  async function confirmDashboardAccess(accountId: string): Promise<void> {
    try {
      const response = await fetch('/api/admin/status', { credentials: 'same-origin', cache: 'no-store', signal: AbortSignal.timeout(6000) });
      if (!response.ok) return;
      const data = await response.json();
      if (disposed || screen !== 'admin' || accounts.profile?.id !== accountId || !canAccessAdmin()) return;
      adsAllowed = data.user?.accountId === accountId && data.user?.isOwner === true && data.capabilities?.adsManager === true;
      const origin = data.capabilities?.dashboardOrigin;
      if (data.user?.accountId === accountId && data.user?.isOwner === true && data.capabilities?.dashboard === true &&
          (origin === 'https://dashboard-alpha.rdo-rpg.de' || origin === 'https://dashboard-staging.rdo-rpg.de')) {
        dashboardOrigin = origin;
      }
      if (adsAllowed || dashboardOrigin) render();
    } catch { /* Leave the protected entries hidden. */ }
  }
  async function refreshAdminProfiles(): Promise<void> {
    adminBusy = true; adminError = ''; render();
    try {
      const data = await sessionClient.listAdmin();
      if (disposed || !canAccessAdmin()) return;
      adminProfiles = data.profiles; adminDefaults = data.defaults;
      if (!adminProfiles.some(profile => profile.id === selectedProfileId)) selectedProfileId = data.defaults.singleplayer;
    } catch (error) { if (!disposed) adminError = explainServiceError(error); }
    finally { adminBusy = false; if (!disposed) render(); }
  }
  const newRequestId = (): string => crypto.randomUUID();
  const privateWorldStorageKey = () => `rdo-rpg:private-world:${accounts.profile?.id ?? 'guest'}`;
  const previousPrivateWorld = (): string | undefined => {
    try { return storage?.getItem(privateWorldStorageKey()) ?? undefined; } catch { return undefined; }
  };
  async function submitNewSave(payload: CreateGameSaveRequest): Promise<void> {
    const owner = accounts.profile?.id;
    const wastePort = activeWastePort;
    if (accounts.state !== 'authenticated' || !owner || owner !== activeSessionOwnerId) { saveMessage = 'Zum Speichern musst du mit dem Konto angemeldet sein, mit dem diese Sitzung gestartet wurde.'; return; }
    const saved = await sessionClient.createSave('singleplayer', payload);
    if (accounts.profile?.id !== owner) throw new Error('account_changed');
    activeSave = saved; pendingCreateRequest = undefined; soloSaves = [saved, ...soloSaves.filter(item => item.id !== saved.id)];
    await wastePort?.bind(saved.id);
  }
  async function beginNewSolo(): Promise<void> {
    if (soloLoading || controller.hasSession) return;
    pairLaunch = undefined;
    saveMessage = ''; activeSave = undefined; pendingCreateRequest = undefined; pendingUpdateRequest = undefined;
    try {
      soloProfile = await sessionClient.default('singleplayer');
      launchRevision = soloProfile.revision; launchState = undefined;
      activeSessionOwnerId = accounts.state === 'authenticated' ? accounts.profile?.id ?? null : null;
      const input = overlay?.querySelector<HTMLInputElement>('[data-new-save-name]');
      launchName = (input?.value ?? '').trim() || 'Mein Spielstand';
      screen = 'spawn'; render();
    } catch (error) { soloError = explainServiceError(error); render(); }
  }
  async function continueSolo(saveId: string): Promise<void> {
    const owner = accounts.profile?.id;
    if (!owner || accounts.state !== 'authenticated') { soloError = 'Für gespeicherte Spielstände ist eine Anmeldung erforderlich.'; render(); return; }
    soloLoading = true; soloError = ''; render();
    pairLaunch = undefined;
    try {
      const save = await sessionClient.getSave('singleplayer', saveId);
      if (disposed || accounts.profile?.id !== owner || accounts.state !== 'authenticated') return;
      activeSave = save; activeSessionOwnerId = owner; launchRevision = save.revision;
      launchState = { pose: save.pose, activeTimeMs: save.activeTimeMs }; launchName = save.name;
      saveMessage = ''; screen = 'loading'; render(); await controller.start();
    } catch (error) { soloError = explainServiceError(error); }
    finally { soloLoading = false; if (!disposed) render(); }
  }
  async function saveCurrentSolo(): Promise<void> {
    if (saveBusy) return;
    const owner = accounts.profile?.id;
    if (accounts.state !== 'authenticated' || !owner || owner !== activeSessionOwnerId) { saveMessage = 'Gastspielstände werden nicht gespeichert. Melde dich mit dem Sitzungskonto an.'; render(); return; }
    saveBusy = true; saveMessage = 'Spielstand wird gespeichert …'; render();
    try {
      if (pendingCreateRequest) await submitNewSave(pendingCreateRequest);
      else if (activeSave) {
        const current = controller.capturePlayerState();
        if (!pendingUpdateRequest) pendingUpdateRequest = { saveId: activeSave.id, payload: {
          name: activeSave.name, pose: current.pose, activeTimeMs: current.activeTimeMs,
          requestId: newRequestId(), expectedVersion: activeSave.version,
        } };
        const saved = await sessionClient.updateSave('singleplayer', pendingUpdateRequest.saveId, pendingUpdateRequest.payload);
        if (accounts.profile?.id !== owner) throw new Error('account_changed');
        activeSave = saved; pendingUpdateRequest = undefined; soloSaves = [saved, ...soloSaves.filter(item => item.id !== saved.id)];
      } else {
        if (!launchRevision) throw new Error('profile_revision_unavailable');
        const current = controller.capturePlayerState();
        pendingCreateRequest = { name: launchName || 'Mein Spielstand', pose: current.pose, activeTimeMs: current.activeTimeMs,
          requestId: newRequestId(), profileRevisionId: launchRevision.id };
        await submitNewSave(pendingCreateRequest);
      }
      saveMessage = `„${activeSave?.name ?? launchName}“ wurde auf dem Server gespeichert.`;
    } catch (error) {
      saveMessage = error instanceof Error && error.message === 'Bitte beende die laufende Aktion und speichere zu Fuß.'
        ? error.message : `Speichern fehlgeschlagen: ${explainServiceError(error)} Du kannst denselben Speichervorgang erneut versuchen.`;
    } finally { saveBusy = false; if (!disposed) render(); }
  }
  async function submitAdminProfile(form: HTMLFormElement): Promise<void> {
    if (!canAccessAdmin() || adminBusy) return;
    const owner = accounts.profile?.id;
    const data = new FormData(form); adminBusy = true; adminError = ''; render();
    try {
      if (form.dataset.adminProfileForm === 'create') {
        const profile = await sessionClient.create(String(data.get('name') ?? ''));
        selectedProfileId = profile.id;
      } else {
        const profile = await sessionClient.rename(String(data.get('profileId') ?? ''), String(data.get('name') ?? ''));
        selectedProfileId = profile.id;
      }
      if (accounts.profile?.id !== owner || !canAccessAdmin()) return;
      await refreshAdminProfiles();
    } catch (error) { adminError = explainServiceError(error); }
    finally { adminBusy = false; if (!disposed) render(); }
  }
  const activityQuery=new URLSearchParams(location.search);
  const activityContext=window.self!==window.top && activityQuery.has('frame_id') && activityQuery.has('instance_id');
  const modeCards=(): string=>`<div class="app-eyebrow">Game Session Selector</div><h2 class="app-ledger-title">Choose Your Path</h2><div class="app-mode-grid">
    <article data-mode="solo">
      <img class="app-mode-emblem" src="/runtime/valentine/frontier-ui/solo-emblem.png" alt="" width="512" height="512">
      <h2>Singleplayer</h2><p>Erkunde Valentine. Mit Konto kannst du mehrere benannte Spielstände speichern.</p>
      ${button('modes','Start Solo Lobby',true)}
    </article>
    <article data-mode="private">
      <img class="app-mode-emblem" src="/runtime/valentine/frontier-ui/posse-emblem.png" alt="" width="512" height="512">
      <h2>Multiplayer</h2><p>Private Einladung und gemeinsamer Start mit Figur und Reittier.</p>
      ${button('private-lobby','Private Session')}
    </article>
    <article data-mode="discord">
      <img class="app-mode-emblem" src="/runtime/valentine/frontier-ui/discord-emblem.png" alt="" width="512" height="512">
      <h2>Discord Session</h2><p>Valentine direkt mit deiner Gruppe oder Community in Discord starten.</p>
      ${!activityContext
        ? '<p>Nur in einer Discord-Aktivität verfügbar.</p>'
        : accounts.capabilities.discordSessions
          ? button('join-discord','Discord-Session beitreten')
          : '<p>Der Discord-Sessiondienst ist derzeit nicht verfügbar.</p>'}
    </article>
  </div>`;
  const conflictView = (conflict: NonNullable<typeof modelConflict>): string => {
    const field = (kind: 'characters' | 'horses', label: string, selected: string, available: (id: string) => boolean) =>
      `<label>${label}<select name="${kind}" required><option value=""${selected ? '' : ' selected'}>Anderes Modell wählen</option>${modelRoster.filter(model => model.kind === kind && available(model.id))
        .map(model => `<option value="${model.id}"${model.id === selected ? ' selected' : ''}>${escapeAccount(model.label)}</option>`).join('')}</select></label>`;
    const { result, selection } = conflict;
    const currentColor = selection.characterColor ?? 'original';
    return `${title('', 'Modell bereits belegt', 'Wähle eine freie Kleidungsfarbe oder eine andere Spielfigur. Ein belegtes Reittier braucht ein anderes Modell.')}
      <form data-pair-models>
        ${field('characters', 'Spielfigur', selection.characterId, () => true)}
        <label>Kleidungsfarbe für Stiefel und Saum <select name="characterColor">${playerClothingColors.map(color =>
          `<option value="${color.id}"${color.id === currentColor ? ' selected' : ''}>${color.label}</option>`).join('')}</select></label>
        ${field('horses', 'Reittier', result.mountTaken ? '' : selection.horseId, id => !result.occupiedModels.some(model => model.horseId === id))}
        <p data-pair-model-status role="status">${result.characterTaken ? 'Diese Spielfigur ist in der gewählten Farbe belegt.' : 'Wähle ein freies Reittier.'}</p>
        <button type="submit" class="primary" disabled>OK</button>
        ${button('leave', 'Abbrechen')}
      </form>`;
  };
  const checkConflictFields = (form: HTMLFormElement): PlayerPairSelection | undefined => {
    if (!modelConflict) return undefined;
    const data = new FormData(form);
    const character = modelRoster.find(model => model.kind === 'characters' && model.id === data.get('characters'));
    const mount = modelRoster.find(model => model.kind === 'horses' && model.id === data.get('horses'));
    const color = playerClothingColors.find(item => item.id === data.get('characterColor'));
    const occupied = modelConflict.result.occupiedModels;
    const characterTaken = !modelConflict.result.variantAllocation && occupied.some(model => model.characterId === character?.id && model.characterColor === color?.id);
    const mountTaken = occupied.some(model => model.horseId === mount?.id);
    const valid = Boolean(character && mount && color && !characterTaken && !mountTaken);
    const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    const status = form.querySelector<HTMLElement>('[data-pair-model-status]');
    if (submit) submit.disabled = !valid;
    if (status) status.textContent = characterTaken ? 'Diese Spielfigur ist in der gewählten Farbe belegt.'
      : !mount || mountTaken ? 'Wähle ein freies Reittier.' : 'Auswahl frei. Der Server bestätigt die Reservierung mit OK.';
    return valid && character && mount && color ? { characterId: character.id, horseId: mount.id, characterColor: color.id } : undefined;
  };
  const startPointPicker=(): string => {
    const choices = VALENTINE_START_POINTS.map(point => `
      <button type="button" class="app-start-point" data-action="spawn-${point.id}"
        aria-pressed="${selectedStart===point.id}">
        <img src="${point.image}" alt="" width="800" height="450">
        <span><strong>${point.label}</strong><small>${point.description}</small></span>
      </button>`).join('');
    return `<div class="app-start-points" role="group" aria-label="Startpunkte">${choices}</div>
      <div class="app-start-actions">${button('spawn-back','Zurück')}${button('launch-solo','Singleplayer starten',true)}</div>`;
  };
  const soloModeView=(): string=>`<div class="app-eyebrow">Singleplayer · Server-Spielstände</div><h1>Spielstand &amp; Startpunkt</h1><div class="app-status-open"><div class="app-status-col"><p class="app-lead">Profilvorlage: <strong>${escapeAccount(soloProfile?.name ?? (soloLoading?'Wird geladen …':'nicht geladen'))}</strong>.</p>${soloError?`<p class="app-session-message" role="alert">${escapeAccount(soloError)}</p>`:''}${soloLoading?'<p role="status">Spielstände werden geladen …</p>':''}${accounts.state==='authenticated'?`<section class="app-save-list"><h2>Deine Spielstände</h2>${soloSaves.length?soloSaves.map(save=>`<article class="app-save-row"><div><strong>${escapeAccount(save.name)}</strong><small>Gespeichert ${escapeAccount(new Date(save.savedAt).toLocaleString('de-DE'))} · Profil ${escapeAccount(save.revision.number)}</small></div><button type="button" data-action="continue-save" data-save-id="${escapeAccount(save.id)}" ${soloLoading?'disabled':''}>Fortsetzen</button>${pendingDeleteSaveId===save.id?`<div class="app-save-delete-confirm"><span>Spielstand wirklich löschen?</span><button type="button" data-action="confirm-delete-save" data-save-id="${escapeAccount(save.id)}" class="app-save-delete-btn-danger">Ja, löschen</button><button type="button" data-action="cancel-delete-save">Abbrechen</button></div>`:`<button type="button" class="app-save-delete-btn" data-action="request-delete-save" data-save-id="${escapeAccount(save.id)}" ${soloLoading?'disabled':''}>Löschen</button>`}</article>`).join(''):'<p>Noch keine gespeicherten Spielstände.</p>'}</section>`:'<p class="app-note">Als Gast kannst du spielen. Dauerhaft speichern ist nur mit Konto möglich.</p>'}<section class="app-save-new"><h2>Neue Welt erkunden</h2><label for="new-save-name">Name des Spielstands</label><input id="new-save-name" data-new-save-name maxlength="80" value="Neues Abenteuer"><p class="app-note">Startet am rechts gewählten Punkt mit deiner Spielfigur &amp; Mount.</p><button type="button" class="primary" data-action="new-solo" ${soloLoading?'disabled':''}>Startpunkt wählen</button></section>${back()}</div><div class="app-status-col"><h2>Startpunkt in Valentine wählen</h2>${startPointPicker()}</div></div>`;
  const adminProfilePanel=(): string=>{
    const selected=adminProfiles.find(profile=>profile.id===selectedProfileId) ?? adminProfiles.find(profile=>profile.id===adminDefaults?.singleplayer);
    const readOnly=Boolean(adminError);
    return `<section class="app-session-admin" aria-labelledby="session-admin-title"><div><span class="app-eyebrow">Session-Profil</span><h2 id="session-admin-title">${escapeAccount(selected?.name ?? (adminBusy?'Profile werden geladen …':'Profil nicht geladen'))}</h2><p>Änderungen gelten für neue Sessions. Bestehende Spielstände behalten ihre Profilversion.</p></div><label>Ausgewähltes Profil<select data-admin-profile-select ${adminBusy||readOnly?'disabled':''}>${adminProfiles.map(profile=>`<option value="${escapeAccount(profile.id)}"${profile.id===selected?.id?' selected':''}>${escapeAccount(profile.name)}</option>`).join('')}</select></label><div class="app-session-mode-assignments">${(['singleplayer','multiplayer','discord'] as GameMode[]).map(mode=>`<label>${mode==='singleplayer'?'Singleplayer':mode==='multiplayer'?'Multiplayer':'Discord-Session'}<select data-assign-mode="${mode}" ${adminBusy||readOnly?'disabled':''}>${adminProfiles.map(profile=>`<option value="${escapeAccount(profile.id)}"${profile.id===adminDefaults?.[mode]?' selected':''}>${escapeAccount(profile.name)}</option>`).join('')}</select></label>`).join('')}</div><form data-admin-profile-form="create"><label>Neues Profil<input name="name" maxlength="80" required placeholder="Profilname" ${adminBusy||readOnly?'disabled':''}></label><button type="submit" ${adminBusy||readOnly?'disabled':''}>Profil erstellen</button></form>${selected?`<form data-admin-profile-form="rename"><input type="hidden" name="profileId" value="${escapeAccount(selected.id)}"><label>Profil umbenennen<input name="name" maxlength="80" required value="${escapeAccount(selected.name)}" ${adminBusy||readOnly?'disabled':''}></label><button type="submit" ${adminBusy||readOnly?'disabled':''}>Namen speichern</button></form>`:''}${adminError?`<p role="alert">Verbindung fehlgeschlagen: ${escapeAccount(adminError)}. Schreibgeschützte Daten bleiben sichtbar.</p>`:''}<button type="button" data-action="admin-profiles-refresh" ${adminBusy?'disabled':''}>${adminBusy?'Lädt …':'Profile aktualisieren'}</button></section>`;
  };
  const navIcon = (name: string): string => {
    const paths: Record<string, string> = {
      home: '<polygon points="5,3 19,12 5,21" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
      character: '<polygon points="12,3 14.9,8.6 21,9.5 16.5,13.9 17.6,20 12,17.1 6.4,20 7.5,13.9 3,9.5 9.1,8.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
      activities: '<rect x="3" y="6" width="18" height="12" rx="3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 12h4M10 10v4M15.5 11h.01M17.5 13h.01" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
      settings: '<circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M18.4 5.6l-1.6 1.6M7.2 16.8l-1.6 1.6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
      status: '<path d="M6 3h9l4 4v14H6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 12h6M9 16h6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
      admin: '<path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    };
    return `<svg class="app-nav-icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">${paths[name] ?? ''}</svg>`;
  };
  const ledgerFrame=(content:string):string=>{
    const isAdmin = canAccessAdmin();
    return `<div class="app-ledger"><header class="app-ledger-header"><img class="app-portrait" src="/runtime/valentine/frontier-ui/outlaw-portrait.png" alt="" width="512" height="512"><div><div class="app-eyebrow">The Valentine Chronicles</div><h1 class="app-wordmark">RDO <em>RPG</em></h1><p class="app-header-subtitle">A TroubleMakers Project</p></div><div class="app-ledger-connection">${accountHeader(accounts)}<button type="button" class="app-fullscreen-btn" data-action="toggle-fullscreen" aria-label="Vollbild umschalten" title="Vollbild umschalten"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M2 5.5V2h3.5M10.5 2H14v3.5M14 10.5V14h-3.5M5.5 14H2v-3.5"/></svg></button></div></header><div class="app-ledger-body"><nav class="app-ledger-nav" aria-label="Hauptmenü"><div class="app-eyebrow">Hauptmenü</div>${button('home',`${navIcon('home')}Spielen <span>❯</span>`,screen==='directory'||screen==='modes'||screen==='spawn')}${button('character',`${navIcon('character')}Charakter <span>❯</span>`,screen==='character')}${button('activities',`${navIcon('activities')}Anleitung &amp; Minigames <span>❯</span>`,screen==='activities')}${button('settings',`${navIcon('settings')}Einstellungen <span>❯</span>`,screen==='settings')}${button('status',`${navIcon('status')}Projektstand <span>❯</span>`,screen==='status')}${button('about',`${navIcon('status')}About <span>❯</span>`,screen==='about')}${isAdmin?button('admin',`${navIcon('admin')}Administration <span>❯</span>`,screen==='admin'):''}</nav><section class="app-ledger-main" aria-label="${accountScreens.includes(screen)?'Spielerprofil und Anmeldung':screen.startsWith('admin')?'Administrations-Zentrale':'Hauptbereich'}">${content}</section></div></div>`;
  };
  const authModal=(): string=>{
    if(!isLoginModalOpen) return '';
    const isLogin = authModalTab === 'login';
    const isRegister = authModalTab === 'register';
    const rightForm = isLogin ? `
      <form class="app-auth-modal-form" data-auth-modal-form="login">
        <div class="app-auth-ledger-field">
          <label for="modal-login-identifier">ACCOUNT ODER E-MAIL</label>
          <input id="modal-login-identifier" name="identifier" type="text" placeholder="E-Mail-Adresse oder Benutzername" required autocomplete="username" ${loginModalBusy ? 'disabled' : ''}>
        </div>
        <div class="app-auth-ledger-field">
          <label for="modal-login-password">PASSWORT</label>
          <input id="modal-login-password" name="password" type="password" placeholder="Passwort" required autocomplete="current-password" ${loginModalBusy ? 'disabled' : ''}>
        </div>
        <div class="app-auth-ledger-row">
          <label class="app-check"><input type="checkbox" name="remember" ${loginModalBusy ? 'disabled' : ''}>Angemeldet bleiben</label>
        </div>
        ${loginModalError ? `<div class="app-auth-modal-error" role="alert">${escapeAccount(loginModalError)}</div>` : ''}
        <button type="submit" class="app-auth-submit-btn" ${loginModalBusy ? 'disabled' : ''}>${loginModalBusy ? 'WIRD ANGEMELDET …' : '★ ANMELDEN ★'}</button>
        ${accounts.capabilities.emailVerification ? '<button type="button" data-action="auth-modal-reset">Passwort vergessen?</button>' : ''}
      </form>` : `
      <form class="app-auth-modal-form" data-auth-modal-form="register">
        <div class="app-auth-ledger-field">
          <label for="modal-reg-name">ANZEIGENAME</label>
          <input id="modal-reg-name" name="displayName" type="text" placeholder="z. B. Outlaw" required maxlength="80" autocomplete="nickname" ${loginModalBusy ? 'disabled' : ''}>
        </div>
        <div class="app-auth-ledger-field">
          <label for="modal-reg-email">E-MAIL-ADRESSE</label>
          <input id="modal-reg-email" name="email" type="email" placeholder="name@beispiel.de" required maxlength="254" autocomplete="email" ${loginModalBusy ? 'disabled' : ''}>
        </div>
        ${accounts.capabilities.emailVerification ? '<p class="app-auth-hint">Das Passwort legst du nach der E-Mail-Bestätigung fest.</p>' : `
        <div class="app-auth-ledger-field">
          <label for="modal-reg-pw">PASSWORT (MIN. 12 ZEICHEN)</label>
          <input id="modal-reg-pw" name="password" type="password" placeholder="Passwort" required minlength="12" maxlength="128" autocomplete="new-password" ${loginModalBusy ? 'disabled' : ''}>
        </div>
        <div class="app-auth-ledger-field">
          <label for="modal-reg-pw2">PASSWORT BESTÄTIGEN</label>
          <input id="modal-reg-pw2" name="confirmPassword" type="password" placeholder="Passwort wiederholen" required minlength="12" maxlength="128" autocomplete="new-password" ${loginModalBusy ? 'disabled' : ''}>
        </div>
        <p class="app-auth-hint">Mindestens 12 Zeichen.</p>
        `}
        ${loginModalError ? `<div class="app-auth-modal-error" role="alert">${escapeAccount(loginModalError)}</div>` : ''}
        ${registrationChallengeField(accounts.capabilities)}
        <button type="submit" class="app-auth-submit-btn" ${loginModalBusy ? 'disabled' : ''}>${loginModalBusy ? 'KONTO WIRD ERSTELLT …' : '◆ KONTO ERSTELLEN ◆'}</button>
      </form>`;
    return `<div class="app-auth-modal-backdrop" role="dialog" aria-modal="true" aria-label="Kontozugang" tabindex="-1">
      <div class="app-auth-ledger-modal">
        <aside class="app-auth-left-rail">
          <button type="button" class="app-auth-tab-btn${isLogin ? ' active' : ''}" data-action="auth-tab-login" ${loginModalBusy ? 'disabled' : ''}>
            <span>★ ANMELDEN</span>${isLogin ? '<span class="app-auth-tab-tag">[AKTIV]</span>' : ''}
          </button>
          <button type="button" class="app-auth-tab-btn${isRegister ? ' active' : ''}" data-action="auth-tab-register" ${loginModalBusy ? 'disabled' : ''}>
            <span>◆ REGISTRIEREN</span>${isRegister ? '<span class="app-auth-tab-tag">[AKTIV]</span>' : isLogin ? '<span class="app-auth-tab-tag">[NEU]</span>' : ''}
          </button>
          <button type="button" class="app-auth-back-btn" data-action="close-login-modal" ${loginModalBusy ? 'disabled' : ''}>← ZURÜCK ZUM HAUPTMENÜ [ESC]</button>
        </aside>
        <div class="app-auth-right-pane">${rightForm}</div>
      </div>
    </div>`;
  };
  const frontierLedger=(): string=>ledgerFrame(modeCards());
  const applySettings=(): void=> {
    app.style.setProperty('--app-scale',String(settings.uiScale/100));
    app.dataset.reducedMotion=String(settings.reducedMotion);
    controller.setPixelRatioCap(settings.pixelRatioCap);
  };
  const persist=(): void=> {
    persisted=saveAppSettings(storage,settings);
    const status=overlay.querySelector<HTMLElement>('[data-save-state]');
    if(status) status.textContent=persisted?'Auf diesem Gerät gespeichert.':'Nur für diese Sitzung: Browser-Speicher nicht verfügbar.';
  };
  let stopRegistrationChallenge: (()=>void) | undefined;
  function render(): void {
    stopRegistrationChallenge?.();
    if(disposed || !overlay || !world || !menuButton) return;
    if (pendingAdminScreen && canAccessAdmin()) {
      screen = pendingAdminScreen;
      pendingAdminScreen = undefined;
    }
    const accountKey = accounts.state === 'authenticated' ? accounts.profile?.id ?? 'unknown' : 'guest';
    if (screen === 'modes' && soloLoadKey !== accountKey) { soloLoadKey = accountKey; void refreshSoloData(); }
    if (screen === 'admin' && canAccessAdmin() && adminLoadKey !== accountKey) {
      adminLoadKey = accountKey;
      dashboardOrigin = '';
      adsAllowed = false;
      void confirmDashboardAccess(accountKey);
      void refreshAdminProfiles();
    }
    if (screen.startsWith('admin') && !canAccessAdmin()) screen = 'directory';
    const isOwner = Boolean(UserSessionStore.getUser()?.isOwner ?? accounts.profile?.isOwner);
    if (screen === 'admin-ads' && !isOwner) screen = 'admin';
    stopModelSelectors?.();stopModelSelectors=undefined;
    stopEditorAssetCatalog?.();stopEditorAssetCatalog=undefined;
    const generation=++renderGeneration;
    app.dataset.screen=screen;app.dataset.sessionState=controller.state;
    const playing=screen==='game';
    overlay.hidden=playing;menuButton.hidden=screen!=='game'&&screen!=='system';world.hidden=!controller.hasSession;
    overlay.setAttribute('role',controller.hasSession?'dialog':'region');
    if (controller.hasSession) { overlay.setAttribute('aria-modal','true'); } else { overlay.removeAttribute('aria-modal'); }
    if(playing) {overlay.innerHTML='';}
    else {
      let content='';
      switch(screen) {
        case 'character': case 'login': case 'register': case 'password-update': case 'password-reset': case 'verify': content=ledgerFrame(accountView(screen,accounts,verification?.type));break;
        case 'directory': content=frontierLedger();break;
        case 'modes': content=ledgerFrame(soloModeView());break;
        case 'private-lobby': content=ledgerFrame(`${title('', 'Private Session', 'Erstelle eine Einladung oder tritt mit einem Einladungscode bei.')}
          ${button('create-private', 'Session erstellen', true)}
          ${previousPrivateWorld() ? button('continue-private', 'Letzte private Welt fortsetzen') : ''}
          <form data-pair-invite><label>Einladungscode <input name="invite" required maxlength="100" autocomplete="off"></label><button type="submit">Beitreten</button></form>${back()}`);break;
        case 'loading': content=modelConflict ? conflictView(modelConflict)
          : `${title('','Valentine wird geladen','Der gewählte Startpunkt wird vorbereitet.')}<div class="app-loading" role="status">Die Welt wird geladen …</div>${button('leave','Laden abbrechen')}`;break;
        case 'spawn': content=ledgerFrame(`<h2>Startpunkt wählen</h2>${startPointPicker()}`);break;
        case 'system': content=`${title('Du bist in Valentine','Systemmenü','Die lokale Bewegung und Kamerasteuerung ruhen, solange dieses Menü geöffnet ist.')}<nav class="app-system-nav" aria-label="Systemmenü"><div class="app-system-nav-top"><div>${controller.recovering?'<button type="button" disabled>Fortsetzen</button>':button('resume','Fortsetzen',true)}${controller.recovering?'<button type="button" disabled>Straßenpunkt wird geprüft …</button>':button('recover','Zur Straße zurücksetzen')}</div><button type="button" class="app-fullscreen-btn app-system-fullscreen-btn" data-action="toggle-fullscreen" aria-label="Vollbild umschalten" title="Vollbild umschalten"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M2 5.5V2h3.5M10.5 2H14v3.5M14 10.5V14h-3.5M5.5 14H2v-3.5"/></svg></button></div>${accounts.state==='authenticated'&&activeSessionOwnerId===accounts.profile?.id?button('save-game',saveBusy?'Speichert …':'Spielstand speichern',true):accounts.state==='authenticated'?'':'<p>Gastspiel: Speichern ist nur mit Konto verfügbar.</p>'}${button('open-tactical-map','Taktikkarte')}${button('activities','Anleitung & Minigames')}${button('settings','Einstellungen')}${button('status','Projektstand')}${button('leave','Solo-Vorschau beenden')}</nav><p data-save-message role="status">${escapeAccount(saveMessage)}</p><p data-recovery-status role="status"></p>`;break;
        case 'settings': {
          content=ledgerFrame(buildSettingsView());
          break;
        }
        case 'activities': content=ledgerFrame(buildActivitiesView(selectedMinigameId));break;
        case 'status': content=ledgerFrame(buildStatusView(accounts.state==='checking'?'wird geprüft':accounts.state==='unavailable'?'derzeit nicht erreichbar':'erreichbar'));break;
        case 'about': content=ledgerFrame(`<div class="app-eyebrow">The Valentine Chronicles</div><h1>About</h1><p class="app-lead">RDO RPG ist ein gemeinsames, browserbasiertes Rollenspielprojekt rund um Valentine.</p><section class="app-about-legal" aria-labelledby="about-legal-heading"><h2 id="about-legal-heading">Rechtliches</h2><p>Informationen zur Nutzung des Spiels und zum Umgang mit Daten.</p><p><a href="/legal/terms.html" target="_blank" rel="noopener noreferrer">Nutzungsbedingungen <span aria-hidden="true">↗</span></a></p><p><a href="/legal/privacy.html" target="_blank" rel="noopener noreferrer">Datenschutzerklärung <span aria-hidden="true">↗</span></a></p></section><p class="app-about-note">Fragen zum Projekt oder zu diesen Hinweisen? Nutze den <a href="https://github.com/h4real82/RDO-RPG/issues" target="_blank" rel="noopener noreferrer">Projektkontakt auf GitHub</a>.</p>`);break;
        case 'roadmap': content=ledgerFrame(roadmapView());break;
        case 'admin': {
          const activeProf = adminProfiles.find(p => p.id === selectedProfileId) ?? adminProfiles.find(p => p.id === adminDefaults?.singleplayer);
          content=ledgerFrame(adminGatewayView(accounts.profile,adminProfilePanel(),activeProf?.name ?? 'Standard', MINIGAMES.all.length, dashboardOrigin, adsAllowed));
          break;
        }
        case 'admin-worldeditor': {
          const activeProf = adminProfiles.find(p => p.id === selectedProfileId) ?? adminProfiles.find(p => p.id === adminDefaults?.singleplayer);
          content=adminFullscreenFrame('World-Editor', activeProf?.name ?? 'Standard', adminWorldEditorView());
          break;
        }
        case 'admin-assets-preview': {
          const activeProf = adminProfiles.find(p => p.id === selectedProfileId) ?? adminProfiles.find(p => p.id === adminDefaults?.singleplayer);
          content=adminFullscreenFrame('Asset-Manager', activeProf?.name ?? 'Standard', adminAssetsPreviewView());
          break;
        }
        case 'admin-logic-preview': {
          const activeProf = adminProfiles.find(p => p.id === selectedProfileId) ?? adminProfiles.find(p => p.id === adminDefaults?.singleplayer);
          content=adminFullscreenFrame('Logic-Management', activeProf?.name ?? 'Standard', adminLogicPreviewView());
          break;
        }
        case 'admin-assets': {
          const activeProf = adminProfiles.find(p => p.id === selectedProfileId) ?? adminProfiles.find(p => p.id === adminDefaults?.singleplayer);
          content=adminFullscreenFrame('Asset-Manager', activeProf?.name ?? 'Standard', adminAssetsView(activeAssetId));
          break;
        }
        case 'admin-logic': {
          const activeProf = adminProfiles.find(p => p.id === selectedProfileId) ?? adminProfiles.find(p => p.id === adminDefaults?.singleplayer);
          content=adminFullscreenFrame('Logikwerkzeuge', activeProf?.name ?? 'Standard', adminLogicView(activeAssetId, activeNodeId));
          break;
        }
        case 'admin-ads': {
          const u = UserSessionStore.getUser();
          const activeProf = adminProfiles.find(p => p.id === selectedProfileId) ?? adminProfiles.find(p => p.id === adminDefaults?.singleplayer);
          content=adminFullscreenFrame('Ads-Management', activeProf?.name ?? 'Standard', adminAdsView(Boolean(u?.isOwner ?? accounts.profile?.isOwner)));
          break;
        }
        case 'error': content=`${title('','Valentine konnte nicht starten','Prüfe die Meldung und versuche es erneut.')}<p data-error-detail role="alert"></p>${button('retry-session','Erneut versuchen',true)}${pairLaunch ? '' : button('start','Startpunkt wählen')}${button('leave','Zum Hauptmenü')}`;break;
        default: content=`${title('','Ansicht nicht verfügbar','Kehre zum Menü zurück.')} `;
      }
      overlay.innerHTML=`<div class="app-page">${screen==='system'?'<div class="app-small-brand">RDO RPG <span>◆</span> Valentine</div>':''}${content}<footer><span>${screen==='system'?'VALENTINE · NEW HANOVER · [ESC] FORTSETZEN':'VALENTINE · NEW HANOVER'}</span><span>Lokale Erkundung · Welt im Aufbau</span></footer></div>${authModal()}`;
      overlay.querySelector<HTMLElement>('.app-page')?.toggleAttribute('inert',isLoginModalOpen);
      stopRegistrationChallenge=mountRegistrationChallenge(overlay,accounts.capabilities.challengeSiteKey);
      const recoveryStatus=overlay.querySelector<HTMLElement>('[data-recovery-status]');
      if(recoveryStatus) recoveryStatus.textContent=controller.recovering?'Straßenpunkt und freier Weg werden geprüft …':controller.recoveryResult?.message ?? 'Wenn du festhängst, kannst du zu einem geprüften Straßenpunkt zurückkehren.';
      const errorDetail=overlay.querySelector<HTMLElement>('[data-error-detail]');
      if(errorDetail) errorDetail.textContent=controller.error ?? 'Unbekannter Startfehler';
      if (screen === 'system' && pairLaunch) {
        overlay.querySelector('[data-action="recover"]')?.remove();
        overlay.querySelector('[data-recovery-status]')?.remove();
        const leave = overlay.querySelector('[data-action="leave"]');
        if (leave) leave.textContent = 'Session verlassen';
        const extra = document.createElement('div');
        if (pairInvite) extra.innerHTML = `<label>Einladungscode <input readonly value="${escapeAccount(pairInvite)}"></label>`;
        if (pairNetworkStatus) {
          const message = document.createElement('p');
          message.setAttribute('role', 'status');
          message.textContent = pairNetworkStatus;
          extra.append(message);
          const resume = overlay.querySelector<HTMLButtonElement>('[data-action="resume"]');
          if (resume) resume.disabled = true;
        }
        leave?.before(extra);
      }
      overlay.querySelectorAll<HTMLInputElement>('.app-settings input[type="range"]').forEach(el => {
        const min = Number(el.min || 0), max = Number(el.max || 100);
        const rawPct = max > min ? ((Number(el.value) - min) / (max - min)) * 100 : 0;
        const pct = min === 100 ? 25 + rawPct * 0.75 : rawPct;
        el.style.setProperty('--range-pct', `${pct}%`);
      });
    }
    if(screen==='character')void import('./ModelSelector').then(module=>{
      if(disposed||generation!==renderGeneration||!overlay.isConnected)return;
      stopModelSelectors=module.mountModelSelectors(overlay,()=>settings.reducedMotion||Boolean(motionPreference?.matches));
    }).catch(()=>{/* Missing WebGL/module leaves unavailable tiles without breaking account forms. */});
    const adsHost = overlay.querySelector<HTMLElement>('#admin-ads-data');
    if (screen === 'admin-ads' && adsHost) {
      void fetch('/api/admin/ads/campaigns', {cache:'no-store', credentials:'same-origin', signal:AbortSignal.timeout(6000)})
        .then(async response => {
          if (!response.ok) throw new Error(String(response.status));
          const { campaigns } = await response.json() as { campaigns: import('@rdo-rpg/shared').AdCampaignRecord[] };
          if (disposed || generation !== renderGeneration || !adsHost.isConnected) return;
          if (!Array.isArray(campaigns)) throw new Error('invalid_data');
          if (!campaigns.length) { adsHost.textContent = 'Keine Kampagnen vorhanden.'; return; }
          const list = document.createElement('ul');
          for (const campaign of campaigns) {
            const item = document.createElement('li');
            item.textContent = [campaign.name, campaign.placement, campaign.status, 'Budget ' + campaign.budgetTotal, 'Ausgaben ' + campaign.budgetSpent].join(' · ');
            list.append(item);
          }
          adsHost.replaceChildren(list);
        }).catch(error => {
          if (disposed || generation !== renderGeneration || !adsHost.isConnected) return;
          adsHost.textContent = error.message === '403' || error.message === '401'
            ? 'Owner-Anmeldung erforderlich.' : 'Kampagnen konnten nicht geladen werden.';
        });
    }
    if(screen==='admin-assets-preview')void import('./EditorAssetCatalog').then(module=>{
      if(disposed||generation!==renderGeneration||!overlay.isConnected)return;
      const host=overlay.querySelector<HTMLElement>('[data-editor-asset-catalog]');
      if(host)stopEditorAssetCatalog=module.mountEditorAssetCatalog(host);
    }).catch(()=>{});
    if(screen==='admin-worldeditor') {
      stopWorldEditorViewport?.();
      stopWorldEditorViewport = undefined;
      const mountGeneration = generation;
      void import('./AdminWorldEditorViewport').then(module => {
        if(disposed || mountGeneration!==renderGeneration || screen!=='admin-worldeditor' || !overlay.isConnected) return;
        const mountEl=overlay.querySelector<HTMLElement>('[data-world-canvas]')?.parentElement;
        if(mountEl) {
          const viewport=module.mountAdminWorldEditorViewport(mountEl);
          stopWorldEditorViewport=()=>viewport.dispose();
        }
      }).catch(error => {
        if(disposed || mountGeneration!==renderGeneration || screen!=='admin-worldeditor') return;
        const status=overlay.querySelector<HTMLElement>('[data-world-status]');
        if(status) { status.textContent='Der 3D-Viewport konnte nicht geladen werden. Die übrigen Editor-Bereiche bleiben nutzbar.'; status.setAttribute('role','alert'); }
        console.error('[AppShell] Could not mount WorldEditor viewport:',error);
      });
    } else {
      stopWorldEditorViewport?.();
      stopWorldEditorViewport=undefined;
    }
    if(screen==='admin-assets') {
      stopAssetManager?.();
      stopAssetManager = undefined;
      void import('./AdminAssetManager').then(module => {
        if(disposed||generation!==renderGeneration||!overlay.isConnected) return;
        const mountEl = overlay.querySelector<HTMLElement>('#admin-assets-mount');
        if(mountEl) {
          const mgr = module.mountAssetManager(mountEl, {
            initialAssetId: activeAssetId,
            onNavigate: (targetScreen, params) => {
              if(params?.assetId) activeAssetId = params.assetId;
              open(targetScreen);
            }
          });
          stopAssetManager = () => mgr.dispose();
        }
      }).catch(err => {
        console.error('[AppShell] Could not mount AdminAssetManager:', err);
      });
    } else {
      stopAssetManager?.();
      stopAssetManager = undefined;
    }
    if(screen==='admin-logic') {
      stopLogicConsole?.();
      stopLogicConsole = undefined;
      void import('./AdminLogicConsole').then(module => {
        if(disposed||generation!==renderGeneration||!overlay.isConnected) return;
        const mountEl = overlay.querySelector<HTMLElement>('#admin-logic-mount');
        if(mountEl) {
          const mgr = module.mountLogicConsole(mountEl, {
            initialAssetId: activeAssetId,
            initialNodeId: activeNodeId,
            onNavigate: (targetScreen, params) => {
              if(params?.assetId) activeAssetId = params.assetId;
              if(params?.nodeId) activeNodeId = params.nodeId;
              open(targetScreen as Screen);
            }
          });
          stopLogicConsole = () => mgr.dispose();
        }
      }).catch(err => {
        console.error('[AppShell] Could not mount AdminLogicConsole:', err);
      });
    } else {
      stopLogicConsole?.();
      stopLogicConsole = undefined;
    }
    requestAnimationFrame(()=> {
      if(disposed || generation!==renderGeneration || !app.isConnected) return;
      if(!playing && overlay.contains(document.activeElement)) return;
      if(playing) {const canvas=world.querySelector('canvas');if(canvas){canvas.tabIndex=0;canvas.focus();}}
      else {
        const dialog=overlay.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]');
        if(dialog) {
          (dialog.querySelector<HTMLElement>('input:not(:disabled)')
            ?? dialog.querySelector<HTMLElement>('button:not(:disabled)')
            ?? dialog).focus();
          return;
        }
        const preferred=nextFocusAction?overlay.querySelector<HTMLElement>(`[data-action="${nextFocusAction}"]`):null;
        (preferred ?? overlay.querySelector<HTMLElement>('[data-screen-heading],button:not(:disabled),input,select'))?.focus();
        nextFocusAction='';
      }
    });
  }
  const open=(next: Screen): void=> {
    if (next.startsWith('admin') && !canAccessAdmin()) {
      screen = 'directory';
      render();
      return;
    }
    if (next === 'admin') adminLoadKey = '';
    if (next === 'admin-ads') {
      if (!accounts.profile?.isOwner) {
        screen = 'admin';
        render();
        return;
      }
    }
    if(controller.state==='playing') controller.pause();
    screen=next;render();
  };
  function beginPairSession(launch: NonNullable<typeof pairLaunch>): void {
    if (controller.hasSession) return;
    if (launch.mode === 'multiplayer' && !launch.invite && !launch.worldKey) launch = { ...launch, worldKey: crypto.randomUUID() };
    pairLaunch = launch;
    activeSessionOwnerId = null;
    launchState = undefined;
    launchRevision = undefined;
    saveMessage = '';
    void controller.start();
  }
  const goBack=(): void=> {
    if (screen.startsWith('admin-') && screen !== 'admin-assets-preview' && screen !== 'admin-logic-preview') {
      nextFocusAction='admin';open('admin');return;
    }
    nextFocusAction=returnFocusAction;screen=controller.hasSession?'system':'directory';render();
  };
  const cleanup: (()=>void)[]=[];
  const closeLoginModal=(): void=> {
    if(loginModalBusy) return;
    isLoginModalOpen=false;
    loginModalError='';
    render();
    overlay.querySelector<HTMLElement>('[data-action="open-login-modal"]')?.focus();
  };
  const listen=(node: EventTarget | null,type: string,callback: (event: Event)=>void,options?: AddEventListenerOptions | boolean): void=> {
    if(!node) return;
    const guarded=(event: Event): void=> {try {if(!event || disposed || !app.isConnected || event.defaultPrevented || isDetachedTarget(event)) return; callback(event);}catch(error){console.error(`App ${type} failed.`,error);}};
    node.addEventListener(type,guarded,options);cleanup.push(()=>node.removeEventListener(type,guarded,options));
  };
  const onFullscreenChange=(): void=> {try {window.dispatchEvent(new Event('resize'));render();}catch(error){console.error('Fullscreen update failed.',error);}};
  document.addEventListener('fullscreenchange',onFullscreenChange);
  cleanup.push(()=>document.removeEventListener('fullscreenchange',onFullscreenChange));
  listen(app,'click',(event)=> {
    if(!(event.target instanceof Element)) return;
    const modelButton=event.target.closest<HTMLButtonElement>('button[data-model-id]');
    if(modelButton&&app.contains(modelButton)) {
      const id=modelButton.dataset.modelId??'';
      const slot = modelRoster.find(model => model.id === id);
      if (slot) {
        if (accounts.state === 'unavailable' && accounts.profile) return;
        const saved=storePlayerModelSelection(storage, accounts.state === 'authenticated' ? accounts.profile?.id ?? 'guest' : 'guest', slot);
        const message=overlay.querySelector<HTMLElement>('[data-model-selection-message]');
        if(message)message.textContent=saved?'Auswahl in diesem Browser gespeichert.':'Auswahl gilt bis zum Neuladen. Der Browserspeicher ist nicht verfügbar.';
        if (slot.kind === 'characters') {
          const charLabel=overlay.querySelector<HTMLElement>('[data-selected-char-label]');
          const ttTitle=overlay.querySelector<HTMLElement>('[data-turntable-title]');
          if(charLabel&&slot) charLabel.textContent=slot.label;
          if(ttTitle&&slot) ttTitle.textContent=`3D-Vorschau · ${slot.label.toUpperCase()}`;
        } else {
          const horseLabel=overlay.querySelector<HTMLElement>('[data-selected-horse-label]');
          if(horseLabel&&slot) horseLabel.textContent=slot.label;
        }
        modelButton.parentElement?.querySelectorAll<HTMLButtonElement>('button[data-model-id]').forEach(button=>button.setAttribute('aria-pressed',String(button===modelButton)));
      }
      return;
    }
    const target=event.target.closest<HTMLButtonElement>('button[data-action]');
    if(!target || target.disabled || !app.contains(target)) return;
    const action=target.dataset.action;
    if(action==='roadmap-plan' && target.dataset.roadmapPlan) {
      try {
        const selected=new Set<string>(JSON.parse(window.localStorage.getItem('rdo-roadmap-plan-v1') ?? '[]'));
        const title=target.dataset.roadmapPlan;
        if(selected.has(title)) selected.delete(title); else selected.add(title);
        window.localStorage.setItem('rdo-roadmap-plan-v1',JSON.stringify([...selected]));
        target.setAttribute('aria-pressed',String(selected.has(title)));
        target.textContent=selected.has(title)?'Vorgemerkt':'Vormerken';
      } catch { /* Planning remains usable if storage is unavailable. */ }
      return;
    }    if(target.dataset.assetId) activeAssetId=target.dataset.assetId;
    if(target.dataset.nodeId) activeNodeId=target.dataset.nodeId;
    if(action==='open-login-modal') {isLoginModalOpen=true;authModalTab='login';loginModalError='';loginModalBusy=false;render();}
    else if(action==='close-login-modal') closeLoginModal();
    else if(action==='auth-modal-reset') {isLoginModalOpen=false;returnFocusAction='open-login-modal';open('password-reset');}
    else if(action==='auth-tab-login') {authModalTab='login';loginModalError='';render();}
    else if(action==='auth-tab-register') {authModalTab='register';loginModalError='';render();}
    else if(action==='toggle-fullscreen') {
      try {
        if(!document.fullscreenElement) void document.documentElement.requestFullscreen?.();
        else void document.exitFullscreen?.();
      } catch { /* Fullscreen API may be blocked by browser policy. */ }
    }
    else if(action==='quick-logout') {
      controller.leave();activeSave=undefined;pendingCreateRequest=undefined;pendingUpdateRequest=undefined;activeSessionOwnerId=null;
      void accountAction('/auth/logout',{});
    }
    else if(accountScreens.includes(action??'')){if(accounts.state==='verification-required')accounts.state='signed-out';returnFocusAction=action??'';open(action!);}
    else if(action==='account-retry')void accounts.load();
    else if(action==='account-discord')void accountAction('/discord/link/start',{},true);
    else if(action==='account-logout'||action==='account-logout-all'){controller.leave();activeSave=undefined;pendingCreateRequest=undefined;pendingUpdateRequest=undefined;activeSessionOwnerId=null;void accountAction(action==='account-logout'?'/auth/logout':'/auth/logout-all',{});}
    else if(action==='account-history')void showHistory();
    else if(action==='activities') {
      returnFocusAction=action;open(action);
    }
    else if(action==='select-minigame' && target.dataset.minigameId) {
      selectedMinigameId = target.dataset.minigameId;
      nextFocusAction = action;
      render();
    }
    else if(['settings','status','about','roadmap'].includes(action??'')) {returnFocusAction=action??'';open(action!);}
    else if(action==='admin-profiles-refresh') {adminLoadKey='';void refreshAdminProfiles();}
    else if(action==='admin') {
      if(!canAccessAdmin())return;
      returnFocusAction=action;open('admin');
    }
    else if(action==='admin-tool-worldeditor') {returnFocusAction=action;open('admin-worldeditor');}
    else if(action==='admin-tool-assets') {returnFocusAction=action;open('admin-assets-preview');}
    else if(action==='admin-tool-logic') {returnFocusAction=action;open('admin-logic-preview');}
    else if(action==='admin-tool-ads') {
      const u=UserSessionStore.getUser();
      if(!adsAllowed || !Boolean(u?.isOwner??accounts.profile?.isOwner))return;
      returnFocusAction=action;open('admin-ads');
    }
    else if(action==='home') {open('directory');}
    else if(action==='modes') {soloLoadKey='';open('modes');}
    else if(action==='start') {pairLaunch=undefined;open('modes');}
    else if (action === 'private-lobby') open('private-lobby');
    else if (action === 'create-private' && screen === 'private-lobby') beginPairSession({ mode: 'multiplayer' });
    else if (action === 'continue-private' && screen === 'private-lobby') {
      const worldKey = previousPrivateWorld();
      if (worldKey) beginPairSession({ mode: 'multiplayer', worldKey });
    }
    else if (action === 'join-discord' && screen === 'directory') beginPairSession({ mode: 'discord' });
    else if (action === 'retry-session' && screen === 'error') void controller.start();
    else if(action==='new-solo') {void beginNewSolo();}
    else if(action==='continue-save' && target.dataset.saveId) {void continueSolo(target.dataset.saveId);}
    else if(action==='request-delete-save' && target.dataset.saveId) {pendingDeleteSaveId=target.dataset.saveId;render();}
    else if(action==='cancel-delete-save') {pendingDeleteSaveId=null;render();}
    else if(action==='confirm-delete-save' && target.dataset.saveId) {
      const idToDelete=target.dataset.saveId;pendingDeleteSaveId=null;soloLoading=true;render();
      void (async()=>{
        try{await sessionClient.deleteSave('singleplayer',idToDelete);soloSaves=soloSaves.filter(s=>s.id!==idToDelete);soloError='';}
        catch(error){soloError=explainServiceError(error);}
        finally{soloLoading=false;if(!disposed)render();}
      })();
    }
    else if(action==='save-game') {void saveCurrentSolo();}
    else if(action==='spawn-back' && screen==='spawn') {nextFocusAction='start';open('modes');}
    else if(action==='launch-solo' && (screen==='spawn' || screen==='modes')) {
      pairLaunch=undefined;
      if (screen === 'modes') { activeSave = undefined; launchState = undefined; }
      if(!launchRevision && soloProfile) {launchRevision=soloProfile.revision;launchState=undefined;}
      // Ensure owner is set when launching directly from modes (bypassing beginNewSolo)
      if(!activeSessionOwnerId) activeSessionOwnerId=accounts.state==='authenticated'?accounts.profile?.id??null:null;
      if(!launchName) {const inp=overlay?.querySelector<HTMLInputElement>('[data-new-save-name]');launchName=(inp?.value??'').trim()||'Mein Spielstand';}
      screen='loading';saveMessage='';render();
      void (async()=>{
        await controller.start();
        if(disposed||controller.state!=='playing')return;
        if(accounts.state==='authenticated'&&accounts.profile?.id&&accounts.profile.id===activeSessionOwnerId&&launchRevision){
          try {
            const current=controller.capturePlayerState();
            pendingCreateRequest={name:launchName||'Mein Spielstand',pose:current.pose,activeTimeMs:current.activeTimeMs,requestId:newRequestId(),profileRevisionId:launchRevision.id};
            await submitNewSave(pendingCreateRequest);saveMessage=`„${activeSave?.name??launchName}“ wurde angelegt.`;
          } catch(error) {saveMessage=`Spiel läuft, aber der erste Speicherstand konnte nicht bestätigt werden: ${error instanceof Error?error.message:'Verbindung unterbrochen'}. Im Pausenmenü kannst du es erneut versuchen.`;}
        } else {saveMessage='Gastspiel gestartet. Zum Speichern brauchst du ein Konto.';}
        if(!disposed)render();
      })();
    }
    else if(action?.startsWith('spawn-') && (screen==='spawn' || screen==='modes')) {
      const point=findValentineStartPoint(action.slice('spawn-'.length));
      if(point){selectedStart=point.id;nextFocusAction=action;render();}
    }
    else if(action==='system') controller.pause();
    else if(action==='recover') void controller.resetToRoad();
    else if(action==='resume' && !pairNetworkStatus) controller.resume();
    else if(action==='leave' || action==='main-menu') controller.leave();
    else if(action==='back') goBack();
    else if(action==='open-tactical-map') {
      if (controller.state === 'paused') controller.resume();
      screen = 'game';
      render();
      window.setTimeout(() => { tacticalMapApi?.open(); }, 0);
    }
    else if(action==='open-shortcuts') {
      settingsPanel='shortcuts';
      capturingShortcutId=null;
      shortcutFeedback=null;
      nextFocusAction='close-shortcuts';
      render();
    }
    else if(action==='close-shortcuts') {
      settingsPanel='general';
      capturingShortcutId=null;
      fixedKeysOpen=false;
      shortcutFeedback=null;
      nextFocusAction='open-shortcuts';
      render();
    }
    else if(action==='toggle-fixed-keys') {
      fixedKeysOpen=!fixedKeysOpen;
      capturingShortcutId=null;
      render();
    }
    else if(action==='capture-shortcut' && target.dataset.shortcutCapture) {
      const id=target.dataset.shortcutCapture;
      capturingShortcutId=capturingShortcutId===id?null:id;
      shortcutFeedback=capturingShortcutId?{tone:'ok',text:'Drücke die gewünschte Taste … (Esc zum Abbrechen, Entf zum Lösen)'}:null;
      render();
    }
    else if(action==='reset-shortcuts') {
      capturingShortcutId=null;
      settings=resetShortcutOverrides(settings);
      shortcutFeedback={tone:'ok',text:'Alle Shortcuts wurden auf die Standardwerte zurückgesetzt.'};
      applySettings();persist();render();
    }
    else if(action==='reset-settings') {capturingShortcutId=null;fixedKeysOpen=false;shortcutFeedback=null;settings=normalizeAppSettings(null,systemReducedMotion);persist();applySettings();render();}
  });
  async function accountAction(path:string,body:unknown,navigate=false,method='POST'):Promise<void>{
    try{
      const data=await accounts.action(path,body,method);if(disposed||!data)return;
      if(data.state==='verification-required'&&path==='/auth/resend'&&screen==='verify'){verification=null;open('register');return;}
      if(path==='/auth/logout'||path==='/auth/logout-all') { if(data.state==='signed-out'){controller.leave();open('login');} else render(); return; }
      if(navigate){const url=new URL(data.url,location.origin);if(url.protocol!=='https:')throw new Error('Invalid provider URL');location.assign(url.href);return;}
      if(data.state==='password-update'){open('password-update');return;}
      if(data.profile){await accounts.load();if(!disposed)open('character');}
      else if(data.state==='signed-out')open('login');else render();
    }catch{if(!disposed)accounts.feedback('accounts_unavailable');}
  }
  async function confirmVerification(password:string):Promise<void>{
    if(!verification||accounts.busy)return;
    try{
      const path=verification.type==='recovery'&&accounts.capabilities.emailVerification?'/auth/password-reset/confirm':'/auth/verify';
      const data=await accounts.action(path,{...verification,password});if(!data||disposed)return;
      verification=null;
      if(data.state==='password-update')open('password-update');
      else if(data.verified||data.reset)open('login');
      else if(data.profile){await accounts.load();if(!disposed)open('character');}
    }catch{if(!disposed)accounts.feedback('accounts_unavailable');}
  }
  async function showHistory():Promise<void>{
    const ownerId=accounts.profile?.id;if(!ownerId)return;
    try{
      const r=await fetch('/api/me/wallet/entries',{credentials:'same-origin',cache:'no-store',signal:AbortSignal.timeout(8000)});if(!r.ok)throw new Error('History unavailable');
      const data=await r.json();if(disposed||screen!=='character'||accounts.profile?.id!==ownerId)return;
      const list=overlay?.querySelector<HTMLElement>('[data-account-history]');
      if(list)list.innerHTML=`<ul class="app-wallet-history">${data.entries.map((v:any)=>`<li>${escapeAccount(v.reason)} <strong>${escapeAccount(v.amount)} Coins</strong></li>`).join('')}</ul>`;
    }catch{if(!disposed)accounts.feedback('accounts_unavailable');}
  }
  listen(app,'submit',async (event)=>{
    const pairForm = event.target instanceof HTMLFormElement ? event.target : undefined;
    if (pairForm?.matches('[data-pair-models]')) {
      event.preventDefault();
      const selection = checkConflictFields(pairForm);
      if (selection) modelConflict?.choose(selection);
      return;
    }
    if (pairForm?.matches('[data-pair-invite]')) {
      event.preventDefault();
      const invite = String(new FormData(pairForm).get('invite') ?? '').trim();
      if (invite) beginPairSession({ mode: 'multiplayer', invite });
      return;
    }
    if(!(event.target instanceof HTMLFormElement))return;
    const form=event.target;
    if(form.dataset.adminProfileForm) {event.preventDefault();void submitAdminProfile(form);return;}
    if(form.matches('[data-local-character-form]')) {
      event.preventDefault();
      if(accounts.state==='unavailable'&&accounts.profile)return;
      const input=form.elements.namedItem('displayName');
      if(input instanceof HTMLInputElement) {
        const name=input.value.trim().slice(0,32);
        if(name) {const profile=LocalAccountStore.setDisplayName(name);if(accounts.state==='authenticated'&&accounts.profile){void accounts.action('/me',{displayName:name},'PATCH');}else {accounts.profile=profile;accounts.message='Name auf diesem Gerät gespeichert.';render();}}
      }
      return;
    }
    if(form.matches('[data-local-horse-form]')) {
      event.preventDefault();
      const input=form.elements.namedItem('horseName');
      if(input instanceof HTMLInputElement) {
        const horseName=input.value.trim().slice(0,32);
        if(horseName) {
          if(accounts.state==='unavailable'&&accounts.profile)return;
          accounts.message='';
          accounts.error='';
          try {
            if(!storage)throw new Error('storage_unavailable');
            storage.setItem('rdo-rpg:horse-name', horseName);
            accounts.message=`Pferdename „${horseName}“ in diesem Browser gespeichert.`;
          } catch {accounts.feedback('storage_unavailable');return;}
          render();
        }
      }
      return;
    }
    if(form.matches('[data-auth-modal-form]')) {
      event.preventDefault();
      const mode = form.getAttribute('data-auth-modal-form') || 'login';
      const data = new FormData(form);
      loginModalBusy = true;
      loginModalError = '';

      if (mode === 'login') {
        const identifier = String(data.get('identifier') ?? '').trim();
        const password = String(data.get('password') ?? '');
        const remember = data.get('remember') === 'on';
        if (!identifier || !password) { loginModalBusy = false; return; }
        render();
        try {
          const resData = await accounts.action('/auth/login', { identifier, password, remember });
          if (!resData?.profile) throw new Error(accounts.error || 'accounts_unavailable');
          if (accounts.state !== 'authenticated' || !accounts.profile) throw new Error(accounts.error || 'accounts_unavailable');
          isLoginModalOpen = false;
          loginModalBusy = false;
          loginModalError = '';
          render();
        } catch (err: any) {
          loginModalBusy = false;
          if (err.message === 'invalid_credentials') {
            loginModalError = 'Ungültige Anmeldedaten. Bitte überprüfe Benutzername/E-Mail und Passwort.';
          } else if (err.message === 'accounts_unavailable') {
            loginModalError = 'Der Authentifizierungsdienst ist derzeit nicht erreichbar.';
          } else if (err.message === 'rate_limited') {
            loginModalError = 'Zu viele Versuche. Bitte warte kurz.';
          } else if (err.message === 'account_banned') {
            loginModalError = 'Dieses Konto ist gesperrt.';
          } else {
            loginModalError = `Anmeldung fehlgeschlagen (${err.message || 'Fehler'}).`;
          }
          render();
        }
        return;
      }

      if (mode === 'register') {
        const displayName = String(data.get('displayName') ?? '').trim();
        const email = String(data.get('email') ?? '').trim();
        const password = String(data.get('password') ?? '');
        const confirmPassword = String(data.get('confirmPassword') ?? '');
        if (password !== confirmPassword) {
          loginModalBusy = false;
          loginModalError = 'Die Passwörter stimmen nicht überein.';
          render();
          return;
        }
        render();
        try {
          const resData = await accounts.action('/auth/register', { displayName, email, password, challengeToken: data.get('cf-turnstile-response') });
          loginModalBusy = false;
          if (!resData) throw new Error(accounts.error || 'registration_failed');
          isLoginModalOpen = false;
          if (resData.state === 'verification-required') open('register');
          else render();
        } catch (err: any) {
          loginModalBusy = false;
          loginModalError = err.message === 'mail_unavailable' ? 'Der E-Mail-Versand ist derzeit nicht verfügbar.' : err.message === 'accounts_unavailable'
            ? 'Der Authentifizierungsdienst ist derzeit nicht erreichbar.'
            : `Registrierung fehlgeschlagen (${err.message || 'Fehler'}).`;
          render();
        }
        return;
      }

      loginModalBusy = false;
      return;
    }
    if(!form.dataset.accountForm)return;
    event.preventDefault();if(accounts.busy)return;
    const data=new FormData(form),mode=form.dataset.accountForm;
    const values:Record<string,FormDataEntryValue>={};data.forEach((value,name)=>{values[name]=value;});
    if((mode==='register'||mode==='password-update'||mode==='verify')&&values.password!==values.confirmPassword){accounts.feedback('password_mismatch');return;}
    if(mode==='verify')void confirmVerification(String(values.password??''));
    else if(mode==='password-reset')void accountAction('/auth/password-reset',{email:values.email});
    else if(mode==='register')void accountAction('/auth/register',{...values,challengeToken:values['cf-turnstile-response']});
    else if(mode==='resend')void accountAction('/auth/resend',{email:values.email});
    else if(mode==='profile')void accountAction('/me',{displayName:values.displayName},false,'PATCH');
    else if(mode==='unlink')void accountAction('/discord/unlink',{password:values.password});
    else if(['login','password-update'].includes(mode??''))void accountAction('/auth/'+mode,{...values,remember:data.get('remember')==='on'});
  });
  listen(app,'contextmenu',event=>{if(event)event.preventDefault();},{capture:true});
  listen(app,'change',(event)=> {
    const pairForm = event.target instanceof Element ? event.target.closest<HTMLFormElement>('[data-pair-models]') : null;
    if (pairForm) { checkConflictFields(pairForm); return; }
    const target=event.target;
    if(!(target instanceof HTMLInputElement || target instanceof HTMLSelectElement)) return;
    const mode=target instanceof HTMLSelectElement?target.dataset.assignMode:undefined;
    if(mode && ['singleplayer','multiplayer','discord'].includes(mode)) {
      const owner=accounts.profile?.id;
      if(!canAccessAdmin()||adminBusy||!target.value)return;
      adminBusy=true;adminError='';render();
      void sessionClient.assign(mode as GameMode,target.value).then(()=>accounts.profile?.id===owner&&canAccessAdmin()?refreshAdminProfiles():undefined).catch(error=>{
        adminError=explainServiceError(error);
      }).finally(()=>{adminBusy=false;if(!disposed)render();});
      return;
    }
    if(target instanceof HTMLSelectElement && target.dataset.adminProfileSelect) {selectedProfileId=target.value;render();return;}
    const hudKey = target.dataset.hudSetting as keyof HudMinimapSettings | undefined;
    if (hudKey) {
      const val = target instanceof HTMLInputElement && target.type === 'checkbox'
        ? target.checked
        : ['opacity', 'size', 'zoomLevel'].includes(hudKey)
          ? Number(target.value)
          : target.value;
      const nextHud = normalizeHudMinimapSettings({ ...settings.hudMinimap, [hudKey]: val });
      settings = { ...settings, hudMinimap: nextHud };
      applySettings(); persist();
      const hudOutputs: Partial<Record<keyof HudMinimapSettings, [string, string]>> = {
        opacity: ['#hud-opacity-value', `${nextHud.opacity}%`],
        size: ['#hud-size-value', `${nextHud.size}%`],
        zoomLevel: ['#hud-zoom-value', `${nextHud.zoomLevel} m`],
      };
      const out = hudOutputs[hudKey];
      if (out) {
        const el = app.querySelector<HTMLOutputElement>(out[0]);
        if (el) el.value = out[1];
      }
      return;
    }
    const key=target.dataset.setting;
    if(key==='uiScale') settings=normalizeAppSettings({...settings,uiScale:Number(target.value)});
    else if(key==='pixelRatioCap') settings=normalizeAppSettings({...settings,pixelRatioCap:Number(target.value)});
    else if(key==='mouseSensitivity') settings=normalizeAppSettings({...settings,mouseSensitivity:Number(target.value)});
    else if(key==='scrollSensitivity') settings=normalizeAppSettings({...settings,scrollSensitivity:Number(target.value)});
    else if(key==='reducedMotion' && target instanceof HTMLInputElement) settings={...settings,reducedMotion:target.checked};
    else return;
    applySettings();persist();const outputs:{mouseSensitivity:string;scrollSensitivity:string;uiScale:string}={mouseSensitivity:'#app-mouse-value',scrollSensitivity:'#app-scroll-value',uiScale:'#app-scale-value'};const selector=outputs[key as keyof typeof outputs];if(selector){const output=app.querySelector<HTMLOutputElement>(selector);if(output)output.value=`${settings[key as keyof AppSettings]}%`;}
    if(target instanceof HTMLInputElement && target.type==='range') {
      const min=Number(target.min||0),max=Number(target.max||100);
      const pct=max>min?((Number(target.value)-min)/(max-min))*100:0;
      target.style.setProperty('--range-pct',`${pct}%`);
    }
  });
  listen(app,'error',(event)=> {
    if(event.target instanceof HTMLImageElement) event.target.hidden=true;
  },true);
  listen(window,'keydown',(event)=> {
    if(!(event instanceof KeyboardEvent) || event.key!=='Escape' || !isLoginModalOpen
      || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    event.stopPropagation();
    closeLoginModal();
  },true);
  listen(window,'keydown',(event)=> {
    const key=event as KeyboardEvent;
    if (screen === 'settings' && settingsPanel === 'shortcuts' && capturingShortcutId) {
      if (key.isComposing || key.ctrlKey || key.metaKey || key.altKey || key.key === 'Process') return;
      if (key.key === 'Shift' || key.key === 'Control' || key.key === 'Meta' || key.key === 'Alt' || key.key === 'AltGraph') return;
      key.preventDefault();
      key.stopPropagation();
      const actionId = capturingShortcutId;
      capturingShortcutId = null;
      if (key.key === 'Escape') {
        shortcutFeedback = { tone: 'ok', text: 'Tastenaufnahme abgebrochen.' };
        render();
        return;
      }
      const candidate = (key.key === 'Delete' || key.key === 'Backspace') ? null : normalizeShortcutEvent(key);
      if (candidate === undefined) {
        shortcutFeedback = { tone: 'error', text: 'Diese Taste wird nicht unterstützt. Bitte eine einzelne Taste oder F1–F12 wählen.' };
        render();
        return;
      }
      const check = validateShortcutBinding(actionId, candidate, settings.shortcutOverrides);
      if (!check.ok || check.binding === undefined) {
        shortcutFeedback = { tone: 'error', text: check.reason ?? 'Taste konnte nicht übernommen werden.' };
        render();
        return;
      }
      const nextOverrides = { ...settings.shortcutOverrides, [actionId]: check.binding };
      settings = {
        ...settings,
        shortcutOverrides: nextOverrides,
        hudMinimap: {
          ...settings.hudMinimap,
          shortcuts: syncHudShortcutsFromOverrides(nextOverrides),
        },
      };
      shortcutFeedback = check.warning
        ? { tone: 'warn', text: `Gespeichert. ${check.warning}` }
        : { tone: 'ok', text: check.binding === null ? 'Belegung aufgehoben.' : `Taste „${formatShortcutLabel(check.binding)}“ gespeichert.` };
      applySettings();persist();render();
      return;
    }
    if(key.isComposing || key.ctrlKey || key.metaKey || key.altKey || key.key==='Process') return;
    if(key.key===FOOT_KEYS.menu && !key.repeat) {
      key.preventDefault();
      if(controller.state==='loading') controller.leave();
      else if(screen==='settings' && fixedKeysOpen) {fixedKeysOpen=false;nextFocusAction='toggle-fixed-keys';render();}
      else if(screen==='settings' && settingsPanel==='shortcuts') {settingsPanel='general';shortcutFeedback=null;nextFocusAction='open-shortcuts';render();}
      else if(screen==='spawn') {nextFocusAction='start';open('modes');}
      else if(screen==='game') {if(!controller.closeInteractionMenu()) controller.pause();}
      else if(screen==='system' && !pairNetworkStatus) controller.resume();
      else if(screen!=='directory') goBack();
    }
    if(key.key==='Tab' && (isLoginModalOpen || (controller.hasSession && screen!=='game'))) {
      const focusRoot=isLoginModalOpen ? overlay.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]') : overlay;
      if(!focusRoot)return;
      const focusable=Array.from(focusRoot.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),a[href],iframe')).filter(n=>n.getClientRects().length);
      if(!focusable.length) {if(isLoginModalOpen){key.preventDefault();focusRoot.focus();}return;}
      const first=focusable[0],last=focusable[focusable.length-1],active=document.activeElement;
      if(key.shiftKey && (active===first || !focusRoot.contains(active))) {key.preventDefault();last.focus();}
      else if(!key.shiftKey && (active===last || !focusRoot.contains(active))) {key.preventDefault();first.focus();}
    }
  });
  const api={getState:()=>({screen,sessionState:controller.state,inputCaptured:controller.inputCaptured,settings:{...settings},persisted,recovering:controller.recovering}),showScreen:open};
  if(import.meta.env.DEV) window.__rdoAppConcept=api;
  try{
    const query=new URLSearchParams(location.search),view=query.get('account');
    if(view==='profile'||view==='login')screen=view==='profile'?'character':'login';
    const fragment=new URLSearchParams(location.hash.slice(1));
    const tokenHash=fragment.get('token_hash')??query.get('token_hash'),type=fragment.get('type')??query.get('type');
    if(tokenHash&&(type==='email'||type==='recovery')){verification={tokenHash,type};screen='verify';}
    if(query.get('auth_error')){accounts.error='auth_cancelled';screen='login';}

    const queryScreen=query.get('screen');
    const queryAssetId=query.get('assetId');
    const queryNodeId=query.get('nodeId');
    if(queryAssetId) {
      activeAssetId=queryAssetId;
    }
    if(queryNodeId) {
      activeNodeId=queryNodeId;
    }
    if(queryScreen) {
      if(queryScreen.startsWith('admin')) {
        pendingAdminScreen=queryScreen;
      } else {
        screen=queryScreen;
      }
    }

    if(view||tokenHash){for(const name of ['account','token_hash','type','auth_error'])query.delete(name);const cleanUrl=new URL(location.href);cleanUrl.search=query.toString();if(fragment.has('token_hash'))cleanUrl.hash='';history.replaceState(null,'',cleanUrl.href);}
  }catch{/* A blocked History API does not prevent opening the menu. */}
  let lastAccountIdentity: string | null = accounts.state==='authenticated'?accounts.profile?.id??null:null;
  const unsubscribeUserSession=UserSessionStore.subscribe(()=>{
    if(disposed)return;
    const identity=accounts.state==='authenticated'?accounts.profile?.id??null:null;
    if(identity!==lastAccountIdentity){
      lastAccountIdentity=identity;soloSaves=[];soloProfile=undefined;soloLoadKey='';adminProfiles=[];adminDefaults=undefined;adminLoadKey='';dashboardOrigin='';adsAllowed=false;
    }
    if(controller.hasSession&&identity!==activeSessionOwnerId){
      controller.leave();activeSave=undefined;pendingCreateRequest=undefined;pendingUpdateRequest=undefined;activeSessionOwnerId=null;
      saveMessage='Das Konto hat sich geändert. Die vorherige Sitzung wurde beendet.';
    }
    render();
  });  applySettings();render();void accounts.load();
  return ()=> {
    if(disposed) return;
    disposed=true;stopRegistrationChallenge?.();unsubscribeUserSession();stopEditorAssetCatalog?.();stopModelSelectors?.();stopAssetManager?.();stopLogicConsole?.();stopWorldEditorViewport?.();accounts.dispose();verification=null;cleanup.forEach(stop=>stop());controller.leave();app.remove();
    if(window.__rdoAppConcept===api) delete window.__rdoAppConcept;
  };
}

export {startAppShell as startAppConcept};

declare global {interface Window {__rdoAppConcept?: {getState(): {screen:string;sessionState:string;inputCaptured:boolean;settings:AppSettings;persisted:boolean;recovering:boolean};showScreen(screen:string):void};}}
