export type CardSuit = 'clubs' | 'spades' | 'hearts' | 'diamonds';
export type CardRank = '7' | '8' | '9' | '10' | 'jack' | 'queen' | 'king' | 'ace';

export interface SkatCard {
  suit: CardSuit;
  rank: CardRank;
  id: string; // e.g. "clubs-jack"
}

export type GameType = 'clubs' | 'spades' | 'hearts' | 'diamonds' | 'grand' | 'null';

export interface GameDeclaration {
  type: GameType;
  isHand: boolean;
  isOuvert: boolean;
  isSchneiderAnnounced: boolean;
  isSchwarzAnnounced: boolean;
}

export interface PlayerSeat {
  id: string;
  name: string;
  isHuman: boolean;
}

export const SUIT_BASE_VALUES: Record<CardSuit | 'grand', number> = {
  diamonds: 9,
  hearts: 10,
  spades: 11,
  clubs: 12,
  grand: 24,
};

export const NULL_GAME_VALUES = {
  null: 23,
  nullHand: 35,
  nullOuvert: 46,
  nullOuvertHand: 59,
};

export const CARD_AUGEN: Record<CardRank, number> = {
  ace: 11,
  '10': 10,
  king: 4,
  queen: 3,
  jack: 2,
  '9': 0,
  '8': 0,
  '7': 0,
};

export const BID_VALUES = [
  18, 20, 22, 23, 24, 27, 30, 33, 35, 36, 40, 44, 45, 46, 48, 50, 54, 55, 59, 60,
  66, 70, 72, 77, 80, 81, 84, 88, 90, 96, 99, 108, 110, 117, 120, 121, 126, 130, 132,
  135, 140, 143, 144, 150, 153, 154, 156, 160, 162, 165, 168, 170, 176, 180, 187, 192, 198, 204, 216, 240, 264
];

export const SUIT_LABELS: Record<CardSuit, string> = {
  clubs: 'Kreuz ♣',
  spades: 'Pik ♠',
  hearts: 'Herz ♥',
  diamonds: 'Karo ♦',
};

export const RANK_LABELS: Record<CardRank, string> = {
  ace: 'Ass',
  '10': '10',
  king: 'König',
  queen: 'Dame',
  jack: 'Bube',
  '9': '9',
  '8': '8',
  '7': '7',
};

export function createDeck32(): SkatCard[] {
  const suits: CardSuit[] = ['clubs', 'spades', 'hearts', 'diamonds'];
  const ranks: CardRank[] = ['7', '8', '9', '10', 'jack', 'queen', 'king', 'ace'];
  const deck: SkatCard[] = [];
  for (const suit of suits) {
    for (const rank of ranks) {
      deck.push({ suit, rank, id: `${suit}-${rank}` });
    }
  }
  return deck;
}

