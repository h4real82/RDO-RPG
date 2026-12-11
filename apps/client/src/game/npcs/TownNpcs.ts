import { VenueDialog, text } from '../venues/VenueDialog';
import { WalletService } from '../economy/WalletService';
import { LocalAccountStore } from '../economy/LocalAccountStore';
import { ScreenEffects } from '../venues/ScreenEffects';
import { DYNAMITE } from '../economy/Dynamite';

export interface TownNpcDialogCallbacks {
  onChanged?: () => void;
  onOpenShootingRange?: () => void;
  onGunsmithPurchase?: () => void;
  onOpenCemetery?: () => void;
}

export class TownNpcs {
  private activeDialog?: VenueDialog;

  constructor(
    private parent: HTMLElement,
    private callbacks: TownNpcDialogCallbacks = {}
  ) {}

  get isOpen(): boolean {
    return Boolean(this.activeDialog?.isOpen);
  }

  close(): void {
    try {
      this.activeDialog?.close();
      this.activeDialog = undefined;
    } catch (err) {
      console.error('[TownNpcs] Error closing dialog:', err);
    }
  }

  openRoutine(name: string, line: string): VenueDialog {
    this.close();
    const dialog = new VenueDialog(this.parent, name);
    dialog.panel.dataset.venue = 'town-routine';
    text('p', line, dialog.content);
    this.activeDialog = dialog;
    return dialog;
  }

