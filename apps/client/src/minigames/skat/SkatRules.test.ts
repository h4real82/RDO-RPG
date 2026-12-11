import { describe, it, expect } from 'vitest';
import {
  createDeck32,
  dealSkatDeck,
  isTrump,
  getEffectiveSuit,
  getCardRankPower,
  getLegalCardsToPlay,
  resolveTrickWinnerIndex,
  countMatadors,
  calculateGameValue,
  isOverbid,
  sumAugen,
  BID_VALUES,
  SUIT_BASE_VALUES,
  NULL_GAME_VALUES,
  type SkatCard,
  type GameDeclaration,
} from './SkatRules';

describe('SkatRules', () => {
  it('creates a complete 32-card deck with total 120 Augen', () => {
    const deck = createDeck32();
    expect(deck).toHaveLength(32);

    const totalAugen = sumAugen(deck);
    expect(totalAugen).toBe(120);

    const suits = new Set(deck.map(c => c.suit));
    expect(suits.size).toBe(4);

    const ranks = new Set(deck.map(c => c.rank));
    expect(ranks.size).toBe(8);
  });

  it('deals 10 cards to 3 players and 2 to Skat', () => {
    const deck = createDeck32();
    const deal = dealSkatDeck(deck);

    expect(deal.hands[0]).toHaveLength(10);
    expect(deal.hands[1]).toHaveLength(10);
    expect(deal.hands[2]).toHaveLength(10);
    expect(deal.skat).toHaveLength(2);

    const allDealt = [...deal.hands[0], ...deal.hands[1], ...deal.hands[2], ...deal.skat];
    expect(allDealt).toHaveLength(32);
    expect(sumAugen(allDealt)).toBe(120);
  });

  describe('Trump and effective suit rules', () => {
    const clubsGame: GameDeclaration = {
      type: 'clubs',
      isHand: false,
      isOuvert: false,
      isSchneiderAnnounced: false,
      isSchwarzAnnounced: false,
    };

    const grandGame: GameDeclaration = {
      type: 'grand',
      isHand: false,
      isOuvert: false,
      isSchneiderAnnounced: false,
      isSchwarzAnnounced: false,
    };

    const nullGame: GameDeclaration = {
      type: 'null',
      isHand: false,
      isOuvert: false,
      isSchneiderAnnounced: false,
      isSchwarzAnnounced: false,
    };

    it('identifies trumps correctly in suit games and Grand', () => {
      // In Clubs suit game: all 4 Jacks and all Clubs cards are trumps
      expect(isTrump({ suit: 'clubs', rank: 'jack', id: '1' }, clubsGame)).toBe(true);
      expect(isTrump({ suit: 'diamonds', rank: 'jack', id: '2' }, clubsGame)).toBe(true);
      expect(isTrump({ suit: 'clubs', rank: '7', id: '3' }, clubsGame)).toBe(true);
      expect(isTrump({ suit: 'spades', rank: 'ace', id: '4' }, clubsGame)).toBe(false);

      // In Grand: ONLY Jacks are trumps
      expect(isTrump({ suit: 'clubs', rank: 'jack', id: '1' }, grandGame)).toBe(true);
      expect(isTrump({ suit: 'clubs', rank: 'ace', id: '5' }, grandGame)).toBe(false);

      // In Null: NO trumps exist
      expect(isTrump({ suit: 'clubs', rank: 'jack', id: '1' }, nullGame)).toBe(false);
      expect(isTrump({ suit: 'clubs', rank: 'ace', id: '5' }, nullGame)).toBe(false);
    });

    it('assigns effective suits: all Jacks become "trump" in suit/grand, but retain suit in Null', () => {
      expect(getEffectiveSuit({ suit: 'spades', rank: 'jack', id: '1' }, clubsGame)).toBe('trump');
      expect(getEffectiveSuit({ suit: 'hearts', rank: 'jack', id: '2' }, grandGame)).toBe('trump');
      expect(getEffectiveSuit({ suit: 'spades', rank: 'jack', id: '3' }, nullGame)).toBe('spades');
      expect(getEffectiveSuit({ suit: 'hearts', rank: 'ace', id: '4' }, clubsGame)).toBe('hearts');
    });
  });

  describe('Bedienpflicht (Trick Following Rules)', () => {
    const clubsGame: GameDeclaration = {
      type: 'clubs',
      isHand: false,
      isOuvert: false,
      isSchneiderAnnounced: false,
      isSchwarzAnnounced: false,
    };

    it('enforces following trump when trump led', () => {
      const ledTrump: SkatCard = { suit: 'diamonds', rank: 'jack', id: 'd-j' }; // Diamonds Jack is a TRUMP
      const hand: SkatCard[] = [
        { suit: 'hearts', rank: 'jack', id: 'h-j' }, // Trump!
        { suit: 'clubs', rank: '8', id: 'c-8' },     // Trump!
        { suit: 'spades', rank: 'ace', id: 's-a' },   // Spades
        { suit: 'hearts', rank: '10', id: 'h-10' },   // Hearts
      ];

      const legal = getLegalCardsToPlay(hand, ledTrump, clubsGame);
      // Must play one of the two trumps
      expect(legal).toHaveLength(2);
      expect(legal.map(c => c.id)).toEqual(['h-j', 'c-8']);
    });

    it('enforces following non-trump suit when led, excluding Jacks of that suit', () => {
      const ledSpade: SkatCard = { suit: 'spades', rank: '10', id: 's-10' };
      const hand: SkatCard[] = [
        { suit: 'spades', rank: 'jack', id: 's-j' }, // Trump! NOT a spade for following suit!
        { suit: 'spades', rank: '7', id: 's-7' },    // Spade
        { suit: 'hearts', rank: 'ace', id: 'h-a' },
      ];

      const legal = getLegalCardsToPlay(hand, ledSpade, clubsGame);
      // Must play the Spade 7; Spade Jack is NOT a spade, it is a trump!
      expect(legal).toHaveLength(1);
      expect(legal[0].id).toBe('s-7');
    });

    it('allows any card when void in the led suit', () => {
      const ledHeart: SkatCard = { suit: 'hearts', rank: '10', id: 'h-10' };
      const hand: SkatCard[] = [
        { suit: 'spades', rank: 'ace', id: 's-a' },
        { suit: 'clubs', rank: '7', id: 'c-7' },
      ];

      const legal = getLegalCardsToPlay(hand, ledHeart, clubsGame);
      // Void in hearts, may play any card
      expect(legal).toHaveLength(2);
    });
  });

  describe('Trick resolution', () => {
    const clubsGame: GameDeclaration = {
      type: 'clubs',
      isHand: false,
      isOuvert: false,
      isSchneiderAnnounced: false,
      isSchwarzAnnounced: false,
    };

    it('resolves trump over non-trump', () => {
      const trick: [SkatCard, SkatCard, SkatCard] = [
        { suit: 'hearts', rank: 'ace', id: '1' }, // 11 Augen
        { suit: 'hearts', rank: '10', id: '2' },  // 10 Augen
        { suit: 'clubs', rank: '7', id: '3' },    // Trump 7
      ];
      const winnerIdx = resolveTrickWinnerIndex(trick, clubsGame);
      expect(winnerIdx).toBe(2); // Trump 7 wins!
    });

    it('resolves higher trump (Jack order: Clubs > Spades > Hearts > Diamonds)', () => {
      const trick: [SkatCard, SkatCard, SkatCard] = [
        { suit: 'diamonds', rank: 'jack', id: '1' }, // Karo Bube
        { suit: 'spades', rank: 'jack', id: '2' },   // Pik Bube (higher)
        { suit: 'clubs', rank: 'ace', id: '3' },    // Kreuz Ass (lower than any Jack)
      ];
      const winnerIdx = resolveTrickWinnerIndex(trick, clubsGame);
      expect(winnerIdx).toBe(1); // Pik Bube wins
    });

    it('resolves non-trump trick: 10 beats King, Ace beats 10', () => {
      const trick: [SkatCard, SkatCard, SkatCard] = [
        { suit: 'spades', rank: 'king', id: '1' },
        { suit: 'spades', rank: '10', id: '2' },
        { suit: 'spades', rank: '8', id: '3' },
      ];
      const winnerIdx = resolveTrickWinnerIndex(trick, clubsGame);
      expect(winnerIdx).toBe(1); // 10 beats King!
    });

    it('resolves Null game trick correctly (no trumps, 10 is between J and 9)', () => {
      const nullGame: GameDeclaration = {
        type: 'null',
        isHand: false,
        isOuvert: false,
        isSchneiderAnnounced: false,
        isSchwarzAnnounced: false,
      };

      // In Null: Ace (highest) > King > Queen > Jack > 10 > 9 > 8 > 7
      const trick: [SkatCard, SkatCard, SkatCard] = [
        { suit: 'spades', rank: '10', id: '1' },
        { suit: 'spades', rank: 'jack', id: '2' }, // Jack is HIGHER than 10 in Null
        { suit: 'spades', rank: '7', id: '3' },
      ];
      const winnerIdx = resolveTrickWinnerIndex(trick, nullGame);
      expect(winnerIdx).toBe(1); // Jack beats 10 in Null
    });
  });

  describe('Matadors (Spitzen) calculation', () => {
    it('calculates "mit 1" when only Clubs Jack is held', () => {
      const cards: SkatCard[] = [
        { suit: 'clubs', rank: 'jack', id: '1' },
        { suit: 'hearts', rank: 'jack', id: '2' }, // Missing Spades Jack!
      ];
      const decl: GameDeclaration = {
        type: 'clubs', isHand: false, isOuvert: false, isSchneiderAnnounced: false, isSchwarzAnnounced: false
      };
      const res = countMatadors(cards, decl);
      expect(res.withJacks).toBe(true);
      expect(res.count).toBe(1); // mit 1
    });

    it('calculates "mit 3" when Clubs, Spades, Hearts Jacks are held', () => {
      const cards: SkatCard[] = [
        { suit: 'clubs', rank: 'jack', id: '1' },
        { suit: 'spades', rank: 'jack', id: '2' },
        { suit: 'hearts', rank: 'jack', id: '3' },
        { suit: 'diamonds', rank: 'ace', id: '4' }, // Missing Diamonds Jack
      ];
      const decl: GameDeclaration = {
        type: 'grand', isHand: false, isOuvert: false, isSchneiderAnnounced: false, isSchwarzAnnounced: false
      };
      const res = countMatadors(cards, decl);
      expect(res.withJacks).toBe(true);
      expect(res.count).toBe(3); // mit 3
    });

    it('calculates "ohne 2" when missing Clubs and Spades Jack, but holding Hearts Jack', () => {
      const cards: SkatCard[] = [
        { suit: 'hearts', rank: 'jack', id: '1' },
        { suit: 'diamonds', rank: 'jack', id: '2' },
      ];
      const decl: GameDeclaration = {
        type: 'hearts', isHand: false, isOuvert: false, isSchneiderAnnounced: false, isSchwarzAnnounced: false
      };
      const res = countMatadors(cards, decl);
      expect(res.withJacks).toBe(false);
      expect(res.count).toBe(2); // ohne 2
    });
  });

  describe('Game value and Overbidding', () => {
    it('calculates Karo mit 2 Spiel 3 = 27', () => {
      const decl: GameDeclaration = {
        type: 'diamonds', isHand: false, isOuvert: false, isSchneiderAnnounced: false, isSchwarzAnnounced: false
      };
      // Base value = 9. Multiplier = Spiel 1 + Spitzen 2 = 3. 9 * 3 = 27
      const calc = calculateGameValue(decl, 2, {
        won: true, soloistAugen: 65, soloistTricks: 6, defenderTricks: 4
      });
      expect(calc.baseValue).toBe(9);
      expect(calc.multiplier).toBe(3);
      expect(calc.gameValue).toBe(27);
    });

    it('calculates Grand Hand mit 4 Spiel 6 = 144', () => {
      const decl: GameDeclaration = {
        type: 'grand', isHand: true, isOuvert: false, isSchneiderAnnounced: false, isSchwarzAnnounced: false
      };
      // Base value = 24. Multiplier = Spiel 1 + Spitzen 4 + Hand 1 = 6. 24 * 6 = 144
      const calc = calculateGameValue(decl, 4, {
        won: true, soloistAugen: 70, soloistTricks: 7, defenderTricks: 3
      });
      expect(calc.baseValue).toBe(24);
      expect(calc.multiplier).toBe(6);
      expect(calc.gameValue).toBe(144);
    });

    it('detects overbidding (Überreizt) when bid exceeds calculated game value', () => {
      const highestBid = 30; // e.g. bidder went up to 30
      const gameValue = 27;  // but actual game is only Karo (9) * 3 = 27
      expect(isOverbid(highestBid, gameValue)).toBe(true);
      expect(isOverbid(24, gameValue)).toBe(false);
    });

    it('returns fixed game values for Null variants', () => {
      const nullSimple: GameDeclaration = {
        type: 'null', isHand: false, isOuvert: false, isSchneiderAnnounced: false, isSchwarzAnnounced: false
      };
      expect(calculateGameValue(nullSimple, 0, { won: true, soloistAugen: 0, soloistTricks: 0, defenderTricks: 10 }).gameValue).toBe(23);

      const nullHand: GameDeclaration = {
        type: 'null', isHand: true, isOuvert: false, isSchneiderAnnounced: false, isSchwarzAnnounced: false
      };
      expect(calculateGameValue(nullHand, 0, { won: true, soloistAugen: 0, soloistTricks: 0, defenderTricks: 10 }).gameValue).toBe(35);
    });
  });
});

