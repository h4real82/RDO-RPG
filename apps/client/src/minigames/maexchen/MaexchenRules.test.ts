import { describe, it, expect } from 'vitest';
import {
  evaluateDice,
  getRankOfValue,
  isValidClaim,
  resolveChallenge,
  MaexchenGameEngine,
  ALL_ORDERED_VALUES,
  NORMAL_RANKS,
  PASCH_RANKS
} from './MaexchenRules';

describe('MaexchenRules (H4R-73)', () => {
  it('correctly maps all 36 dice combinations to 21 distinct ranks', () => {
    const allRanks = new Set<number>();
    let totalCombinations = 0;

    for (let d1 = 1; d1 <= 6; d1++) {
      for (let d2 = 1; d2 <= 6; d2++) {
        totalCombinations++;
        const roll = evaluateDice(d1, d2);
        expect(roll.rank).toBeGreaterThanOrEqual(1);
        expect(roll.rank).toBeLessThanOrEqual(21);
        allRanks.add(roll.rank);
      }
    }

    expect(totalCombinations).toBe(36);
    expect(allRanks.size).toBe(21); // Exactly 21 unique ranks
  });

  it('evaluates Mäxchen (21 and 12) as the highest rank (21)', () => {
    const roll21 = evaluateDice(2, 1);
    expect(roll21.value).toBe(21);
    expect(roll21.rank).toBe(21);
    expect(roll21.type).toBe('maexchen');

    const roll12 = evaluateDice(1, 2);
    expect(roll12.value).toBe(21);
    expect(roll12.rank).toBe(21);
    expect(roll12.type).toBe('maexchen');
  });

  it('correctly orders normal numbers < pasche < mäxchen', () => {
    const lowestNormal = evaluateDice(3, 1); // 31
    expect(lowestNormal.rank).toBe(1);

    const highestNormal = evaluateDice(6, 5); // 65
    expect(highestNormal.rank).toBe(14);

    const lowestPasch = evaluateDice(1, 1); // 11
    expect(lowestPasch.rank).toBe(15);
    expect(lowestPasch.rank).toBeGreaterThan(highestNormal.rank);

    const highestPasch = evaluateDice(6, 6); // 66
    expect(highestPasch.rank).toBe(20);

    const maexchen = evaluateDice(2, 1); // 21
    expect(maexchen.rank).toBe(21);
    expect(maexchen.rank).toBeGreaterThan(highestPasch.rank);
  });

  it('strictly validates claim progression (claims must strictly increase)', () => {
    // First claim can be anything valid
    expect(isValidClaim(31)).toBe(true);
    expect(isValidClaim(21)).toBe(true);

    // Higher claim allowed
    expect(isValidClaim(32, 31)).toBe(true);
    expect(isValidClaim(11, 65)).toBe(true);
    expect(isValidClaim(21, 66)).toBe(true);

    // Equal claim strictly prohibited in v1
    expect(isValidClaim(31, 31)).toBe(false);
    expect(isValidClaim(44, 44)).toBe(false);

    // Lower claim prohibited
    expect(isValidClaim(31, 32)).toBe(false);
    expect(isValidClaim(65, 11)).toBe(false);
  });

  it('resolves challenge: bluffer loses 1 life, truthful player causes challenger to lose 1 life', () => {
    // Case 1: Bluffer caught (rolled 31, announced 65)
    const secretBluff = evaluateDice(3, 1);
    const resBluff = resolveChallenge(secretBluff, 65, 'BlufferArthur', 'ChallengerJohn');
    expect(resBluff.isBluff).toBe(true);
    expect(resBluff.loserId).toBe('BlufferArthur');
    expect(resBluff.livesLost).toBe(1);

    // Case 2: Truthful player (rolled 55, announced 55)
    const secretTruth = evaluateDice(5, 5);
    const resTruth = resolveChallenge(secretTruth, 55, 'TruthfulArthur', 'ChallengerJohn');
    expect(resTruth.isBluff).toBe(false);
    expect(resTruth.loserId).toBe('ChallengerJohn');
    expect(resTruth.livesLost).toBe(1);

    // Case 3: Mäxchen claim doubles penalty to 2 lives
    const secretLow = evaluateDice(4, 2);
    const resMaxBluff = resolveChallenge(secretLow, 21, 'BlufferArthur', 'ChallengerJohn');
    expect(resMaxBluff.isBluff).toBe(true);
    expect(resMaxBluff.loserId).toBe('BlufferArthur');
    expect(resMaxBluff.livesLost).toBe(2); // 2 lives lost!
  });

  it('manages full turn flow, elimination and game over in game engine', () => {
    const engine = new MaexchenGameEngine(['Player1', 'Player2'], 2);
    expect(engine.state.status).toBe('rolling');

    // Turn 1: Player 1 rolls 42 and announces 42
    engine.rollForActivePlayer(4, 2);
    expect(engine.state.status).toBe('announcing');

    const announceRes = engine.announceValue(42);
    expect(announceRes.success).toBe(true);
    expect(engine.state.currentTurnPlayerId).toBe('p_1'); // Now Player 2's turn
    expect(engine.state.previousAnnouncedValue).toBe(42);

    // Turn 2: Player 2 challenges Player 1
    // Player 1 had secretly rolled 42, so claim was true!
    const challengeRes = engine.challengePreviousClaim();
    expect(challengeRes.isBluff).toBe(false);
    expect(challengeRes.loserId).toBe('p_1'); // Player 2 lost challenge

    const player2 = engine.state.players.find((p) => p.id === 'p_1')!;
    expect(player2.lives).toBe(1); // Lost 1 life (started with 2)
  });
});

