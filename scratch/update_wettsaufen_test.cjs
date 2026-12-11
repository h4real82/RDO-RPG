const fs = require('fs');

let content = fs.readFileSync('apps/client/src/game/minigames/wettsaufen/Wettsaufen.test.ts', 'utf8');
content = content.replace(/\r\n/g, '\n');

const extra = `
describe('Wettsaufen UI & Authentic Assets Integration (H4R-134)', () => {
  beforeEach(() => {
    const profile = createDefaultGuestProfile();
    profile.coins = '1000';
    LocalAccountStore.saveProfile(profile);
    WalletService.setActiveProfile(null, false);
  });

  it('opens dialog, renders fighter cards with Promille indicators and bar counter props', () => {
    const root = document.createElement('div');
    document.body.appendChild(root);

    const minigame = create(root, DEFAULT_WETTSAUFEN_VARIANT, { id: 'saloon', name: 'Saloon' } as any);
    minigame.open();
    expect(minigame.isOpen).toBe(true);

    const textContent = root.textContent || '';
    expect(textContent).toContain('Duell fordern');
    expect(textContent).toContain('Thekengedeck');

    const images = root.querySelectorAll('img');
    expect(images.length).toBeGreaterThanOrEqual(2);

    minigame.dispose();
    expect(minigame.isOpen).toBe(false);
    root.remove();
  });
});
`;

fs.writeFileSync('apps/client/src/game/minigames/wettsaufen/Wettsaufen.test.ts', content.trim() + '\n' + extra, 'utf8');
console.log('Updated Wettsaufen.test.ts successfully.');

