export type RollType = 'normal' | 'pasch' | 'maexchen';

export interface DiceRoll {
  d1: number; // 1-6
  d2: number; // 1-6
  value: number; // e.g. 31, 65, 11, 21
  rank: number; // 1 - 21
  type: RollType;
  label: string;
}

export const NORMAL_RANKS = [
  31, 32, 41, 42, 43, 51, 52, 53, 54, 61, 62, 63, 64, 65
] as const;

export const PASCH_RANKS = [
  11, 22, 33, 44, 55, 66
] as const;

export const ALL_ORDERED_VALUES: number[] = [
  ...NORMAL_RANKS,
  ...PASCH_RANKS,
  21
];

export function evaluateDice(d1: number, d2: number): DiceRoll {
  if (d1 < 1 || d1 > 6 || d2 < 1 || d2 > 6) {
    throw new Error(`Invalid dice face values: ${d1}, ${d2}`);
  }

  // Mäxchen: 21 or 12
  if ((d1 === 1 && d2 === 2) || (d1 === 2 && d2 === 1)) {
    return {
      d1,
      d2,
      value: 21,
      rank: 21,
      type: 'maexchen',
      label: 'Mäxchen (21)'
    };
  }

  // Pasch: doubles 11, 22, 33, 44, 55, 66
  if (d1 === d2) {
    const val = d1 * 10 + d2;
    const rank = 14 + d1; // 11 -> 15, 66 -> 20
    return {
      d1,
      d2,
      value: val,
      rank,
      type: 'pasch',
      label: `${d1}er-Pasch (${val})`
    };
  }

  // Normal: higher digit first
  const high = Math.max(d1, d2);
  const low = Math.min(d1, d2);
  const val = high * 10 + low;
  const rank = NORMAL_RANKS.indexOf(val as any) + 1;

  return {
    d1,
    d2,
    value: val,
    rank,
    type: 'normal',
    label: `${val}`
  };
}

export function getRankOfValue(value: number): number {
  if (value === 21) return 21;
  const pIdx = PASCH_RANKS.indexOf(value as any);
  if (pIdx !== -1) return 15 + pIdx;
  const nIdx = NORMAL_RANKS.indexOf(value as any);
  if (nIdx !== -1) return 1 + nIdx;
  throw new Error(`Invalid Mäxchen value: ${value}`);
}

export function isValidClaim(announcedValue: number, previousAnnouncedValue?: number): boolean {
  try {
    const newRank = getRankOfValue(announcedValue);
    if (previousAnnouncedValue === undefined) {
      return newRank >= 1 && newRank <= 21;
    }
    const prevRank = getRankOfValue(previousAnnouncedValue);
    // Must strictly exceed previous claim rank (equal not allowed in v1)
    return newRank > prevRank;
  } catch {
    return false;
  }
}

export interface ChallengeResult {
  actualRoll: DiceRoll;
  announcedValue: number;
  isBluff: boolean;
  loserId: string;
  livesLost: number;
  summary: string;
}

export function resolveChallenge(
  actualRoll: DiceRoll,
  announcedValue: number,
  claimerId: string,
  challengerId: string
): ChallengeResult {
  const announcedRank = getRankOfValue(announcedValue);
  const actualRank = actualRoll.rank;
  const isMaexchen = announcedValue === 21;
  const livesLost = isMaexchen ? 2 : 1;

  if (actualRank >= announcedRank) {
    // The claim was TRUE (actual was equal or higher than announced)
    // Challenger was wrong and loses lives!
    return {
      actualRoll,
      announcedValue,
      isBluff: false,
      loserId: challengerId,
      livesLost,
      summary: `Wahrheit! Gewürfelt war ${actualRoll.label} (Ansage war ${announcedValue}). ${challengerId} verliert ${livesLost} Leben.`
    };
  } else {
    // The claim was a BLUFF (actual was strictly lower than announced)
    // Claimer was caught bluffing and loses lives!
    return {
      actualRoll,
      announcedValue,
      isBluff: true,
      loserId: claimerId,
      livesLost,
      summary: `Ertappt! Gewürfelt war nur ${actualRoll.label} (gelogen war ${announcedValue}). ${claimerId} verliert ${livesLost} Leben.`
    };
  }
}

export interface MaexchenPlayer {
  id: string;
  name: string;
  lives: number;
  isBot: boolean;
  eliminated: boolean;
}

export interface MaexchenGameState {
  players: MaexchenPlayer[];
  activePlayerIndex: number;
  currentTurnPlayerId: string;
  previousPlayerId?: string;
  previousAnnouncedValue?: number;
  previousSecretRoll?: DiceRoll;
  activeSecretRoll?: DiceRoll;
  lastChallenge?: ChallengeResult;
  roundNumber: number;
  status: 'rolling' | 'announcing' | 'challenged' | 'game_over';
  winner?: MaexchenPlayer;
  rulesVersion: string;
}

export class MaexchenGameEngine {
  public state: MaexchenGameState;

  constructor(playerNames: string[] = ['Du (Spieler)', 'Doc Holliday (KI)'], startingLives = 3) {
    const players: MaexchenPlayer[] = playerNames.map((name, index) => ({
      id: `p_${index}`,
      name,
      lives: startingLives,
      isBot: index > 0,
      eliminated: false
    }));

    this.state = {
      players,
      activePlayerIndex: 0,
      currentTurnPlayerId: players[0].id,
      roundNumber: 1,
      status: 'rolling',
      rulesVersion: 'valentine-maexchen-v1'
    };
  }

