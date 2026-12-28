export type ShortcutScope =
  | 'global'
  | 'world'
  | 'vehicle'
  | 'tactical-briefing'
  | 'editor'
  | 'dev'
  | `minigame:${string}`;

export interface ShortcutGroupDefinition {
  id: string;
  label: string;
  description: string;
  scope: ShortcutScope;
  editable: boolean;
  order: number;
}

export interface ShortcutBinding {
  /** Normalized match/display key token (e.g. 'm', 'k', 'v', '´', 'space', 'f2') */
  key: string;
  /** Optional physical KeyboardEvent.code (important for DE dead keys like ´ -> 'Equal') */
  code?: string;
}

export interface ShortcutActionDefinition {
  id: string;
  groupId: string;
  label: string;
  description: string;
  scope: ShortcutScope;
  defaultBinding: ShortcutBinding;
  /** Alternate built-in trigger key shown as reference (e.g. '=' for '+', 'Home' for '0') */
  alternateKeys?: readonly string[];
  /** Fixed core keys cannot be rebound or stolen by other actions */
  fixed: boolean;
  allowUnbind: boolean;
  /** Optional source file or game label shown in reference groups */
  source: string;
  /** Optional badge label for grouped read-only items (e.g. minigame name) */
  badge?: string;
  /** Optional hint (e.g. German keyboard AltGr warning) */
  hint?: string;
}

export type ShortcutOverrides = Record<string, ShortcutBinding | null>;

export interface ShortcutConflict {
  actionA: string;
  actionB: string;
  key: string;
  scopeA: ShortcutScope;
  scopeB: ShortcutScope;
  reason: string;
}

export interface ShortcutValidationResult {
  ok: boolean;
  binding?: ShortcutBinding | null;
  reason?: string;
  warning?: string;
  conflictWith?: string;
}

export const SHORTCUT_GROUPS: readonly ShortcutGroupDefinition[] = [
  {
    id: 'fixed',
    label: 'Feste Spieltasten',
    description: 'Vom Spiel fest reservierte Grundtasten. Diese können nicht überschrieben werden.',
    scope: 'global',
    editable: false,
    order: 0,
  },
  {
    id: 'tactical-map',
    label: 'Taktikkarte & HUD',
    description: 'Öffnen der 3D-Taktikkarte sowie Steuerung und Zoom der optionalen HUD-Minikarte.',
    scope: 'global',
    editable: true,
    order: 1,
  },
  {
    id: 'world',
    label: 'Welt & Interaktionen',
    description: 'Steuerung zu Fuß und zu Pferd in Valentine.',
    scope: 'world',
    editable: true,
    order: 2,
  },
  {
    id: 'vehicle',
    label: 'Fahrzeug (Mazda)',
    description: 'Tasten im Fahrzeugmodus. Gilt nur während der Fahrt.',
    scope: 'vehicle',
    editable: true,
    order: 3,
  },
  {
    id: 'tactical-briefing',
    label: 'Taktikkarte Briefing (Overlay)',
    description: 'Nur aktiv, während die Vollbild-Taktikkarte geöffnet ist.',
    scope: 'tactical-briefing',
    editable: false,
    order: 4,
  },
  {
    id: 'editor',
    label: 'World-Editor & Asset-Manager',
    description: 'Nur in den Admin-Editoren aktiv.',
    scope: 'editor',
    editable: false,
    order: 5,
  },
  {
    id: 'minigames',
    label: 'Minigames',
    description: 'Nur innerhalb des jeweiligen Minigame-Dialogs aktiv.',
    scope: 'minigame:reference',
    editable: false,
    order: 6,
  },
  {
    id: 'dev',
    label: 'Entwicklung & Debug',
    description: 'Nur in Entwicklungs- und Inspektionsansichten aktiv.',
    scope: 'dev',
    editable: false,
    order: 7,
  },
] as const;

