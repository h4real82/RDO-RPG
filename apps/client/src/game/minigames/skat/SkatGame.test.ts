// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SkatGame } from './SkatGame';

describe('SkatGame UI Lifecycle', () => {
  let container: HTMLElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    vi.useFakeTimers();
  });

  afterEach(() => {
    container.remove();
    vi.useRealTimers();
  });

  it('renders initial table, 3 seats, and starts bidding phase', () => {
    const onExit = vi.fn();
    const game = new SkatGame(container, onExit);

    expect(container.querySelector('.skat-container')).not.toBeNull();
    expect(container.querySelectorAll('.skat-seat')).toHaveLength(3);
    expect(container.querySelector('.skat-status-pill')?.textContent).toContain('halten oder passen');

    // Human player has 10 cards dealt
    const humanHandCards = container.querySelectorAll('.skat-human-hand .skat-card');
    expect(humanHandCards).toHaveLength(10);

    // Click exit
    const exitBtn = container.querySelector('#skat-exit-btn') as HTMLButtonElement;
    expect(exitBtn).not.toBeNull();
    exitBtn.click();
    expect(onExit).toHaveBeenCalledTimes(1);

    game.dispose();
  });

  it('opens and closes the official Skat house rules modal', () => {
    const game = new SkatGame(container);

    const rulesBtn = container.querySelector('#skat-rules-btn') as HTMLButtonElement;
    expect(rulesBtn).not.toBeNull();
    rulesBtn.click();

    const modal = container.querySelector('.skat-modal-box');
    expect(modal).not.toBeNull();
    expect(modal?.textContent).toContain('Skat · Valentine Saloon Hausregeln');
    expect(modal?.textContent).toContain('Bedienpflicht');
    expect(modal?.textContent).toContain('Überreizung');

    const closeBtn = container.querySelector('#skat-close-rules-btn') as HTMLButtonElement;
    expect(closeBtn).not.toBeNull();
    closeBtn.click();

    expect(container.querySelector('.skat-modal-box')).toBeNull();

    game.dispose();
  });

  it('handles human pass or hold during bidding', () => {
    const game = new SkatGame(container);

    // Check hold / pass button presence if human turn
    const holdBtn = container.querySelector('#skat-bid-hold') as HTMLButtonElement | null;
    const passBtn = container.querySelector('#skat-bid-pass') as HTMLButtonElement | null;

    if (passBtn) {
      passBtn.click();
      expect(container.querySelector('.skat-status-pill')?.textContent).toContain('gepasst');
    }

    game.dispose();
  });

  it('cleans up completely on dispose', () => {
    const game = new SkatGame(container);
    expect(container.children.length).toBeGreaterThan(0);
    game.dispose();
    expect(container.innerHTML).toBe('');
  });
});
