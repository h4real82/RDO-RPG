// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { DYNAMITE } from './Dynamite';
import { createDefaultGuestProfile, LocalAccountStore } from './LocalAccountStore';
import { LocalGameDay } from './LocalGameDay';
import { WalletService } from './WalletService';

const ACCOUNT_KEY = 'rdo_local_player_account_v1';

beforeEach(() => {
  window.localStorage.clear();
  LocalAccountStore.saveProfile(createDefaultGuestProfile());
  WalletService.setActiveProfile(null);
});

describe('Saints Hotel ATM', () => {
  it('consumes one purchased charge and updates the guest balance and daily limit together', () => {
    expect(WalletService.detonateLocalHotelAtm(0)).toBe(false);
    for (let i = 0; i < 3; i++) {
      expect(WalletService.purchaseLocalItem(DYNAMITE.itemId, DYNAMITE.price)).toBe(true);
    }
    expect(WalletService.detonateLocalHotelAtm(0)).toBe(true);
    expect(WalletService.detonateLocalHotelAtm(0)).toBe(true);
    expect(WalletService.detonateLocalHotelAtm(0)).toBe(false);
    const saved = LocalAccountStore.getProfile();
    expect(saved).toMatchObject({ coins: '14925', hotelAtm: { day: 0, count: 2 } });
    expect(saved.inventory).toContainEqual(expect.objectContaining({ itemId: 'dynamite', quantity: 1 }));
    expect(window.localStorage.getItem(ACCOUNT_KEY)).toBeNull();
    expect(WalletService.detonateLocalHotelAtm(1)).toBe(true);
    expect(WalletService.detonateLocalHotelAtm(0)).toBe(false);
    expect(WalletService.getSyncBalance()).toBe(19925n);
  });

  it('keeps guest transactions available when browser storage rejects writes', () => {
    expect(WalletService.purchaseLocalItem(DYNAMITE.itemId, DYNAMITE.price)).toBe(true);
    const saved = window.localStorage.getItem(ACCOUNT_KEY);
    const storage = window.localStorage;
    const descriptor = Object.getOwnPropertyDescriptor(window, 'localStorage');
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: {
        getItem: storage.getItem.bind(storage),
        setItem: () => { throw new Error('quota'); },
      },
    });
    try {
      expect(WalletService.detonateLocalHotelAtm(0)).toBe(true);
      expect(LocalAccountStore.getItemCount(DYNAMITE.itemId)).toBe(0);
      expect(LocalAccountStore.hotelAtmRemaining(0)).toBe(1);
      expect(WalletService.getSyncBalance()).toBe(9975n);
      expect(window.localStorage.getItem(ACCOUNT_KEY)).toBe(saved);
    } finally {
      if (descriptor) Object.defineProperty(window, 'localStorage', descriptor);
      else Reflect.deleteProperty(window, 'localStorage');
    }
  });

  it('keeps the local purchase and reward disabled for a server account', () => {
    expect(WalletService.purchaseLocalItem(DYNAMITE.itemId, DYNAMITE.price)).toBe(true);
    WalletService.setActiveProfile(createDefaultGuestProfile(), true);
    expect(WalletService.detonateLocalHotelAtm(0)).toBe(false);
    expect(LocalAccountStore.getItemCount(DYNAMITE.itemId)).toBe(1);
  });

  it('only advances the day through accumulated play time and resumes at the saved point', () => {
    const clock = new LocalGameDay(window.localStorage);
    clock.advance(1439);
    expect(clock.day).toBe(0);
    const resumed = new LocalGameDay(window.localStorage);
    expect(resumed.day).toBe(0);
    resumed.advance(1);
    expect(new LocalGameDay(window.localStorage).day).toBe(1);
  });
});