export const SHORTCUT_DEFINITIONS: readonly ShortcutActionDefinition[] = [
  // --- Fixed Core Game Keys ---
  {
    id: 'core.forward',
    groupId: 'fixed',
    label: 'Vorwärts',
    description: 'Nach oben relativ zur Kamera laufen bzw. antreiben.',
    scope: 'global',
    defaultBinding: { key: 'w' },
    fixed: true,
    allowUnbind: false,
    source: 'FootControls.ts',
  },
  {
    id: 'core.left',
    groupId: 'fixed',
    label: 'Links',
    description: 'Nach links bewegen bzw. lenken.',
    scope: 'global',
    defaultBinding: { key: 'a' },
    fixed: true,
    allowUnbind: false,
    source: 'FootControls.ts',
  },
  {
    id: 'core.backward',
    groupId: 'fixed',
    label: 'Rückwärts',
    description: 'Nach unten relativ zur Kamera laufen bzw. bremsen.',
    scope: 'global',
    defaultBinding: { key: 's' },
    fixed: true,
    allowUnbind: false,
    source: 'FootControls.ts',
  },
  {
    id: 'core.right',
    groupId: 'fixed',
    label: 'Rechts',
    description: 'Nach rechts bewegen bzw. lenken.',
    scope: 'global',
    defaultBinding: { key: 'd' },
    fixed: true,
    allowUnbind: false,
    source: 'FootControls.ts',
  },
  {
    id: 'core.space',
    groupId: 'fixed',
    label: 'Leertaste',
    description: 'Standard-Aktion in Minigames (Werfen, Galopp, Austeilen, Springen).',
    scope: 'global',
    defaultBinding: { key: 'space', code: 'Space' },
    fixed: true,
    allowUnbind: false,
    source: 'Minigames / Core',
  },
  {
    id: 'core.shift',
    groupId: 'fixed',
    label: 'Rennen (Shift)',
    description: 'Gedrückt halten, um draußen zu rennen. Innen und an Treppen gehst du.',
    scope: 'global',
    defaultBinding: { key: 'shift' },
    fixed: true,
    allowUnbind: false,
    source: 'FootControls.ts',
  },
  {
    id: 'core.escape',
    groupId: 'fixed',
    label: 'Menü / Zurück',
    description: 'Menü öffnen, Dialoge schließen oder zur vorherigen Ansicht zurückkehren.',
    scope: 'global',
    defaultBinding: { key: 'escape', code: 'Escape' },
    fixed: true,
    allowUnbind: false,
    source: 'AppShell.ts / FootControls.ts',
  },
  {
    id: 'core.tab',
    groupId: 'fixed',
    label: 'Fokus-Navigation',
    description: 'Wechselt den Tastaturfokus innerhalb von Menüs und Dialogen (oder Scoreboard).',
    scope: 'global',
    defaultBinding: { key: 'tab', code: 'Tab' },
    fixed: true,
    allowUnbind: false,
    source: 'AppShell.ts / Quake',
  },
  {
    id: 'core.enter',
    groupId: 'fixed',
    label: 'Bestätigen',
    description: 'Aktiviert fokussierte Schaltflächen und Formulare.',
    scope: 'global',
    defaultBinding: { key: 'enter', code: 'Enter' },
    fixed: true,
    allowUnbind: false,
    source: 'Core UI',
  },
  {
    id: 'core.arrowUp',
    groupId: 'fixed',
    label: 'Pfeil hoch',
    description: 'Navigation, Zielen oder Kartenverschiebung nach oben.',
    scope: 'global',
    defaultBinding: { key: 'arrowup', code: 'ArrowUp' },
    fixed: true,
    allowUnbind: false,
    source: 'TacticalMap / Minigames',
  },
  {
    id: 'core.arrowDown',
    groupId: 'fixed',
    label: 'Pfeil runter',
    description: 'Navigation, Zielen oder Kartenverschiebung nach unten.',
    scope: 'global',
    defaultBinding: { key: 'arrowdown', code: 'ArrowDown' },
    fixed: true,
    allowUnbind: false,
    source: 'TacticalMap / Minigames',
  },
  {
    id: 'core.arrowLeft',
    groupId: 'fixed',
    label: 'Pfeil links',
    description: 'Navigation, Zielen oder Kartenverschiebung nach links.',
    scope: 'global',
    defaultBinding: { key: 'arrowleft', code: 'ArrowLeft' },
    fixed: true,
    allowUnbind: false,
    source: 'TacticalMap / Minigames',
  },
  {
    id: 'core.arrowRight',
    groupId: 'fixed',
    label: 'Pfeil rechts',
    description: 'Navigation, Zielen oder Kartenverschiebung nach rechts.',
    scope: 'global',
    defaultBinding: { key: 'arrowright', code: 'ArrowRight' },
    fixed: true,
    allowUnbind: false,
    source: 'TacticalMap / Minigames',
  },

  // --- Tactical Map & HUD (RDO-100 defaults preserved) ---
  {
    id: 'tactical.openBriefing',
    groupId: 'tactical-map',
    label: 'Taktikkarte öffnen/schließen',
    description: 'Öffnet oder schließt die schräg-isometrische 3D-Taktikkarte.',
    scope: 'global',
    defaultBinding: { key: 'm' },
    fixed: false,
    allowUnbind: true,
    source: 'RDO-99 / RDO-100',
  },
  {
    id: 'tactical.toggleHud',
    groupId: 'tactical-map',
    label: 'HUD-Minikarte an/aus',
    description: 'Blendet die optionale HUD-Minikarte ein oder aus.',
    scope: 'global',
    defaultBinding: { key: 'k' },
    fixed: false,
    allowUnbind: true,
    source: 'RDO-100',
  },
  {
    id: 'tactical.cycleHudDisplay',
    groupId: 'tactical-map',
    label: 'HUD-Ansicht wechseln',
    description: 'Schaltet zwischen Minimal, Navigation und Vollständig um.',
    scope: 'global',
    defaultBinding: { key: 'v' },
    fixed: false,
    allowUnbind: true,
    source: 'RDO-100',
  },
  {
    id: 'tactical.hudZoomIn',
    groupId: 'tactical-map',
    label: 'HUD heranzoomen',
    description: 'Verringert den Kartenausschnitt der HUD-Minikarte.',
    scope: 'global',
    defaultBinding: { key: ']' },
    fixed: false,
    allowUnbind: true,
    source: 'RDO-100',
    hint: 'Auf DE-QWERTZ nutzt „]“ AltGr — bei Bedarf auf eine freie Taste umlegen.',
  },
  {
    id: 'tactical.hudZoomOut',
    groupId: 'tactical-map',
    label: 'HUD herauszoomen',
    description: 'Vergrößert den Kartenausschnitt der HUD-Minikarte.',
    scope: 'global',
    defaultBinding: { key: '[' },
    fixed: false,
    allowUnbind: true,
    source: 'RDO-100',
    hint: 'Auf DE-QWERTZ nutzt „[“ AltGr — bei Bedarf auf eine freie Taste umlegen.',
  },

  // --- World & Interactions ---
  {
    id: 'world.interact',
    groupId: 'world',
    label: 'Interaktion / Reiten',
    description: 'Mit Figuren, Gegenständen und Spielorten interagieren oder auf-/absteigen.',
    scope: 'world',
    defaultBinding: { key: 'f' },
    fixed: false,
    allowUnbind: false,
    source: 'FootControls.ts (Linear-Workflow)',
  },
  {
    id: 'world.callMount',
    groupId: 'world',
    label: 'Pferd rufen',
    description: 'Ruft das eigene Pferd im Freien herbei.',
    scope: 'world',
    defaultBinding: { key: 'h' },
    fixed: false,
    allowUnbind: true,
    source: 'FootControls.ts',
  },
  {
    id: 'world.rotateLeft',
    groupId: 'world',
    label: 'Kamera links drehen',
    description: 'Dreht die Weltkamera nach links um deine Figur.',
    scope: 'world',
    defaultBinding: { key: 'q' },
    fixed: false,
    allowUnbind: true,
    source: 'FootControls.ts',
  },
  {
    id: 'world.rotateRight',
    groupId: 'world',
    label: 'Kamera rechts drehen',
    description: 'Dreht die Weltkamera nach rechts um deine Figur.',
    scope: 'world',
    defaultBinding: { key: 'e' },
    fixed: false,
    allowUnbind: true,
    source: 'FootControls.ts',
  },
  {
    id: 'world.zoomIn',
    groupId: 'world',
    label: 'Kamera heranzoomen',
    description: 'Zoomt die Weltkamera näher heran (alternativ Mausrad).',
    scope: 'world',
    defaultBinding: { key: '+' },
    alternateKeys: ['='],
    fixed: false,
    allowUnbind: true,
    source: 'FootControls.ts',
  },
  {
    id: 'world.zoomOut',
    groupId: 'world',
    label: 'Kamera herauszoomen',
    description: 'Zoomt die Weltkamera weiter heraus (alternativ Mausrad).',
    scope: 'world',
    defaultBinding: { key: '-' },
    fixed: false,
    allowUnbind: true,
    source: 'FootControls.ts',
  },
  {
    id: 'world.resetView',
    groupId: 'world',
    label: 'Ansicht zurücksetzen',
    description: 'Setzt Kameradrehung und Zoom auf den Standard zurück.',
    scope: 'world',
    defaultBinding: { key: '0' },
    alternateKeys: ['home'],
    fixed: false,
    allowUnbind: true,
    source: 'FootControls.ts',
  },

  // --- Vehicle (Mazda) ---
  {
    id: 'vehicle.horn',
    groupId: 'vehicle',
    label: 'Hupe',
    description: 'Betätigt die Fahrzeughupe.',
    scope: 'vehicle',
    defaultBinding: { key: 'h' },
    fixed: false,
    allowUnbind: true,
    source: 'ValentineRuntime.ts',
  },
  {
    id: 'vehicle.headlights',
    groupId: 'vehicle',
    label: 'Scheinwerfer',
    description: 'Schaltet die Scheinwerfer ein oder aus.',
    scope: 'vehicle',
    defaultBinding: { key: 'r' },
    fixed: false,
    allowUnbind: true,
    source: 'ValentineRuntime.ts',
  },
  {
    id: 'vehicle.radioNext',
    groupId: 'vehicle',
    label: 'Nächster Radiosender',
    description: 'Wechselt im Fahrzeug zum nächsten Radiosender.',
    scope: 'vehicle',
    defaultBinding: { key: 'j' },
    fixed: false,
    allowUnbind: true,
    source: 'ValentineRuntime.ts (von M verlegt)',
  },
  {
    id: 'vehicle.camOverhead',
    groupId: 'vehicle',
    label: 'Overhead-Kamera',
    description: 'Wechselt in die Draufsicht-Fahrzeugkamera.',
    scope: 'vehicle',
    defaultBinding: { key: 'u' },
    fixed: false,
    allowUnbind: true,
    source: 'ValentineRuntime.ts (von V verlegt)',
  },
  {
    id: 'vehicle.camChase',
    groupId: 'vehicle',
    label: 'Verfolger-Kamera',
    description: 'Wechselt in die Chase-Fahrzeugkamera.',
    scope: 'vehicle',
    defaultBinding: { key: 'c' },
    fixed: false,
    allowUnbind: true,
    source: 'ValentineRuntime.ts',
  },
  {
    id: 'vehicle.escort',
    groupId: 'vehicle',
    label: 'Escort-Aktion',
    description: 'Löst die Kontextaktion im Fahrzeug aus.',
    scope: 'vehicle',
    defaultBinding: { key: 'g' },
    fixed: false,
    allowUnbind: true,
    source: 'ValentineRuntime.ts',
  },
  {
    id: 'vehicle.exit',
    groupId: 'vehicle',
    label: 'Fahrzeug verlassen',
    description: 'Steigt aus dem Fahrzeug aus (alternativ Escape).',
    scope: 'vehicle',
    defaultBinding: { key: 'f' },
    fixed: false,
    allowUnbind: false,
    source: 'ValentineRuntime.ts',
  },

  // --- Tactical Briefing Overlay (Read-only reference) ---
  {
    id: 'briefing.resetView',
    groupId: 'tactical-briefing',
    label: 'Kartenansicht zurücksetzen',
    description: 'Setzt Neigung, Drehung und Ausschnitt der 3D-Taktikkarte zurück.',
    scope: 'tactical-briefing',
    defaultBinding: { key: 'n' },
    fixed: false,
    allowUnbind: false,
    source: 'TacticalMapView.ts',
  },
  {
    id: 'briefing.routeCentre',
    groupId: 'tactical-briefing',
    label: 'Route zum Zentrum',
    description: 'Plant eine Route zum aktuellen Kartenzentrum.',
    scope: 'tactical-briefing',
    defaultBinding: { key: 'r' },
    fixed: false,
    allowUnbind: false,
    source: 'TacticalMapView.ts',
  },
  {
    id: 'briefing.clearRoute',
    groupId: 'tactical-briefing',
    label: 'Route löschen',
    description: 'Entfernt die aktive Zielroute.',
    scope: 'tactical-briefing',
    defaultBinding: { key: 'delete', code: 'Delete' },
    fixed: false,
    allowUnbind: false,
    source: 'TacticalMapView.ts',
  },
  {
    id: 'briefing.orbitLeft',
    groupId: 'tactical-briefing',
    label: 'Karte links drehen',
    description: 'Dreht die Briefing-Karte gegen den Uhrzeigersinn.',
    scope: 'tactical-briefing',
    defaultBinding: { key: 'q' },
    fixed: false,
    allowUnbind: false,
    source: 'TacticalMapView.ts',
  },
  {
    id: 'briefing.orbitRight',
    groupId: 'tactical-briefing',
    label: 'Karte rechts drehen',
    description: 'Dreht die Briefing-Karte im Uhrzeigersinn.',
    scope: 'tactical-briefing',
    defaultBinding: { key: 'e' },
    fixed: false,
    allowUnbind: false,
    source: 'TacticalMapView.ts',
  },
  {
    id: 'briefing.zoomIn',
    groupId: 'tactical-briefing',
    label: 'Heranzoomen',
    description: 'Vergrößert die Briefing-Karte.',
    scope: 'tactical-briefing',
    defaultBinding: { key: '+' },
    alternateKeys: ['='],
    fixed: false,
    allowUnbind: false,
    source: 'TacticalMapView.ts',
  },
  {
    id: 'briefing.zoomOut',
    groupId: 'tactical-briefing',
    label: 'Herauszoomen',
    description: 'Verkleinert die Briefing-Karte.',
    scope: 'tactical-briefing',
    defaultBinding: { key: '-' },
    fixed: false,
    allowUnbind: false,
    source: 'TacticalMapView.ts',
  },

  // --- Editor & Asset Manager (Read-only reference) ---
  {
    id: 'editor.undo',
    groupId: 'editor',
    label: 'Rückgängig',
    description: 'Macht den letzten Editor-Schritt rückgängig.',
    scope: 'editor',
    defaultBinding: { key: 'ctrl+z' },
    fixed: false,
    allowUnbind: false,
    source: 'WorldEditorApp.ts',
  },
  {
    id: 'editor.redo',
    groupId: 'editor',
    label: 'Wiederherstellen',
    description: 'Wiederholt den rückgängig gemachten Schritt.',
    scope: 'editor',
    defaultBinding: { key: 'ctrl+y' },
    alternateKeys: ['ctrl+shift+z'],
    fixed: false,
    allowUnbind: false,
    source: 'WorldEditorApp.ts',
  },
  {
    id: 'editor.save',
    groupId: 'editor',
    label: 'Entwurf speichern',
    description: 'Speichert den aktuellen World-Editor-Entwurf.',
    scope: 'editor',
    defaultBinding: { key: 'ctrl+s' },
    fixed: false,
    allowUnbind: false,
    source: 'WorldEditorApp.ts',
  },
  {
    id: 'editor.delete',
    groupId: 'editor',
    label: 'Auswahl löschen',
    description: 'Entfernt das ausgewählte Objekt.',
    scope: 'editor',
    defaultBinding: { key: 'delete', code: 'Delete' },
    alternateKeys: ['backspace'],
    fixed: false,
    allowUnbind: false,
    source: 'EditorInputStack.ts',
  },
  {
    id: 'editor.help',
    groupId: 'editor',
    label: 'Hilfe-Overlay',
    description: 'Öffnet oder schließt die Editor-Tastenhilfe.',
    scope: 'editor',
    defaultBinding: { key: 'h' },
    alternateKeys: ['?'],
    fixed: false,
    allowUnbind: false,
    source: 'EditorInputStack.ts',
  },
  {
    id: 'editor.focus',
    groupId: 'editor',
    label: 'Auswahl fokussieren',
    description: 'Zentriert die Kamera auf das ausgewählte Objekt.',
    scope: 'editor',
    defaultBinding: { key: 'f' },
    fixed: false,
    allowUnbind: false,
    source: 'EditorInputStack.ts',
  },
  {
    id: 'editor.rotateMode',
    groupId: 'editor',
    label: 'Drehmodus / Kamera-Reset',
    description: 'Wechselt den Drehmodus (oder setzt die Asset-Vorschaukamera zurück).',
    scope: 'editor',
    defaultBinding: { key: 'r' },
    fixed: false,
    allowUnbind: false,
    source: 'EditorInputStack.ts / AssetFullscreenViewer.ts',
  },

  // --- Minigames (Read-only reference) ---
  {
    id: 'minigame.quake.weapons',
    groupId: 'minigames',
    label: 'Waffenwahl',
    description: 'Wählt die Waffe 1 bis 6.',
    scope: 'minigame:quake-valentine',
    defaultBinding: { key: '1–6' },
    fixed: false,
    allowUnbind: false,
    badge: 'Quake Valentine',
    source: 'quake-valentine/definition.ts',
  },
  {
    id: 'minigame.quake.start',
    groupId: 'minigames',
    label: 'Match starten',
    description: 'Startet den Countdown in der Aufwärmphase.',
    scope: 'minigame:quake-valentine',
    defaultBinding: { key: 'f3', code: 'F3' },
    fixed: false,
    allowUnbind: false,
    badge: 'Quake Valentine',
    source: 'quake-valentine/definition.ts',
  },
  {
    id: 'minigame.race.bag',
    groupId: 'minigames',
    label: 'Satteltasche',
    description: 'Nutzt ein Item aus der Satteltasche.',
    scope: 'minigame:horse-race',
    defaultBinding: { key: 'e' },
    fixed: false,
    allowUnbind: false,
    badge: 'Pferderennen',
    source: 'horse-race/definition.ts',
  },
  {
    id: 'minigame.race.pause',
    groupId: 'minigames',
    label: 'Pause',
    description: 'Pausiert das lokale Pferderennen.',
    scope: 'minigame:horse-race',
    defaultBinding: { key: 'p' },
    fixed: false,
    allowUnbind: false,
    badge: 'Pferderennen',
    source: 'horse-race/definition.ts',
  },
  {
    id: 'minigame.blackjack.hit',
    groupId: 'minigames',
    label: 'Karte ziehen',
    description: 'Zieht eine weitere Karte (Leertaste teilt aus).',
    scope: 'minigame:blackjack',
    defaultBinding: { key: 'h' },
    fixed: false,
    allowUnbind: false,
    badge: 'Blackjack',
    source: 'valentine-blackjack-table.json',
  },
  {
    id: 'minigame.blackjack.stand',
    groupId: 'minigames',
    label: 'Halten',
    description: 'Beendet den eigenen Zug.',
    scope: 'minigame:blackjack',
    defaultBinding: { key: 's' },
    fixed: false,
    allowUnbind: false,
    badge: 'Blackjack',
    source: 'valentine-blackjack-table.json',
  },
  {
    id: 'minigame.golf.scout',
    groupId: 'minigames',
    label: 'Scout-Kamera',
    description: 'Wechselt zur Übersichtskamera (Loch-Reset mit R).',
    scope: 'minigame:mini-golf',
    defaultBinding: { key: 'z' },
    alternateKeys: ['c'],
    fixed: false,
    allowUnbind: false,
    badge: 'Cross Golf',
    source: 'golf.html',
  },

  // --- Dev / Debug (Read-only reference) ---
  {
    id: 'dev.inspectorToggle',
    groupId: 'dev',
    label: 'Debug-Ansicht umschalten',
    description: 'Blendet Debug-Ebenen im MapInspector ein oder aus.',
    scope: 'dev',
    defaultBinding: { key: 'f2', code: 'F2' },
    fixed: false,
    allowUnbind: false,
    source: 'MapInspector.ts',
  },
  {
    id: 'dev.inspectorFit',
    groupId: 'dev',
    label: 'Ansicht einpassen',
    description: 'Passt den MapInspector-Ausschnitt an die Karte an.',
    scope: 'dev',
    defaultBinding: { key: '0' },
    fixed: false,
    allowUnbind: false,
    source: 'MapInspector.ts',
  },
  {
    id: 'dev.inspectorZoomIn',
    groupId: 'dev',
    label: 'Inspektor heranzoomen',
    description: 'Vergrößert die MapInspector-Ansicht.',
    scope: 'dev',
    defaultBinding: { key: '+' },
    fixed: false,
    allowUnbind: false,
    source: 'MapInspector.ts',
  },
  {
    id: 'dev.inspectorZoomOut',
    groupId: 'dev',
    label: 'Inspektor herauszoomen',
    description: 'Verkleinert die MapInspector-Ansicht.',
    scope: 'dev',
    defaultBinding: { key: '-' },
    fixed: false,
    allowUnbind: false,
    source: 'MapInspector.ts',
  },
] as const;

