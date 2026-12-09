import type { HotelAtm } from './HotelAtm';
import { formatCoins, WalletService } from '../economy/WalletService';
import { HOTEL_ATM_LIMIT } from '../economy/LocalAccountStore';
import { MusicPlayer } from './MusicPlayer';
import { VenueDialog, text } from './VenueDialog';
import { BankDesk } from './BankDesk';
import { SaloonBar } from './SaloonBar';
import { CinemaPlayer } from './CinemaPlayer';
import { MemorialRoom } from './MemorialRoom';
import { StationDesk } from './StationDesk';
import { ArtworkViewer, SALOON_ARTWORK_SLOTS } from './ArtworkViewer';
import type { ArtworkStore, SaloonArtworkSlotId } from './SaloonArtwork';
import { HotelGuestDialog } from './HotelGuestDialog';
import { JailPrisonerDialog } from './JailPrisonerDialog';
import { MazdaVehicleDialog, type VehicleRole } from './MazdaVehicleDialog';
import { TownNpcs } from '../npcs/TownNpcs';
import { CemeteryModal } from './CemeteryModal';
import { ShootingRangeModal } from '../gunplay/ShootingRangeModal';
import type { ScreenCorners } from './CinemaScreen';
import type { TrainDeliveryState } from '@rdo-rpg/shared';

export class VenueActivities {
  private dialog?: VenueDialog;
  private bank: BankDesk;
  private bar: SaloonBar;
  private cinema: CinemaPlayer;
  private memorial: MemorialRoom;
  private music: MusicPlayer;
  private station: StationDesk;
  private artwork: ArtworkViewer;
  private hotelGuest: HotelGuestDialog;
  private jailPrisoner: JailPrisonerDialog;
  private townNpcs: TownNpcs;
  private cemetery: CemeteryModal;
  private shootingRange: ShootingRangeModal;
  private mazda: MazdaVehicleDialog;
  private saloon = false;
  hotelAtm?: HotelAtm;
  onHotelCoffeeUse?: (actor: 'player' | 'guest') => boolean;
  canOfferHotelCoffee?: () => boolean;
  onHotelUpperSeat?: (kind: 'hotel_whirlpool' | 'hotel_upper_sofa', seat: number) => boolean;
  onGarageToggle?: () => boolean;
  onDriveVehicle?: (role: VehicleRole) => boolean;
  onHotelScene?: (scene: 'room' | 'robbery' | 'saloon') => boolean;
  onBartenderHonk?: () => void;
  onBartenderDuel?: () => void;
  onQuakeArena?: () => void;
  onGunsmithPurchase?: () => void;
  readStationTrainStatus?: () => TrainDeliveryState['status'];

  constructor(
    private parent: HTMLElement,
    changed: () => void = () => { },
    onMusicExpand: () => void = () => { },
    artworkStore?: ArtworkStore,
  ) {
    this.bank = new BankDesk(changed, undefined, () => this.onQuakeArena?.());
    this.bar = new SaloonBar(changed);
    this.cinema = new CinemaPlayer(parent, changed);
    this.memorial = new MemorialRoom(changed);
    this.station = new StationDesk(changed, () => this.readStationTrainStatus?.());
    this.artwork = new ArtworkViewer({ store: artworkStore });
    this.cemetery = new CemeteryModal(parent, changed);
    this.shootingRange = new ShootingRangeModal(parent, changed);
    this.townNpcs = new TownNpcs(parent, {
      onChanged: changed,
      onOpenCemetery: () => this.open('cemetery'),
      onOpenShootingRange: () => this.open('shooting_range'),
      onGunsmithPurchase: () => this.onGunsmithPurchase?.()
    });
    this.hotelGuest = new HotelGuestDialog(parent, {
      onChanged: changed,
      onWettsaufen: () => this.open('drinks'),
      onScene: scene => this.onHotelScene?.(scene) ?? false
    });
    this.jailPrisoner = new JailPrisonerDialog(parent, {
      onChanged: changed,
      onBailPaid: () => changed()
    });
    this.mazda = new MazdaVehicleDialog(parent, {
      onChanged: changed,
      onGarageDoorToggled: () => changed()
    });
    this.music = new MusicPlayer(parent, () => {
      try {
        this.dialog?.close();
        this.dialog = undefined;
      } catch (err) {
        console.error('[VenueActivities] Error closing dialog on music expand:', err);
      }
      try {
        onMusicExpand();
      } catch (err) {
        console.error('[VenueActivities] Error in onMusicExpand callback:', err);
      }
    });
  }

