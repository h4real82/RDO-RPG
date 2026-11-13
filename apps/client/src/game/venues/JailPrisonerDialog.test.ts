// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest';
import { JailPrisonerDialog, PRISONERS } from './JailPrisonerDialog';
import { LocalAccountStore, createDefaultGuestProfile } from '../economy/LocalAccountStore';
import { WalletService } from '../economy/WalletService';

describe('JailPrisonerDialog (H4R-135)', () => {
  beforeEach(() => {
    const profile = createDefaultGuestProfile();
    profile.coins = '100';
    LocalAccountStore.saveProfile(profile);
    WalletService.setActiveProfile(null, false);
  });

  it('renders Cell 1 (Ruby Mae) with crime details and flirt/secret options', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);

    const dialog = new JailPrisonerDialog(root);
    dialog.open(root, 'cell_1');
    expect(dialog.isOpen).toBe(true);

    const textContent = root.textContent || '';
    expect(textContent).toContain('Ruby Mae');
    expect(textContent).toContain('Kätzchen');
    expect(textContent).toContain('Taschendiebstahl');
    expect(textContent).toContain('Heimlicher Zellenbesuch');

    // Click flirt button
    const buttons = root.querySelectorAll('button');
    const flirtBtn = Array.from(buttons).find(b => b.textContent?.includes('plaudern & flirten'));
    expect(flirtBtn).toBeDefined();
    flirtBtn?.click();

    expect(root.textContent).toContain(PRISONERS.cell_1.secretHint);

    dialog.close();
    expect(dialog.isOpen).toBe(false);
    root.remove();
  });

  it('renders Cell 2 (Belle Starling) with poker crime and bail cost', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);

    const dialog = new JailPrisonerDialog(root);
    dialog.open(root, 'cell_2');
    expect(dialog.isOpen).toBe(true);

    const textContent = root.textContent || '';
    expect(textContent).toContain('Belle Starling');
    expect(textContent).toContain('Scarlet');
    expect(textContent).toContain('Falschspiel beim Poker');
    expect(textContent).toContain('Kaution beim Sheriff hinterlegen (35 Coins)');

    dialog.close();
    expect(dialog.isOpen).toBe(false);
    root.remove();
  });

  it('executes secret visit with coin deduction and censorship overlay', async () => {
    const root = document.createElement('div');
    document.body.appendChild(root);

    let changedCount = 0;
    const dialog = new JailPrisonerDialog(root, {
      onChanged: () => { changedCount += 1; }
    });
    dialog.open(root, 'cell_1');

    const buttons = root.querySelectorAll('button');
    const visitBtn = Array.from(buttons).find(b => b.textContent?.includes('Heimlicher Zellenbesuch'));
    expect(visitBtn).toBeDefined();

    visitBtn?.click();
    await new Promise(resolve => setTimeout(resolve, 50));

    expect(changedCount).toBe(1);
    expect(WalletService.getSyncBalance()).toBe(90n); // 100 - 10
    expect(root.textContent).toContain('Heimlicher Besuch abgeschlossen');

    dialog.close();
    root.remove();
  });

  it('executes bail payment and notifies onBailPaid callback', async () => {
    const root = document.createElement('div');
    document.body.appendChild(root);

    let paidPrisonerId: string | undefined;
    const dialog = new JailPrisonerDialog(root, {
      onBailPaid: (p) => { paidPrisonerId = p.id; }
    });
    dialog.open(root, 'cell_1');

    const buttons = root.querySelectorAll('button');
    const bailBtn = Array.from(buttons).find(b => b.textContent?.includes('Kaution beim Sheriff hinterlegen'));
    expect(bailBtn).toBeDefined();

    bailBtn?.click();
    await new Promise(resolve => setTimeout(resolve, 50));

    expect(paidPrisonerId).toBe('cell_1');
    expect(WalletService.getSyncBalance()).toBe(75n); // 100 - 25
    expect(root.textContent).toContain('Kaution hinterlegt');

    dialog.close();
    root.remove();
  });
});

