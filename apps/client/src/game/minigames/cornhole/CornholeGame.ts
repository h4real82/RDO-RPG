import { CornholeRules, ThrowResult } from './CornholeRules';
import './CornholeGame.css';

export class CornholeGame {
  private container: HTMLDivElement;
  private arena: HTMLDivElement;
  private scoreEl: HTMLSpanElement;
  private roundEl: HTMLSpanElement;
  private bagEl: HTMLSpanElement;
  private messageEl: HTMLDivElement;
  private rules: CornholeRules;
  private aimTarget: { x: number; y: number } = { x: 0, y: 0.9 };
  private power = 0.5;
  private isCharging = false;
  private chargeDirection = 1;
  private chargeInterval: number | null = null;
  private bagsRendered: HTMLDivElement[] = [];

  constructor(private parent: HTMLElement, _variant?: unknown) {
    this.rules = new CornholeRules();

    this.container = document.createElement('div');
    this.container.className = 'rdo-cornhole';

    // Header
    const header = document.createElement('div');
    header.className = 'rdo-cornhole__header';

    const title = document.createElement('div');
    title.className = 'rdo-cornhole__title';
    title.textContent = 'Valentine Cornhole';

    const stats = document.createElement('div');
    stats.className = 'rdo-cornhole__stats';

    this.roundEl = document.createElement('span');
    this.bagEl = document.createElement('span');
    this.scoreEl = document.createElement('span');

    stats.append(this.roundEl, this.bagEl, this.scoreEl);
    header.append(title, stats);

    // Arena & Board
    this.arena = document.createElement('div');
    this.arena.className = 'rdo-cornhole__arena';

    const board = document.createElement('div');
    board.className = 'rdo-cornhole__board';

    const hole = document.createElement('div');
    hole.className = 'rdo-cornhole__hole';
    board.append(hole);

    this.arena.append(board);

    // Click/Move listeners on arena for aiming
    this.arena.addEventListener('click', (e) => {
      try {
        const rect = this.arena.getBoundingClientRect();
        const clickX = (e.clientX - rect.left - rect.width / 2) / (rect.width / 2); // -1..1
        const clickY = 1.2 - ((e.clientY - rect.top) / rect.height) * 1.2; // 0..1.2
        this.aimTarget = { x: clickX * 0.4, y: Math.max(0, Math.min(1.2, clickY)) };
        this.throwBag();
      } catch (err) {
        console.error('[CornholeGame] Error on arena click:', err);
      }
    });

    // Message Banner
    this.messageEl = document.createElement('div');
    this.messageEl.style.fontSize = '14px';
    this.messageEl.style.fontWeight = 'bold';
    this.messageEl.style.color = '#faedcd';
    this.messageEl.style.height = '20px';
    this.messageEl.textContent = 'Klicke auf das Brett, um das Maissäckchen zu werfen!';

    // Controls
    const controls = document.createElement('div');
    controls.className = 'rdo-cornhole__controls';

    const throwBtn = document.createElement('button');
    throwBtn.type = 'button';
    throwBtn.className = 'rdo-cornhole__btn';
    throwBtn.textContent = 'Säckchen werfen';
    throwBtn.addEventListener('click', () => {
      try {
        this.throwBag();
      } catch (err) {
        console.error('[CornholeGame] Error on throw button click:', err);
      }
    });

    controls.append(this.messageEl, throwBtn);
    this.container.append(header, this.arena, controls);
    this.parent.append(this.container);

    this.updateStats();
  }

  private updateStats(): void {
    this.roundEl.textContent = `Runde: ${this.rules.round}/${this.rules.config.totalRounds}`;
    this.bagEl.textContent = `Wurf: ${this.rules.bagInRound + 1}/${this.rules.config.bagsPerRound}`;
    this.scoreEl.textContent = `Punkte: ${this.rules.score}`;
  }

  public throwBag(): void {
    if (this.rules.isFinished) {
      this.messageEl.textContent = `Spiel beendet! Endstand: ${this.rules.score} Punkte.`;
      return;
    }

    // Add subtle jitter to aim
    const jitterX = (Math.random() - 0.5) * 0.08;
    const jitterY = (Math.random() - 0.5) * 0.12;
    const finalX = this.aimTarget.x + jitterX;
    const finalY = this.aimTarget.y + jitterY;

    const result = this.rules.recordThrow(finalX, finalY);
    this.renderBag(result);
    this.updateStats();

    if (result.outcome === 'hole') {
      this.messageEl.textContent = '🎯 VOLLTREFFER IM LOCH! (+3 Punkte)';
    } else if (result.outcome === 'board') {
      this.messageEl.textContent = '🪵 Auf dem Brett gelandet! (+1 Punkt)';
    } else {
      this.messageEl.textContent = '❌ Daneben geworfen! (0 Punkte)';
    }

    if (this.rules.isFinished) {
      this.messageEl.textContent = `🏆 Spiel vorbei! Gesamtpunktzahl: ${this.rules.score}`;
    }
  }

  private renderBag(result: ThrowResult): void {
    const bag = document.createElement('div');
    bag.className = `rdo-cornhole__bag ${result.outcome === 'hole' ? 'rdo-cornhole__bag--hole' : ''}`;

    // Map game coordinates to arena pixel positioning
    const arenaWidth = this.arena.clientWidth || 380;
    const arenaHeight = this.arena.clientHeight || 320;
    const pixelX = (arenaWidth / 2) + (result.x / 0.6) * 70;
    const pixelY = arenaHeight - 60 - (result.y / 1.2) * 180;

    bag.style.left = `${pixelX}px`;
    bag.style.top = `${pixelY}px`;

    this.arena.append(bag);
    this.bagsRendered.push(bag);
  }

  public dispose(): void {
    try {
      if (this.chargeInterval) {
        clearInterval(this.chargeInterval);
        this.chargeInterval = null;
      }
      this.bagsRendered.forEach((b) => b.remove());
      this.bagsRendered = [];
      this.container.remove();
    } catch (err) {
      console.error('[CornholeGame] Error during dispose:', err);
    }
  }
}
