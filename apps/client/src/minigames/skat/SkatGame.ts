import './Skat.css';
import {
  type SkatCard,
  type CardSuit,
  type CardRank,
  type GameDeclaration,
  type GameType,
  createDeck32,
  dealSkatDeck,
  shuffleDeck,
  getLegalCardsToPlay,
  resolveTrickWinnerIndex,
  countMatadors,
  calculateGameValue,
  isOverbid,
  sumAugen,
  BID_VALUES,
  SUIT_LABELS,
  RANK_LABELS,
} from './SkatRules';

export interface SkatSeatState {
  id: string;
  name: string;
  isHuman: boolean;
  hand: SkatCard[];
  tricksWon: SkatCard[][];
}

export type SkatPhase =
  | 'bidding'
  | 'skat-pickup'
  | 'discarding'
  | 'declaration'
  | 'playing'
  | 'settlement';

export class SkatGame {
  private container: HTMLElement;
  private onExit?: () => void;

  private phase: SkatPhase = 'bidding';
  private seats: SkatSeatState[] = [];
  private skatCards: [SkatCard, SkatCard] = [{ suit: 'clubs', rank: '7', id: 'c-7' }, { suit: 'spades', rank: '7', id: 's-7' }];
  private pushedSkat: SkatCard[] = [];

  // Bidding state
  private currentBidIndex = 0;
  private highestBid = 0;
  private declarerIndex: number | null = null;
  private activeBidders = [0, 1, 2];
  private biddingStep: 'p1_to_p0' | 'winner_to_p2' | 'finished' = 'p1_to_p0';

  // Game state
  private declaration: GameDeclaration = {
    type: 'grand',
    isHand: false,
    isOuvert: false,
    isSchneiderAnnounced: false,
    isSchwarzAnnounced: false,
  };

  // Trick state
  private trickNumber = 0; // 0 to 9
  private trickLeaderIndex = 0;
  private activePlayerIndex = 0;
  private currentTrickCards: { playerIndex: number; card: SkatCard }[] = [];

  // Selection for discarding
  private selectedForDiscard = new Set<string>();

  // UI state
  private showRulesModal = false;
  private statusMessage = '';
  private timerHandle: number | null = null;

  constructor(container: HTMLElement, onExit?: () => void) {
    this.container = container;
    this.onExit = onExit;

    this.initGame();
  }

  private initGame(): void {
    const deck = shuffleDeck(createDeck32());
    const deal = dealSkatDeck(deck);

    this.seats = [
      { id: 'you', name: 'Du (Vorhand)', isHuman: true, hand: this.sortHand(deal.hands[0]), tricksWon: [] },
      { id: 'sepp', name: 'Sepp (Mittelhand)', isHuman: false, hand: this.sortHand(deal.hands[1]), tricksWon: [] },
      { id: 'gustl', name: 'Gustl (Hinterhand)', isHuman: false, hand: this.sortHand(deal.hands[2]), tricksWon: [] },
    ];

    this.skatCards = deal.skat;
    this.pushedSkat = [];
    this.phase = 'bidding';
    this.currentBidIndex = 0;
    this.highestBid = 0;
    this.declarerIndex = null;
    this.activeBidders = [0, 1, 2];
    this.biddingStep = 'p1_to_p0';
    this.trickNumber = 0;
    this.trickLeaderIndex = 0;
    this.currentTrickCards = [];
    this.selectedForDiscard.clear();

    this.statusMessage = 'Das Reizen beginnt. Mittelhand (Sepp) fragt Vorhand (Dich).';
    this.render();

    // Start bidding logic
    this.advanceBidding();
  }