  get isOpen() {
    return (
      Boolean(this.dialog?.isOpen) ||
      this.music.isOpen ||
      this.cinema.isOpen ||
      this.memorial.isOpen ||
      this.artwork.isOpen ||
      this.hotelGuest.isOpen ||
      this.townNpcs.isOpen ||
      this.cemetery.isOpen ||
      this.shootingRange.isOpen ||
      this.mazda.isOpen
    );
  }

  get flirtLocation(): string | undefined {
    if (!this.dialog?.isOpen) return;
    const venue = this.dialog.panel.dataset.venue;
    if (venue === 'bartender-flirt') return 'smithfields-saloon';
    if (venue === 'sheriff-flirt') return 'val-03-jail-ext';
  }

  openSheriffFlirt(approach: () => void): void {
    this.close(false);
    const d = new VenueDialog(this.parent, 'Flirt mit der Polizistin', undefined, 'Szene beenden');
    this.dialog = d;
    d.panel.dataset.venue = 'sheriff-flirt';
    d.button('Näherkommen', approach);
    d.button('Dienstliches', () => this.open('sheriff'));
  }

  setFlirtCaption(caption: string): void {
    const status = this.flirtLocation ? this.dialog?.status : undefined;
    if (status && status.textContent !== caption) status.textContent = caption;
  }

  get mazdaVehicle() {
    return this.mazda;
  }

  supports(kind?: string) {
    return (
      kind === 'music' ||
      kind === 'drinks' ||
      kind === 'bank' ||
      (kind === 'hotel_atm' && Boolean(this.hotelAtm)) ||
      kind === 'hotel_reception' ||
      kind === 'hotel_storage' || kind === 'hotel_drawer' ||
      kind === 'hotel_whirlpool' || kind === 'hotel_upper_sofa' ||
      (kind === 'hotel_coffee' && Boolean(this.onHotelCoffeeUse)) ||
      kind === 'cinema' ||
      kind === 'theater' ||
      kind === 'memorial' ||
      kind === 'trophy' ||
      kind === 'station' ||
      kind === 'station_master' ||
      kind === 'station_info' ||
      kind === 'station_planning_board' ||
      kind === 'artwork' ||
      kind === 'picture' ||
      kind === 'sit' ||
      kind === 'talk' ||
      kind === 'hotel_guest' ||
      kind === 'hotel_lady' ||
      kind === 'jail_prisoner_left' ||
      kind === 'jail_prisoner_right' ||
      kind === 'prisoner' ||
      kind === 'prisoner_left' ||
      kind === 'prisoner_right' ||
      kind === 'inspect' ||
      kind === 'read' ||
      kind === 'sheriff' ||
      kind === 'reverend' ||
      kind === 'doctor' ||
      kind === 'gunsmith' ||
      kind === 'cemetery' ||
      kind === 'cemetery-reading' ||
      kind === 'shooting_range' ||
      kind === 'doctor_shed_garage_door' ||
      kind === 'mazda_drive' ||
      kind === 'mazda_passenger' ||
      kind === 'garage_door' ||
      kind === 'mazda'
    );
  }

  openTownRoutine(name: string, line: string): void {
    this.close();
    this.dialog = this.townNpcs.openRoutine(name, line);
  }

