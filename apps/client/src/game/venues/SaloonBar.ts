import { VenueDialog, text } from './VenueDialog';
import { WalletService, formatCoins } from '../economy/WalletService';
import { BarAnimationController } from './BarAnimationController';

export type DrinkCategory = 'Bier' | 'Wiskey' | 'Likör' | 'Schnaps' | 'Special';

export interface SaloonDrink {
  id: string;
  name: string;
  category: DrinkCategory;
  price: number;
  flavor: string;
  effect: string;
}

export const SALOON_DRINKS: readonly SaloonDrink[] = [
  // Bier (5)
  {
    id: 'luebzer-pils',
    name: 'Lübzer Pils',
    category: 'Bier',
    price: 5,
    flavor: 'Ein kühles, feinherbes Pilsener aus dem Norden. Frisch vom Fass gezapft!',
    effect: 'Erfrischt die Kehle und belebt den Geist.'
  },
  {
    id: 'wikueler-pils',
    name: 'Wiküler Pils',
    category: 'Bier',
    price: 5,
    flavor: 'Ein ehrliches, herbes Arbeiter-Pils. Kräftiger Schluck für staubige Kehlen.',
    effect: 'Löscht den rauen Präriedurst zuverlässig.'
  },
  {
    id: 'heineken-export',
    name: 'Heineken Export',
    category: 'Bier',
    price: 6,
    flavor: 'Ein helles Export-Lager in der markanten grünen Flasche. Leicht malzig und süffig.',
    effect: 'Verleiht einen Hauch kontinentaler Gelassenheit.'
  },
  {
    id: 'paulaner-weissbier',
    name: 'Paulaner Weissbier',
    category: 'Bier',
    price: 6,
    flavor: 'Ein bernsteinfarbenes Münchner Weissbier mit feiner Hefe und schneeweißer Krone.',
    effect: 'Macht wohlig satt und hebt die Laune.'
  },
  {
    id: 'paulaner-hefe-bier',
    name: 'Paulaner Hefe-Bier',
    category: 'Bier',
    price: 6,
    flavor: 'Ein traditionelles naturtrübes Hefebier mit feinen Frucht- und Gewürznoten.',
    effect: 'Spendet frische Energie für lange Saloon-Nächte.'
  },

  // Wiskey (2)
  {
    id: 'jack-daniels',
    name: 'Jack Daniels',
    category: 'Wiskey',
    price: 12,
    flavor: 'Old No. 7 Tennessee Whiskey, tropfenweise durch Ahornholzkohle gefiltert mit rauchig-süßem Eichenfinish.',
    effect: 'Wärmt die Brust mit feuriger Entschlossenheit.'
  },
  {
    id: 'jim-beam',
    name: 'Jim Beam',
    category: 'Wiskey',
    price: 10,
    flavor: 'Klassischer Kentucky Straight Bourbon aus ausgebrannten Weißeichenfässern mit feiner Vanillenote.',
    effect: 'Stärkt die Nerven für das nächste Pokerspiel.'
  },

  // Likör (3)
  {
    id: 'jaegermeister',
    name: 'Jägermeister',
    category: 'Likör',
    price: 10,
    flavor: 'Legendärer Kräuterlikör aus 56 Kräutern, Blüten und Wurzeln. Eiskalt serviert!',
    effect: 'Fährt wie ein Blitz durch die Glieder und schärft alle Sinne.'
  },
  {
    id: 'tunel',
    name: 'Túnel',
    category: 'Likör',
    price: 11,
    flavor: 'Traditioneller mallorquinischer Hierbas-Kräuterlikör mit aromatischem Anis und mediterranen Wildkräutern.',
    effect: 'Hinterlässt einen samtigen, süß-würzigen Nachklang.'
  },
  {
    id: 'eskoreal',
    name: 'Eskoreal',
    category: 'Likör',
    price: 12,
    flavor: 'Der legendäre hochprozentige grün-gelbe Kräuterelixier-Klassiker. Scharf, feurig und intensiv!',
    effect: 'Lässt den Saloon für einen Moment erstrahlen.'
  },

  // Schnaps (5)
  {
    id: 'williams',
    name: 'Williams',
    category: 'Schnaps',
    price: 8,
    flavor: 'Edler Williams-Christ-Birnenbrand mit vollem, sonnengereiftem Fruchtaroma.',
    effect: 'Ein feiner Genuss, mild und fruchtig im Abgang.'
  },
  {
    id: 'kirsch',
    name: 'Kirsch',
    category: 'Schnaps',
    price: 8,
    flavor: 'Kristallklares Kirschwasser aus vollreifen Sauerkirschen. Trocken, rein und feurig.',
    effect: 'Brennt kurz und reinigt den Gaumen.'
  },
  {
    id: 'marille',
    name: 'Marille',
    category: 'Schnaps',
    price: 9,
    flavor: 'Feiner österreichischer Marillenbrand. Samtig-weich mit intensiver Fruchtsüße.',
    effect: 'Balsam für raue Outlaw-Seelen.'
  },
  {
    id: 'uralte-marille',
    name: 'Uralte Marille',
    category: 'Schnaps',
    price: 15,
    flavor: 'Im Eichenfass meisterhaft veredelte Edel-Marille. Bernsteingolden, opulent und unvergleichlich tief!',
    effect: 'Höchster Genuss – du fühlst dich unbesiegbar.'
  },
  {
    id: 'obstler',
    name: 'Obstler',
    category: 'Schnaps',
    price: 7,
    flavor: 'Rustikaler Apfel-Birnen-Brand aus bäuerlicher Brennerei. Ehrlich, kernig und schnörkellos.',
    effect: 'Verleiht eiserne Standfestigkeit.'
  },

  // Special-Drinks (3)
  {
    id: 'meskal-mit-wurm',
    name: 'Meskal mit Wurm (Haluzinierend)',
    category: 'Special',
    price: 18,
    flavor: 'Echtes rauchiges Agavendestillat mit eingelegter Maguey-Raupe im Glas. Ein feuriger Schluck mexikanischer Legende!',
    effect: 'Haluzinierend – die Farben des Saloons beginnen zu flimmern und Geräusche hallen durch den Raum.'
  },
  {
    id: 'absinth-wehrmut',
    name: 'Absinth mit viel Wehrmut',
    category: 'Special',
    price: 20,
    flavor: 'Die sagenumwobene Grüne Fee mit besonders hohem Wermutkraut-Gehalt. Tiefbitter, smaragdgrün und hochgradig berauschend.',
    effect: 'Schärft den Geist mit wilder Inspiration und lässt die Realität leicht verschwimmen.'
  },
  {
    id: 'bleichmittel-baumarkt',
    name: 'Bleichmittel aus dem Baumarkt',
    category: 'Special',
    price: 2,
    flavor: 'Industrielle Chlorbleiche direkt aus der rostigen Blechkanne. Ätzend, chemisch und absolut nicht zum Verzehr geeignet!',
    effect: 'Brennt wie die Hölle, desinfiziert den Magen und hinterlässt pures Entsetzen.'
  }
];