const DE_ALTGR_KEYS = new Set(['[', ']', '{', '}', '\\', '@', '€', '|', '~']);

const FIXED_KEY_SET = new Set(
  SHORTCUT_DEFINITIONS.filter(d => d.fixed).map(d => d.defaultBinding.key.toLowerCase()),
);

export function getShortcutDefinition(actionId: string): ShortcutActionDefinition | undefined {
  return SHORTCUT_DEFINITIONS.find(def => def.id === actionId);
}

export function getShortcutGroup(groupId: string): ShortcutGroupDefinition | undefined {
  return SHORTCUT_GROUPS.find(group => group.id === groupId);
}

export function scopesOverlap(a: ShortcutScope, b: ShortcutScope): boolean {
  if (a === b) return true;
  if (a === 'global' && (b === 'world' || b === 'vehicle')) return true;
  if (b === 'global' && (a === 'world' || a === 'vehicle')) return true;
  return false;
}

export function normalizeShortcutKeyToken(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim().toLowerCase();
  if (trimmed === '') return '';
  if (trimmed === ' ') return 'space';
  if (trimmed === 'esc') return 'escape';
  if (trimmed === 'del') return 'delete';
  if (trimmed === 'pos1') return 'home';
  if (trimmed === 'leertaste') return 'space';
  if (trimmed === '−') return '-';
  if (
    trimmed.length === 1 ||
    /^f([1-9]|1[0-2])$/.test(trimmed) ||
    ['space', 'shift', 'escape', 'tab', 'enter', 'delete', 'backspace', 'home', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'pageup', 'pagedown'].includes(trimmed)
  ) {
    return trimmed;
  }
  return undefined;
}