  open(kind?: string, artworkSlot?: SaloonArtworkSlotId, buildingId?: string) {
    this.close(kind !== 'cinema' && kind !== 'theater');
    try {
      if (kind === 'music') {
        this.music.open();
        return;
      }
      if (kind === 'cinema' || kind === 'theater') {
        this.dialog = this.cinema.open(this.parent);
        return;
      }
      if (kind === 'memorial' || kind === 'trophy') {
        this.dialog = this.memorial.open(this.parent);
        return;
      }
      if (kind === 'hotel_whirlpool' || kind === 'hotel_upper_sofa') {
        const dialog = new VenueDialog(this.parent, kind === 'hotel_whirlpool' ? 'Whirlpool' : 'Couch in der Hotellounge');
        this.dialog = dialog;
        dialog.panel.dataset.venue = kind;
        for (let index = 0; index < 6; index++) {
          dialog.button(`Platz ${index + 1}`, () => {
            if (this.onHotelUpperSeat?.(kind, index)) this.close();
            else dialog.status.textContent = 'Dieser Platz ist von hier gerade nicht erreichbar.';
          });
        }
        return;
      }
      if (kind === 'hotel_storage' || kind === 'hotel_drawer') {
        const wardrobe = kind === 'hotel_storage';
        const dialog = new VenueDialog(this.parent, wardrobe ? 'Kleiderschrank' : 'Nachttisch');
        this.dialog = dialog;
        dialog.panel.dataset.venue = kind;
        text('p', wardrobe ? 'Im Schrank hängen ein Mantel und Ersatzkleider.' : 'In der Schublade liegen Briefpapier und ein Bleistift.', dialog.content);
        return;
      }
      if (kind === 'hotel_reception') {
        const dialog = new VenueDialog(this.parent, 'Empfang · Saints Hotel');
        this.dialog = dialog;
        dialog.panel.dataset.venue = 'hotel-reception';
        text('p', '„Willkommen im Saints Hotel. Die Zimmer liegen oben. In der Lobby könnt Ihr Euch am Kamin aufwärmen.“', dialog.content);
        return;
      }
      if (kind === 'hotel_coffee' && this.onHotelCoffeeUse) {
        const dialog = new VenueDialog(this.parent, 'Couchtisch am Kamin');
        this.dialog = dialog;
        dialog.panel.dataset.venue = 'hotel-coffee';
        const run = (actor: 'player' | 'guest') => {
          if (this.onHotelCoffeeUse?.(actor)) this.close();
          else dialog.status.textContent = 'Die Besucherin ist gerade nicht verfügbar.';
        };
        dialog.button('Bong benutzen', () => run('player'));
        const offer = dialog.button('Der Besucherin anbieten', () => run('guest'));
        offer.disabled = !this.canOfferHotelCoffee?.();
        if (offer.disabled) text('p', 'Die Besucherin ist gerade nicht in der Nähe.', dialog.content);
        return;
      }
      if (kind === 'hotel_atm' && this.hotelAtm) {
        const atm = this.hotelAtm;
        const dialog = new VenueDialog(this.parent, 'Bankautomat · Saints Hotel');
        this.dialog = dialog;
        dialog.panel.dataset.venue = 'hotel-atm';
        text('p', `Kontostand: ${formatCoins(WalletService.getSyncBalance())} Coins`, dialog.content);
        if (WalletService.canPurchaseLocalItems) {
          text('p', `Sprengungen heute verfügbar: ${atm.remaining}/${HOTEL_ATM_LIMIT}`, dialog.content);
        }
        if (atm.busy) text('p', 'Der Automat ist vorübergehend außer Betrieb.', dialog.content);
        if (atm.canDetonate) dialog.button('Bankautomat sprengen', () => {
          if (atm.start()) this.close();
          else dialog.status.textContent = 'Die Sprengung ist gerade nicht möglich.';
        });
        return;
      }
      if (kind === 'bank') {
        this.dialog = this.bank.open(this.parent);
        return;
      }
      if (kind === 'drinks') {
        this.dialog = this.bar.open(this.parent, buildingId === 'second-saloon' ? 'keanes' : 'smithfields');
        return;
      }
      if (kind === 'bartender_flirt') {
        const d = new VenueDialog(this.parent, 'Flirt am Tresen · Smithfield’s', undefined, 'Szene beenden');
        this.dialog = d;
        d.panel.dataset.venue = 'bartender-flirt';
        d.button('Getränkekarte', () => this.open('drinks'));
        if (this.onBartenderHonk) d.button('Hupen', () => this.onBartenderHonk?.());
        if (this.onBartenderDuel) d.button('Wettsaufen', () => this.onBartenderDuel?.());
        return;
      }
      if (kind === 'artwork' || kind === 'picture') {
        this.dialog = this.artwork.open(this.parent, artworkSlot ? SALOON_ARTWORK_SLOTS[artworkSlot] : undefined);
        return;
      }
      if (kind === 'station' || kind === 'station_master' || kind === 'station_info' || kind === 'station_planning_board') {
        this.dialog = this.station.open(this.parent, kind);
        return;
      }
      if (kind === 'sit') {
        const d = (this.dialog = new VenueDialog(this.parent, 'Ausruhen & Hinsetzen'));
        d.panel.dataset.venue = 'sit';
        text('p', 'Du nimmst Platz und gönnst deinen Stiefeln eine Pause. In der ruhigen Atmosphäre regenerieren sich Vitalität und Ausdauer langsam.', d.content);
        const btn = d.button('Aufstehen & Weitergehen', () => this.close());
        btn.className = 'rdo-venue__order-btn';
        return;
      }
      if (kind === 'inspect' || kind === 'read') {
        const d = (this.dialog = new VenueDialog(this.parent, 'Valentine Daily Mail & Anschläge'));
        d.panel.dataset.venue = kind;
        text('p', 'Aktuelle Ausgabe des Valentine Daily Mail (1899) und lokale Bekanntmachungen:', d.content);
        const news = document.createElement('div');
        news.style.display = 'flex';
        news.style.flexDirection = 'column';
        news.style.gap = '10px';
        news.style.margin = '12px 0';
        news.innerHTML = `
          <div style="background:rgba(212,175,55,0.08); padding:10px 14px; border-left:3px solid #d4af37; border-radius:4px;">
            <b style="color:#ebdcb9;">🐂 Rekordpreise bei der Valentine Viehauktion</b>
            <div style="font-size:12px; color:#c5b8a5; margin-top:4px;">Die Nachfrage nach Fleisch in den Städten des Ostens treibt die Rinderpreise weiter an. Farmer aus Cumberland Falls und den Heartlands treiben große Herden ein.</div>
          </div>
          <div style="background:rgba(212,175,55,0.08); padding:10px 14px; border-left:3px solid #d4af37; border-radius:4px;">
            <b style="color:#ebdcb9;">❄️ Wetterwarnung: Schneestürme in den Grizzlies</b>
            <div style="font-size:12px; color:#c5b8a5; margin-top:4px;">Tiefdruckgebiete bringen schwere Schneefälle am Mount Hagen. Reisende nach Ambarino werden dringend vor plötzlichen Schneeverwehungen gewarnt.</div>
          </div>
          <div style="background:rgba(212,175,55,0.08); padding:10px 14px; border-left:3px solid #d4af37; border-radius:4px;">
            <b style="color:#ebdcb9;">🔍 Pinkerton Detective Agency Steckbriefe</b>
            <div style="font-size:12px; color:#c5b8a5; margin-top:4px;">Gesucht: Gesetzlose der Van-der-Linde-Bande nach Zugüberfällen in New Hanover. Belohnungen beim örtlichen Sheriff erhältlich.</div>
          </div>
        `;
        d.content.append(news);
        const btn = d.button('Zeitung weglegen', () => this.close());
        btn.className = 'rdo-venue__order-btn';
        return;
      }
      if (kind === 'hotel_guest' || kind === 'hotel_lady') {
        this.dialog = this.hotelGuest.open(this.parent);
        return;
      }
      if (
        kind === 'jail_prisoner_left' ||
        kind === 'jail_prisoner_right' ||
        kind === 'prisoner' ||
        kind === 'prisoner_left' ||
        kind === 'prisoner_right'
      ) {
        const cell = (kind === 'jail_prisoner_right' || kind === 'prisoner_right') ? 'cell_2' : 'cell_1';
        this.dialog = this.jailPrisoner.open(this.parent, cell);
        return;
      }
      if (kind === 'sheriff') {
        this.dialog = this.townNpcs.openSheriff();
        return;
      }
      if (kind === 'reverend') {
        this.dialog = this.townNpcs.openReverend();
        return;
      }
      if (kind === 'doctor') {
        this.dialog = this.townNpcs.openDoctor();
        return;
      }
      if (kind === 'gunsmith') {
        this.dialog = this.townNpcs.openGunsmith();
        return;
      }
      if (kind === 'cemetery' || kind === 'cemetery-reading') {
        this.dialog = this.cemetery.open(kind === 'cemetery-reading' ? 'epitaphs' : 'full');
        return;
      }
      if (kind === 'shooting_range') {
        this.dialog = this.shootingRange.open();
        return;
      }
      if (kind === 'doctor_shed_garage_door' || kind === 'garage_door') {
        if (this.onGarageToggle?.()) return;
        this.mazda.openGarageDoorPrompt();
        return;
      }
      if (kind === 'mazda_drive' || kind === 'mazda_passenger' || kind === 'mazda') {
        // Entering the barn-find is a world interaction: it always switches to the
        // real first-person cockpit instead of opening an instrument panel card.
        const role: VehicleRole = kind === 'mazda_passenger' ? 'passenger' : 'driver';
        if (this.onDriveVehicle?.(role)) return;
        const d = (this.dialog = new VenueDialog(this.parent, 'Mazda 323F'));
        d.panel.dataset.venue = 'mazda';
        text('p', 'Der Wagen ist hier nicht fahrbereit. Fahrzeug-Interaktionen sind nur im laufenden Spiel verfügbar.', d.content);
        const btn = d.button('Zurück', () => this.close());
        btn.className = 'rdo-venue__order-btn';
        return;
      }
      if (kind === 'talk') {
        const d = (this.dialog = new VenueDialog(this.parent, 'Gespräch mit Ortsansässigen'));
        d.panel.dataset.venue = 'talk';
        text('p', '„Guten Tag, Fremder! Pass auf deinen Geldbeutel auf, wenn du in Smithfield’s Saloon einkehrst. Manche Kartenspieler dort haben mehr Asse im Ärmel als im Deck. Und wenn du Arbeit suchst: Schau beim Sheriff oder am Bahnhof vorbei.“', d.content);
        const btn = d.button('Verabschieden', () => this.close());
        btn.className = 'rdo-venue__order-btn';
        return;
      }
      const d = (this.dialog = new VenueDialog(this.parent, 'Interaktion'));
      d.panel.dataset.venue = kind ?? 'unknown';
      text('p', 'Diese Interaktion ist derzeit nicht verfügbar.', d.content);
    } catch (err) {
      console.error('[VenueActivities] Error opening venue activity:', err);
      this.close();
    }
  }

