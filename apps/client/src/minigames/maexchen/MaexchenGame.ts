import {
  MaexchenGameEngine,
  MaexchenGameState,
  DiceRoll,
  ALL_ORDERED_VALUES,
  isValidClaim
} from './MaexchenRules';

export class MaexchenGame {
  private container: HTMLElement;
  private engine: MaexchenGameEngine;
  private onExitCallback?: () => void;
  private botTimer?: ReturnType<typeof setTimeout>;

  constructor(container: HTMLElement, onExit?: () => void) {
    this.container = container;
    this.onExitCallback = onExit;
    this.engine = new MaexchenGameEngine(['Du (Outlaw)', 'Doc Holliday (KI)'], 3);
    this.render();
  }

  public dispose() {
    clearTimeout(this.botTimer);
    this.container.innerHTML = '';
  }

  private render() {
    this.container.innerHTML = '';
    const root = document.createElement('div');
    root.className = 'maexchen-game-root';
    root.style.cssText = `
      position: relative;
      width: 100%;
      min-height: 100%;
      background: radial-gradient(circle at center, #2b1f17 0%, #120d09 100%);
      color: #f4ebd9;
      font-family: 'Georgia', serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      padding: clamp(12px, 3vw, 24px);
      box-sizing: border-box;
      user-select: none;
    `;

    // 1. Header with Rules & Exit button
    const header = document.createElement('div');
    header.style.cssText = 'width: 100%; display: flex; flex-wrap: wrap; gap: 8px; justify-content: space-between; align-items: center; border-bottom: 2px solid #8b6d43; padding-bottom: 12px;';

    const title = document.createElement('div');
    title.innerHTML = '<h2 style="margin: 0; color: #d4af37;">🎲 Valentine Mäxchen v1</h2><span style="font-size: 13px; color: #a89f91;">Regelversion: valentine-maexchen-v1 · Übungsrunde</span>';

    const headerBtns = document.createElement('div');
    headerBtns.style.cssText = 'display: flex; gap: 10px;';

    const rulesBtn = document.createElement('button');
    rulesBtn.textContent = '📜 Regelwerk ansehen';
    rulesBtn.style.cssText = 'padding: 6px 14px; background: #3d2f23; border: 1px solid #8b6d43; color: #f4ebd9; border-radius: 4px; cursor: pointer;';
    rulesBtn.onclick = () => this.showRulesModal();

    const exitBtn = document.createElement('button');
    exitBtn.textContent = '✕ Verlassen';
    exitBtn.style.cssText = 'padding: 6px 14px; background: #612020; border: 1px solid #a83232; color: #fff; border-radius: 4px; cursor: pointer;';
    exitBtn.onclick = () => {
      this.dispose();
      this.onExitCallback?.();
    };

    headerBtns.appendChild(rulesBtn);
    headerBtns.appendChild(exitBtn);
    header.appendChild(title);
    header.appendChild(headerBtns);
    root.appendChild(header);

    // 2. Player Roster & Lives
    const roster = document.createElement('div');
    roster.style.cssText = 'display: flex; flex-wrap: wrap; gap: 8px; justify-content: space-around; width: 100%; margin: 16px 0;';
    for (const p of this.engine.state.players) {
      const card = document.createElement('div');
      const isCurrent = p.id === this.engine.state.currentTurnPlayerId;
      card.style.cssText = `
        padding: 12px 20px;
        background: ${isCurrent ? 'rgba(212, 175, 55, 0.15)' : 'rgba(0, 0, 0, 0.3)'};
        border: 2px solid ${isCurrent ? '#d4af37' : '#59442b'};
        border-radius: 8px;
        text-align: center;
        min-width: 140px;
      `;
      const hearts = '❤️ '.repeat(p.lives) + '🖤 '.repeat(3 - p.lives);
      card.innerHTML = `
        <div style="font-weight: bold; font-size: 16px; color: ${p.eliminated ? '#888' : '#fff'};">${p.name}</div>
        <div style="font-size: 14px; margin-top: 4px;">${hearts}</div>
        <div style="font-size: 12px; color: #a89f91; margin-top: 4px;">${p.eliminated ? 'Ausgeschieden' : (isCurrent ? '👉 Ist am Zug' : 'Wartet')}</div>
      `;
      roster.appendChild(card);
    }
    root.appendChild(roster);

    // 3. Central Table Area (Previous claim, Dice cup, Secret roll)
    const tableArea = document.createElement('div');
    tableArea.style.cssText = 'flex: 1; box-sizing: border-box; width: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; background: rgba(0,0,0,0.25); border-radius: 12px; border: 1px solid #4a3622; padding: 20px;';

    const claimDisplay = document.createElement('div');
    claimDisplay.style.cssText = 'font-size: 20px; margin-bottom: 16px; color: #e6c875;';
    if (this.engine.state.previousAnnouncedValue !== undefined) {
      claimDisplay.innerHTML = `Vorherige Ansage: <strong>${this.engine.state.previousAnnouncedValue}</strong> (${this.engine.state.previousAnnouncedValue === 21 ? '🔥 MÄXCHEN!' : 'Gefordert'})`;
    } else {
      claimDisplay.innerHTML = 'Rundenbeginn: Noch keine Ansage vorhanden.';
    }
    tableArea.appendChild(claimDisplay);

    // Secret Roll Display (only visible to current human player)
    const activePlayer = this.engine.state.players[this.engine.state.activePlayerIndex];
    if (this.engine.state.activeSecretRoll && !activePlayer.isBot) {
      const rollBox = document.createElement('div');
      rollBox.style.cssText = 'background: #1c140d; border: 2px dashed #d4af37; padding: 16px 28px; border-radius: 8px; margin-bottom: 16px; text-align: center;';
      rollBox.innerHTML = `
        <div style="font-size: 12px; color: #aaa;">Dein geheimer Wurf unter dem Becher:</div>
        <div style="font-size: 32px; font-weight: bold; margin: 6px 0; color: #fff;">[ ${this.engine.state.activeSecretRoll.d1} ] & [ ${this.engine.state.activeSecretRoll.d2} ]</div>
        <div style="font-size: 14px; color: #d4af37;">Wert: ${this.engine.state.activeSecretRoll.label}</div>
      `;
      tableArea.appendChild(rollBox);
    }

    // Last Challenge Notification
    if (this.engine.state.lastChallenge) {
      const notif = document.createElement('div');
      notif.style.cssText = 'background: rgba(180, 50, 50, 0.2); border: 1px solid #c44; padding: 10px 16px; border-radius: 6px; margin-bottom: 12px; text-align: center;';
      notif.textContent = this.engine.state.lastChallenge.summary;
      tableArea.appendChild(notif);
    }

    root.appendChild(tableArea);

    // 4. Interactive Action Controls
    const controls = document.createElement('div');
    controls.style.cssText = 'width: 100%; display: flex; flex-wrap: wrap; justify-content: center; gap: 16px; margin-top: 16px;';

    if (this.engine.state.status === 'game_over') {
      const restartBtn = document.createElement('button');
      restartBtn.textContent = '🔄 Neue Runde starten';
      restartBtn.style.cssText = 'padding: 12px 28px; font-size: 16px; background: #8b6d43; border: 1px solid #d4af37; color: #fff; border-radius: 6px; cursor: pointer;';
      restartBtn.onclick = () => {
        this.engine = new MaexchenGameEngine(['Du (Outlaw)', 'Doc Holliday (KI)'], 3);
        this.render();
      };
      controls.appendChild(restartBtn);
    } else if (!activePlayer.isBot) {
      // Human Turn Controls
      if (this.engine.state.status === 'rolling') {
        // Can Challenge if there was a previous claim
        if (this.engine.state.previousAnnouncedValue !== undefined) {
          const challengeBtn = document.createElement('button');
          challengeBtn.textContent = '🔍 Anzweifeln / Aufdecken!';
          challengeBtn.style.cssText = 'padding: 12px 24px; font-size: 15px; background: #8b2525; border: 1px solid #d44; color: #fff; border-radius: 6px; cursor: pointer;';
          challengeBtn.onclick = () => {
            this.engine.challengePreviousClaim();
            this.render();
          };
          controls.appendChild(challengeBtn);
        }

        // Roll Dice button
        const rollBtn = document.createElement('button');
        rollBtn.textContent = this.engine.state.previousAnnouncedValue !== undefined ? '🎲 Glauben & Würfeln' : '🎲 Würfeln';
        rollBtn.style.cssText = 'padding: 12px 28px; font-size: 16px; background: #2f6b3a; border: 1px solid #48b85c; color: #fff; border-radius: 6px; cursor: pointer;';
        rollBtn.onclick = () => {
          this.engine.rollForActivePlayer();
          this.render();
        };
        controls.appendChild(rollBtn);
      } else if (this.engine.state.status === 'announcing') {
        // Claim Selection
        const select = document.createElement('select');
        select.style.cssText = 'padding: 10px 16px; font-size: 16px; background: #1c140d; border: 1px solid #8b6d43; color: #f4ebd9; border-radius: 6px;';
        
        const legalClaims = ALL_ORDERED_VALUES.filter((v) =>
          isValidClaim(v, this.engine.state.previousAnnouncedValue)
        );

        for (const val of legalClaims) {
          const opt = document.createElement('option');
          opt.value = String(val);
          opt.textContent = val === 21 ? '21 (Mäxchen)' : String(val);
          // Pre-select truthful value if legal, otherwise lowest legal
          if (val === this.engine.state.activeSecretRoll?.value) {
            opt.selected = true;
          }
          select.appendChild(opt);
        }

        const announceBtn = document.createElement('button');
        announceBtn.textContent = '🗣️ Ansage bestätigen';
        announceBtn.style.cssText = 'padding: 12px 24px; font-size: 16px; background: #8b6d43; border: 1px solid #d4af37; color: #fff; border-radius: 6px; cursor: pointer;';
        announceBtn.onclick = () => {
          const chosen = Number(select.value);
          this.engine.announceValue(chosen);
          this.render();
        };

        controls.appendChild(select);
        controls.appendChild(announceBtn);
      }
    } else {
      // Bot is thinking indicator
      const thinking = document.createElement('div');
      thinking.textContent = `${activePlayer.name} überlegt...`;
      thinking.style.cssText = 'font-style: italic; color: #bbb;';
      controls.appendChild(thinking);
      if (this.engine.state.status === 'rolling') this.botTimer = setTimeout(() => this.runBotTurn(), 700);
    }

    root.appendChild(controls);
    this.container.appendChild(root);
  }