  private sortHand(cards: SkatCard[]): SkatCard[] {
    const suitOrder: Record<CardSuit, number> = { clubs: 0, spades: 1, hearts: 2, diamonds: 3 };
    const rankOrder: Record<CardRank, number> = {
      ace: 0, '10': 1, king: 2, queen: 3, '9': 4, '8': 5, '7': 6, jack: 7
    };

    return cards.slice().sort((a, b) => {
      // Jacks first
      if (a.rank === 'jack' && b.rank !== 'jack') return -1;
      if (a.rank !== 'jack' && b.rank === 'jack') return 1;
      if (a.rank === 'jack' && b.rank === 'jack') {
        return suitOrder[a.suit] - suitOrder[b.suit];
      }
      if (a.suit !== b.suit) {
        return suitOrder[a.suit] - suitOrder[b.suit];
      }
      return rankOrder[a.rank] - rankOrder[b.rank];
    });
  }

  // --- Bidding Logic ---
  private advanceBidding(): void {
    if (this.phase !== 'bidding') return;

    const currentBidVal = BID_VALUES[this.currentBidIndex];

    if (this.biddingStep === 'p1_to_p0') {
      // Sepp (Mittelhand) vs You (Vorhand)
      // Bot Sepp decides max bid
      const seppMaxBid = this.estimateBotMaxBid(this.seats[1].hand);

      if (seppMaxBid < currentBidVal) {
        // Sepp passes
        this.statusMessage = `Sepp passt (Limit ${seppMaxBid}). Gustl (Hinterhand) ist an der Reihe.`;
        this.activeBidders = this.activeBidders.filter(i => i !== 1);
        this.biddingStep = 'winner_to_p2';
        this.render();
        this.scheduleNext(1000, () => this.advanceBidding());
      } else {
        // Sepp says currentBidVal to You
        this.statusMessage = `Sepp sagt: „${currentBidVal}“. Willst Du halten oder passen?`;
        this.render();
        // Awaiting human input: Halten or Passen
      }
    } else if (this.biddingStep === 'winner_to_p2') {
      // Winner of (0, 1) vs Gustl (P2)
      const currentWinner = this.activeBidders.includes(0) ? 0 : 1;
      const gustlMaxBid = this.estimateBotMaxBid(this.seats[2].hand);

      if (gustlMaxBid < currentBidVal) {
        // Gustl passes
        this.statusMessage = `Gustl passt. Alleinspieler steht fest: ${this.seats[currentWinner].name}!`;
        this.declarerIndex = currentWinner;
        this.highestBid = Math.max(18, this.highestBid);
        this.finishBidding();
      } else {
        // Gustl bids currentBidVal to currentWinner
        if (currentWinner === 0) {
          // Asks You
          this.statusMessage = `Gustl sagt: „${currentBidVal}“. Willst Du halten oder passen?`;
          this.render();
        } else {
          // Gustl bids to Sepp (bot vs bot)
          const seppMaxBid = this.estimateBotMaxBid(this.seats[1].hand);
          if (seppMaxBid >= currentBidVal) {
            this.highestBid = currentBidVal;
            this.currentBidIndex++;
            this.statusMessage = `Sepp hält „${currentBidVal}“.`;
            this.render();
            this.scheduleNext(1000, () => this.advanceBidding());
          } else {
            this.statusMessage = `Sepp passt. Gustl ist Alleinspieler mit ${currentBidVal}!`;
            this.declarerIndex = 2;
            this.highestBid = currentBidVal;
            this.finishBidding();
          }
        }
      }
    }
  }

  public humanBidAction(action: 'hold' | 'pass'): void {
    if (this.phase !== 'bidding') return;
    const currentBidVal = BID_VALUES[this.currentBidIndex];

    if (action === 'pass') {
      this.activeBidders = this.activeBidders.filter(i => i !== 0);
      if (this.biddingStep === 'p1_to_p0') {
        this.statusMessage = `Du hast gepasst. Sepp und Gustl reizen weiter.`;
        this.biddingStep = 'winner_to_p2';
        this.render();
        this.scheduleNext(1000, () => this.advanceBidding());
      } else {
        this.statusMessage = `Du hast gepasst. Gustl ist Alleinspieler mit ${currentBidVal}!`;
        this.declarerIndex = 2;
        this.highestBid = currentBidVal;
        this.finishBidding();
      }
    } else {
      // Hold
      this.highestBid = currentBidVal;
      this.currentBidIndex++;
      this.statusMessage = `Du hältst „${currentBidVal}“.`;
      this.render();
      this.scheduleNext(800, () => this.advanceBidding());
    }
  }

