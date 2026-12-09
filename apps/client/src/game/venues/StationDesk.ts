import { footControlGuide } from '../input/FootControls';
import { VenueDialog, text } from './VenueDialog';
import { WalletService, formatCoins } from '../economy/WalletService';
import { LocalAccountStore } from '../economy/LocalAccountStore';
import { EditorAccessController } from '../../app/EditorAccessController';
import { StationPlanningBoardDialog } from './StationPlanningBoardDialog';
import type { TrainDeliveryState } from '@rdo-rpg/shared';
import './Venues.css';

export interface TrainTicket {
  id: string;
  destination: string;
  region: string;
  price: number;
  icon: string;
  description: string;
}

export const STATION_TICKETS: readonly TrainTicket[] = [
  {
    id: 'ticket-saint-denis',
    destination: 'Saint Denis',
    region: 'Lemoyne',
    price: 15,
    icon: '🚂',
    description: 'Fahrkarte für den Schnellzug in die Metropole Saint Denis mit Speisewagen und erstklassigem Komfort.'
  },
  {
    id: 'ticket-rhodes',
    destination: 'Rhodes & Flatneck Station',
    region: 'Scarlett Meadows',
    price: 10,
    icon: '🎫',
    description: 'Fahrt über die großen Viehweiden und den Flatiron Lake nach Scarlett Meadows.'
  },
  {
    id: 'ticket-blackwater',
    destination: 'Blackwater & Great Plains',
    region: 'West Elizabeth',
    price: 12,
    icon: '🚆',
    description: 'Direktverbindung über das Tall Trees Hochplateau an den Blackwater Hafen.'
  },
  {
    id: 'telegram-service',
    destination: 'Telegrafenamt: Eildepesche',
    region: 'National Telegraph',
    price: 3,
    icon: '✉️',
    description: 'Sende ein dringendes Telegrafen-Kabel an Verbündete oder die Pinkerton National Detective Agency.'
  }
];

export async function purchaseTrainTicket(ticketId: string): Promise<{ success: boolean; message: string }> {
  const ticket = STATION_TICKETS.find((t) => t.id === ticketId);
  if (!ticket) {
    return { success: false, message: 'Fahrkarte nicht im Fahrplan gefunden.' };
  }

  const success = await WalletService.reserveBet(ticket.price);
  if (!success) {
    return {
      success: false,
      message: `Nicht genug Coins für die Fahrkarte nach ${ticket.destination}! Benötigt: ${ticket.price} Coins.`
    };
  }

  return {
    success: true,
    message: `Fahrkarte nach ${ticket.destination} erfolgreich gelöst (${ticket.price} Coins)! Der Zug fährt bald ab.`
  };
}

export class StationDesk {
  constructor(
    private changed: () => void = () => {},
    private trainStatus?: () => TrainDeliveryState['status'] | undefined,
  ) {}

  open(parent: HTMLElement, initialKind: string = 'station'): VenueDialog {
    if (initialKind === 'station_planning_board') {
      const board = new StationPlanningBoardDialog({ onChanged: this.changed });
      return board.open(parent);
    }

    let currentTab: 'tickets' | 'conductor' | 'guide' =
      initialKind === 'station_master' ? 'conductor' :
      initialKind === 'station_info' ? 'guide' : 'tickets';

    const dialog = new VenueDialog(parent, 'Bahnhof Valentine');
    dialog.panel.dataset.venue = initialKind;

    const render = () => {
      dialog.content.replaceChildren();

      const profile = LocalAccountStore.getProfile();
      const currentBalance = WalletService.getSyncBalance();

      // Header summary
      const headerBox = document.createElement('div');
      headerBox.className = 'rdo-venue__bar-header';
      dialog.content.append(headerBox);

      const balPill = text('div', `💰 Dein Guthaben: ${formatCoins(currentBalance)} Coins`, headerBox);
      balPill.className = 'rdo-venue__balance-pill';

      const userPill = text('span', `👤 Outlaw: ${profile.displayName}`, headerBox);
      userPill.className = 'rdo-venue__drink-tag';
      userPill.style.marginLeft = '12px';

      text(
        'p',
        'Willkommen am Bahnhof von Valentine! Hier fahren die Züge der Cornwall K. & P. Railroad ein und Schaffner Aldridge erteilt Auskunft.',
        headerBox
      );

      // Tabs row
      const tabRow = document.createElement('div');
      tabRow.className = 'rdo-venue__bar-tabs';
      dialog.content.append(tabRow);

      const tabs: Array<{ id: 'tickets' | 'conductor' | 'guide'; label: string; icon: string }> = [
        { id: 'tickets', label: 'Fahrkarten & Telegraf', icon: '🚂' },
        { id: 'conductor', label: 'Schaffner Aldridge', icon: '🎩' },
        { id: 'guide', label: 'Orts- & Mechanik-Guide', icon: '📖' }
      ];

      tabs.forEach((tab) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `rdo-venue__bar-tab ${currentTab === tab.id ? 'active' : ''}`;
        btn.dataset.tab = tab.id;
        btn.innerHTML = `${tab.icon} ${tab.label}`;
        btn.addEventListener('click', () => {
          try {
            currentTab = tab.id;
            render();
          } catch (err) {
            console.error('[StationDesk] Tab click failed:', err);
          }
        });
        tabRow.append(btn);
      });

      // Tab Content
      const contentBox = document.createElement('div');
      contentBox.className = 'station-tab-content';
      dialog.content.append(contentBox);

      if (currentTab === 'tickets') {
        this.renderTickets(contentBox, dialog, currentBalance, render);
      } else if (currentTab === 'conductor') {
        this.renderConductor(contentBox);
      } else {
        this.renderGuide(contentBox, dialog);
      }
    };