export function findDrink(idOrName: string): SaloonDrink | undefined {
  const query = idOrName.toLowerCase().trim();
  return SALOON_DRINKS.find(
    (d) => d.id === query || d.name.toLowerCase() === query
  );
}

export function filterDrinks(category?: DrinkCategory | 'Alle'): readonly SaloonDrink[] {
  if (!category || category === 'Alle') return SALOON_DRINKS;
  return SALOON_DRINKS.filter((d) => d.category === category);
}

export async function purchaseDrink(drinkId: string): Promise<{
  success: boolean;
  message: string;
  effect?: string;
  newBalance: bigint;
  drink?: SaloonDrink;
}> {
  const drink = findDrink(drinkId);
  if (!drink) {
    return {
      success: false,
      message: 'Dieses Getränk steht nicht auf unserer Barkarte.',
      newBalance: WalletService.getSyncBalance()
    };
  }

  const currentBalance = WalletService.getSyncBalance();
  if (currentBalance < BigInt(drink.price)) {
    return {
      success: false,
      message: `Nicht genügend Coins! Du hast ${formatCoins(currentBalance)} Coins, aber ${drink.name} kostet ${drink.price} Coins.`,
      newBalance: currentBalance,
      drink
    };
  }

  const reserved = await WalletService.reserveBet(drink.price);
  if (!reserved) {
    return {
      success: false,
      message: 'Abbuchung fehlgeschlagen. Kontostand prüfen.',
      newBalance: WalletService.getSyncBalance(),
      drink
    };
  }

  const newBalance = WalletService.getSyncBalance();
  return {
    success: true,
    message: `Der Barkeeper schenkt dir ${drink.name} ein (-${drink.price} Coins). ${drink.flavor} Zum Wohl!`,
    effect: drink.effect,
    newBalance,
    drink
  };
}