  private estimateBotMaxBid(hand: SkatCard[]): number {
    const jacks = hand.filter(c => c.rank === 'jack').length;
    // Simple heuristic: 18 base, +10 per jack
    return 18 + jacks * 10;
  }

  private finishBidding(): void {
    this.biddingStep = 'finished';
    const declarer = this.declarerIndex ?? 0;

    if (declarer === 0) {
      // Human is declarer
      this.phase = 'skat-pickup';
      this.statusMessage = `Du hast das Reizen gewonnen (${this.highestBid} Augen). Möchtest Du den Skat aufnehmen oder Hand spielen?`;
      this.render();
    } else {
      // Bot is declarer
      this.statusMessage = `${this.seats[declarer].name} nimmt den Skat auf und sagt das Spiel an...`;
      this.render();

      this.scheduleNext(1500, () => {
        // Bot auto takes skat and pushes 2 lowest cards
        const declarerSeat = this.seats[declarer];
        declarerSeat.hand.push(...this.skatCards);
        declarerSeat.hand.sort((a, b) => sumAugen([a]) - sumAugen([b]));
        this.pushedSkat = [declarerSeat.hand.shift()!, declarerSeat.hand.shift()!];
        declarerSeat.hand = this.sortHand(declarerSeat.hand);

        // Bot chooses trump
        const jacks = declarerSeat.hand.filter(c => c.rank === 'jack').length;
        let chosenType: GameType = 'clubs';
        if (jacks >= 3) {
          chosenType = 'grand';
        } else {
          // Count suits
          const counts: Record<CardSuit, number> = { clubs: 0, spades: 0, hearts: 0, diamonds: 0 };
          declarerSeat.hand.forEach(c => { if (c.rank !== 'jack') counts[c.suit]++; });
          chosenType = (Object.keys(counts) as CardSuit[]).reduce((a, b) => counts[a] > counts[b] ? a : b);
        }

        this.declaration = {
          type: chosenType,
          isHand: false,
          isOuvert: false,
          isSchneiderAnnounced: false,
          isSchwarzAnnounced: false,
        };

        const typeLabel = chosenType === 'grand' ? 'Grand' : SUIT_LABELS[chosenType as CardSuit];
        this.statusMessage = `${declarerSeat.name} sagt an: ${typeLabel}! Vorhand (${this.seats[0].name}) spielt zum 1. Stich aus.`;
        this.phase = 'playing';
        this.trickNumber = 0;
        this.trickLeaderIndex = 0;
        this.activePlayerIndex = 0;
        this.render();

        if (this.activePlayerIndex !== 0) {
          this.scheduleNext(1000, () => this.botPlayCard());
        }
      });
    }
  }

  // --- Human Declarer Actions ---
  public humanChooseSkatPickup(pickup: boolean): void {
    if (this.phase !== 'skat-pickup') return;

    if (pickup) {
      // Add skat to hand
      const human = this.seats[0];
      human.hand.push(...this.skatCards);
      human.hand = this.sortHand(human.hand);
      this.phase = 'discarding';
      this.selectedForDiscard.clear();
      this.statusMessage = 'Wähle genau 2 Karten zum Drücken aus.';
      this.render();
    } else {
      // Handspiel
      this.declaration.isHand = true;
      this.pushedSkat = [...this.skatCards];
      this.phase = 'declaration';
      this.statusMessage = 'Handspiel gewählt! Wähle Dein Spiel:';
      this.render();
    }
  }

  public humanToggleDiscardCard(cardId: string): void {
    if (this.phase !== 'discarding') return;

    if (this.selectedForDiscard.has(cardId)) {
      this.selectedForDiscard.delete(cardId);
    } else if (this.selectedForDiscard.size < 2) {
      this.selectedForDiscard.add(cardId);
    }
    this.render();
  }