/**
 * Normalizes a KeyboardEvent into a ShortcutBinding, handling German QWERTZ dead keys
 * (for example acute accent ´ arrives as key='Dead' with code='Equal').
 */
export function normalizeShortcutEvent(event: Pick<KeyboardEvent, 'key' | 'code'>): ShortcutBinding | undefined {
  if (!event || typeof event.key !== 'string') return undefined;
  if (event.key === 'Dead') {
    if (event.code === 'Equal') return { key: '´', code: 'Equal' };
    if (event.code === 'Backquote') return { key: '^', code: 'Backquote' };
    return undefined;
  }
  const token = normalizeShortcutKeyToken(event.key);
  if (!token) return undefined;
  if (token === '´' || token === 'space' || token === 'escape' || token === 'tab' || token === 'enter' || token === 'delete' || token.startsWith('arrow') || /^f([1-9]|1[0-2])$/.test(token)) {
    return { key: token, ...(event.code ? { code: event.code } : {}) };
  }
  return { key: token };
}

export function formatShortcutLabel(binding: ShortcutBinding | null | undefined): string {
  if (!binding || !binding.key) return '—';
  const k = binding.key.toLowerCase();
  switch (k) {
    case 'space': return 'Leertaste';
    case 'shift': return 'Shift';
    case 'escape': return 'Esc';
    case 'tab': return 'Tab';
    case 'enter': return 'Enter';
    case 'delete': return 'Entf';
    case 'backspace': return 'Rück';
    case 'home': return 'Pos1';
    case 'pageup': return 'Bild ↑';
    case 'pagedown': return 'Bild ↓';
    case 'arrowup': return '↑';
    case 'arrowdown': return '↓';
    case 'arrowleft': return '←';
    case 'arrowright': return '→';
    case '-': return '−';
    case 'ctrl+z': return 'Strg+Z';
    case 'ctrl+y': return 'Strg+Y';
    case 'ctrl+s': return 'Strg+S';
    case 'ctrl+shift+z': return 'Strg+Umschalt+Z';
    default: return binding.key.length === 1 ? binding.key.toUpperCase() : binding.key;
  }
}

