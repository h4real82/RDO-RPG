import type { PlayerAccount } from '@rdo-rpg/shared';
import { STARTING_COINS, BANK_CATALOG, BANK_CATALOG_VERSION, saleQuote } from '@rdo-rpg/shared';

import { DYNAMITE } from './Dynamite';

export const HOTEL_ATM_LIMIT = 2;
export const HOTEL_ATM_REWARD = 5000;

export interface LocalItemPurchase {
  quantity?: number;
  unique?: boolean;
}

type LocalProfile = PlayerAccount & { hotelAtm?: { day: number; count: number } };

const STORAGE_KEY = 'rdo_local_player_account_v1';
export const ACCOUNT_CHANGED_EVENT = 'rdo-account-changed';

export function createDefaultGuestProfile(): PlayerAccount {
  return {
    id: 'local-outlaw',
    displayName: 'Outlaw',
    characterId: 'char-local-outlaw',
    coins: String(STARTING_COINS),
    inventory: [
      { id: 'pot-red-0', itemId: 'potion_red', quantity: 3, slot: 0 }
    ],
    discord: null
  };
}

export class LocalAccountStore {
  private static cached: LocalProfile | null = null;

  static getProfile(): LocalProfile {
    if (this.cached) return this.cached;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (stored) {
          const parsed = JSON.parse(stored) as LocalProfile;
          if (parsed && typeof parsed.coins === 'string' && Array.isArray(parsed.inventory)) {
            this.cached = parsed;
            return parsed;
          }
        }
      }
    } catch (e) {
      console.warn('Could not read local account from storage, using memory fallback.', e);
    }
    const def = createDefaultGuestProfile();
    this.saveProfile(def);
    return def;
  }

  static saveProfile(profile: PlayerAccount, deltaCoins = 0): void {
    this.cached = profile;
    try {
      if (typeof window !== 'undefined') {
        if (window.localStorage) {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
        }
        this.emitChange(profile, deltaCoins);
      }
    } catch (e) {
      console.warn('Could not save local account to storage.', e);
    }
  }

  static sellItem(itemId: string): { profile: PlayerAccount; coinsGained: number; quote: { label: string; coins: number } } {
    const profile = this.getProfile();
    const item = profile.inventory.find(i => i.id === itemId || i.itemId === itemId);
    if (!item || item.quantity <= 0) {
      throw new Error('item_unavailable');
    }
    const quote = saleQuote(item.itemId);
    if (!quote) {
      throw new Error('item_not_sellable');
    }

    item.quantity -= 1;
    const current = BigInt(profile.coins || '0');
    const gained = BigInt(quote.coins);
    const updated = current + gained;
    profile.coins = String(updated);

    this.saveProfile(profile, quote.coins);
    return { profile, coinsGained: quote.coins, quote };
  }

  static adjustCoins(delta: number | bigint, reason = 'gameplay'): { profile: PlayerAccount; newBalance: bigint } {
    const profile = this.getProfile();
    const current = BigInt(profile.coins || '0');
    const change = BigInt(delta);
    if (current + change < 0n) {
      throw new Error('insufficient_coins');
    }
    const updated = current + change;
    profile.coins = String(updated);

    this.saveProfile(profile, Number(change));
    return { profile, newBalance: updated };
  }

  static setDisplayName(name: string): PlayerAccount {
    const profile = this.getProfile();
    profile.displayName = name.trim() || 'Outlaw';
    this.saveProfile(profile, 0);
    return profile;
  }

  static purchaseItem(itemId: string, price: number, { quantity = 1, unique = false }: LocalItemPurchase = {}): boolean {
    if (!itemId || !Number.isSafeInteger(price) || price <= 0 || !Number.isSafeInteger(quantity) || quantity <= 0) {
      throw new Error('invalid_purchase');
    }
    const current = this.getProfile();
    if (unique && current.inventory.some(item => item.itemId === itemId && item.quantity > 0)) return false;
    const remaining = BigInt(current.coins) - BigInt(price);
    if (remaining < 0n) return false;

    const profile = {
      ...current,
      coins: String(remaining),
      inventory: current.inventory.map(item => ({ ...item })),
    };
    this.addToInventory(profile, itemId, quantity);
    this.commit(profile, -price);
    return true;
  }

  static hotelAtmRemaining(day: number): number {
    const used = this.getProfile().hotelAtm;
    if (!used || used.day < day) return HOTEL_ATM_LIMIT;
    return used.day === day ? Math.max(0, HOTEL_ATM_LIMIT - used.count) : 0;
  }

  static detonateHotelAtm(day: number): boolean {
    // Read the saved account at settlement, including changes from another tab.
    this.cached = null;
    const current = this.getProfile();
    const dynamite = current.inventory.find(item => item.itemId === DYNAMITE.itemId && item.quantity > 0);
    const remaining = this.hotelAtmRemaining(day);
    if (!Number.isSafeInteger(day) || day < 0 || !dynamite || remaining === 0) return false;

    this.commit({
      ...current,
      coins: String(BigInt(current.coins) + BigInt(HOTEL_ATM_REWARD)),
      inventory: current.inventory.map(item => item === dynamite ? { ...item, quantity: item.quantity - 1 } : item),
      hotelAtm: { day, count: HOTEL_ATM_LIMIT - remaining + 1 },
    }, HOTEL_ATM_REWARD);
    return true;
  }

  private static commit(profile: LocalProfile, delta: number): void {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    this.cached = profile;
    this.emitChange(profile, delta);
  }

  private static emitChange(profile: PlayerAccount, deltaCoins: number): void {
    window.dispatchEvent(new CustomEvent(ACCOUNT_CHANGED_EVENT, {
      detail: { profile, deltaCoins }
    }));
  }

  static addItem(itemId: string, quantity = 1): PlayerAccount {
    const profile = this.getProfile();
    this.addToInventory(profile, itemId, quantity);
    this.saveProfile(profile, 0);
    return profile;
  }

  private static addToInventory(profile: PlayerAccount, itemId: string, quantity: number): void {
    if (!profile.inventory) profile.inventory = [];
    const existing = profile.inventory.find(i => i.itemId === itemId);
    if (existing) {
      existing.quantity += quantity;
    } else {
      profile.inventory.push({
        id: `item-${itemId}-${Date.now()}`,
        itemId,
        quantity,
        slot: profile.inventory.length
      });
    }
  }

  static hasItem(itemId: string): boolean {
    const profile = this.getProfile();
    return (profile.inventory || []).some(i => (i.itemId === itemId || i.id === itemId) && i.quantity > 0);
  }

  static getItemCount(itemId: string): number {
    const profile = this.getProfile();
    const item = (profile.inventory || []).find(i => (i.itemId === itemId || i.id === itemId));
    return item ? item.quantity : 0;
  }

  static onAccountChanged(listener: (profile: PlayerAccount, deltaCoins?: number) => void): () => void {
    if (typeof window === 'undefined') return () => {};
    const handler = (event: Event) => {
      try {
        if (!event) return;
        const custom = event as CustomEvent<{ profile: PlayerAccount; deltaCoins?: number }>;
        const detail = custom.detail ?? { profile: this.getProfile(), deltaCoins: 0 };
        listener(detail.profile, detail.deltaCoins);
      } catch (error) {
        console.error('[LocalAccountStore] onAccountChanged listener error:', error);
      }
    };
    window.addEventListener(ACCOUNT_CHANGED_EVENT, handler);
    return () => window.removeEventListener(ACCOUNT_CHANGED_EVENT, handler);
  }
}