  public humanConfirmDiscard(): void {
    if (this.phase !== 'discarding' || this.selectedForDiscard.size !== 2) return;

    const human = this.seats[0];
    const discardCards = human.hand.filter(c => this.selectedForDiscard.has(c.id));
    this.pushedSkat = discardCards;
    human.hand = human.hand.filter(c => !this.selectedForDiscard.has(c.id));
    this.selectedForDiscard.clear();

    this.phase = 'declaration';
    this.statusMessage = 'Karten gedrückt. Wähle Dein Spiel:';
    this.render();
  }

  public humanDeclareGame(type: GameType): void {
    if (this.phase !== 'declaration') return;

    this.declaration.type = type;
    const typeLabel = type === 'grand' ? 'Grand' : type === 'null' ? 'Null' : SUIT_LABELS[type as CardSuit];
    this.statusMessage = `Du hast ${typeLabel} angesagt! Vorhand spielt zum 1. Stich aus.`;

    this.phase = 'playing';
    this.trickNumber = 0;
    this.trickLeaderIndex = 0;
    this.activePlayerIndex = 0;
    this.render();

    if (this.activePlayerIndex !== 0) {
      this.scheduleNext(1000, () => this.botPlayCard());
    }
  }

  // --- Trick Playing Logic ---
  public humanPlayCard(cardId: string): void {
    if (this.phase !== 'playing' || this.activePlayerIndex !== 0) return;

    const human = this.seats[0];
    const card = human.hand.find(c => c.id === cardId);
    if (!card) return;

    const ledCard = this.currentTrickCards.length > 0 ? this.currentTrickCards[0].card : null;
    const legalCards = getLegalCardsToPlay(human.hand, ledCard, this.declaration);

    if (!legalCards.some(c => c.id === cardId)) {
      this.statusMessage = 'Bedienpflicht! Du musst die angespielte Farbe oder Trumpf bedienen.';
      this.render();
      return;
    }

    // Play card
    human.hand = human.hand.filter(c => c.id !== cardId);
    this.currentTrickCards.push({ playerIndex: 0, card });
    this.render();

    this.advanceTrick();
  }

  private advanceTrick(): void {
    if (this.currentTrickCards.length === 3) {
      // Trick is complete
      const cards: [SkatCard, SkatCard, SkatCard] = [
        this.currentTrickCards[0].card,
        this.currentTrickCards[1].card,
        this.currentTrickCards[2].card,
      ];

      const relativeWinnerIndex = resolveTrickWinnerIndex(cards, this.declaration);
      const winningPlay = this.currentTrickCards[relativeWinnerIndex];
      const winningSeat = this.seats[winningPlay.playerIndex];

      winningSeat.tricksWon.push(cards);
      const trickAugen = sumAugen(cards);

      this.statusMessage = `${winningSeat.name} gewinnt Stich ${this.trickNumber + 1} (${trickAugen} Augen)!`;
      this.render();

      this.scheduleNext(1800, () => {
        this.currentTrickCards = [];
        this.trickNumber++;
        this.trickLeaderIndex = winningPlay.playerIndex;
        this.activePlayerIndex = winningPlay.playerIndex;

        if (this.trickNumber >= 10) {
          this.settleGame();
        } else {
          this.statusMessage = `Stich ${this.trickNumber + 1} / 10 · ${this.seats[this.activePlayerIndex].name} spielt aus.`;
          this.render();
          if (this.activePlayerIndex !== 0) {
            this.scheduleNext(1000, () => this.botPlayCard());
          }
        }
      });
    } else {
      // Next player in trick
      this.activePlayerIndex = (this.activePlayerIndex + 1) % 3;
      this.render();

      if (this.activePlayerIndex !== 0) {
        this.scheduleNext(1000, () => this.botPlayCard());
      }
    }
  }

