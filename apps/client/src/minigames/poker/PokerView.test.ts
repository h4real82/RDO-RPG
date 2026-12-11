import { expect, it } from 'vitest';
import { PokerPractice } from './PokerRules';
import { pokerView } from './PokerView';

it('keeps future board cards and folded opponent cards out of render snapshots', () => {
  const game = new PokerPractice(() => .37);
  expect(pokerView(game).board).toEqual([]);
  expect(pokerView(game).opponent).toEqual(['??', '??']);
  game.act('call');
  expect(pokerView(game).board).toHaveLength(3);
  expect(pokerView(game).opponent).toEqual(['??', '??']);
  game.act('fold');
  expect(pokerView(game).opponent).toEqual(['??', '??']);
});

it('reveals both hands only at showdown', () => {
  const game = new PokerPractice(() => .42);
  game.act('raise', 100);
  expect(pokerView(game).board).toHaveLength(5);
  expect(pokerView(game).opponent).toEqual(game.opponent);
});

it('returns unmatched heads-up chips and allows a short stack call', () => {
  const game = new PokerPractice(() => .31, undefined, [200, 40]);
  game.act('raise', 200);
  expect(game.stacks.reduce((a,b) => a+b,0)).toBe(240);
  expect(game.stacks[0]).toBeGreaterThanOrEqual(160);
  const short = new PokerPractice(() => .24, undefined, [3, 100]);
  short.act('call');
  expect(short.finished).toBe(true);
  expect(short.stacks.reduce((a,b) => a+b,0)).toBe(103);
});
