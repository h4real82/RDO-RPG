import { describe, expect, it } from 'vitest';
import { CornholeRules } from './CornholeRules';

describe('CornholeRules', () => {
  it('correctly scores hole in one (3 points)', () => {
    const rules = new CornholeRules();
    const result = rules.recordThrow(0, 0.9); // exactly center of hole
    expect(result.outcome).toBe('hole');
    expect(result.points).toBe(3);
    expect(rules.score).toBe(3);
  });

  it('correctly scores on-board landing (1 point)', () => {
    const rules = new CornholeRules();
    const result = rules.recordThrow(0.2, 0.4); // on board, outside hole
    expect(result.outcome).toBe('board');
    expect(result.points).toBe(1);
    expect(rules.score).toBe(1);
  });

  it('correctly scores miss off-board (0 points)', () => {
    const rules = new CornholeRules();
    const result = rules.recordThrow(0.8, 0.5); // wide to right of board
    expect(result.outcome).toBe('miss');
    expect(result.points).toBe(0);
    expect(rules.score).toBe(0);
  });

  it('cycles through rounds and finishes match after 12 bags', () => {
    const rules = new CornholeRules({ bagsPerRound: 4, totalRounds: 3 });
    for (let i = 0; i < 12; i++) {
      expect(rules.isFinished).toBe(false);
      rules.recordThrow(0, 0.9);
    }
    expect(rules.isFinished).toBe(true);
    expect(rules.score).toBe(36);
    expect(() => rules.recordThrow(0, 0.9)).toThrow();
  });

  it('resets match state cleanly', () => {
    const rules = new CornholeRules();
    rules.recordThrow(0, 0.9);
    rules.reset();
    expect(rules.round).toBe(1);
    expect(rules.bagInRound).toBe(0);
    expect(rules.score).toBe(0);
    expect(rules.history).toHaveLength(0);
    expect(rules.isFinished).toBe(false);
  });
});
