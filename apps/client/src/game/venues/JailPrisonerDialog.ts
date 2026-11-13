import { VenueDialog, text } from './VenueDialog';
import { WalletService, formatCoins } from '../economy/WalletService';
import { ScreenEffects } from './ScreenEffects';
import './Venues.css';

export type JailCellId = 'cell_1' | 'cell_2';

export interface PrisonerProfile {
  id: JailCellId;
  cellTitle: string;
  name: string;
  alias: string;
  model: string;
  crime: string;
  bailCost: number;
  introQuote: string;
  flirtDialogue: string;
  storyQuote: string;
  secretHint: string;
}

export const PRISONERS: Record<JailCellId, PrisonerProfile> = {
  cell_1: {
    id: 'cell_1',
    cellTitle: 'Arrestzelle 1 (Nord/Links)',
    name: 'Ruby Mae',
    alias: '„Kätzchen“',
    model: 'anime-girl-prisoner.glb',
    crime: 'Taschendiebstahl & Saloon-Aufruhr im Smithfields',
    bailCost: 25,
    introQuote: '„Na Cowboy? Hast du dich hierher verirrt oder suchst du Gesellschaft hinter Gittern? Sheriff Malloy hat zwar den Schlüssel... aber ich weiß ganz genau, wie man sich die Zeit vertreibt.“',
    flirtDialogue: 'Ruby kichert schelmisch, streicht sich eine Strähne aus der Stirn und tritt ganz dicht an die Eisenstäbe: „Du siehst nicht aus wie die Gesetzeshüter hier. Hast du Feuer für mich, oder bist du nur gekommen, um einer hübschen Gesetzlosen tief in die Augen zu schauen?“',
    storyQuote: '„Ich habe nur einem großmäuligen Rinderbaron seine goldene Taschenuhr abgenommen – der Kerl hatte ohnehin zu viel Geld und zu wenig Manieren! Bevor ich den Saloon verlassen konnte, stand der Deputy mit gezogener Waffe im Ausgang.“',
    secretHint: '„Wenn du mir hilfst, verrate ich dir ein Geheimnis: Hinter dem Smithfields Saloon liegt eine hohle Zaunlatte. Da habe ich 15 Coins versteckt... nimm sie dir!“'
  },
  cell_2: {
    id: 'cell_2',
    name: 'Belle Starling',
    cellTitle: 'Arrestzelle 2 (Süd/Rechts)',
    alias: '„Scarlet“',
    model: 'female-character-prisoner.glb',
    crime: 'Falschspiel beim Poker & Beihilfe zum Kutschenüberfall',
    bailCost: 35,
    introQuote: '„Sieh an, frisches Blut in Valentine. Die Pritsche hier ist hart wie Stein, aber ein echter Outlaw lässt sich von ein paar kalten Eisenstangen nicht unterkriegen. Willst du einer einsamen Lady Gesellschaft leisten?“',
    flirtDialogue: 'Belle lehnt sich lässig gegen das Zellengitter und mustert dich mit einem selbstbewussten Lächeln: „Ein schneidiger Kerl wie du könnte einer Dame in Not sicher behilflich sein... oder genießt du einfach den Anblick einer gefährlichen Frau?“',
    storyQuote: '„Beim Poker im Saloon hatte der Tischnachbar vier Asse. Dumm nur, dass ich das fünfte Ass im Ärmel hatte! Da zogen alle gleichzeitig die Colts, und Malloy hat mich einkassiert.“',
    secretHint: '„Der alte Deputy schläft nachmittags auf der Veranda ein. Sein Schlüsselbund hängt dann direkt an der Wand neben dem Gewehrschrank... merk dir das gut.“'
  }
};

export interface JailPrisonerCallbacks {
  onChanged?: () => void;
  onBailPaid?: (prisoner: PrisonerProfile) => void;
  onClose?: () => void;
}

export class JailPrisonerDialog {
  private dialog?: VenueDialog;
  private currentCell: JailCellId = 'cell_1';

  constructor(
    private readonly parent: HTMLElement,
    private readonly callbacks: JailPrisonerCallbacks = {}
  ) {}

  get isOpen(): boolean {
    return Boolean(this.dialog?.isOpen);
  }

  close(): void {
    try {
      this.dialog?.close();
      this.dialog = undefined;
    } catch (err) {
      console.error('[JailPrisonerDialog] Error closing dialog:', err);
    }
  }

  open(parent = this.parent, cell: JailCellId = 'cell_1'): VenueDialog {
    this.close();
    this.currentCell = cell;
    const prisoner = PRISONERS[cell];

    const d = (this.dialog = new VenueDialog(parent, `${prisoner.cellTitle} · ${prisoner.name} ${prisoner.alias}`, () => {
      this.callbacks.onClose?.();
    }));
    d.panel.dataset.venue = `jail_${cell}`;
    this.renderMain(d);
    return d;
  }