  private runBotTurn() {
    const activePlayer = this.engine.state.players[this.engine.state.activePlayerIndex];
    if (!activePlayer || !activePlayer.isBot || this.engine.state.status === 'game_over') return;

    if (this.engine.state.status === 'rolling') {
      const decision = this.engine.botDecideAction();
      if (decision === 'challenge') {
        this.engine.challengePreviousClaim();
        this.render();
        return;
      }
      // Bot believes and rolls
      const secret = this.engine.rollForActivePlayer();
      this.render();

      this.botTimer = setTimeout(() => {
        const botAnnouncement = this.engine.botDecideAnnouncement(secret);
        this.engine.announceValue(botAnnouncement);
        this.render();
      }, 800);
    }
  }

  private showRulesModal() {
    const modal = document.createElement('div');
    modal.className = 'maexchen-rules-modal';
    modal.style.cssText = `
      position: absolute;
      top: 0; left: 0; right: 0; bottom: 0;
      background: rgba(0, 0, 0, 0.85);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      z-index: 100;
    `;

    const content = document.createElement('div');
    content.style.cssText = `
      background: #1c140d;
      border: 2px solid #8b6d43;
      border-radius: 8px;
      max-width: 500px;
      max-height: 80%;
      overflow-y: auto;
      padding: 24px;
      color: #f4ebd9;
      font-size: 14px;
      line-height: 1.5;
    `;

    content.innerHTML = `
      <h3 style="margin-top: 0; color: #d4af37;">📜 Hausregeln: Valentine Mäxchen v1</h3>
      <p>Mäxchen ist ein traditionsreiches Würfel- und Bluffspiel für 2–6 Outlaws:</p>
      <ul>
        <li><strong>Zwei Würfel:</strong> Es wird geheim unter dem Becher gewürfelt.</li>
        <li><strong>Rangfolge (von niedrig nach hoch):</strong>
          <br>1. Normale Zahlen (höhere Ziffer zuerst): 31, 32, 41, 42, 43, 51, 52, 53, 54, 61, 62, 63, 64, 65.
          <br>2. Pasche (Doppelwürfe): 11, 22, 33, 44, 55, 66.
          <br>3. <strong>Mäxchen (21 oder 12):</strong> Höchster Wurf des Spiels!
        </li>
        <li><strong>Ansagen:</strong> Jede Ansage muss die vorherige Ansage im Rang streng übertreffen. Gleiche Ansage ist nicht erlaubt.</li>
        <li><strong>Glauben oder Anzweifeln:</strong> Wer am Zug ist, kann die Ansage glauben (und selbst höher würfeln) oder anzweifeln.</li>
        <li><strong>Verlust:</strong> Beim Anzweifeln verliert der Bluffer oder bei unberechtigtem Zweifel der Zweifler 1 Leben. Bei Mäxchen (21) werden <strong>2 Leben</strong> abgezogen!</li>
        <li><strong>Kein Echtgeld:</strong> Valentine Mäxchen wird ausschließlich zur Unterhaltung gespielt.</li>
      </ul>
      <button style="margin-top: 16px; padding: 8px 20px; background: #8b6d43; border: 1px solid #d4af37; color: #fff; border-radius: 4px; cursor: pointer;">Schließen</button>
    `;

    content.querySelector('button')!.onclick = () => modal.remove();
    modal.appendChild(content);
    this.container.appendChild(modal);
  }
}

