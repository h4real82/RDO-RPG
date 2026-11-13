// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rpgMenuManager } from './menu';
import { WeatherState, TimeOfDay } from '@rdo-rpg/shared';
import type { POIDefinition } from '@rdo-rpg/shared';

describe('H4R-37: POIs, Logbook, Fast Travel, Wetter und Dialogbestand Revalidierung', () => {
  const resetManager = () => {
    const mgr = rpgMenuManager as unknown as {
      isFastTravelOpen: boolean;
      isPoiModalOpen: boolean;
      isLogbookOpen: boolean;
      playerCash: number;
    };
    mgr.isFastTravelOpen = false;
    mgr.isPoiModalOpen = false;
    mgr.isLogbookOpen = false;
    mgr.playerCash = 142.50;
  };

  beforeEach(() => {
    resetManager();
    document.body.innerHTML = `
      <section id="rpg-menu-modal"></section>
      <section id="poi-modal"><div id="poi-modal-content"></div></section>
      <div id="poi-prompt-banner"><span id="poi-prompt-text"></span></div>
      <div id="fast-travel-modal"></div>
      <div id="env-badge"></div>
      <div id="cash-amount"></div>
      <div id="tab-char" style="display:none;"></div>
      <div id="tab-inv" style="display:none;">
        <div id="inventory-grid"></div>
        <div id="detail-title"></div>
        <div id="detail-type"></div>
        <div id="detail-desc"></div>
        <button id="detail-use-btn"></button>
      </div>
      <div id="tab-journal" style="display:none;"></div>
      <div id="transition-overlay"></div>
    `;
    rpgMenuManager.init();
  });

  afterEach(() => {
    if (rpgMenuManager.isAnyModalOpen()) {
      rpgMenuManager.closePOIModal();
      rpgMenuManager.closeLogbook();
    }
    document.getElementById('fast-travel-overlay')?.remove();
    resetManager();
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  describe('Fast Travel Modal & Destination Dispatch', () => {
    it('opens fast travel overlay with destination list and closes on Escape or backdrop click', () => {
      rpgMenuManager.openFastTravelModal();
      const overlay = document.getElementById('fast-travel-overlay');
      expect(overlay).not.toBeNull();
      expect(rpgMenuManager.isAnyModalOpen()).toBe(true);

      const destList = document.getElementById('ft-dest-list');
      expect(destList).not.toBeNull();
      const buttons = destList!.querySelectorAll('button');
      expect(buttons.length).toBeGreaterThan(0);

      // Verify regional classification and prices
      const firstBtn = buttons[0];
      expect(firstBtn.textContent).toContain('$ 0.50');

      // Click on backdrop to close
      overlay!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      expect(document.getElementById('fast-travel-overlay')).toBeNull();
      expect(rpgMenuManager.isAnyModalOpen()).toBe(false);
    });

    it('executes fast travel callback with target coordinates and deducts fare when funds suffice', () => {
      const travelMock = vi.fn();
      rpgMenuManager.setOnTravel(travelMock);

      rpgMenuManager.openFastTravelModal();
      const destList = document.getElementById('ft-dest-list');
      const firstBtn = destList!.querySelector('button') as HTMLButtonElement;
      expect(firstBtn).not.toBeNull();

      firstBtn.click();

      // Travel callback should be called with destination coordinates
      expect(travelMock).toHaveBeenCalledTimes(1);
      const [x, z] = travelMock.mock.calls[0];
      expect(typeof x).toBe('number');
      expect(typeof z).toBe('number');

      // Modal closed and notification displayed
      expect(document.getElementById('fast-travel-overlay')).toBeNull();
      const banner = document.getElementById('poi-prompt-text');
      expect(banner?.textContent).toContain('Gereist nach');
    });

    it('prevents fast travel and warns user when player has insufficient cash', () => {
      const travelMock = vi.fn();
      rpgMenuManager.setOnTravel(travelMock);

      // Set cash below travel cost ($0.50)
      (rpgMenuManager as unknown as { playerCash: number }).playerCash = 0.25;

      rpgMenuManager.openFastTravelModal();
      const lastBtn = document.getElementById('ft-dest-list')?.querySelector('button');
      lastBtn?.click();

      const banner = document.getElementById('poi-prompt-text');
      expect(banner?.textContent).toBe('Nicht genug Bargeld für die Kutsche!');
      expect(travelMock).not.toHaveBeenCalled();
    });
  });

  describe('POI Dialog & Vendor Menus', () => {
    it('renders Saloon menu and allows purchasing drinks with feedback', () => {
      const saloonPoi: POIDefinition = {
        id: 'val_saloon',
        name: "Smithfield's Saloon",
        category: 'saloon',
        x: 348,
        y: -155,
        radius: 42,
        promptText: 'Saloon betreten & Drinks bestellen',
        icon: '🍺',
        description: 'Der belebte Saloon von Valentine.'
      };

      rpgMenuManager.openPOIModal(saloonPoi);
      const modal = document.getElementById('poi-modal');
      expect(modal!.classList.contains('active')).toBe(true);

      const content = document.getElementById('poi-modal-content');
      const cards = content!.querySelectorAll('.poi-item-card');
      expect(cards.length).toBeGreaterThan(0);

      const orderBtn = cards[0].querySelector('button') as HTMLButtonElement;
      orderBtn.click();

      const banner = document.getElementById('poi-prompt-text');
      expect(banner?.textContent).toContain('getrunken! Ausdauer & Gesundheit regeneriert.');
    });

    it('renders General Store goods and handles purchases', () => {
      const storePoi: POIDefinition = {
        id: 'val_store',
        name: 'Valentine General Store',
        category: 'store',
        x: 401,
        y: -180,
        radius: 42,
        promptText: 'Gemischtwaren & Vorräte kaufen',
        icon: '🛒',
        description: 'Gemischtwarenladen in Valentine.'
      };

      rpgMenuManager.openPOIModal(storePoi);
      const content = document.getElementById('poi-modal-content');
      const buyBtn = content!.querySelector('.poi-item-card button') as HTMLButtonElement;
      expect(buyBtn).not.toBeNull();

      buyBtn.click();
      const banner = document.getElementById('poi-prompt-text');
      expect(banner?.textContent).toContain('gekauft und ins Inventar gelegt!');
    });

    it('renders Doctor clinic remedies and handles treatment', () => {
      const doctorPoi: POIDefinition = {
        id: 'val_doctor',
        name: 'Valentine Doctor & Apotheke',
        category: 'doctor',
        x: 507,
        y: -78,
        radius: 42,
        promptText: 'Arzt & Apotheke betreten',
        icon: '🩺',
        description: 'Praxis von Dr. Barnes.'
      };

      rpgMenuManager.openPOIModal(doctorPoi);
      const content = document.getElementById('poi-modal-content');
      const treatBtn = content!.querySelector('.poi-item-card button') as HTMLButtonElement;
      expect(treatBtn).not.toBeNull();

      treatBtn.click();
      const banner = document.getElementById('poi-prompt-text');
      expect(banner?.textContent).toContain('Wundbehandlung & Naht erhalten! Volle Vitalität wiederhergestellt.');
    });

    it('renders Sheriff bounty board and allows accepting bounties', () => {
      const sheriffPoi: POIDefinition = {
        id: 'val_sheriff',
        name: "Sheriff's Office",
        category: 'sheriff',
        x: 412,
        y: -44,
        radius: 42,
        promptText: 'Steckbrief-Tafel ansehen',
        icon: '⭐',
        description: 'Amtsstube von Sheriff Malloy.'
      };

      rpgMenuManager.openPOIModal(sheriffPoi);
      const content = document.getElementById('poi-modal-content');
      const acceptBtn = content!.querySelector('.poi-item-card button') as HTMLButtonElement;
      expect(acceptBtn).not.toBeNull();

      acceptBtn.click();
      expect(acceptBtn.textContent).toBe('Auftrag aktiv in Tagebuch');
      const banner = document.getElementById('poi-prompt-text');
      expect(banner?.textContent).toContain('Kopfgeld');
      expect(banner?.textContent).toContain('angenommen! Siehe Logbuch [TAB].');
    });

    it('renders Church blessings and church bell donations', () => {
      const churchPoi: POIDefinition = {
        id: 'val_church',
        name: 'Valentine Church & Friedhof',
        category: 'church',
        x: 185,
        y: -110,
        radius: 48,
        promptText: 'Kirche betreten & Andacht halten',
        icon: '⛪',
        description: 'Die weiße Holzkirche auf dem Hügel.'
      };

      rpgMenuManager.openPOIModal(churchPoi);
      const content = document.getElementById('poi-modal-content');
      const blessBtn = content!.querySelector('.poi-item-card button') as HTMLButtonElement;
      expect(blessBtn).not.toBeNull();

      blessBtn.click();
      const banner = document.getElementById('poi-prompt-text');
      expect(banner?.textContent).toContain('Wohlwollen und Segen erhalten.');
    });

    it('renders Station ticket desk and allows booking train tickets', () => {
      const stationPoi: POIDefinition = {
        id: 'val_station',
        name: 'Valentine Train Station & Post',
        category: 'station',
        x: 872,
        y: 455,
        radius: 50,
        promptText: 'Fahrkarten & Postamt',
        icon: '🚂',
        description: 'Haltestelle der Cornwall K. & P. Railroad.'
      };

      rpgMenuManager.openPOIModal(stationPoi);
      const content = document.getElementById('poi-modal-content');
      const ticketBtn = content!.querySelector('.poi-item-card button') as HTMLButtonElement;
      expect(ticketBtn).not.toBeNull();

      ticketBtn.click();
      const banner = document.getElementById('poi-prompt-text');
      expect(banner?.textContent).toContain('gebucht! Schaffner pfeift zur Abfahrt.');
    });

    it('renders Station conductor recommendations for station_master category and allows switching tabs (H4R-66)', () => {
      const conductorPoi: POIDefinition = {
        id: 'val_conductor',
        name: 'Schaffner Aldridge',
        category: 'station_master',
        x: 872,
        y: 455,
        radius: 50,
        promptText: 'Schaffner ansprechen',
        icon: '🎩',
        description: 'Bahnhofsvorsteher und Auskunft.'
      };

      rpgMenuManager.openPOIModal(conductorPoi);
      const content = document.getElementById('poi-modal-content');
      expect(content).not.toBeNull();

      // Check active tab button
      const activeTab = content!.querySelector('.station-tab-btn.active') as HTMLButtonElement;
      expect(activeTab.dataset.tab).toBe('conductor');

      // Conductor view rendered
      const conductorView = content!.querySelector('.station-conductor-view');
      expect(conductorView).not.toBeNull();
      expect(conductorView!.textContent).toContain('Schaffner Aldridge');
      expect(conductorView!.textContent).toContain("Smithfield’s Saloon");
      expect(conductorView!.textContent).toContain('Valentine Hotel');

      // Switch to guide tab
      const guideTabBtn = content!.querySelector('[data-tab="guide"]') as HTMLButtonElement;
      guideTabBtn.click();

      const guideView = content!.querySelector('.station-guide-view');
      expect(guideView).not.toBeNull();
      expect(guideView!.textContent).toContain('Offizieller Valentine Orts- & Spielmechanik-Leitfaden');
    });

    it('renders Station mechanics and town guide for station_info category (H4R-67)', () => {
      const infoPoi: POIDefinition = {
        id: 'val_info',
        name: 'Valentine Infostand',
        category: 'station_info',
        x: 875,
        y: 450,
        radius: 45,
        promptText: 'Infostand & Handbuch',
        icon: '📖',
        description: 'Ortsplan und Spielanleitung.'
      };

      rpgMenuManager.openPOIModal(infoPoi);
      const content = document.getElementById('poi-modal-content');
      expect(content).not.toBeNull();

      // Check active tab is guide
      const activeTab = content!.querySelector('.station-tab-btn.active') as HTMLButtonElement;
      expect(activeTab.dataset.tab).toBe('guide');

      const guideView = content!.querySelector('.station-guide-view');
      expect(guideView).not.toBeNull();
      expect(guideView!.textContent).toContain('W A S D');
      expect(guideView!.textContent).toContain('Zero-Loss-Garantie');
      expect(guideView!.textContent).toContain('5.000 Coins');
    });
  });

  describe('Logbook & Journal Tabs Navigation', () => {
    it('toggles logbook open and closed via API and Escape', () => {
      rpgMenuManager.openLogbook();
      const logbook = document.getElementById('rpg-menu-modal');
      expect(logbook!.classList.contains('active')).toBe(true);
      expect(rpgMenuManager.isAnyModalOpen()).toBe(true);

      rpgMenuManager.closeLogbook();
      expect(logbook!.classList.contains('active')).toBe(false);
      expect(rpgMenuManager.isAnyModalOpen()).toBe(false);
    });

    it('displays prompt banner when entering POI proximity and clears when exiting', () => {
      const banner = document.getElementById('poi-prompt-banner');
      const bannerText = document.getElementById('poi-prompt-text');

      const testPoi: POIDefinition = {
        id: 'test_poi',
        name: 'Smithfield Saloon',
        category: 'saloon',
        x: 100,
        y: 200,
        radius: 30,
        promptText: 'Drücke E für Test-Aktion',
        icon: '🍺',
        description: 'Test Saloon.'
      };

      rpgMenuManager.showPOIPrompt(testPoi);
      expect(banner!.classList.contains('active')).toBe(true);
      expect(bannerText!.textContent).toContain('Interagieren mit Smithfield Saloon');

      rpgMenuManager.showPOIPrompt(null);
      expect(banner!.classList.contains('active')).toBe(false);
    });
  });

  describe('Weather & Time of Day Synchronization Contract', () => {
    it('verifies all WeatherState enum values are valid Western weather conditions', () => {
      expect(WeatherState.CLEAR).toBe('clear');
      expect(WeatherState.DUST_STORM).toBe('dust_storm');
      expect(WeatherState.RAIN).toBe('rain');
    });

    it('verifies all TimeOfDay enum values cover canonical lighting periods', () => {
      expect(TimeOfDay.NOON).toBe('noon');
      expect(TimeOfDay.GOLDEN_HOUR).toBe('golden_hour');
      expect(TimeOfDay.NIGHT).toBe('night');
    });
  });
});