export function matchesShortcut(
  event: Pick<KeyboardEvent, 'key' | 'code'>,
  binding: ShortcutBinding | null | undefined,
): boolean {
  if (!binding || !binding.key || !event || typeof event.key !== 'string') return false;
  if (event.key === 'Dead' && binding.code && event.code === binding.code) return true;
  if (binding.key === '´' && binding.code && event.code === binding.code) return true;
  const eventToken = normalizeShortcutKeyToken(event.key);
  const bindingToken = normalizeShortcutKeyToken(binding.key) ?? binding.key.toLowerCase();
  if (eventToken && eventToken === bindingToken) return true;
  return Boolean(binding.code && event.code === binding.code && event.key.length !== 1);
}

export function resolveEffectiveBindings(
  overrides: ShortcutOverrides = {},
  definitions: readonly ShortcutActionDefinition[] = SHORTCUT_DEFINITIONS,
): Record<string, ShortcutBinding | null> {
  const resolved: Record<string, ShortcutBinding | null> = {};
  for (const def of definitions) {
    if (def.fixed || !Object.prototype.hasOwnProperty.call(overrides, def.id)) {
      resolved[def.id] = { ...def.defaultBinding };
      continue;
    }
    const candidate = overrides[def.id];
    if (candidate === null && def.allowUnbind) {
      resolved[def.id] = null;
      continue;
    }
    if (candidate && typeof candidate.key === 'string') {
      const normalized = normalizeShortcutKeyToken(candidate.key);
      if (normalized && !FIXED_KEY_SET.has(normalized)) {
        resolved[def.id] = candidate.code ? { key: normalized, code: candidate.code } : { key: normalized };
        continue;
      }
    }
    resolved[def.id] = { ...def.defaultBinding };
  }
  return resolved;
}

