// @vitest-environment happy-dom
import { assert, describe, it, expect, beforeEach, vi } from 'vitest';
import { TownNpcs } from './TownNpcs';
import { LocalAccountStore, createDefaultGuestProfile } from '../economy/LocalAccountStore';
import { WalletService } from '../economy/WalletService';

describe('TownNpcs', () => {
  let parent: HTMLElement;
  let townNpcs: TownNpcs;
  let changedCount: number;

  beforeEach(() => {
    const profile = createDefaultGuestProfile();
    profile.coins = '50';
    LocalAccountStore.saveProfile(profile);
    WalletService.setActiveProfile(null, false);

    parent = document.createElement('div');
    document.body.appendChild(parent);
    changedCount = 0;
    townNpcs = new TownNpcs(parent, {
      onChanged: () => { changedCount++; }
    });
  });

  it('opens the police officer dialog and keeps the bounty board and law info accessible', () => {
    const dialog = townNpcs.openSheriff();
    expect(townNpcs.isOpen).toBe(true);
    expect(dialog.panel.dataset.venue).toBe('sheriff');
    expect(dialog.panel.getAttribute('aria-label')).toContain('Polizistin');

    const clickOption = (label: string) => {
      const button = Array.from(dialog.content.querySelectorAll('button'))
        .find(option => option.textContent?.includes(label));
      assert(button, `Missing dialog option: ${label}`);
      button.click();
    };

    clickOption('Steckbriefe');
    expect(dialog.content.textContent).toContain('One-Eye');
    clickOption('Zurück zur Polizistin');
    clickOption('Waffenverbot');
    expect(dialog.content.textContent).toContain('Schießstand hinter dem Büchsenmacher');
    clickOption('Verstanden');
    clickOption('(Verlassen)');
    expect(townNpcs.isOpen).toBe(false);
  });

  it('opens Reverend Swanson dialog with spiritual blessing and cemetery lore', () => {
    const dialog = townNpcs.openReverend();
    expect(townNpcs.isOpen).toBe(true);
    expect(dialog.panel.dataset.venue).toBe('reverend');
    expect(dialog.panel.textContent).toContain('Swanson');

    // Click blessing button
    const blessBtn = Array.from(dialog.content.querySelectorAll('button')).find(b => b.textContent?.includes('Segen'));
    expect(blessBtn).toBeDefined();
    blessBtn?.click();
    expect(dialog.content.textContent).toContain('erneuert');

    townNpcs.close();
    expect(townNpcs.isOpen).toBe(false);
  });

  it('opens Dr. Barnes dialog and allows wound healing deducting coins', async () => {
    const initialBal = WalletService.getSyncBalance();
    const dialog = townNpcs.openDoctor();
    expect(townNpcs.isOpen).toBe(true);
    expect(dialog.panel.dataset.venue).toBe('doctor');
    expect(dialog.content.textContent).toContain('Dr. Barnes');

    // Click wound healing button (costs 5 coins)
    const healBtn = Array.from(dialog.content.querySelectorAll('button')).find(b => b.textContent?.includes('Wundbehandlung'));
    expect(healBtn).toBeDefined();
    healBtn?.click();

    await vi.waitFor(() => {
      expect(WalletService.getSyncBalance()).toBe(initialBal - 5n);
      expect(dialog.content.textContent).toContain('100%');
    });
    expect(changedCount).toBe(1);

    townNpcs.close();
    expect(townNpcs.isOpen).toBe(false);
  });

  it('opens Arthur Gunsmith dialog and handles ammunition purchase', async () => {
    const initialBal = WalletService.getSyncBalance();
    const dialog = townNpcs.openGunsmith();
    expect(townNpcs.isOpen).toBe(true);
    expect(dialog.panel.dataset.venue).toBe('gunsmith');
    expect(dialog.content.textContent).toContain('Arthur');

    // Buy ammo (costs 4 coins)
    const ammoBtn = Array.from(dialog.content.querySelectorAll('button')).find(b => b.textContent?.includes('Revolver-Munition'));
    expect(ammoBtn).toBeDefined();
    ammoBtn?.click();

    await vi.waitFor(() => {
      expect(WalletService.getSyncBalance()).toBe(initialBal - 4n);
    });
    expect(changedCount).toBe(1);
    expect(dialog.content.textContent).toContain('.45 Colt');

    townNpcs.close();
    expect(townNpcs.isOpen).toBe(false);
  });

  it('buys one dynamite and stores the inventory and debit together', () => {
    const dialog = townNpcs.openGunsmith();
    const buy = Array.from(dialog.content.querySelectorAll('button')).find(b => b.textContent?.includes('Dynamit kaufen'));
    assert(buy, 'Missing dynamite purchase');
    buy.click();
    buy.click();

    const saved = JSON.parse(localStorage.getItem('rdo_local_player_account_v1')!);
    expect(saved.coins).toBe('25');
    expect(saved.inventory.find((item: { itemId: string }) => item.itemId === 'dynamite')?.quantity).toBe(1);
    expect(changedCount).toBe(1);
    expect(dialog.status.textContent).toContain('gekauft');
    townNpcs.close();
  });

  it('leaves balance and inventory intact when dynamite cannot be afforded', () => {
    LocalAccountStore.adjustCoins(-26);
    const dialog = townNpcs.openGunsmith();
    const buy = Array.from(dialog.content.querySelectorAll('button')).find(b => b.textContent?.includes('Dynamit kaufen'));
    assert(buy, 'Missing dynamite purchase');
    buy.click();

    expect(WalletService.getSyncBalance()).toBe(24n);
    expect(LocalAccountStore.getItemCount('dynamite')).toBe(0);
    expect(dialog.status.textContent).toContain('Nicht genügend Coins');
    expect(changedCount).toBe(0);
    townNpcs.close();
  });

  it('keeps the local dynamite offer unavailable for a server account', () => {
    const serverProfile = createDefaultGuestProfile();
    WalletService.setActiveProfile(serverProfile, true);
    const dialog = townNpcs.openGunsmith();
    const buy = Array.from(dialog.content.querySelectorAll('button')).find(b => b.textContent?.includes('Dynamit kaufen'));
    assert(buy, 'Missing dynamite purchase');
    expect(buy.disabled).toBe(true);
    buy.click();

    expect(serverProfile.coins).toBe('5000');
    expect(LocalAccountStore.getItemCount('dynamite')).toBe(0);
    townNpcs.close();
  });

  it('allows browsing and purchasing weapons from Arthur Gunsmith catalog', async () => {
    const profile = LocalAccountStore.getProfile();
    profile.coins = '200';
    LocalAccountStore.saveProfile(profile);
    WalletService.setActiveProfile(null, false);

    const dialog = townNpcs.openGunsmith();
    const catalogBtn = Array.from(dialog.content.querySelectorAll('button')).find(b => b.textContent?.includes('Waffen-Katalog'));
    expect(catalogBtn).toBeDefined();
    catalogBtn?.click();

    expect(dialog.content.textContent).toContain('Navy Revolver');
    expect(dialog.content.textContent).toContain('Carcano Scharfschützengewehr');
    expect(dialog.content.textContent).toContain('Verstärkter Jagd-Bogen');

    const navyBuyBtn = Array.from(dialog.content.querySelectorAll('button')).find(b => b.textContent?.includes('Waffe kaufen (65 Coins)'));
    expect(navyBuyBtn).toBeDefined();
    navyBuyBtn?.click();
    navyBuyBtn?.click();

    await vi.waitFor(() => {
      expect(LocalAccountStore.getItemCount('navy_revolver')).toBe(1);
      expect(WalletService.getSyncBalance()).toBe(135n);
    });

    townNpcs.close();
  });

  it('allows browsing and purchasing ammunition and arrows from Arthur Gunsmith', async () => {
    const profile = LocalAccountStore.getProfile();
    profile.coins = '100';
    LocalAccountStore.saveProfile(profile);
    WalletService.setActiveProfile(null, false);

    const dialog = townNpcs.openGunsmith();
    const ammoShopBtn = Array.from(dialog.content.querySelectorAll('button')).find(b => b.textContent?.includes('Munitions- & Pfeillager'));
    expect(ammoShopBtn).toBeDefined();
    ammoShopBtn?.click();

    expect(dialog.content.textContent).toContain('Jagdpfeile & Köcher');
    expect(dialog.content.textContent).toContain('Schrotpatronen');

    const arrowsBuyBtn = Array.from(dialog.content.querySelectorAll('button')).find(b => b.textContent?.includes('Auffüllen (+15 Stk. für 3 Coins)'));
    expect(arrowsBuyBtn).toBeDefined();
    arrowsBuyBtn?.click();

    await vi.waitFor(() => {
      expect(LocalAccountStore.getItemCount('ammo_arrows')).toBe(15);
      expect(WalletService.getSyncBalance()).toBe(97n);
    });

    townNpcs.close();
  });
});
