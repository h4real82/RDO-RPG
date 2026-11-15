// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { GolfGame } from './GolfGame';
import { VALENTINE_HOLES, CLUBS } from './GolfRules';

describe('GolfGame (Valentine Cross Golf)', () => {
  let root: HTMLElement;
  let game: GolfGame;

  beforeEach(() => {
    root = document.createElement('div');
    document.body.appendChild(root);
    game = new GolfGame(root);
  });

  afterEach(() => {
    game.dispose();
    root.remove();
    vi.restoreAllMocks();
  });

  it('initializes on Hole 1 with tee box, default driver, and par 4', () => {
    const holeTitle = root.querySelector('#golf-hole-title');
    const par = root.querySelector('#golf-par');
    const club = root.querySelector('#golf-club-name');

    expect(holeTitle?.textContent).toContain('LOCH 1');
    expect(par?.textContent).toBe('4');
    expect(club?.textContent).toBe(CLUBS.driver.name);
  });

  it('cycles through clubs with next and prev buttons', () => {
    const nextBtn = root.querySelector('#golf-btn-next-club') as HTMLButtonElement;
    const prevBtn = root.querySelector('#golf-btn-prev-club') as HTMLButtonElement;
    const clubName = root.querySelector('#golf-club-name');

    expect(clubName?.textContent).toBe(CLUBS.driver.name);
    nextBtn.click();
    expect(clubName?.textContent).toBe(CLUBS.wood3.name);
    prevBtn.click();
    expect(clubName?.textContent).toBe(CLUBS.driver.name);
  });

  it('opens and closes scorecard modal', () => {
    const scorecardBtn = root.querySelector('#golf-btn-scorecard') as HTMLButtonElement;
    scorecardBtn.click();

    const modal = root.querySelector('.rdo-golf__modal');
    expect(modal).not.toBeNull();
    expect(modal?.textContent).toContain('SCORECARD');

    const closeBtn = root.querySelector('#golf-modal-close') as HTMLButtonElement;
    closeBtn.click();
    expect(root.querySelector('.rdo-golf__modal')).toBeNull();
  });
});
