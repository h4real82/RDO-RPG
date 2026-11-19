import { evaluateCurrentHand, type PokerPractice } from './PokerRules';

/** Only information visible at the table crosses into the rendering layer. */
export function pokerView(game: PokerPractice) {
  const count = game.street >= 4 ? 5 : [0, 3, 4, 5][game.street];
  const board = game.board.slice(0, count);
  return {
    player: [...game.player],
    opponent: game.opponent.map(card => game.finished && game.street >= 4 ? card : '??'),
    board,
    stacks: [...game.stacks],
    pot: game.pot,
    street: ['Pre-Flop', 'Flop', 'Turn', 'River', 'Showdown'][Math.min(4, game.street)],
    hand: evaluateCurrentHand(game.player, board),
    finished: game.finished,
    result: game.result,
  };
}
export type PokerView = ReturnType<typeof pokerView>;