export function validateShortcutBinding(
  actionId: string,
  candidate: ShortcutBinding | string | null,
  overrides: ShortcutOverrides = {},
  definitions: readonly ShortcutActionDefinition[] = SHORTCUT_DEFINITIONS,
): ShortcutValidationResult {
  const target = definitions.find(d => d.id === actionId);
  if (!target) {
    return { ok: false, reason: `Unbekannte Shortcut-Aktion: ${actionId}` };
  }
  if (target.fixed) {
    return { ok: false, reason: `„${target.label}“ ist eine feste Spieltaste und kann nicht geändert werden.` };
  }
  if (candidate === null || (typeof candidate === 'string' && candidate.trim() === '')) {
    if (!target.allowUnbind) {
      return { ok: false, reason: `„${target.label}“ benötigt eine Taste und kann nicht geleert werden.` };
    }
    return { ok: true, binding: null };
  }

  const normalizedKey = normalizeShortcutKeyToken(typeof candidate === 'string' ? candidate : candidate.key);
  if (!normalizedKey) {
    return { ok: false, reason: 'Bitte eine einzelne Taste oder F1–F12 wählen.' };
  }
  const normalizedBinding: ShortcutBinding =
    typeof candidate !== 'string' && candidate.code ? { key: normalizedKey, code: candidate.code } : { key: normalizedKey };

  if (FIXED_KEY_SET.has(normalizedKey)) {
    const fixedDef = definitions.find(d => d.fixed && d.defaultBinding.key.toLowerCase() === normalizedKey);
    return {
      ok: false,
      conflictWith: fixedDef?.id,
      reason: `Taste „${formatShortcutLabel(normalizedBinding)}“ ist eine feste Spieltaste (${fixedDef?.label ?? 'Reserviert'}).`,
    };
  }

  const effective = resolveEffectiveBindings(overrides, definitions);
  for (const other of definitions) {
    if (other.id === actionId || other.fixed) continue;
    if (!scopesOverlap(target.scope, other.scope)) continue;
    const otherBinding = effective[other.id];
    if (!otherBinding) continue;
    const otherKey = normalizeShortcutKeyToken(otherBinding.key) ?? otherBinding.key.toLowerCase();
    const altMatch = (other.alternateKeys ?? []).some(k => normalizeShortcutKeyToken(k) === normalizedKey);
    if (otherKey === normalizedKey || altMatch) {
      const group = getShortcutGroup(other.groupId);
      return {
        ok: false,
        conflictWith: other.id,
        reason: `Taste „${formatShortcutLabel(normalizedBinding)}“ wird bereits von „${other.label}“ (${group?.label ?? other.groupId}) genutzt.`,
      };
    }
  }

  const warning = DE_ALTGR_KEYS.has(normalizedKey)
    ? `Hinweis: „${formatShortcutLabel(normalizedBinding)}“ erfordert auf DE-QWERTZ ggf. AltGr.`
    : undefined;
  return { ok: true, binding: normalizedBinding, warning };
}