  /**
   * Sheriffbüro: Steckbriefe und Waffenregeln.
   */
  openSheriff(): VenueDialog {
    this.close();
    const d = new VenueDialog(this.parent, 'Polizistin · Büro & Arrestzellen');
    d.panel.dataset.venue = 'sheriff';
    this.activeDialog = d;

    const renderMain = () => {
      d.content.innerHTML = '';
      text('p', '„So höflich klopft hier selten jemand an. Bleib ruhig einen Moment, Cowboy. Suchst du Gesellschaft oder hast du etwas Dienstliches auf dem Herzen?“', d.content);

      const menu = document.createElement('div');
      menu.style.display = 'flex';
      menu.style.flexDirection = 'column';
      menu.style.gap = '8px';
      menu.style.margin = '14px 0';

      // Option 1: Bounty Board
      const b1 = document.createElement('button');
      b1.className = 'rdo-dialog-btn rdo-dialog-btn--primary';
      b1.textContent = '📜 Steckbriefe & Kopfgelder ansehen';
      b1.addEventListener('click', () => {
        try { renderBountyBoard(); } catch (err) { console.error(err); }
      });
      menu.appendChild(b1);

      // Option 2: Town Law
      const b2 = document.createElement('button');
      b2.className = 'rdo-dialog-btn';
      b2.textContent = '⚖️ Gesetz & Waffenverbot in Valentine erfragen';
      b2.addEventListener('click', () => {
        try { renderLawInfo(); } catch (err) { console.error(err); }
      });
      menu.appendChild(b2);

      // Option 3: Leave
      const b3 = document.createElement('button');
      b3.className = 'rdo-dialog-btn rdo-dialog-btn--secondary';
      b3.textContent = '„Ich schaue später wieder vorbei.“ (Verlassen)';
      b3.addEventListener('click', () => this.close());
      menu.appendChild(b3);

      d.content.appendChild(menu);
    };

    const renderBountyBoard = () => {
      d.content.innerHTML = '';
      text('p', 'Die Polizistin deutet auf die von Einschusslöchern und Reißzwecken übersäte Korkwand hinter ihrem Schreibtisch.', d.content);

      const list = document.createElement('div');
      list.style.display = 'flex';
      list.style.flexDirection = 'column';
      list.style.gap = '10px';
      list.style.margin = '12px 0';

      const bounties = [
        {
          name: '„One-Eye“ Jack Dalton',
          crime: 'Pferdediebstahl & Überfall auf den Cumberland-Postwagen',
          reward: 25,
          status: 'Flüchtig in den Grizzlies'
        },
        {
          name: 'Barnaby Finch',
          crime: 'Falschspiel & Schlägerei im Smithfields Saloon',
          reward: 15,
          status: 'Letzte Sichtung: Östliche Waldgrenze'
        }
      ];

      for (const b of bounties) {
        const card = document.createElement('div');
        card.style.background = 'rgba(212,175,55,0.08)';
        card.style.border = '1px solid rgba(212,175,55,0.25)';
        card.style.borderRadius = '4px';
        card.style.padding = '10px 14px';
        card.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <b style="color:#ebdcb9; font-size:14px;">WANTED: ${b.name}</b>
            <span style="color:#ffd700; font-weight:bold; font-size:13px;">💰 ${b.reward} Coins</span>
          </div>
          <div style="color:#a89f91; font-size:12px; margin-top:4px;">Verbrechen: ${b.crime}</div>
          <div style="color:#786f61; font-size:11px; margin-top:2px;">Status: ${b.status}</div>
        `;
        list.appendChild(card);
      }

      d.content.appendChild(list);

      const back = document.createElement('button');
      back.className = 'rdo-dialog-btn rdo-dialog-btn--secondary';
      back.textContent = '← Zurück zur Polizistin';
      back.addEventListener('click', () => {
        try { renderMain(); } catch (err) { console.error(err); }
      });
      d.content.appendChild(back);
    };

    const renderLawInfo = () => {
      d.content.innerHTML = '';
      text('p', 'Die Polizistin rückt ihren Stern zurecht. „Wir dulden niemanden, der auf offener Straße um sich schießt. Wenn du deine Waffe ziehst und Unruhe stiftest, landest du schneller in meiner Zelle, als du nachladen kannst. Zum Üben gibt es den Schießstand hinter dem Büchsenmacher.“', d.content);

      const back = document.createElement('button');
      back.className = 'rdo-dialog-btn rdo-dialog-btn--secondary';
      back.textContent = '← Verstanden, Sheriff';
      back.addEventListener('click', () => {
        try { renderMain(); } catch (err) { console.error(err); }
      });
      d.content.appendChild(back);
    };

    renderMain();
    return d;
  }

  /**
   * Reverend Swanson - Chapel, Confession, Cemetery history & blessing
   */
  openReverend(): VenueDialog {
    this.close();
    const d = new VenueDialog(this.parent, 'Reverend Swanson · Kirche von Valentine');
    d.panel.dataset.venue = 'reverend';
    this.activeDialog = d;

    const renderMain = () => {
      d.content.innerHTML = '';
      text('p', '„Der Herr sei mit dir, verlorenes Schaf. Die Sorgen der Welt wiegen schwer auf den staubigen Straßen von Valentine, doch in diesem Gotteshaus findest du Ruhe und Einkehr. Wie kann ich dir helfen?“', d.content);

      const menu = document.createElement('div');
      menu.style.display = 'flex';
      menu.style.flexDirection = 'column';
      menu.style.gap = '8px';
      menu.style.margin = '14px 0';

      // Blessing
      const b1 = document.createElement('button');
      b1.className = 'rdo-dialog-btn rdo-dialog-btn--primary';
      b1.textContent = '✨ Um geistlichen Segen & Erholung bitten';
      b1.addEventListener('click', () => {
        try {
          ScreenEffects.applyInvincibleEffect(30000);
          d.content.innerHTML = '';
          text('p', 'Reverend Swanson legt dir sanft die Hand auf die Schulter und murmelt ein altes Bibelgebet aus dem Buch der Psalmen. Ein wohliges, warmes Gefühl durchströmt dich. Vitalität & Geist sind erneuert!', d.content);
          const back = document.createElement('button');
          back.className = 'rdo-dialog-btn rdo-dialog-btn--secondary';
          back.textContent = 'Amen (Zurück)';
          back.addEventListener('click', () => renderMain());
          d.content.appendChild(back);
        } catch (err) { console.error(err); }
      });
      menu.appendChild(b1);

      // Cemetery guidance
      const b2 = document.createElement('button');
      b2.className = 'rdo-dialog-btn';
      b2.textContent = '🪦 Über den Friedhof und die Grabstätten sprechen';
      b2.addEventListener('click', () => {
        try {
          if (this.callbacks.onOpenCemetery) {
            this.callbacks.onOpenCemetery();
          } else {
            renderCemeteryLore();
          }
        } catch (err) { console.error(err); }
      });
      menu.appendChild(b2);

      // Leave
      const b3 = document.createElement('button');
      b3.className = 'rdo-dialog-btn rdo-dialog-btn--secondary';
      b3.textContent = '„Auf Wiedersehen, Reverend.“ (Verlassen)';
      b3.addEventListener('click', () => this.close());
      menu.appendChild(b3);

      d.content.appendChild(menu);
    };

    const renderCemeteryLore = () => {
      d.content.innerHTML = '';
      text('p', 'Der Reverend blickt versonnen durch das Kirchenfenster hinüber zum Friedhof: „Dort draußen ruhen viele Pioniere, Farmer und Gesetzlose. Manche Grabsteine erzählen von großem Mut, andere von den harten Gefahren der Grenze. Du kannst jederzeit hinausgehen und ihre Inschriften studieren.“', d.content);
      const back = document.createElement('button');
      back.className = 'rdo-dialog-btn rdo-dialog-btn--secondary';
      back.textContent = '← Zurück zum Altar';
      back.addEventListener('click', () => {
        try { renderMain(); } catch (err) { console.error(err); }
      });
      d.content.appendChild(back);
    };

    renderMain();
    return d;
  }

  /**
   * Dr. Barnes - Town Doctor, Health Healing & Medical Tonics
   */
  openDoctor(): VenueDialog {
    this.close();
    const d = new VenueDialog(this.parent, 'Dr. Barnes · Arztpraxis & Apotheke');
    d.panel.dataset.venue = 'doctor';
    this.activeDialog = d;

    const renderMain = () => {
      d.content.innerHTML = '';
      text('p', 'Dr. Barnes wäscht sich die Hände über einer Porzellanschüssel und dreht sich um: „Guten Tag. Du siehst etwas mitgenommen aus vom Ritt über die schlammigen Straßen. Brauchst du eine Wundversorgung oder etwas aus meiner Apothekerauswahl?“', d.content);

      const balance = WalletService.getSyncBalance();
      const balEl = document.createElement('div');
      balEl.style.fontSize = '12px';
      balEl.style.color = '#ffd700';
      balEl.style.margin = '4px 0 12px 0';
      balEl.textContent = `Dein Münzbeutel: ${balance} Coins`;
      d.content.appendChild(balEl);

      const menu = document.createElement('div');
      menu.style.display = 'flex';
      menu.style.flexDirection = 'column';
      menu.style.gap = '8px';

      // Heal
      const b1 = document.createElement('button');
      b1.className = 'rdo-dialog-btn rdo-dialog-btn--primary';
      b1.textContent = '🩹 Wundbehandlung & Pflaster (5 Coins)';
      b1.addEventListener('click', async () => {
        try {
          if (WalletService.getSyncBalance() < 5n) {
            alert('Nicht genügend Coins für eine Behandlung!');
            return;
          }
          const ok = await WalletService.reserveBet(5, 'doctor-heal');
          if (!ok) return;
          this.callbacks.onChanged?.();
          ScreenEffects.applyInvincibleEffect(30000);
          d.content.innerHTML = '';
          text('p', 'Dr. Barnes reinigt gekonnt deine Schrammen und legt einen festen Verband an. Deine Vitalität ist wieder bei 100%!', d.content);
          const back = document.createElement('button');
          back.className = 'rdo-dialog-btn rdo-dialog-btn--secondary';
          back.textContent = 'Danke, Doktor (Zurück)';
          back.addEventListener('click', () => renderMain());
          d.content.appendChild(back);
        } catch (err) { console.error(err); }
      });
      menu.appendChild(b1);

      // Buy Snake Oil / Patent Medicine
      const b2 = document.createElement('button');
      b2.className = 'rdo-dialog-btn';
      b2.textContent = '🧪 Wundertinktur / Snake Oil kaufen (8 Coins)';
      b2.addEventListener('click', async () => {
        try {
          if (WalletService.getSyncBalance() < 8n) {
            alert('Nicht genügend Coins!');
            return;
          }
          const ok = await WalletService.reserveBet(8, 'doctor-snake-oil');
          if (!ok) return;
          this.callbacks.onChanged?.();
          ScreenEffects.applyInvincibleEffect(60000);
          d.content.innerHTML = '';
          text('p', 'Du erhältst eine Flasche feinstes patentiertes Schlangenöl in bernsteinfarbenem Glas. Belebt Körper und Konzentration!', d.content);
          const back = document.createElement('button');
          back.className = 'rdo-dialog-btn rdo-dialog-btn--secondary';
          back.textContent = 'Weiter (Zurück)';
          back.addEventListener('click', () => renderMain());
          d.content.appendChild(back);
        } catch (err) { console.error(err); }
      });
      menu.appendChild(b2);

      // Leave
      const b3 = document.createElement('button');
      b3.className = 'rdo-dialog-btn rdo-dialog-btn--secondary';
      b3.textContent = '„Mir fehlt nichts, danke.“ (Verlassen)';
      b3.addEventListener('click', () => this.close());
      menu.appendChild(b3);

      d.content.appendChild(menu);
    };

    renderMain();
    return d;
  }

  /**
   * Gunsmith Arthur - Firearms, Ammunition & Shooting Range
   */
  openGunsmith(): VenueDialog {
    this.close();
    const d = new VenueDialog(this.parent, 'Arthur Gunsmith · Büchsenmacher Valentine');
    d.panel.dataset.venue = 'gunsmith';
    this.activeDialog = d;

    const GUNSMITH_WEAPONS = [
      {
        id: 'navy_revolver',
        name: 'Navy Revolver',
        caliber: '.36 Perkussionszylinder',
        desc: 'Colt 1851 Navy Perkussionsrevolver mit 7.5" Achtkantlauf und graviertem Zylinder. Exzellente Präzision und schnelle Schussfolge.',
        price: 65,
        damage: 70,
        range: 65,
        fireRate: 60,
        img: '/assets/weapons/navy_revolver.png',
        ammoId: 'ammo_revolver'
      },
      {
        id: 'cattleman_revolver',
        name: 'Cattleman Revolver',
        caliber: '.45 Colt Single-Action',
        desc: 'Colt Single Action Army 1873 · 4.75" Lauf · Blauer Stahl & Walnussholz. Schneller Zieh- und Spannmechanismus.',
        price: 50,
        damage: 60,
        range: 55,
        fireRate: 70,
        img: '/assets/weapons/cattleman_revolver.png',
        ammoId: 'ammo_revolver'
      },
      {
        id: 'semi_auto_pistol',
        name: 'Halbautomatische Pistole',
        caliber: '7.63×25mm Mauser',
        desc: 'Mauser C96 Kastenmagazin-Selbstlader. Rasante Feuerrate und schnelles Nachladen via 10-Schuss Ladestreifen.',
        price: 85,
        damage: 50,
        range: 50,
        fireRate: 90,
        img: '/assets/weapons/semi_auto_pistol.png',
        ammoId: 'ammo_pistol'
      },
      {
        id: 'carcano_rifle',
        name: 'Carcano Scharfschützengewehr',
        caliber: '6.5×52mm Carcano',
        desc: 'Repetier-Präzisionsgewehr mit Zielfernrohr. Hohe Geschossgeschwindigkeit und minimale Ballistik-Abweichung auf Weite.',
        price: 140,
        damage: 85,
        range: 95,
        fireRate: 45,
        img: '/assets/weapons/carcano_rifle.png',
        ammoId: 'ammo_sniper'
      },
      {
        id: 'sniper_rifle',
        name: 'Rolling Block Scharfschützengewehr',
        caliber: '.45-70 High-Power',
        desc: 'Schweres Einzellader-Präzisionsgewehr mit 4x-Vergrößerungsoptik. Tödliche Mannstoppwirkung auf maximale Distanz.',
        price: 160,
        damage: 95,
        range: 100,
        fireRate: 30,
        img: '/assets/weapons/sniper_rifle.png',
        ammoId: 'ammo_sniper'
      },
      {
        id: 'shotgun',
        name: 'Doppelläufige Schrotflinte',
        caliber: '12-Gauge Buckshot',
        desc: 'Klassische Coach Gun mit Doppelabzug. Verheerende Schrotstreuung auf kurze Distanz bei Kutschenüberfällen und im Saloon.',
        price: 95,
        damage: 90,
        range: 35,
        fireRate: 50,
        img: '/assets/weapons/shotgun.png',
        ammoId: 'ammo_shotgun'
      },
      {
        id: 'repeater_rifle',
        name: 'Winchester 1873 Repetierer',
        caliber: '.44-40 Winchester WCF',
        desc: 'Der legendäre Unterhebelrepetierer mit 14-Schuss Röhrenmagazin. Hohe Zuverlässigkeit und verlässliche Schusskadenz.',
        price: 120,
        damage: 65,
        range: 75,
        fireRate: 65,
        img: '/assets/weapons/repeater_rifle.png',
        ammoId: 'ammo_repeater'
      },
      {
        id: 'hunting_bow',
        name: 'Verstärkter Jagd-Bogen',
        caliber: 'Lautlose Jagdpfeile',
        desc: 'Eibenholz-Langbogen mit gewachster Sehne. Lautlos für die Pirschjagd und schont die Fellqualität erlegter Wildtiere.',
        price: 40,
        damage: 75,
        range: 60,
        fireRate: 40,
        img: '/assets/weapons/hunting_bow.png',
        ammoId: 'ammo_arrows'
      }
    ];

    const GUNSMITH_AMMO = [
      {
        id: 'ammo_revolver',
        name: 'Revolver-Munition (.45 Colt / .36)',
        caliber: '.45 / .36 Blei',
        qty: 30,
        desc: 'Schachtel mit 30 Bleigeschossen für Navy & Cattleman Revolver.',
        price: 4,
        img: '/assets/ammo/ammo_revolver.png'
      },
      {
        id: 'ammo_pistol',
        name: 'Pistolen-Munition (7.63mm)',
        caliber: '7.63mm Vollmantel',
        qty: 40,
        desc: 'Schachtel mit 40 Vollmantel-Patronen für die Mauser C96 Pistole.',
        price: 5,
        img: '/assets/ammo/ammo_pistol.png'
      },
      {
        id: 'ammo_repeater',
        name: 'Repetierer-Munition (.44-40)',
        caliber: '.44-40 Zentralfeuer',
        qty: 40,
        desc: 'Schachtel mit 40 Winchester-Zentralfeuerpatronen für Repetiergewehre.',
        price: 6,
        img: '/assets/ammo/ammo_repeater.png'
      },
      {
        id: 'ammo_sniper',
        name: 'Scharfschützen-Munition (.45-70 HV)',
        caliber: '.45-70 High Velocity',
        qty: 20,
        desc: 'Schachtel mit 20 Präzisionspatronen mit verstärkter Pulverladung für Carcano & Rolling Block.',
        price: 8,
        img: '/assets/ammo/ammo_sniper.png'
      },
      {
        id: 'ammo_shotgun',
        name: 'Schrotpatronen (12-Gauge Buckshot)',
        caliber: '12-Gauge Schrot',
        qty: 20,
        desc: 'Schachtel mit 20 schweren Buckshot-Schrotpatronen für Doppelflinten.',
        price: 6,
        img: '/assets/ammo/ammo_shotgun.png'
      },
      {
        id: 'ammo_arrows',
        name: 'Jagdpfeile & Köcher',
        caliber: 'Gefiederte Stahlspitzen',
        qty: 15,
        desc: 'Bündel mit 15 gefiederten Jagdpfeilen aus Zedernholz mit gehärteten Stahlspitzen.',
        price: 3,
        img: '/assets/ammo/ammo_arrows.png'
      }
    ];

    const buy = (itemId: string, price: number, quantity = 1, unique = false) => {
      if (!WalletService.canPurchaseLocalItems) {
        d.status.textContent = 'Käufe sind in der lokalen Solo-Vorschau verfügbar.';
        return false;
      }
      if (!WalletService.purchaseLocalItem(itemId, price, { quantity, unique })) {
        d.status.textContent = unique && LocalAccountStore.hasItem(itemId)
          ? 'Diese Waffe besitzt du bereits.'
          : 'Nicht genügend Coins für diesen Kauf.';
        return false;
      }
      this.callbacks.onGunsmithPurchase?.();
      this.callbacks.onChanged?.();
      return true;
    };

    const renderMain = () => {
      d.content.innerHTML = '';
      text('p', 'Büchsenmacher Arthur wischt mit einem öligen Lappen über den polierten Holzschaft einer Winchester 1873: „Willkommen im besten Waffenladen von New Hanover. Ich führe Colts, Repetierer, Scharfschützengewehre, Flinten und Jagdbögen in erstklassigem Zustand. Brauchst du Munition oder willst du deine Treffsicherheit am Schießstand testen?“', d.content);

      const balance = WalletService.getSyncBalance();
      const balEl = document.createElement('div');
      balEl.style.fontSize = '12px';
      balEl.style.color = '#ffd700';
      balEl.style.margin = '4px 0 12px 0';
      balEl.textContent = `Dein Münzbeutel: ${balance} Coins`;
      d.content.appendChild(balEl);

      const menu = document.createElement('div');
      menu.style.display = 'flex';
      menu.style.flexDirection = 'column';
      menu.style.gap = '8px';

      // Shooting Range
      const b1 = document.createElement('button');
      b1.className = 'rdo-dialog-btn rdo-dialog-btn--primary';
      b1.textContent = '🎯 Zum Schießstand (Zielschießen auf Flaschen & Scheiben)';
      b1.addEventListener('click', () => {
        try {
          if (this.callbacks.onOpenShootingRange) {
            this.callbacks.onOpenShootingRange();
          } else {
            alert('Schießstand öffnet …');
          }
        } catch (err) { console.error(err); }
      });
      menu.appendChild(b1);

      const quickAmmo = d.button('📦 Revolver-Munition nachfüllen (4 Coins)', () => {
        if (!buy('ammo_revolver', 4, 30)) return;
        d.content.replaceChildren();
        text('p', 'Arthur überreicht dir eine Schachtel mit 30 Revolverpatronen (.45 Colt).', d.content);
        const back = d.button('Wunderbar (Zurück)', renderMain);
        back.className = 'rdo-dialog-btn rdo-dialog-btn--secondary';
        d.status.textContent = 'Revolver-Munition gekauft.';
      }, menu);
      quickAmmo.className = 'rdo-dialog-btn';
      quickAmmo.disabled = !WalletService.canPurchaseLocalItems;

      // Weapon Catalog inspection
      const b3 = document.createElement('button');
      b3.className = 'rdo-dialog-btn';
      b3.textContent = '📖 Waffen-Katalog (8 Schusswaffen & Jagdbögen)';
      b3.addEventListener('click', () => {
        try { renderCatalog(); } catch (err) { console.error(err); }
      });
      menu.appendChild(b3);

      // Ammo Shop inspection
      const bAmmo = document.createElement('button');
      bAmmo.className = 'rdo-dialog-btn';
      bAmmo.textContent = '🏹 Munitions- & Pfeillager (6 Kaliber & Pfeile)';
      bAmmo.addEventListener('click', () => {
        try { renderAmmoShop(); } catch (err) { console.error(err); }
      });
      menu.appendChild(bAmmo);

      const dynamiteCount = LocalAccountStore.getItemCount(DYNAMITE.itemId);
      const buyDynamite = d.button(
        `Dynamit kaufen (${DYNAMITE.price} Coins) · Vorrat: ${dynamiteCount}`,
        () => {
          if (!buy(DYNAMITE.itemId, DYNAMITE.price)) return;
          renderMain();
          d.status.textContent = 'Ein Dynamit gekauft und im Inventar abgelegt.';
        },
        menu,
      );
      buyDynamite.className = 'rdo-dialog-btn rdo-dynamite-offer';
      const dynamiteImage = document.createElement('img');
      dynamiteImage.src = DYNAMITE.image;
      dynamiteImage.alt = '';
      dynamiteImage.width = 52;
      dynamiteImage.height = 38;
      buyDynamite.prepend(dynamiteImage);
      buyDynamite.disabled = !WalletService.canPurchaseLocalItems;
      if (buyDynamite.disabled) text('p', 'Käufe sind in der lokalen Solo-Vorschau verfügbar.', menu);

      // Leave
      const b4 = document.createElement('button');
      b4.className = 'rdo-dialog-btn rdo-dialog-btn--secondary';
      b4.textContent = '„Ich schau mich nur um.“ (Verlassen)';
      b4.addEventListener('click', () => {
        try { this.close(); } catch (err) { console.error(err); }
      });
      menu.appendChild(b4);

      d.content.appendChild(menu);
    };

    const renderCatalog = () => {
      d.content.innerHTML = '';
      text('p', 'Arthur legt den illustrierten 1899er Handelskatalog auf die Theke: „Wähle mit Bedacht, Partner. Jede Waffe hat ihren eigenen Charakter.“', d.content);

      const balance = WalletService.getSyncBalance();
      const balEl = document.createElement('div');
      balEl.style.fontSize = '12px';
      balEl.style.color = '#ffd700';
      balEl.style.margin = '4px 0 10px 0';
      balEl.textContent = `Dein Münzbeutel: ${balance} Coins`;
      d.content.appendChild(balEl);

      const list = document.createElement('div');
      list.style.display = 'flex';
      list.style.flexDirection = 'column';
      list.style.gap = '10px';
      list.style.margin = '10px 0';
      list.style.maxHeight = '360px';
      list.style.overflowY = 'auto';
      list.style.paddingRight = '4px';

      for (const w of GUNSMITH_WEAPONS) {
        const isOwned = LocalAccountStore.hasItem(w.id);
        const card = document.createElement('div');
        card.style.background = isOwned ? 'rgba(76,175,80,0.08)' : 'rgba(212,175,55,0.08)';
        card.style.border = isOwned ? '1px solid rgba(76,175,80,0.35)' : '1px solid rgba(212,175,55,0.25)';
        card.style.borderRadius = '4px';
        card.style.padding = '10px 12px';
        card.style.display = 'flex';
        card.style.flexDirection = 'column';
        card.style.gap = '6px';

        card.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <div style="display:flex; align-items:center; gap:8px;">
              <img src="${w.img}" alt="${w.name}" style="width:48px; height:48px; object-fit:contain; border-radius:3px; background:rgba(0,0,0,0.25); border:1px solid rgba(212,175,55,0.2);" onerror="this.style.display='none'" />
              <div>
                <b style="color:#ebdcb9; font-size:13px;">${w.name}</b>
                <div style="font-size:10px; color:#c5a059;">${w.caliber}</div>
              </div>
            </div>
            <div style="text-align:right;">
              ${isOwned ? '<span style="color:#81c784; font-weight:bold; font-size:12px;">✓ Im Besitz</span>' : `<span style="color:#ffd700; font-weight:bold; font-size:13px;">${w.price} Coins</span>`}
            </div>
          </div>
          <div style="font-size:11px; color:#a89f91; line-height:1.3;">${w.desc}</div>
          <div style="display:flex; gap:12px; font-size:10px; color:#8c8273; background:rgba(0,0,0,0.15); padding:3px 6px; border-radius:3px;">
            <span>⚔️ Schaden: <b style="color:#ebdcb9;">${w.damage}</b></span>
            <span>🎯 Reichweite: <b style="color:#ebdcb9;">${w.range}</b></span>
            <span>⚡ Kadenz: <b style="color:#ebdcb9;">${w.fireRate}</b></span>
          </div>
        `;

        if (!isOwned) {
          const buyBtn = d.button(`Waffe kaufen (${w.price} Coins)`, () => {
            if (!buy(w.id, w.price, 1, true)) return;
            renderCatalog();
            d.status.textContent = `${w.name} gekauft.`;
          }, card);
          buyBtn.className = 'rdo-dialog-btn rdo-dialog-btn--primary';
          buyBtn.disabled = !WalletService.canPurchaseLocalItems;
        }

        list.appendChild(card);
      }

      d.content.appendChild(list);

      const back = document.createElement('button');
      back.className = 'rdo-dialog-btn rdo-dialog-btn--secondary';
      back.textContent = '← Zurück zu Arthur';
      back.addEventListener('click', () => {
        try { renderMain(); } catch (err) { console.error(err); }
      });
      d.content.appendChild(back);
    };

    const renderAmmoShop = () => {
      d.content.innerHTML = '';
      text('p', 'Arthur deutet auf die gefüllten Holzregale: „Hier findest du Patronen und Pfeile für jede Waffe. Ein Revolver ohne Blei ist im Notfall nur ein teurer Schürhaken.“', d.content);

      const balance = WalletService.getSyncBalance();
      const balEl = document.createElement('div');
      balEl.style.fontSize = '12px';
      balEl.style.color = '#ffd700';
      balEl.style.margin = '4px 0 10px 0';
      balEl.textContent = `Dein Münzbeutel: ${balance} Coins`;
      d.content.appendChild(balEl);

      const list = document.createElement('div');
      list.style.display = 'flex';
      list.style.flexDirection = 'column';
      list.style.gap = '10px';
      list.style.margin = '10px 0';
      list.style.maxHeight = '360px';
      list.style.overflowY = 'auto';
      list.style.paddingRight = '4px';

      for (const a of GUNSMITH_AMMO) {
        const ownedCount = LocalAccountStore.getItemCount(a.id);
        const card = document.createElement('div');
        card.style.background = 'rgba(212,175,55,0.08)';
        card.style.border = '1px solid rgba(212,175,55,0.25)';
        card.style.borderRadius = '4px';
        card.style.padding = '10px 12px';
        card.style.display = 'flex';
        card.style.flexDirection = 'column';
        card.style.gap = '6px';

        card.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <div style="display:flex; align-items:center; gap:8px;">
              <img src="${a.img}" alt="${a.name}" style="width:48px; height:48px; object-fit:contain; border-radius:3px; background:rgba(0,0,0,0.25); border:1px solid rgba(212,175,55,0.2);" onerror="this.style.display='none'" />
              <div>
                <b style="color:#ebdcb9; font-size:13px;">${a.name}</b>
                <div style="font-size:10px; color:#c5a059;">Packung: ${a.qty} Stück · Typ: ${a.caliber}</div>
              </div>
            </div>
            <div style="text-align:right;">
              <span style="color:#ffd700; font-weight:bold; font-size:13px;">${a.price} Coins</span>
              <div style="font-size:10px; color:#81c784; margin-top:2px;">Vorrat: ${ownedCount} Stk.</div>
            </div>
          </div>
          <div style="font-size:11px; color:#a89f91; line-height:1.3;">${a.desc}</div>
        `;

        const buyBtn = d.button(`Auffüllen (+${a.qty} Stk. für ${a.price} Coins)`, () => {
          if (!buy(a.id, a.price, a.qty)) return;
          renderAmmoShop();
          d.status.textContent = `${a.qty} Stück gekauft und im Inventar abgelegt.`;
        }, card);
        buyBtn.className = 'rdo-dialog-btn rdo-dialog-btn--primary';
        buyBtn.disabled = !WalletService.canPurchaseLocalItems;

        list.appendChild(card);
      }

      d.content.appendChild(list);

      const back = document.createElement('button');
      back.className = 'rdo-dialog-btn rdo-dialog-btn--secondary';
      back.textContent = '← Zurück zu Arthur';
      back.addEventListener('click', () => {
        try { renderMain(); } catch (err) { console.error(err); }
      });
      d.content.appendChild(back);
    };

    renderMain();
    return d;
  }
}