const DRINK_SECTIONS = [
  ['Bier', 'Bier'],
  ['Wiskey', 'Whiskey'],
  ['Likör', 'Likör'],
  ['Schnaps', 'Schnaps'],
  ['Special', 'Spezialitäten']
] as const;

export class SaloonBar {
  private activeCategory: DrinkCategory | 'Alle' = 'Alle';
  private dialog?: VenueDialog;

  constructor(private changed: () => void = () => {}) {}

  open(parent: HTMLElement, location: 'smithfields' | 'keanes' = 'smithfields'): VenueDialog {
    this.dialog?.close();
    let stopServing: ((failed?: boolean) => void) | undefined;
    let purchasing = false;
    const dialog = new VenueDialog(parent, location === 'keanes' ? 'Getränkekarte · Keane’s Saloon' : 'Smithfield’s Bar', () => {
      stopServing?.();
      this.dialog = undefined;
    });
    this.dialog = dialog;
    dialog.panel.dataset.venue = 'drinks';
    dialog.content.className = 'rdo-saloon-bar__menu';
    const paper = dialog.content.parentElement;
    if (!paper) return dialog;
    const closeButton = dialog.status.nextElementSibling;

    const header = document.createElement('header');
    header.className = 'rdo-saloon-bar__header';
    dialog.content.append(header);
    const introduction = document.createElement('div');
    header.append(introduction);
    const menuTitle = text('p', 'Getränkekarte', introduction);
    menuTitle.className = 'rdo-saloon-bar__edition';
    text('p', 'Vom kühlen Pils bis zur Spezialität des Hauses.', introduction);
    const balance = text('p', '', header);
    balance.className = 'rdo-venue__balance-pill';

    const filters = document.createElement('div');
    filters.className = 'rdo-saloon-bar__filters';
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', 'Getränkekategorien');
    dialog.content.append(filters);
    const list = document.createElement('div');
    list.className = 'rdo-venue__drinks-list';
    dialog.content.append(list);

    const sections = new Map<DrinkCategory, HTMLElement>();
    const filterButtons = new Map<DrinkCategory | 'Alle', HTMLButtonElement>();
    const orders: { drink: SaloonDrink; button: HTMLButtonElement }[] = [];
    const applyFilter = () => {
      for (const [category, section] of sections) {
        section.hidden = this.activeCategory !== 'Alle' && this.activeCategory !== category;
      }
      for (const [category, button] of filterButtons) {
        button.setAttribute('aria-pressed', String(this.activeCategory === category));
      }
    };

    for (const [category, label] of [['Alle', 'Alle'], ...DRINK_SECTIONS] as const) {
      const button = dialog.button(label, () => {
        this.activeCategory = category;
        applyFilter();
        refreshWallet();
      }, filters);
      filterButtons.set(category, button);
    }

    const refreshWallet = () => {
      const currentBalance = WalletService.getSyncBalance();
      balance.textContent = `Guthaben · ${formatCoins(currentBalance)} Coins`;
      const serving = Boolean(stopServing);
      if (closeButton instanceof HTMLButtonElement) closeButton.disabled = serving;
      for (const button of filterButtons.values()) button.disabled = serving;
      for (const { drink, button } of orders) {
        const canAfford = currentBalance >= BigInt(drink.price);
        button.disabled = purchasing || serving || !canAfford || Boolean(sections.get(drink.category)?.hidden);
        button.textContent = canAfford ? 'Bestellen' : 'Zu wenig Coins';
        button.setAttribute('aria-label', canAfford
          ? `Bestellen · ${drink.name} für ${drink.price} Coins`
          : `Zu wenig Coins · ${drink.name}`);
      }
    };

    const serve = async (drink: SaloonDrink, orderButton: HTMLButtonElement) => {
      if (purchasing || stopServing || !dialog.isOpen) return;
      const scene = document.createElement('div');
      scene.className = 'rdo-saloon-bar__scene';
      text('h2', drink.name, scene);
      const video = document.createElement('video');
      video.className = 'rdo-saloon-bar__video';
      video.setAttribute('aria-label', `${drink.name} wird serviert`);
      video.muted = true;
      video.playsInline = true;
      scene.append(video);
      const loading = text('p', 'Servierfilm wird geladen …', scene);
      loading.className = 'rdo-saloon-bar__loading';
      const skip = dialog.button('Bestellung abbrechen', () => finish(), scene);
      const events = new AbortController();
      let charged = false;
      let playbackFailed = false;
      let startupTimer: number | undefined;
      const finish = (failed = false) => {
        if (stopServing !== finish) return;
        stopServing = undefined;
        playbackFailed = failed;
        window.clearTimeout(startupTimer);
        events.abort();
        video.pause();
        video.removeAttribute('src');
        video.load();
        scene.remove();
        if (!dialog.isOpen) return;
        paper.hidden = false;
        if (failed) {
          dialog.status.textContent = charged
            ? 'Der Film wurde unterbrochen. Die Bestellung wurde bereits gebucht.'
            : 'Der Servierfilm konnte nicht abgespielt werden. Es wurden keine Coins abgebucht.';
        }
        refreshWallet();
        orderButton.focus();
      };
      const onPlaybackEvent = (event: Event) => {
        try {
          if (!event || !video.isConnected || stopServing !== finish) return;
          finish(event.type === 'error');
        } catch (error) {
          console.error('Saloon video control failed.', error);
        }
      };
      stopServing = finish;
      video.addEventListener('ended', onPlaybackEvent, { signal: events.signal });
      video.addEventListener('error', onPlaybackEvent, { signal: events.signal });
      dialog.status.textContent = '';
      refreshWallet();
      paper.hidden = true;
      dialog.panel.append(scene);
      skip.focus();
      video.src = BarAnimationController.getServingVideoUrl(drink.id);
      startupTimer = window.setTimeout(() => finish(true), 10_000);
      try {
        await video.play();
      } catch {
        finish(true);
        return;
      }
      if (stopServing !== finish || !dialog.isOpen) return;
      window.clearTimeout(startupTimer);
      loading.hidden = true;
      purchasing = true;
      try {
        const result = await purchaseDrink(drink.id);
        charged = result.success;
        if (result.success) {
          skip.textContent = 'Film überspringen';
          if (dialog.isOpen) {
            dialog.status.textContent = `${drink.name} bestellt · −${drink.price} Coins.${playbackFailed ? ' Der Film wurde unterbrochen.' : ''}`;
          }
          this.changed();
        } else {
          finish();
          if (dialog.isOpen) dialog.status.textContent = result.message;
        }
      } finally {
        purchasing = false;
        if (dialog.isOpen) {
          refreshWallet();
          if (!stopServing) orderButton.focus();
        }
      }
    };

    for (const [category, label] of DRINK_SECTIONS) {
      const section = document.createElement('section');
      section.className = 'rdo-saloon-bar__section';
      sections.set(category, section);
      list.append(section);
      text('h3', label, section);
      const entries = document.createElement('div');
      entries.className = 'rdo-saloon-bar__entries';
      section.append(entries);

      for (const drink of filterDrinks(category)) {
        const card = document.createElement('article');
        card.className = 'rdo-venue__drink-card';
        card.dataset.drinkId = drink.id;
        entries.append(card);
        const bottle = document.createElement('img');
        bottle.className = 'rdo-saloon-bar__bottle';
        bottle.alt = '';
        bottle.loading = 'lazy';
        dialog.listen(bottle, 'error', () => { bottle.style.visibility = 'hidden'; });
        bottle.src = BarAnimationController.getServingConfig(drink.id).bottleThumb;
        card.append(bottle);
        const info = document.createElement('div');
        card.append(info);
        text('h4', drink.name, info).className = 'rdo-venue__drink-title';
        text('p', drink.flavor, info).className = 'rdo-venue__drink-desc';
        text('p', drink.effect, info).className = 'rdo-venue__drink-effect';
        const action = document.createElement('div');
        action.className = 'rdo-saloon-bar__order';
        card.append(action);
        text('p', `${drink.price} Coins`, action).className = 'rdo-venue__drink-price';
        const button = dialog.button('Bestellen', async () => {
          if (location === 'smithfields') return serve(drink, button);
          if (purchasing || !dialog.isOpen) return;
          purchasing = true;
          refreshWallet();
          try {
            const result = await purchaseDrink(drink.id);
            if (result.success) this.changed();
            if (dialog.isOpen) dialog.status.textContent = result.success
              ? `Die Bedienung serviert dir ${drink.name} · −${drink.price} Coins.`
              : result.message;
          } finally {
            purchasing = false;
            if (dialog.isOpen) {
              refreshWallet();
              button.focus();
            }
          }
        }, action);
        button.className = 'rdo-venue__order-btn';
        orders.push({ drink, button });
      }
    }

    applyFilter();
    refreshWallet();
    return dialog;
  }

  dispose() {
    this.dialog?.close();
  }
}