  private botPlayCard(): void {
    if (this.phase !== 'playing' || this.activePlayerIndex === 0) return;

    const botSeat = this.seats[this.activePlayerIndex];
    const ledCard = this.currentTrickCards.length > 0 ? this.currentTrickCards[0].card : null;
    const legalCards = getLegalCardsToPlay(botSeat.hand, ledCard, this.declaration);

    if (legalCards.length === 0) return;

    // Pick first legal card (or lowest)
    const chosenCard = legalCards[0];
    botSeat.hand = botSeat.hand.filter(c => c.id !== chosenCard.id);
    this.currentTrickCards.push({ playerIndex: this.activePlayerIndex, card: chosenCard });
    this.render();

    this.advanceTrick();
  }

  // --- Settlement Logic ---
  private settleGame(): void {
    this.phase = 'settlement';
    const declarerIdx = this.declarerIndex ?? 0;
    const declarerSeat = this.seats[declarerIdx];

    const soloistCards = declarerSeat.tricksWon.flat();
    const soloistTricksCount = declarerSeat.tricksWon.length;
    const defenderTricksCount = 10 - soloistTricksCount;

    // Soloist gets card points of won tricks plus skat/pushed cards
    const soloistAugen = sumAugen(soloistCards) + sumAugen(this.pushedSkat);
    const defenderAugen = 120 - soloistAugen;

    const matadors = countMatadors([...declarerSeat.hand, ...this.pushedSkat, ...soloistCards], this.declaration);

    const wonBase = this.declaration.type === 'null'
      ? soloistTricksCount === 0
      : soloistAugen >= 61;

    const calc = calculateGameValue(this.declaration, matadors.count, {
      won: wonBase,
      soloistAugen,
      soloistTricks: soloistTricksCount,
      defenderTricks: defenderTricksCount,
    });

    const overbid = isOverbid(this.highestBid, calc.gameValue);
    const isWinner = wonBase && !overbid;

    let resultSummary = '';
    if (this.declaration.type === 'null') {
      resultSummary = isWinner
        ? `Nullspiel gewonnen (0 Stiche abgegeben)! Wert: ${calc.gameValue}`
        : `Nullspiel verloren (${soloistTricksCount} Stiche erhalten).`;
    } else {
      const matadorText = `${matadors.withJacks ? 'mit' : 'ohne'} ${matadors.count}`;
      const schneider = soloistAugen >= 90 ? ' (Schneider!)' : soloistAugen <= 30 ? ' (Schwarz/Schneider)' : '';

      if (overbid) {
        resultSummary = `Überreizt! Gebot war ${this.highestBid}, Spielwert jedoch nur ${calc.gameValue}. Alleinspieler verliert!`;
      } else if (isWinner) {
        resultSummary = `Gewonnen mit ${soloistAugen} Augen${schneider}! (${matadorText}, Spielwert ${calc.gameValue})`;
      } else {
        resultSummary = `Verloren mit nur ${soloistAugen} Augen (Gegner haben ${defenderAugen} Augen). Spielwert ${calc.gameValue}`;
      }
    }

    this.statusMessage = `${declarerSeat.name}: ${resultSummary}`;
    this.render();
  }

  // --- Rendering UI ---
  private render(): void {
    try {
      this.container.innerHTML = `
        <div class="skat-container">
          <header class="skat-header">
            <div class="skat-title-wrap">
              <h2>Skat · Valentine Saloon</h2>
              <div class="skat-status-pill">${this.statusMessage}</div>
            </div>
            <div class="skat-header-controls">
              <button class="skat-btn" id="skat-rules-btn">Regeln & Anleitung</button>
              <button class="skat-btn" id="skat-exit-btn">Verlassen</button>
            </div>
          </header>

          <main class="skat-table-felt">
            <!-- Opponents Row -->
            <div class="skat-opponents-row">
              ${this.renderSeat(1)}
              ${this.renderSeat(2)}
            </div>

            <!-- Table Center / Trick Area -->
            <div class="skat-center-table">
              <div class="skat-trick-area">
                ${this.renderTrickCards()}
              </div>

              <!-- Context Action Controls -->
              ${this.renderActionControls()}
            </div>

            <!-- Human Player Area -->
            <div class="skat-human-area">
              ${this.renderSeat(0)}
              <div class="skat-human-hand">
                ${this.renderHumanHand()}
              </div>
            </div>
          </main>

          ${this.showRulesModal ? this.renderRulesModal() : ''}
        </div>
      `;

      this.bindEvents();
    } catch (err) {
      console.error('Error rendering Skat UI:', err);
    }
  }

