import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDefaultGuestProfile, LocalAccountStore } from './LocalAccountStore';
import { WalletService } from './WalletService';

describe('WalletService server account boundary',()=>{
  afterEach(()=>{WalletService.setActiveProfile(null,false);vi.restoreAllMocks();});

  it('does not fake account coin reservations or minigame credits in the client cache',async()=>{
    const profile={...createDefaultGuestProfile(),id:'account-1',coins:'900'};
    const save=vi.spyOn(LocalAccountStore,'saveProfile');
    WalletService.setActiveProfile(profile,true);
    expect(await WalletService.reserveBet(25,'test-wager')).toBe(false);
    expect(await WalletService.settlePot(1000,'test-payout')).toBe(900n);
    expect(profile.coins).toBe('900');
    expect(save).not.toHaveBeenCalled();
  });
});