export function shuffleDeck<T>(items: T[], random = Math.random): T[] {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const r = random();
    const j = Math.max(0, Math.min(i, Math.floor((Number.isFinite(r) ? r : 0) * (i + 1))));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function dealSkatDeck(deck: SkatCard[]): {
  hands: [SkatCard[], SkatCard[], SkatCard[]];
  skat: [SkatCard, SkatCard];
} {
  if (deck.length !== 32) {
    throw new Error('Skat deck must have exactly 32 cards.');
  }
  // Standard Skat deal: 3 each, 2 Skat, 4 each, 3 each = 10 each + 2 Skat
  return {
    hands: [
      deck.slice(0, 10),
      deck.slice(10, 20),
      deck.slice(20, 30),
    ],
    skat: [deck[30], deck[31]],
  };
}

export function isTrump(card: SkatCard, declaration: GameDeclaration): boolean {
  if (declaration.type === 'null') return false;
  if (card.rank === 'jack') return true;
  if (declaration.type === 'grand') return false;
  return card.suit === declaration.type;
}

/**
 * Returns effective suit of the card for follow-suit (Bedienpflicht) purposes.
 * In Suit & Grand games, all 4 Jacks count as 'trump', NOT their printed suit!
 * In Null games, Jacks belong to their printed suit.
 */
export function getEffectiveSuit(card: SkatCard, declaration: GameDeclaration): CardSuit | 'trump' {
  if (declaration.type === 'null') {
    return card.suit;
  }
  if (isTrump(card, declaration)) {
    return 'trump';
  }
  return card.suit;
}

/**
 * Returns power rank for comparison within same effective suit.
 * Higher number beats lower number.
 */
export function getCardRankPower(card: SkatCard, declaration: GameDeclaration): number {
  if (declaration.type === 'null') {
    // Null rank: 7=1, 8=2, 9=3, 10=4, J=5, Q=6, K=7, A=8
    const nullOrder: Record<CardRank, number> = {
      '7': 1, '8': 2, '9': 3, '10': 4, jack: 5, queen: 6, king: 7, ace: 8,
    };
    return nullOrder[card.rank];
  }

  if (isTrump(card, declaration)) {
    // Trump power: Jacks first: Clubs (100) > Spades (90) > Hearts (80) > Diamonds (70)
    if (card.rank === 'jack') {
      const jackSuitBonus: Record<CardSuit, number> = {
        clubs: 100, spades: 90, hearts: 80, diamonds: 70
      };
      return jackSuitBonus[card.suit];
    }
    // Suit trumps below Jacks: Ace (60) > 10 (50) > King (40) > Queen (30) > 9 (20) > 8 (10) > 7 (0)
    const suitTrumpPower: Record<CardRank, number> = {
      ace: 60, '10': 50, king: 40, queen: 30, '9': 20, '8': 10, '7': 0, jack: 70
    };
    return suitTrumpPower[card.rank];
  }

  // Non-trump suit cards: Ace (11) > 10 (10) > King (4) > Queen (3) > 9 (2) > 8 (1) > 7 (0)
  const regularOrder: Record<CardRank, number> = {
    ace: 11, '10': 10, king: 4, queen: 3, '9': 2, '8': 1, '7': 0, jack: 0
  };
  return regularOrder[card.rank];
}

/**
 * Calculates legal cards that can be played given the hand and the led card.
 * Enforces strict Skat Bedienpflicht.
 */
export function getLegalCardsToPlay(
  hand: SkatCard[],
  ledCard: SkatCard | null,
  declaration: GameDeclaration
): SkatCard[] {
  if (!ledCard || hand.length === 0) {
    return hand.slice();
  }

  const ledEffectiveSuit = getEffectiveSuit(ledCard, declaration);
  const matching = hand.filter(c => getEffectiveSuit(c, declaration) === ledEffectiveSuit);

  // If player holds cards of the led effective suit, they MUST play one of them (Bedienpflicht)
  if (matching.length > 0) {
    return matching;
  }

  // Otherwise, player is void in led suit and may play any card
  return hand.slice();
}

/**
 * Resolves trick winner among 3 cards played in order: [leadCard, card2, card3].
 * Returns the index (0, 1, or 2) of the winning card.
 */
export function resolveTrickWinnerIndex(
  trickCards: [SkatCard, SkatCard, SkatCard],
  declaration: GameDeclaration
): number {
  const [c0, c1, c2] = trickCards;
  const leadEffective = getEffectiveSuit(c0, declaration);

  let bestIndex = 0;
  let bestCard = c0;

  for (let i = 1; i < 3; i++) {
    const card = trickCards[i];
    const effective = getEffectiveSuit(card, declaration);

    if (effective === 'trump') {
      if (getEffectiveSuit(bestCard, declaration) !== 'trump') {
        // Trump beats non-trump
        bestIndex = i;
        bestCard = card;
      } else {
        // Both are trumps, compare trump rank power
        if (getCardRankPower(card, declaration) > getCardRankPower(bestCard, declaration)) {
          bestIndex = i;
          bestCard = card;
        }
      }
    } else if (effective === leadEffective && getEffectiveSuit(bestCard, declaration) !== 'trump') {
      // Both match the led non-trump suit, compare rank power
      if (getCardRankPower(card, declaration) > getCardRankPower(bestCard, declaration)) {
        bestIndex = i;
        bestCard = card;
      }
    }
    // If not trump and doesn't match lead suit, it cannot win
  }

  return bestIndex;
}

/**
 * Calculates Spitzen (Matadors) count.
 * Counts unbroken chain of consecutive trumps with (mit) or without (ohne) Jack of Clubs.
 * In official Skat, all 12 cards (soloist hand + skat) count for determining matadors!
 */
export function countMatadors(
  cards: SkatCard[],
  declaration: GameDeclaration
): { count: number; withJacks: boolean } {
  if (declaration.type === 'null') {
    return { count: 0, withJacks: false };
  }

  // Trump order sequence:
  // 1: Clubs Jack
  // 2: Spades Jack
  // 3: Hearts Jack
  // 4: Diamonds Jack
  // If suit game: Ace, 10, King, Queen, 9, 8, 7 of trump suit
  const trumpSequence: { suit: CardSuit; rank: CardRank }[] = [
    { suit: 'clubs', rank: 'jack' },
    { suit: 'spades', rank: 'jack' },
    { suit: 'hearts', rank: 'jack' },
    { suit: 'diamonds', rank: 'jack' },
  ];

  if (declaration.type !== 'grand') {
    const trumpSuit = declaration.type;
    const suitRanks: CardRank[] = ['ace', '10', 'king', 'queen', '9', '8', '7'];
    for (const r of suitRanks) {
      trumpSequence.push({ suit: trumpSuit, rank: r });
    }
  }

  const hasCard = (target: { suit: CardSuit; rank: CardRank }) =>
    cards.some(c => c.suit === target.suit && c.rank === target.rank);

  const hasJackOfClubs = hasCard(trumpSequence[0]);
  let count = 0;

  for (const trumpTarget of trumpSequence) {
    if (hasJackOfClubs) {
      if (hasCard(trumpTarget)) {
        count++;
      } else {
        break;
      }
    } else {
      if (!hasCard(trumpTarget)) {
        count++;
      } else {
        break;
      }
    }
  }

  return { count: Math.max(1, count), withJacks: hasJackOfClubs };
}

/**
 * Calculates the game multiplier and total game value for a contract.
 */
export function calculateGameValue(
  declaration: GameDeclaration,
  matadorsCount: number,
  options: {
    won: boolean;
    soloistAugen: number; // 0 to 120
    soloistTricks: number; // 0 to 10
    defenderTricks: number; // 0 to 10
  }
): {
  baseValue: number;
  multiplier: number;
  gameValue: number;
  multiplierFactors: string[];
} {
  if (declaration.type === 'null') {
    let nullVal = NULL_GAME_VALUES.null;
    if (declaration.isOuvert && declaration.isHand) {
      nullVal = NULL_GAME_VALUES.nullOuvertHand;
    } else if (declaration.isOuvert) {
      nullVal = NULL_GAME_VALUES.nullOuvert;
    } else if (declaration.isHand) {
      nullVal = NULL_GAME_VALUES.nullHand;
    }
    return {
      baseValue: nullVal,
      multiplier: 1,
      gameValue: nullVal,
      multiplierFactors: [declaration.isOuvert ? (declaration.isHand ? 'Null Ouvert Hand (59)' : 'Null Ouvert (46)') : (declaration.isHand ? 'Null Hand (35)' : 'Null (23)')]
    };
  }

  const baseValue = SUIT_BASE_VALUES[declaration.type];
  const factors: string[] = [];

  // Game factor 1
  let multiplier = 1;
  factors.push('Spiel 1');

  // Matadors
  multiplier += matadorsCount;
  factors.push(`Spitzen ${matadorsCount}`);

  // Hand
  if (declaration.isHand) {
    multiplier += 1;
    factors.push('Hand 1');
  }

  // Schneider / Schwarz
  const achievedSchneider = options.soloistAugen >= 90 || options.soloistAugen <= 30;
  const achievedSchwarz = options.soloistTricks === 10 || options.defenderTricks === 10;

  if (declaration.isSchneiderAnnounced) {
    multiplier += 1; // Schneider angesagt
    factors.push('Schneider angesagt 1');
  }
  if (achievedSchneider) {
    multiplier += 1; // Schneider gespielt
    factors.push('Schneider 1');
  }

  if (declaration.isSchwarzAnnounced) {
    multiplier += 1; // Schwarz angesagt
    factors.push('Schwarz angesagt 1');
  }
  if (achievedSchwarz) {
    multiplier += 1; // Schwarz gespielt
    factors.push('Schwarz 1');
  }

  if (declaration.isOuvert) {
    multiplier += 1;
    factors.push('Ouvert 1');
  }

  const gameValue = baseValue * multiplier;
  return { baseValue, multiplier, gameValue, multiplierFactors: factors };
}

/**
 * Checks whether the Soloist has overbid (Überreizt).
 */
export function isOverbid(highestBid: number, calculatedGameValue: number): boolean {
  return highestBid > calculatedGameValue;
}

/**
 * Sums the card points (Augen) of an array of cards.
 */
export function sumAugen(cards: SkatCard[]): number {
  return cards.reduce((sum, c) => sum + CARD_AUGEN[c.rank], 0);
}
