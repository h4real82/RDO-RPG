export interface CornholeConfig {
  bagsPerRound: number;
  totalRounds: number;
  holePoints: number;
  boardPoints: number;
  missPoints: number;
  boardWidth: number; // in meters (default 0.6)
  boardLength: number; // in meters (default 1.2)
  holeRadius: number; // in meters (default 0.076)
  holeCenterY: number; // distance from bottom of board (default 0.9)
}

export const DEFAULT_CORNHOLE_CONFIG: CornholeConfig = {
  bagsPerRound: 4,
  totalRounds: 3,
  holePoints: 3,
  boardPoints: 1,
  missPoints: 0,
  boardWidth: 0.6,
  boardLength: 1.2,
  holeRadius: 0.076,
  holeCenterY: 0.9
};

export type ThrowOutcome = 'hole' | 'board' | 'miss';

export interface ThrowResult {
  x: number;
  y: number;
  outcome: ThrowOutcome;
  points: number;
  bagIndex: number;
  roundIndex: number;
}

export class CornholeRules {
  public readonly config: CornholeConfig;
  private currentRound: number = 1;
  private currentBagInRound: number = 0;
  private currentScore: number = 0;
  private throwHistory: ThrowResult[] = [];
  private finished: boolean = false;

  constructor(config: Partial<CornholeConfig> = {}) {
    this.config = { ...DEFAULT_CORNHOLE_CONFIG, ...config };
  }

  get round(): number {
    return this.currentRound;
  }

  get bagInRound(): number {
    return this.currentBagInRound;
  }

  get score(): number {
    return this.currentScore;
  }

  get isFinished(): boolean {
    return this.finished;
  }

  get history(): readonly ThrowResult[] {
    return this.throwHistory;
  }

  /**
   * Evaluates landing coordinates on or around the cornhole board.
   * Coordinate system: (0,0) is bottom-center of the inclined board.
   * x ranges from -boardWidth/2 to +boardWidth/2.
   * y ranges from 0 (bottom) to boardLength (top).
   * Hole is centered at (0, holeCenterY).
   */
  public evaluateLanding(x: number, y: number): { outcome: ThrowOutcome; points: number } {
    const distToHole = Math.hypot(x, y - this.config.holeCenterY);
    if (distToHole <= this.config.holeRadius) {
      return { outcome: 'hole', points: this.config.holePoints };
    }

    const halfWidth = this.config.boardWidth / 2;
    if (x >= -halfWidth && x <= halfWidth && y >= 0 && y <= this.config.boardLength) {
      return { outcome: 'board', points: this.config.boardPoints };
    }

    return { outcome: 'miss', points: this.config.missPoints };
  }

  /**
   * Executes a throw with landing coordinates.
   */
  public recordThrow(x: number, y: number): ThrowResult {
    if (this.finished) {
      throw new Error('Cornhole match already finished.');
    }

    const { outcome, points } = this.evaluateLanding(x, y);
    const result: ThrowResult = {
      x,
      y,
      outcome,
      points,
      bagIndex: this.currentBagInRound,
      roundIndex: this.currentRound
    };

    this.throwHistory.push(result);
    this.currentScore += points;
    this.currentBagInRound += 1;

    if (this.currentBagInRound >= this.config.bagsPerRound) {
      if (this.currentRound >= this.config.totalRounds) {
        this.finished = true;
      } else {
        this.currentRound += 1;
        this.currentBagInRound = 0;
      }
    }

    return result;
  }

  public reset(): void {
    this.currentRound = 1;
    this.currentBagInRound = 0;
    this.currentScore = 0;
    this.throwHistory = [];
    this.finished = false;
  }
}