  // --- Step 1: Main Prisoner Greeting & Interaction Menu ---
  private renderMain(d: VenueDialog): void {
    d.content.replaceChildren();
    const prisoner = PRISONERS[this.currentCell];

    const headerBox = document.createElement('div');
    headerBox.className = 'rdo-guest-dialog__box';
    headerBox.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
        <span style="color:#e4bd67; font-weight:bold; font-size:16px;">🔒 ${prisoner.name} ${prisoner.alias}</span>
        <span style="font-size:12px; background:rgba(239,68,68,0.2); border:1px solid #ef4444; color:#fca5a5; padding:2px 8px; border-radius:10px;">
          Vergehen: ${prisoner.crime}
        </span>
      </div>
      <p style="margin:0 0 8px 0; font-size:16px; color:#f3ebda; font-style:italic;">
        ${prisoner.introQuote}
      </p>
      <small style="color:#c6b78d;">Die Gefangene steht hinter den verschlossenen Gitterstäben und blickt dich aufmerksam an.</small>
    `;
    d.content.append(headerBox);

    const options = document.createElement('div');
    options.className = 'rdo-guest-dialog__options';

    // Option 1: Flirten & Plaudern am Gitter
    const btnFlirt = document.createElement('button');
    btnFlirt.type = 'button';
    btnFlirt.className = 'rdo-guest-dialog__btn';
    btnFlirt.innerHTML = `
      <span class="rdo-guest-dialog__btn-icon">💬</span>
      <div>
        <span class="rdo-guest-dialog__btn-text">„Lass uns ein bisschen plaudern & flirten.“</span>
        <span class="rdo-guest-dialog__btn-sub">Am Gitter Scherze machen & Komplimente austauschen</span>
      </div>
    `;
    btnFlirt.addEventListener('click', () => this.renderFlirt(d));
    options.append(btnFlirt);

    // Option 2: Heimlicher Besuch / Auszeit mit Zensurblende
    const btnVisit = document.createElement('button');
    btnVisit.type = 'button';
    btnVisit.className = 'rdo-guest-dialog__btn';
    btnVisit.innerHTML = `
      <span class="rdo-guest-dialog__btn-icon">✨</span>
      <div>
        <span class="rdo-guest-dialog__btn-text">„Heimlicher Zellenbesuch: Ich leiste dir Gesellschaft (10 Coins)“</span>
        <span class="rdo-guest-dialog__btn-sub">Verbotene Pause mit diskreter Zensurblende & voller Vitalitäts-Erholung</span>
      </div>
    `;
    btnVisit.addEventListener('click', () => this.executeSecretVisit(d));
    options.append(btnVisit);

    // Option 3: Geschichte & Verbrechen erfragen
    const btnStory = document.createElement('button');
    btnStory.type = 'button';
    btnStory.className = 'rdo-guest-dialog__btn';
    btnStory.innerHTML = `
      <span class="rdo-guest-dialog__btn-icon">📜</span>
      <div>
        <span class="rdo-guest-dialog__btn-text">„Warum hat Sheriff Malloy dich eigentlich eingesperrt?“</span>
        <span class="rdo-guest-dialog__btn-sub">Erfahre die wahre Geschichte ihres letzten Raubzugs</span>
      </div>
    `;
    btnStory.addEventListener('click', () => this.renderStory(d));
    options.append(btnStory);

    // Option 4: Kaution hinterlegen (Bailout)
    const btnBail = document.createElement('button');
    btnBail.type = 'button';
    btnBail.className = 'rdo-guest-dialog__btn';
    btnBail.innerHTML = `
      <span class="rdo-guest-dialog__btn-icon">🪙</span>
      <div>
        <span class="rdo-guest-dialog__btn-text">„Kaution beim Sheriff hinterlegen (${prisoner.bailCost} Coins)“</span>
        <span class="rdo-guest-dialog__btn-sub">Kaufe ${prisoner.name} aus dem Gefängnis frei</span>
      </div>
    `;
    btnBail.addEventListener('click', () => this.executeBail(d));
    options.append(btnBail);

    // Option 5: Verlassen
    const btnLeave = document.createElement('button');
    btnLeave.type = 'button';
    btnLeave.className = 'rdo-guest-dialog__btn';
    btnLeave.innerHTML = `
      <span class="rdo-guest-dialog__btn-icon">🚪</span>
      <div>
        <span class="rdo-guest-dialog__btn-text">„Ich muss weiter. Pass auf dich auf.“</span>
        <span class="rdo-guest-dialog__btn-sub">Zurücktreten in den Sheriff-Vorraum</span>
      </div>
    `;
    btnLeave.addEventListener('click', () => this.close());
    options.append(btnLeave);

    d.content.append(options);
  }

  // --- Subview: Flirt ---
  private renderFlirt(d: VenueDialog): void {
    d.content.replaceChildren();
    const prisoner = PRISONERS[this.currentCell];

    const box = document.createElement('div');
    box.className = 'rdo-guest-dialog__box';
    box.innerHTML = `
      <p style="margin:0 0 10px 0; font-size:16px; color:#f3ebda;">
        ${prisoner.flirtDialogue}
      </p>
      <div style="background:rgba(212,175,55,0.1); border-left:3px solid #d4af37; padding:8px 12px; border-radius:3px; font-size:13px; color:#e4bd67;">
        💡 <b>Tipp von ${prisoner.name}:</b> ${prisoner.secretHint}
      </div>
    `;
    d.content.append(box);

    const btnBack = d.button('Zurück zur Zelle', () => this.renderMain(d));
    btnBack.className = 'rdo-venue__order-btn';
  }

  // --- Subview: Story ---
  private renderStory(d: VenueDialog): void {
    d.content.replaceChildren();
    const prisoner = PRISONERS[this.currentCell];

    const box = document.createElement('div');
    box.className = 'rdo-guest-dialog__box';
    box.innerHTML = `
      <h4 style="margin:0 0 8px 0; color:#e4bd67;">Das Geständnis von ${prisoner.name}:</h4>
      <p style="margin:0 0 10px 0; font-size:15px; color:#f3ebda; line-height:1.5;">
        ${prisoner.storyQuote}
      </p>
      <small style="color:#c6b78d;">Sie zwinkert dir verschwörerisch zu: <i>„Eines Tages tanze ich wieder im Saloon... und der Sheriff wird mich nicht aufhalten.“</i></small>
    `;
    d.content.append(box);

    const btnBack = d.button('Zurück', () => this.renderMain(d));
    btnBack.className = 'rdo-venue__order-btn';
  }

  // --- Action: Secret Visit (with Pixelated Censorship Overlay) ---
  private async executeSecretVisit(d: VenueDialog): Promise<void> {
    const cost = 10;
    const balance = WalletService.getSyncBalance();
    if (balance < BigInt(cost)) {
      d.status.textContent = `Nicht genügend Coins im Beutel (${cost} benötigt).`;
      return;
    }

    const reserved = await WalletService.reserveBet(cost, 'jail-prisoner-visit');
    if (!reserved) {
      d.status.textContent = 'Transaktion fehlgeschlagen.';
      return;
    }

    this.callbacks.onChanged?.();

    // Trigger visual discretion censorship mosaic overlay
    await ScreenEffects.applyCensorshipPixelEffect(2600);

    d.content.replaceChildren();
    const prisoner = PRISONERS[this.currentCell];

    const box = document.createElement('div');
    box.className = 'rdo-guest-dialog__box';
    box.innerHTML = `
      <p style="margin:0 0 10px 0; font-size:16px; color:#f3ebda;">
        <b>✨ Heimlicher Besuch abgeschlossen – Vollständig erholt!</b><br>
        Der Deputy hat für ein paar Augenblicke weggesehen. Ein verbotener Moment der Nähe hinter Gittern lässt alle Strapazen der Prärie verfliegen. Ihre Vitalität und Ausdauer sind zu 100% regeneriert!
      </p>
      <p style="margin:0; font-size:14px; color:#c6b78d;">
        ${prisoner.name} lächelt verschmitzt: <i>„Komm bald wieder, Cowboy... hier drinnen vergeht die Zeit so viel schneller mit dir.“</i>
      </p>
    `;
    d.content.append(box);

    const btnLeave = d.button('Erfrischt heraustreten', () => this.renderMain(d));
    btnLeave.className = 'rdo-venue__order-btn';
  }

  // --- Action: Pay Bail ---
  private async executeBail(d: VenueDialog): Promise<void> {
    const prisoner = PRISONERS[this.currentCell];
    const balance = WalletService.getSyncBalance();
    if (balance < BigInt(prisoner.bailCost)) {
      d.status.textContent = `Nicht genügend Coins für die Kaution (${prisoner.bailCost} benötigt).`;
      return;
    }

    const reserved = await WalletService.reserveBet(prisoner.bailCost, 'jail-prisoner-bail');
    if (!reserved) {
      d.status.textContent = 'Kautionszahlung fehlgeschlagen.';
      return;
    }

    this.callbacks.onChanged?.();
    this.callbacks.onBailPaid?.(prisoner);

    d.content.replaceChildren();
    const box = document.createElement('div');
    box.className = 'rdo-guest-dialog__box';
    box.innerHTML = `
      <h3 style="margin:0 0 8px 0; color:#4ade80;">⚖️ Kaution hinterlegt!</h3>
      <p style="margin:0 0 10px 0; font-size:15px; color:#f3ebda;">
        Sheriff Curtis Malloy quittiert die ${prisoner.bailCost} Coins grummelnd und sperrt die schwere Eisentür auf. 
        <b>${prisoner.name} ist wieder frei!</b>
      </p>
      <p style="margin:0; font-size:14px; color:#c6b78d;">
        <i>„Du bist mein Held, Partner! Wir sehen uns heute Abend im Smithfields Saloon. Das erste Bier geht auf mich!“</i>
      </p>
    `;
    d.content.append(box);

    const btnDone = d.button('Gern geschehen (Zelle verlassen)', () => this.close());
    btnDone.className = 'rdo-venue__order-btn';
  }
}