export function detectRegistryConflicts(
  definitions: readonly ShortcutActionDefinition[] = SHORTCUT_DEFINITIONS,
  overrides: ShortcutOverrides = {},
): ShortcutConflict[] {
  const conflicts: ShortcutConflict[] = [];
  const seenIds = new Set<string>();
  for (const def of definitions) {
    if (seenIds.has(def.id)) {
      conflicts.push({
        actionA: def.id,
        actionB: def.id,
        key: def.defaultBinding.key,
        scopeA: def.scope,
        scopeB: def.scope,
        reason: `Doppelte Shortcut-ID: ${def.id}`,
      });
    }
    seenIds.add(def.id);
  }

  const effective = resolveEffectiveBindings(overrides, definitions);
  for (let i = 0; i < definitions.length; i++) {
    const a = definitions[i];
    const bindA = effective[a.id];
    if (!bindA) continue;
    const keyA = normalizeShortcutKeyToken(bindA.key) ?? bindA.key.toLowerCase();

    for (let j = i + 1; j < definitions.length; j++) {
      const b = definitions[j];
      if (!scopesOverlap(a.scope, b.scope)) continue;
      const bindB = effective[b.id];
      if (!bindB) continue;
      const keyB = normalizeShortcutKeyToken(bindB.key) ?? bindB.key.toLowerCase();
      if (keyA === keyB) {
        conflicts.push({
          actionA: a.id,
          actionB: b.id,
          key: keyA,
          scopeA: a.scope,
          scopeB: b.scope,
          reason: `Doppelbelegung „${formatShortcutLabel(bindA)}“ zwischen „${a.label}“ (${a.scope}) und „${b.label}“ (${b.scope}).`,
        });
      }
    }
  }
  return conflicts;
}

export function getEditableShortcutGroups(): ShortcutGroupDefinition[] {
  return SHORTCUT_GROUPS.filter(g => g.editable).sort((a, b) => a.order - b.order);
}

export function getReferenceShortcutGroups(): ShortcutGroupDefinition[] {
  return SHORTCUT_GROUPS.filter(g => !g.editable && g.id !== 'fixed').sort((a, b) => a.order - b.order);
}

export function getFixedShortcuts(): ShortcutActionDefinition[] {
  return SHORTCUT_DEFINITIONS.filter(d => d.fixed);
}

export function getShortcutsByGroup(groupId: string): ShortcutActionDefinition[] {
  return SHORTCUT_DEFINITIONS.filter(d => d.groupId === groupId);
}