  private renderSeat(index: number): string {
    const seat = this.seats[index];
    if (!seat) return '';

    const isCurrent = this.phase === 'playing' && this.activePlayerIndex === index;
    const isDeclarer = this.declarerIndex === index;
    const roleText = isDeclarer ? '👑 Alleinspieler' : index === 0 ? 'Vorhand' : index === 1 ? 'Mittelhand' : 'Hinterhand';

    return `
      <div class="skat-seat ${isCurrent ? 'active' : ''}">
        <div class="skat-seat-name">${seat.name}</div>
        <div class="skat-seat-role">${roleText}</div>
        <div class="skat-seat-cards">${seat.hand.length} Karten · ${seat.tricksWon.length} Stiche</div>
      </div>
    `;
  }

  private renderTrickCards(): string {
    if (this.currentTrickCards.length === 0) {
      return '<div class="skat-card-owner-label">Warten auf Ausspiel...</div>';
    }

    return this.currentTrickCards.map(play => {
      const owner = this.seats[play.playerIndex]?.name ?? '';
      return `
        <div class="skat-played-card-slot">
          ${this.renderCardHtml(play.card)}
          <span class="skat-card-owner-label">${owner}</span>
        </div>
      `;
    }).join('');
  }

  private renderHumanHand(): string {
    const human = this.seats[0];
    if (!human) return '';

    const ledCard = this.currentTrickCards.length > 0 ? this.currentTrickCards[0].card : null;
    const isMyTurn = this.phase === 'playing' && this.activePlayerIndex === 0;
    const legalCards = isMyTurn ? getLegalCardsToPlay(human.hand, ledCard, this.declaration) : [];

    return human.hand.map(card => {
      const isLegal = isMyTurn && legalCards.some(c => c.id === card.id);
      const isSelected = this.selectedForDiscard.has(card.id);
      const isClickable = (this.phase === 'playing' && isLegal) || (this.phase === 'discarding');

      return this.renderCardHtml(card, {
        clickable: isClickable,
        disabled: this.phase === 'playing' && !isLegal,
        selected: isSelected,
      });
    }).join('');
  }

  private renderCardHtml(
    card: SkatCard,
    options: { clickable?: boolean; disabled?: boolean; selected?: boolean } = {}
  ): string {
    const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
    const suitSymbol = card.suit === 'clubs' ? '♣' : card.suit === 'spades' ? '♠' : card.suit === 'hearts' ? '♥' : '♦';
    const rankShort = card.rank === '10' ? '10' : card.rank === 'jack' ? 'B' : card.rank === 'queen' ? 'D' : card.rank === 'king' ? 'K' : card.rank === 'ace' ? 'A' : card.rank;

    const classes = [
      'skat-card',
      isRed ? 'red' : 'black',
      options.clickable ? 'clickable' : '',
      options.disabled ? 'disabled' : '',
      options.selected ? 'selected' : '',
    ].filter(Boolean).join(' ');

    return `
      <div class="${classes}" data-card-id="${card.id}">
        <div class="skat-card-corner">${rankShort}<br/>${suitSymbol}</div>
        <div class="skat-card-suit-large">${suitSymbol}</div>
        <div class="skat-card-corner" style="transform: rotate(180deg);">${rankShort}<br/>${suitSymbol}</div>
      </div>
    `;
  }

