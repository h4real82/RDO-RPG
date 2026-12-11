import { isPlayableMinigame, MINIGAMES } from './minigames/MinigameRegistry';
import { MinigameHost } from './minigames/MinigameHost';

export type ValentineMinigameId =
  | 'archery'
  | 'boxing'
  | 'duel'
  | 'color-cards'
  | 'mini-golf'
  | 'golf'
  | 'horse-race'
  | 'valentine-kart'
  | 'schwimmen'
  | 'wettsaufen'
  | 'darts'
  | 'poker'
  | 'quake-valentine';

export interface MinigameMeta {
  id: string;
  name: string;
  tagline: string;
  location: string;
  icon: string;
  desc: string;
  planned: boolean;
}

const META_DEFAULTS: Record<string, { name: string; tagline: string; location: string; icon: string; desc: string }> = {
  'valentine-kart': {
    name:'Valentine Kart',tagline:'Fünf Rundkurse auf der Valentine-Karte',location:'Valentine',icon:'🏁',
    desc:'Deine markierten Strecken mit Strohballen, Power-ups, Boosts und Drift. Strecke 5 erlaubt die freie Verzweigung.',
  },
  duel: {
    name: 'Red Dead Duel 1899',
    tagline: 'Artillery Outlaws · eigenständiges Übungsspiel',
    location: 'Export-Arena',
    icon: '🔫',
    desc: 'Wähle Waffen, Winkel und Kraft im Artillerie-Duell mit Wind und zerstörbarem Gelände. Spielwerte bleiben in dieser Sitzung.',
  },
  wettsaufen: {
    name: 'Wettsaufen am Tresen',
    tagline: 'Saloon-Trinkduell & Reaktionsspiel',
    location: "Smithfield's Saloon (Tresen)",
    icon: '🍺',
    desc: 'Trinke Bier, Whiskey oder Schwarzgebrannten im Takt. Halte deine Energie oben und widerstehe dem K.O.-Kippen!',
  },
  boxing: {
    name: 'Saloon-Faustkampf',
    tagline: 'Arcade Brawl gegen den Saloon-Champion',
    location: "Smithfield's Saloon (Schankraum)",
    icon: '🥊',
    desc: 'Schnelle Jabs, krachende Haken und Doppeldeckung mit 80% Schadensabsorption. Wer geht zuerst zu Boden?',
  },
  schwimmen: {
    name: 'Schnautz 31',
    tagline: 'Traditionelles 31-Karten-Duell',
    location: "Keane's Saloon (Kartentisch)",
    icon: '🃏',
    desc: 'Karten mit der Tischmitte tauschen, gleiche Farben addieren. Erreiche 31 Punkte oder rufe vor den anderen das Rundenende aus!',
  },
  'color-cards': {
    name: 'Western UNO',
    tagline: 'Farben- und Aktionskarten-Ablagespiel',
    location: "Smithfield's & Keane's Saloon",
    icon: '🎴',
    desc: 'Sheriff-Gold, Outlaw-Rot, Kaktus-Grün und Navy-Blau. Nutze Hands Up, U-Turn und Dynamit-Duell vor dem DRAW-Ruf.',
  },
  'mini-golf': {
    name: 'Valentine Cross Golf',
    tagline: '19 Löcher auf der Valentine-Karte',
    location: 'Bahnhof & Valentine Freiflächen',
    icon: '⛳',
    desc: 'Deine 19 Abschläge und Ziele auf der Projektkarte, mit Schlägerwahl, Schwung, Spin und Flugvorschau aus dem Gemini-Spiel.',
  },
  'horse-race': {
    name: 'Pferderennen',
    tagline: 'Valentine Rundkurs-Reitrennen',
    location: 'Valentine Ställe & Hauptstraße',
    icon: '🐎',
    desc: 'Treib dein Pferd durch Checkpoints, verwalte die Ausdauer und sammle Western-PowerUps wie Lasso, Dynamit oder Whiskey.',
  },
  archery: {
    name: 'Valentine Bogenschießen',
    tagline: 'Outlaw-Bogenduell aus deinem Gemini-Export',
    location: 'Kings Canyon · Export-Arena',
    icon: '🏹',
    desc: 'Wähle Pfeiltypen, beachte den Wind und besiege den gegnerischen Outlaw. Werte und Upgrades bleiben im Übungsspiel.',
  },
  darts: {
    name: 'Saloon Darts',
    tagline: 'Klassisches Saloon-Dartspiel',
    location: "Smithfield's Saloon",
    icon: '🎯',
    desc: 'Ziele und triff die Scheibe für Punkte.',
  },
  poker: {
    name: 'Texas Hold\'em Poker',
    tagline: 'Western Kartenspiel',
    location: "Smithfield's Saloon",
    icon: '♠️',
    desc: 'Setze Chips und schlage die Hände der Saloon-Gäste.',
  },
  'quake-valentine': {
    name: 'Quake Valentine Edition',
    tagline: 'First-Person Arena Shooter in Sektor A + B',
    location: 'Valentine Bank (Schalter)',
    icon: '⚔️',
    desc: 'Quake-3-Movement, 6 Waffen, 3 Jump-Pads, Quad Damage und Bots in Sektor A & B.',
  },
};

export const VALENTINE_MINIGAMES: MinigameMeta[] = Object.entries(META_DEFAULTS).map(([id, meta]) => ({
  id,
  ...meta,
  planned: !isPlayableMinigame(id),
}));

const DEFAULT_VARIANTS: Record<string, string> = {
  'valentine-kart': 'valentine-routes',
  duel: 'artillery-outlaws',
  darts: 'saloon-301',
  poker: 'valentine-holdem-practice',
  boxing: 'saloon-brawl',
  wettsaufen: 'counter-duel',
  archery: 'target-practice',
  'color-cards': 'western-uno',
  'horse-race': 'circuit-sprint',
  'mini-golf': 'cross-golf',
  schwimmen: 'schnautz-31',
  'quake-valentine': 'valentine-ffa',
};

class MinigamesManager {
  private host?: MinigameHost;

  public get isOpen(): boolean {
    return Boolean(this.host?.isOpen);
  }

  public launch(id: string) {
    try {
      this.close();

      const normalizedId = id === 'golf' ? 'mini-golf' : id;
      const variantId = DEFAULT_VARIANTS[normalizedId] || [...(MINIGAMES.all.find(g => g.id === normalizedId)?.variants.keys() ?? [])][0] || 'default';
      if (!isPlayableMinigame(normalizedId, variantId)) {
        console.warn(`Minigame "${normalizedId}" is still in preparation and cannot be launched.`);
        return;
      }
      const parent = document.getElementById('game-container') || document.body;
      const venue = { buildingId: 'valentine', floorId: 'ground', actionId: normalizedId };

      this.host = new MinigameHost(parent, MINIGAMES, (error) => {
        console.warn('Minigame launch failed:', error);
      });

      void this.host.open(normalizedId, variantId, venue);
    } catch (error) {
      console.warn('Minigame launch failed:', error);
    }
  }

  public close() {
    if (this.host) {
      this.host.dispose();
      this.host = undefined;
    }
  }
}

export const minigamesManager = new MinigamesManager();
