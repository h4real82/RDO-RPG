// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  STATION_TICKETS,
  purchaseTrainTicket,
  StationDesk
} from './StationDesk';
import { WalletService } from '../economy/WalletService';
import { LocalAccountStore, createDefaultGuestProfile } from '../economy/LocalAccountStore';

describe('StationDesk Specifications and Ticket Booking (H4R-66 & H4R-67)', () => {
  let parent: HTMLDivElement;

  beforeEach(() => {
    LocalAccountStore.saveProfile(createDefaultGuestProfile());
    WalletService.setActiveProfile(null, false);

    parent = document.createElement('div');
    document.body.append(parent);
  });

  afterEach(() => {
    parent.remove();
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  describe('Ticket Catalog Metadata', () => {
    it('contains all canonical railway and telegraph destinations', () => {
      expect(STATION_TICKETS.length).toBe(4);

      const dests = STATION_TICKETS.map((t) => t.destination);
      expect(dests).toContain('Saint Denis');
      expect(dests).toContain('Rhodes & Flatneck Station');
      expect(dests).toContain('Blackwater & Great Plains');
      expect(dests).toContain('Telegrafenamt: Eildepesche');
    });

    it('ensures each ticket record has positive pricing and valid icons', () => {
      for (const ticket of STATION_TICKETS) {
        expect(ticket.id.length).toBeGreaterThan(0);
        expect(ticket.price).toBeGreaterThan(0);
        expect(ticket.region.length).toBeGreaterThan(0);
        expect(ticket.description.length).toBeGreaterThan(15);
      }
    });
  });

  describe('Train Ticket Purchase & Settlement', () => {
    it('purchases Saint Denis ticket for 15 coins and updates balance', async () => {
      expect(WalletService.getSyncBalance()).toBe(5000n);

      const res = await purchaseTrainTicket('ticket-saint-denis');
      expect(res.success).toBe(true);
      expect(res.message).toContain('Saint Denis');
      expect(res.message).toContain('15 Coins');
      expect(WalletService.getSyncBalance()).toBe(4985n);
    });

    it('prevents purchase and warns outlaw when coin balance is depleted', async () => {
      await WalletService.reserveBet(5000);
      expect(WalletService.getSyncBalance()).toBe(0n);

      const res = await purchaseTrainTicket('ticket-rhodes');
      expect(res.success).toBe(false);
      expect(res.message).toContain('Nicht genug Coins');
    });

    it('returns error when ticket ID does not exist', async () => {
      const res = await purchaseTrainTicket('invalid-id');
      expect(res.success).toBe(false);
      expect(res.message).toContain('nicht im Fahrplan gefunden');
    });
  });

  describe('Interactive Modal & Tab Switching', () => {
    it('renders station modal with tickets view by default for kind="station"', () => {
      const desk = new StationDesk();
      const dialog = desk.open(parent, 'station');
      expect(dialog.isOpen).toBe(true);
      expect(dialog.panel.dataset.venue).toBe('station');

      const activeTab = dialog.panel.querySelector('.rdo-venue__bar-tab.active') as HTMLButtonElement;
      expect(activeTab.dataset.tab).toBe('tickets');

      const ticketCards = dialog.panel.querySelectorAll('.rdo-venue__drink-card');
      expect(ticketCards.length).toBe(4);
    });

    it('renders station master conductor recommendations for kind="station_master" (H4R-66)', () => {
      const desk = new StationDesk();
      const dialog = desk.open(parent, 'station_master');
      expect(dialog.isOpen).toBe(true);

      const activeTab = dialog.panel.querySelector('.rdo-venue__bar-tab.active') as HTMLButtonElement;
      expect(activeTab.dataset.tab).toBe('conductor');

      const conductorView = dialog.panel.querySelector('.station-conductor-view');
      expect(conductorView).not.toBeNull();
      expect(conductorView?.textContent).toContain('Schaffner Aldridge');
      expect(conductorView?.textContent).toContain("Smithfield’s Saloon");
      expect(conductorView?.textContent).toContain('Valentine Hotel');
      expect(conductorView?.textContent).toContain('Magic Lantern');
    });

    it('renders town and mechanics guide for kind="station_info" (H4R-67)', () => {
      const desk = new StationDesk();
      const dialog = desk.open(parent, 'station_info');
      expect(dialog.isOpen).toBe(true);

      const activeTab = dialog.panel.querySelector('.rdo-venue__bar-tab.active') as HTMLButtonElement;
      expect(activeTab.dataset.tab).toBe('guide');

      const guideView = dialog.panel.querySelector('.station-guide-view');
      expect(guideView).not.toBeNull();
      expect(guideView?.textContent).toContain('Offizieller Valentine Orts- & Spielmechanik-Leitfaden');
      expect(guideView?.textContent).toContain('W A S D');
      expect(guideView?.textContent).not.toContain('Zero-Loss-Garantie');
    });

    it('allows switching between tabs and purchasing tickets with changed callback', async () => {
      const changedSpy = vi.fn();
      const desk = new StationDesk(changedSpy);
      const dialog = desk.open(parent, 'station');

      // Click conductor tab
      const conductorTab = dialog.panel.querySelector('[data-tab="conductor"]') as HTMLButtonElement;
      conductorTab.click();
      expect(dialog.panel.querySelector('.station-conductor-view')).not.toBeNull();

      // Click guide tab
      const guideTab = dialog.panel.querySelector('[data-tab="guide"]') as HTMLButtonElement;
      guideTab.click();
      expect(dialog.panel.querySelector('.station-guide-view')).not.toBeNull();

      // Click tickets tab and purchase ticket
      const ticketsTab = dialog.panel.querySelector('[data-tab="tickets"]') as HTMLButtonElement;
      ticketsTab.click();

      const orderBtn = dialog.panel.querySelector<HTMLButtonElement>('.rdo-venue__order-btn');
      expect(orderBtn).not.toBeNull();
      orderBtn?.click();

      await new Promise((r) => setTimeout(r, 10));
      expect(changedSpy).toHaveBeenCalled();
      expect(dialog.status.textContent).toContain('erfolgreich gelöst');
    });
  });
});