  private renderActionControls(): string {
    if (this.phase === 'bidding') {
      const currentBidVal = BID_VALUES[this.currentBidIndex];
      const isHumanTurnToRespond =
        (this.biddingStep === 'p1_to_p0' && this.activeBidders.includes(0)) ||
        (this.biddingStep === 'winner_to_p2' && this.activeBidders.includes(0));

      if (isHumanTurnToRespond) {
        return `
          <div class="skat-action-prompt">
            Gebot: <strong>${currentBidVal}</strong>
            <div class="skat-action-buttons">
              <button class="skat-btn skat-btn-primary" id="skat-bid-hold">Halten (${currentBidVal})</button>
              <button class="skat-btn" id="skat-bid-pass">Passen</button>
            </div>
          </div>
        `;
      }
    }

    if (this.phase === 'skat-pickup') {
      return `
        <div class="skat-action-prompt">
          <strong>Skat aufnehmen?</strong>
          <div class="skat-action-buttons">
            <button class="skat-btn skat-btn-primary" id="skat-pickup-yes">Skat aufnehmen</button>
            <button class="skat-btn" id="skat-pickup-no">Handspiel</button>
          </div>
        </div>
      `;
    }

    if (this.phase === 'discarding') {
      const canConfirm = this.selectedForDiscard.size === 2;
      return `
        <div class="skat-action-prompt">
          ${this.selectedForDiscard.size} / 2 Karten zum Drücken gewählt
          <div class="skat-action-buttons">
            <button class="skat-btn skat-btn-primary" id="skat-discard-confirm" ${canConfirm ? '' : 'disabled'}>Karten drücken</button>
          </div>
        </div>
      `;
    }

    if (this.phase === 'declaration') {
      return `
        <div class="skat-action-prompt">
          <strong>Spielansage:</strong>
          <div class="skat-action-buttons">
            <button class="skat-btn" data-decl="grand">Grand (24)</button>
            <button class="skat-btn" data-decl="clubs">Kreuz ♣ (12)</button>
            <button class="skat-btn" data-decl="spades">Pik ♠ (11)</button>
            <button class="skat-btn" data-decl="hearts">Herz ♥ (10)</button>
            <button class="skat-btn" data-decl="diamonds">Karo ♦ (9)</button>
            <button class="skat-btn" data-decl="null">Null (23)</button>
          </div>
        </div>
      `;
    }

    if (this.phase === 'settlement') {
      return `
        <div class="skat-action-prompt">
          <div class="skat-action-buttons">
            <button class="skat-btn skat-btn-primary" id="skat-restart-btn">Nächste Runde</button>
          </div>
        </div>
      `;
    }

    return '';
  }

  private renderRulesModal(): string {
    return `
      <div class="skat-modal-overlay">
        <div class="skat-modal-box">
          <h3>Skat · Valentine Saloon Hausregeln (v1.0.0)</h3>
          <p>Skat wird mit 3 Personen und einem 32-Blatt-Deck gespielt. Es gibt 120 Augen im Spiel; der Alleinspieler benötigt mindestens 61 Augen zum Sieg.</p>
          
          <h4>1. Reizen (Bieten)</h4>
          <p>Mittelhand fragt Vorhand („Geben, Hören, Sagen“). Gültige Reizwerte: 18, 20, 22, 23, 24, 27, 30, 33, 35, 36, 40, 44... Wer das höchste Gebot hält, wird Alleinspieler.</p>
          
          <h4>2. Skat aufnehmen & Drücken</h4>
          <p>Der Alleinspieler darf die 2 verdeckten Skatkarten aufnehmen und muss genau 2 Karten drücken. Gedrückte Augen zählen für den Alleinspieler.</p>

          <h4>3. Spielarten & Grundwerte</h4>
          <ul>
            <li><strong>Farbspiel:</strong> Eichel/Kreuz (12), Grün/Pik (11), Rot/Herz (10), Schellen/Karo (9). Trümpfe sind die 4 Buben plus die gewählte Farbe.</li>
            <li><strong>Grand (24):</strong> Nur die 4 Buben sind Trümpfe (Kreuz > Pik > Herz > Karo).</li>
            <li><strong>Null (23 / Hand 35):</strong> Keine Trümpfe. Der Alleinspieler darf keinen einzigen Stich erhalten. Rang: A-K-D-B-10-9-8-7.</li>
          </ul>

          <h4>4. Bedienpflicht</h4>
          <p>Es herrscht strikte Farb- und Trumpfbedienpflicht! Wer die angespielte Farbe besitzt, muss bekennen. Erst wer frei ist, darf stechen oder abwerfen.</p>

          <h4>5. Überreizung (Überreizt)</h4>
          <p>Ist der tatsächliche Spielwert (inklusive Spitzen durch Buben im Skat) niedriger als das Reizgebot, hat der Alleinspieler überreizt und verliert sofort.</p>

          <div class="skat-modal-actions">
            <button class="skat-btn skat-btn-primary" id="skat-close-rules-btn">Verstanden</button>
          </div>
        </div>
      </div>
    `;
  }

