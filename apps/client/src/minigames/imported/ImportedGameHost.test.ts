// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createImportedGame } from './ImportedGameHost';

beforeEach(() => {
  // happy-dom deliberately disables frame navigation; exercise lifecycle and source identity here.
  vi.spyOn(console, 'error').mockImplementation((...args) => {
    if (String(args[0]).includes('Iframe page loading is disabled.')) return;
    throw new Error(args.map(String).join(' '));
  });
});
afterEach(() => { document.body.replaceChildren(); document.body.style.overflow = ''; vi.restoreAllMocks(); });

describe('preserved HTML export lifecycle', () => {
  it('isolates input, focuses the frame, and destroys its realm on close', () => {
    const previous = document.createElement('button');
    document.body.append(previous); previous.focus();
    document.body.style.overflow = 'auto';
    const game = createImportedGame(document.body, { id: 'archery', title: 'Bogenschießen', src: '/minigames/gemini/archery.html' });
    game.open(); game.open();
    expect(document.querySelectorAll('iframe')).toHaveLength(1);
    const frame = document.querySelector('iframe')!;
    expect(frame.getAttribute('sandbox')).toBe('allow-scripts');
    frame.dispatchEvent(new Event('load'));
    expect(document.activeElement).toBe(frame);
    previous.focus();
    expect(document.activeElement).toBe(document.querySelector('.rdo-imported-minigame button'));
    expect(document.body.style.overflow).toBe('hidden');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    expect(game.isOpen).toBe(false);
    expect(frame.src).toBe('about:blank');
    expect(frame.isConnected).toBe(false);
    expect(document.activeElement).toBe(previous);
    expect(document.body.style.overflow).toBe('auto');
    game.dispose(); game.open();
    expect(document.querySelector('iframe')).toBeNull();
  });

  it('only honors close requests from its own child window', () => {
    const game = createImportedGame(document.body, { id: 'duel', title: 'Duell', src: '/minigames/gemini/duel.html' });
    game.open();
    const frame = document.querySelector('iframe')!;
    const child = {} as Window;
    Object.defineProperty(frame, 'contentWindow', { configurable: true, value: child });
    window.dispatchEvent(new MessageEvent('message', { source: window, data: { type: 'rdo-imported-minigame:close' } }));
    expect(game.isOpen).toBe(true);
    window.dispatchEvent(new MessageEvent('message', { source: child, data: { type: 'rdo-imported-minigame:close' } }));
    expect(game.isOpen).toBe(false);
    game.dispose();
  });

  it('does not parse a title as HTML, and exposes an explicit close control', () => {
    const game = createImportedGame(document.body, { id: 'boxing', title: '<img src=x onerror=alert(1)>', src: '/minigames/gemini/boxing.html' });
    game.open();
    expect(document.querySelector('img')).toBeNull();
    (document.querySelector('button') as HTMLButtonElement).click();
    expect(game.isOpen).toBe(false);
    game.dispose();
  });

  it('rejects remote and traversing sources and only adds same-origin access on request', () => {
    for (const src of ['https://example.com/game.html', '/minigames/gemini/../app.html', 'javascript:alert(1)']) {
      expect(() => createImportedGame(document.body, { id: 'bad', title: 'Bad', src })).toThrow();
    }
    const game = createImportedGame(document.body, { id: 'kart', title: 'Kart', src: '/minigames/gemini/kart.html', allowSameOrigin: true });
    game.open();
    expect(document.querySelector('iframe')?.getAttribute('sandbox')).toBe('allow-scripts allow-same-origin');
    game.dispose();
  });
});
