// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MaexchenGame } from './MaexchenGame';

describe('MaexchenGame UI & Practice (H4R-73)', () => {
  let container: HTMLElement;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  it('renders the initial UI layout, header and player roster', () => {
    const game = new MaexchenGame(container);

    expect(container.querySelector('.maexchen-game-root')).not.toBeNull();
    expect(container.textContent).toContain('Valentine Mäxchen v1');
    expect(container.textContent).toContain('Du (Outlaw)');
    expect(container.textContent).toContain('Doc Holliday (KI)');
    expect(container.textContent).toContain('❤️ ❤️ ❤️');

    game.dispose();
  });

  it('opens and closes the official rules guide modal', () => {
    const game = new MaexchenGame(container);

    const rulesBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Regelwerk')
    );
    expect(rulesBtn).toBeDefined();

    rulesBtn!.click();
    const modal = container.querySelector('.maexchen-rules-modal');
    expect(modal).not.toBeNull();
    expect(modal!.textContent).toContain('Hausregeln: Valentine Mäxchen v1');
    expect(modal!.textContent).toContain('Mäxchen (21 oder 12): Höchster Wurf des Spiels!');

    // Close button
    const closeBtn = modal!.querySelector('button');
    closeBtn!.click();
    expect(container.querySelector('.maexchen-rules-modal')).toBeNull();

    game.dispose();
  });

  it('supports exit callback and clean DOM disposal', () => {
    const onExit = vi.fn();
    const game = new MaexchenGame(container, onExit);

    const exitBtn = Array.from(container.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Verlassen')
    );
    expect(exitBtn).toBeDefined();

    exitBtn!.click();
    expect(onExit).toHaveBeenCalled();
    expect(container.innerHTML).toBe('');
  });
});