  setBuilding(id?: string) {
    try {
      this.cinema.setScreenActive(id === 'val-07-magiclantern-ext');
      const inside = id === 'smithfields-saloon';
      if (this.saloon && !inside) {
        this.music.stop();
        this.close();
      }
      this.saloon = inside;
    } catch (err) {
      console.error('[VenueActivities] Error updating building context:', err);
    }
  }

  setSystemPaused(paused: boolean) {
    try {
      this.music.setSystemPaused(paused);
      if (paused) {
        this.cinema.stop();
        this.memorial.close();
      }
    } catch (err) {
      console.error('[VenueActivities] Error updating system paused state:', err);
    }
  }

  get cinemaProjecting() { return this.cinema.projecting; }
  updateCinemaProjection(corners?: ScreenCorners) {
    try {
      this.cinema.updateProjection(corners);
    } catch (err) {
      console.error('[VenueActivities] Error updating cinema projection:', err);
    }
  }

  close(stopCinema = true) {
    try {
      this.dialog?.close();
    } catch (err) {
      console.error('[VenueActivities] Error closing dialog:', err);
    }
    this.dialog = undefined;
    if (stopCinema) {
      try {
        this.cinema.stop();
      } catch (err) {
        console.error('[VenueActivities] Error stopping cinema:', err);
      }
    }
    try {
      this.memorial.close();
    } catch (err) {
      console.error('[VenueActivities] Error closing memorial:', err);
    }
    try {
      this.artwork.close();
    } catch (err) {
      console.error('[VenueActivities] Error closing artwork viewer:', err);
    }
    try {
      this.hotelGuest.close();
    } catch (err) {
      console.error('[VenueActivities] Error closing hotel guest dialog:', err);
    }
    try {
      this.jailPrisoner.close();
    } catch (err) {
      console.error('[VenueActivities] Error closing jail prisoner dialog:', err);
    }
    try {
      this.townNpcs.close();
    } catch (err) {
      console.error('[VenueActivities] Error closing town NPCs:', err);
    }
    try {
      this.cemetery.close();
    } catch (err) {
      console.error('[VenueActivities] Error closing cemetery modal:', err);
    }
    try {
      this.shootingRange.close();
    } catch (err) {
      console.error('[VenueActivities] Error closing shooting range:', err);
    }
    try {
      this.mazda.close();
    } catch (err) {
      console.error('[VenueActivities] Error closing mazda dialog:', err);
    }
    try {
      this.music.collapse();
    } catch (err) {
      console.error('[VenueActivities] Error collapsing music:', err);
    }
  }

  dispose() {
    this.close();
    try { this.music.dispose(); } catch (err) { console.error('[VenueActivities] Error disposing music:', err); }
    try { this.bank.dispose(); } catch (err) { console.error('[VenueActivities] Error disposing bank:', err); }
    try { this.bar.dispose(); } catch (err) { console.error('[VenueActivities] Error disposing bar:', err); }
    try { this.cinema.dispose(); } catch (err) { console.error('[VenueActivities] Error disposing cinema:', err); }
    try { this.memorial.dispose(); } catch (err) { console.error('[VenueActivities] Error disposing memorial:', err); }
    try { this.station.dispose(); } catch (err) { console.error('[VenueActivities] Error disposing station:', err); }
    try { this.townNpcs.close(); } catch (err) { console.error('[VenueActivities] Error closing town NPCs:', err); }
    try { this.cemetery.close(); } catch (err) { console.error('[VenueActivities] Error closing cemetery modal:', err); }
    try { this.shootingRange.close(); } catch (err) { console.error('[VenueActivities] Error closing shooting range:', err); }
    try { this.mazda.dispose(); } catch (err) { console.error('[VenueActivities] Error disposing mazda dialog:', err); }
  }
}