  public rollForActivePlayer(d1?: number, d2?: number): DiceRoll {
    if (this.state.status !== 'rolling') {
      throw new Error(`Cannot roll in status: ${this.state.status}`);
    }
    const die1 = d1 ?? (Math.floor(Math.random() * 6) + 1);
    const die2 = d2 ?? (Math.floor(Math.random() * 6) + 1);
    const roll = evaluateDice(die1, die2);
    this.state.activeSecretRoll = roll;
    this.state.status = 'announcing';
    return roll;
  }

  public announceValue(announcedValue: number): { success: boolean; error?: string } {
    if (this.state.status !== 'announcing') {
      return { success: false, error: 'Cannot announce in current phase' };
    }
    if (!isValidClaim(announcedValue, this.state.previousAnnouncedValue)) {
      return { success: false, error: 'Ansage muss höher als die vorherige sein.' };
    }

    this.state.previousAnnouncedValue = announcedValue;
    this.state.previousPlayerId = this.state.currentTurnPlayerId;
    this.state.previousSecretRoll = this.state.activeSecretRoll;

    // Advance to next non-eliminated player
    this.advanceTurn();
    this.state.status = 'rolling';
    this.state.activeSecretRoll = undefined;

    return { success: true };
  }

  public challengePreviousClaim(): ChallengeResult {
    if (this.state.status !== 'rolling' || this.state.previousAnnouncedValue === undefined || !this.state.previousPlayerId) {
      throw new Error('No previous claim to challenge');
    }

    const claimerId = this.state.previousPlayerId;
    const challengerId = this.state.currentTurnPlayerId;
    const actualRoll = this.state.previousSecretRoll!; // Was secretly recorded by previous claimer

    const result = resolveChallenge(actualRoll, this.state.previousAnnouncedValue, claimerId, challengerId);
    this.state.lastChallenge = result;
    this.state.status = 'challenged';

    // Deduct lives from loser
    const loser = this.state.players.find((p) => p.id === result.loserId);
    if (loser) {
      loser.lives = Math.max(0, loser.lives - result.livesLost);
      if (loser.lives === 0) {
        loser.eliminated = true;
      }
    }

    // Check game over
    const activeSurvivors = this.state.players.filter((p) => !p.eliminated);
    if (activeSurvivors.length <= 1) {
      this.state.status = 'game_over';
      this.state.winner = activeSurvivors[0];
    } else {
      // Loser starts next round
      const nextStarterIndex = this.state.players.findIndex((p) => p.id === result.loserId && !p.eliminated);
      this.state.activePlayerIndex = nextStarterIndex !== -1
        ? nextStarterIndex
        : this.getNextActiveIndex(this.state.activePlayerIndex);
      this.state.currentTurnPlayerId = this.state.players[this.state.activePlayerIndex].id;
      this.state.previousAnnouncedValue = undefined;
      this.state.previousPlayerId = undefined;
      this.state.previousSecretRoll = undefined;
      this.state.activeSecretRoll = undefined;
      this.state.roundNumber += 1;
      this.state.status = 'rolling';
    }

    return result;
  }

  public advanceTurn() {
    this.state.activePlayerIndex = this.getNextActiveIndex(this.state.activePlayerIndex);
    this.state.currentTurnPlayerId = this.state.players[this.state.activePlayerIndex].id;
  }

  private getNextActiveIndex(currentIdx: number): number {
    let nextIdx = (currentIdx + 1) % this.state.players.length;
    let guard = 0;
    while (this.state.players[nextIdx].eliminated && guard < this.state.players.length) {
      nextIdx = (nextIdx + 1) % this.state.players.length;
      guard++;
    }
    return nextIdx;
  }

  /**
   * Deterministic practice bot decision: decides whether to believe or challenge.
   */
  public botDecideAction(): 'believe' | 'challenge' {
    const prev = this.state.previousAnnouncedValue;
    if (prev === undefined) return 'believe';

    const rank = getRankOfValue(prev);
    // Probabilistic threshold based on rank:
    // If claim is Mäxchen (rank 21) or high pasch (rank 19-20), high probability of challenge
    if (rank === 21) return 'challenge';
    if (rank >= 18) {
      return Math.random() < 0.65 ? 'challenge' : 'believe';
    }
    if (rank >= 14) {
      return Math.random() < 0.35 ? 'challenge' : 'believe';
    }
    return 'believe';
  }

  /**
   * Bot decides what to announce based on its secret roll and previous claim.
   */
  public botDecideAnnouncement(secretRoll: DiceRoll): number {
    const prev = this.state.previousAnnouncedValue;
    if (prev === undefined) {
      // First roll: announce truthfully
      return secretRoll.value;
    }
    const prevRank = getRankOfValue(prev);
    if (secretRoll.rank > prevRank) {
      // True roll beats previous claim! Tell the truth
      return secretRoll.value;
    }
    // Must bluff: pick the minimum valid rank above prevRank
    const nextRank = prevRank + 1;
    if (nextRank <= 21) {
      return ALL_ORDERED_VALUES[nextRank - 1];
    }
    return 21;
  }
}