    render();
    return dialog;
  }

  private renderTickets(
    container: HTMLElement,
    dialog: VenueDialog,
    balance: bigint,
    reRender: () => void
  ) {
    const grid = document.createElement('div');
    grid.className = 'rdo-venue__drink-grid';
    container.append(grid);

    for (const ticket of STATION_TICKETS) {
      const card = document.createElement('div');
      card.className = 'rdo-venue__drink-card';
      grid.append(card);

      const top = document.createElement('div');
      top.className = 'rdo-venue__drink-top';
      card.append(top);

      text('span', `${ticket.icon} ${ticket.destination}`, top);
      const tag = text('span', ticket.region, top);
      tag.className = 'rdo-venue__drink-tag';

      const desc = text('div', ticket.description, card);
      desc.className = 'rdo-venue__drink-flavor';

      const canAfford = balance >= BigInt(ticket.price);
      const orderBtn = dialog.button(
        canAfford ? `Lösen (${ticket.price} Coins)` : `Zu wenig Coins (${ticket.price})`,
        async () => {
          const res = await purchaseTrainTicket(ticket.id);
          if (res.success) {
            this.changed();
            dialog.status.textContent = res.message;
            reRender();
          } else {
            dialog.status.textContent = res.message;
          }
        },
        card
      );
      orderBtn.disabled = !canAfford;
      orderBtn.className = 'rdo-venue__order-btn';
    }
  }

  private renderConductor(container: HTMLElement) {
    const box = document.createElement('div');
    box.className = 'station-conductor-view';
    box.style.display = 'flex';
    box.style.flexDirection = 'column';
    box.style.gap = '14px';
    container.append(box);

    const intro = document.createElement('div');
    intro.style.background = 'rgba(212, 175, 55, 0.08)';
    intro.style.border = '1px solid rgba(212, 175, 55, 0.3)';
    intro.style.borderRadius = '6px';
    intro.style.padding = '14px 18px';
    intro.innerHTML = `
      <div style="display:flex; align-items:center; gap:12px; margin-bottom:8px;">
        <span style="font-size:32px;">🎩</span>
        <div>
          <div style="font-family:'Cinzel',serif; font-size:16px; font-weight:700; color:#ebdcb9;">Schaffner Aldridge · Bahnhofsleiter Valentine</div>
          <div style="font-size:12px; color:#c5b8a5;">Cornwall K. & P. Railroad · Linienstelle Heartlands</div>
        </div>
      </div>
      <p style="font-size:13px; color:#d1c7b7; line-height:1.5; margin:0;">
        „Willkommen in Valentine, Reisender! Wer mit dem Zug ankommt, sucht meistens entweder einen starken Drink, eine gute Partie Karten oder ein ehrliches Geschäft. Hier sind meine persönlichen Empfehlungen für deinen Aufenthalt:“
      </p>
    `;
    box.append(intro);

    const trainStatus = this.trainStatus?.();
    if (trainStatus) {
      const conductorReport: Record<TrainDeliveryState['status'], string> = {
        waiting: 'Der Güterzug wird erwartet. Bis dahin bleibt der Fahrkartenschalter besetzt.',
        arriving: 'Der Güterzug fährt ein. Bitte halte den Bahnsteig frei.',
        unloading_station: 'Die Arbeiter entladen gerade den Güterzug am Bahnhof.',
        departed: 'Der Güterzug ist abgefahren. Der Bahnsteig ist wieder frei.',
      };
      text('p', conductorReport[trainStatus], box);
    }

    const recs = [
      {
        icon: '🍻',
        title: "Smithfield’s Saloon (Hauptstraße)",
        desc: 'Das pulsierende Herz der Stadt. Bei Barkeeper Sean gibt es Kentucky Bourbon und deftigen Fleischeintopf. An den Tischen laufen Partien Saloon-Darts, Poker und Wettsaufen am Tresen.'
      },
      {
        icon: '🏨',
        title: 'Valentine Hotel & Erinnerungsraum',
        desc: 'Direkt gegenüber der Hauptstraße. Im Obergeschoss findest du die Erinnerungslounge mit der Post-it Pinnwand für bleibende Spielernotizen und die Vitrine für deine errungenen Trophäen.'
      },
      {
        icon: '📽️',
        title: 'Wanderkino · Magic Lantern Theater',
        desc: 'Auf dem Marktplatz nahe der Auktionshalle. Für nur 2 Coins erhältst du Eintritt zur Vorführung historischer Stummfilme wie „The Great Train Robbery“ auf der 16:9-Leinwand.'
      },
      {
        icon: '⚖️',
        title: "Sheriff Malloy's Office",
        desc: 'Vor der Kurve zur Kirche. Am schwarzen Brett hängen offizielle Steckbriefe für gesuchte Gesetzlose und lukrative Bounties. Eine gute Einnahmequelle für treffsichere Revolverhelden.'
      },
      {
        icon: '🎯',
        title: 'Outdoor-Bogenschießstand',
        desc: 'Auf der grünen Wiese nordöstlich des Viehmarkts. Tritt im 10-Pfeile-Turnier mit echter Bogenzug-Physik und Winddrift gegen andere Schützen um Gold-, Silber- und Bronzepreise an.'
      },
      {
        icon: '🏦',
        title: 'Bank von Valentine',
        desc: 'Westliches Straßenende. Beim Bankbeamten am Schalter kannst du nicht mehr benötigte Heilmittel und Wertgegenstände direkt in klingende Münzen eintauschen.'
      }
    ];

    const grid = document.createElement('div');
    grid.className = 'rdo-venue__drink-grid';
    recs.forEach((r) => {
      const card = document.createElement('div');
      card.className = 'rdo-venue__drink-card';
      card.innerHTML = `
        <div class="rdo-venue__drink-top">
          <span>${r.icon} ${r.title}</span>
        </div>
        <div class="rdo-venue__drink-flavor" style="margin-top:8px;">${r.desc}</div>
      `;
      grid.append(card);
    });
    box.append(grid);
  }

  private renderGuide(container: HTMLElement, dialog: VenueDialog) {
    const box = document.createElement('div');
    box.className = 'station-guide-view';
    box.style.display = 'flex';
    box.style.flexDirection = 'column';
    box.style.gap = '14px';
    container.append(box);

    const header = document.createElement('div');
    header.style.background = 'rgba(212, 175, 55, 0.08)';
    header.style.border = '1px solid rgba(212, 175, 55, 0.3)';
    header.style.borderRadius = '6px';
    header.style.padding = '14px 18px';
    header.innerHTML = `
      <div style="display:flex; align-items:center; gap:12px; margin-bottom:8px;">
        <span style="font-size:32px;">📖</span>
        <div>
          <div style="font-family:'Cinzel',serif; font-size:16px; font-weight:700; color:#ebdcb9;">Offizieller Valentine Orts- & Spielmechanik-Leitfaden</div>
          <div style="font-size:12px; color:#c5b8a5;">Steuerung und Orientierung in Valentine</div>
        </div>
      </div>
      <p style="font-size:13px; color:#d1c7b7; line-height:1.5; margin:0;">
        Hier findest du die aktuelle Steuerung für deine Erkundung zu Fuß.
      </p>
    `;
    box.append(header);

    const sections = [
      {
        icon: '🕹️',
        title: 'Steuerung & Kameraperspektive',
        items: footControlGuide().map(row => `<b>${row.keys}</b>: ${row.description}`),
      },
      {
        icon: '📍',
        title: 'Spielorte finden',
        items: ['Das Menü „Minigames“ zeigt Spielorte und Stockwerke für verfügbare Gebäudeaktionen.'],
      }
    ];

    const grid = document.createElement('div');
    grid.className = 'rdo-venue__drink-grid';
    sections.forEach((sec) => {
      const card = document.createElement('div');
      card.className = 'rdo-venue__drink-card';
      card.innerHTML = `
        <div class="rdo-venue__drink-top">
          <span>${sec.icon} ${sec.title}</span>
        </div>
        <ul style="margin:8px 0 0 0; padding-left:18px; font-size:12.5px; color:#c5b8a5; line-height:1.5;">
          ${sec.items.map((it) => `<li style="margin-bottom:6px;">${it}</li>`).join('')}
        </ul>
      `;
      grid.append(card);
    });

    const editorAccess = EditorAccessController.getShared();
    const roleLabels: Record<string, string> = {
      server_admin: 'Chef-Architekt (Admin)',
      owner: 'Gebäudebesitzer',
      modeler: 'Autorisierter Architekt',
      decorator: 'Autorisierter Raumausstatter',
      application_admin: 'Gildenschreiber',
      guest: 'Gast / Reisender',
    };
    const roleLabel = roleLabels[editorAccess.highestRole] ?? 'Baumeister';

    const townPlanningCard = document.createElement('div');
    townPlanningCard.className = 'rdo-venue__drink-card station-town-planning-card';
    townPlanningCard.style.border = editorAccess.canAccessEditor
      ? '1px solid rgba(212, 175, 55, 0.6)'
      : '1px solid rgba(212, 175, 55, 0.2)';

    if (editorAccess.canAccessEditor) {
      townPlanningCard.innerHTML = `
        <div class="rdo-venue__drink-top">
          <span>🏛️ Valentine Stadtplanung & Bauamt</span>
          <span class="rdo-venue__drink-tag">${roleLabel}</span>
        </div>
        <p style="margin:8px 0; font-size:12.5px; color:#c5b8a5; line-height:1.5;">
          Du besitzt eine offizielle Baugenehmigung für Valentine. Nutze den Welteditor für Raumplanung und Innenausstattung.
        </p>
        <button type="button" class="station-editor-btn" style="margin-top:6px; padding:6px 14px; background:rgba(212,175,55,0.25); border:1px solid #d4af37; color:#ebdcb9; border-radius:4px; cursor:pointer; font-family:'Cinzel',serif; font-weight:700;">
          Welteditor öffnen <span>→</span>
        </button>
      `;
      const btn = townPlanningCard.querySelector<HTMLButtonElement>('.station-editor-btn');
      btn?.addEventListener('click', () => {
        window.location.assign('/?view=room-editor');
      });
    } else {
      townPlanningCard.innerHTML = `
        <div class="rdo-venue__drink-top">
          <span>🏛️ Valentine Stadtplanung & Bauamt</span>
        </div>
        <p style="margin:8px 0; font-size:12.5px; color:#c5b8a5; line-height:1.5;">
          Zutritt nur für registrierte Baumeister. Reiche deinen Antrag beim Bahnhofsbeamten oder Rathaus ein.
        </p>
        <button type="button" class="station-apply-btn" style="margin-top:6px; padding:6px 14px; background:rgba(255,255,255,0.08); border:1px solid rgba(212,175,55,0.4); color:#ebdcb9; border-radius:4px; cursor:pointer;">
          Bewerbung als Baumeister einreichen
        </button>
      `;
      const btn = townPlanningCard.querySelector<HTMLButtonElement>('.station-apply-btn');
      btn?.addEventListener('click', () => {
        try {
          dialog.close();
          const board = new StationPlanningBoardDialog({ onChanged: this.changed });
          board.open(dialog.panel.parentElement ?? document.body);
        } catch (err) {
          console.error('[StationDesk] Open planning board error:', err);
        }
      });
    }

    grid.append(townPlanningCard);
    box.append(grid);
  }

  dispose(): void {}
}