  private bindEvents(): void {
    try {
      // Exit button
      const exitBtn = this.container.querySelector('#skat-exit-btn');
      exitBtn?.addEventListener('click', () => {
        try {
          this.onExit?.();
        } catch (e) {
          console.error('Exit click error:', e);
        }
      });

      // Rules button
      const rulesBtn = this.container.querySelector('#skat-rules-btn');
      rulesBtn?.addEventListener('click', () => {
        try {
          this.showRulesModal = true;
          this.render();
        } catch (e) {
          console.error('Rules click error:', e);
        }
      });

      const closeRulesBtn = this.container.querySelector('#skat-close-rules-btn');
      closeRulesBtn?.addEventListener('click', () => {
        try {
          this.showRulesModal = false;
          this.render();
        } catch (e) {
          console.error('Close rules click error:', e);
        }
      });

      // Bidding buttons
      const holdBtn = this.container.querySelector('#skat-bid-hold');
      holdBtn?.addEventListener('click', () => this.humanBidAction('hold'));

      const passBtn = this.container.querySelector('#skat-bid-pass');
      passBtn?.addEventListener('click', () => this.humanBidAction('pass'));

      // Skat pickup buttons
      const pickupYes = this.container.querySelector('#skat-pickup-yes');
      pickupYes?.addEventListener('click', () => this.humanChooseSkatPickup(true));

      const pickupNo = this.container.querySelector('#skat-pickup-no');
      pickupNo?.addEventListener('click', () => this.humanChooseSkatPickup(false));

      // Discard confirm button
      const discardConfirm = this.container.querySelector('#skat-discard-confirm');
      discardConfirm?.addEventListener('click', () => this.humanConfirmDiscard());

      // Declaration buttons
      const declBtns = this.container.querySelectorAll('[data-decl]');
      declBtns.forEach(btn => {
        btn.addEventListener('click', () => {
          try {
            const declType = (btn as HTMLElement).dataset.decl as GameType;
            if (declType) this.humanDeclareGame(declType);
          } catch (e) {
            console.error('Decl click error:', e);
          }
        });
      });

      // Restart button
      const restartBtn = this.container.querySelector('#skat-restart-btn');
      restartBtn?.addEventListener('click', () => this.initGame());

      // Card clicking
      const cardElements = this.container.querySelectorAll('.skat-card.clickable');
      cardElements.forEach(cardEl => {
        cardEl.addEventListener('click', () => {
          try {
            const cardId = (cardEl as HTMLElement).dataset.cardId;
            if (!cardId) return;

            if (this.phase === 'playing') {
              this.humanPlayCard(cardId);
            } else if (this.phase === 'discarding') {
              this.humanToggleDiscardCard(cardId);
            }
          } catch (e) {
            console.error('Card click error:', e);
          }
        });
      });
    } catch (err) {
      console.error('Error binding events in Skat:', err);
    }
  }

  private scheduleNext(ms: number, fn: () => void): void {
    if (this.timerHandle !== null) {
      clearTimeout(this.timerHandle);
    }
    this.timerHandle = window.setTimeout(() => {
      this.timerHandle = null;
      try {
        fn();
      } catch (e) {
        console.error('Error in scheduled Skat step:', e);
      }
    }, ms);
  }

  public dispose(): void {
    if (this.timerHandle !== null) {
      clearTimeout(this.timerHandle);
      this.timerHandle = null;
    }
    this.container.innerHTML = '';
  }
}

