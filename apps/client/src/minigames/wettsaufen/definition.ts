import { VenueDialog, text } from '../../game/venues/VenueDialog';
import { WalletService, formatCoins } from '../../game/economy/WalletService';
import { BarAnimationController } from '../../game/venues/BarAnimationController';
import { CounterDuelGame, DRINKS, parseWettsaufenVariant, type DrinkType, type DrunkardState } from './WettsaufenRules';
import { WettsaufenStage } from './WettsaufenStage';
import type { Venue } from '../types';
import './Wettsaufen.css';

const qualities = { perfect: 'Perfekt', good: 'Sicherer Schluck', miss: 'Verschluckt' };

export function create(parent: HTMLElement, variant: unknown, venue: Venue) {
  const config = parseWettsaufenVariant(variant);
  const bartender = venue.actionId === 'bartender-duel';
  const game = new CounterDuelGame(config, bartender ? 'Barkeeperin' : 'Onkel Bill');
  const bets = [15, 30, 75, 150].filter(bet => bet >= config.minBet && bet <= config.maxBet);
  if (!bets.length) bets.push(config.minBet);
  let selectedBet = bets.includes(30) ? 30 : bets[0];
  let dialog: VenueDialog | undefined;
  let stage: WettsaufenStage | undefined;
  let activeWager = 0;
  let reserving = false;
  let playing = false;
  let roundTimer: number | undefined;
  let resultLabel = '';
  let roundDrink: DrinkType = 'beer';
  let balance: HTMLElement, round: HTMLElement, drink: HTMLElement, score: HTMLElement, controls: HTMLElement;

  const refundActiveWager = async () => {
    if (!activeWager) return;
    const refund = activeWager;
    activeWager = 0;
    await WalletService.refund(refund, 'wettsaufen-disconnect-refund');
  };

  const fighter = (state: DrunkardState, player: boolean) => {
    const card = document.createElement('div');
    card.className = 'rdo-wettsaufen__fighter';
    const condition = BarAnimationController.calculateDrunkClumsiness(state.intoxication);
    card.dataset.condition = condition.actionModifier;
    text('small', player ? 'Herausforderer' : bartender ? 'Smithfield’s' : 'Saloon-Trinkmeister', card);
    const line = text('div', '', card);
    line.className = 'rdo-wettsaufen__fighter-line';
    text('strong', state.name, line);
    text('span', condition.promille, line);
    const meter = document.createElement('progress');
    meter.max = config.initialEnergy;
    meter.value = state.energy;
    meter.setAttribute('aria-label', state.name + ' · Standfestigkeit');
    card.append(meter);
    text('small', state.energy <= 0 ? 'K. o.' : state.energy + ' Standfestigkeit', card);
    return card;
  };

  const render = () => {
    const d = dialog;
    if (!d?.isOpen) return;
    const wallet = WalletService.getSyncBalance();
    balance.textContent = formatCoins(wallet) + ' Coins';
    round.textContent = game.roundActive ? 'Runde ' + (playing ? game.roundNumber - 1 : game.roundNumber) + ' · ' + activeWager + ' Coins Einsatz'
      : playing || resultLabel ? 'Letzte Runde' : 'Duell am Tresen';
    drink.textContent = 'Thekengedeck · ' + DRINKS[roundDrink].name;
    score.replaceChildren(fighter(game.player, true), fighter(game.opponent, false));
    stage?.setScores(game.player, game.opponent);
    controls.replaceChildren();
    if (playing) {
      text('p', 'Die Gläser sind oben …', controls);
      return;
    }
    if (resultLabel) text('p', resultLabel, controls).className = 'rdo-wettsaufen__result';

    const choices = text('div', '', controls);
    choices.className = 'rdo-wettsaufen__choices';
    if (!game.roundActive) {
      text('small', 'Wetteinsatz', choices);
      for (const bet of bets) {
        const button = d.button(bet + ' Coins', () => { selectedBet = bet; render(); }, choices);
        button.setAttribute('aria-pressed', String(selectedBet === bet));
        button.disabled = reserving;
      }
      const affordable = wallet >= BigInt(selectedBet);
      const start = d.button('Duell fordern (' + selectedBet + ' Coins)', async () => {
        if (reserving || game.roundActive || WalletService.getSyncBalance() < BigInt(selectedBet)) return;
        const wager = selectedBet;
        reserving = true;
        render();
        try {
          const reserved = await WalletService.reserveBet(wager, 'wettsaufen-duel');
          if (!reserved) {
            if (d.isOpen) d.status.textContent = 'Einsatz konnte nicht gebucht werden.';
            return;
          }
          if (dialog !== d || !d.isOpen) {
            await WalletService.refund(wager, 'wettsaufen-disconnect-refund');
            return;
          }
          activeWager = wager;
          resultLabel = '';
          roundDrink = 'beer';
          game.startDuel(wager);
          d.status.textContent = '';
        } finally {
          reserving = false;
          render();
        }
      }, choices);
      start.className = 'rdo-wettsaufen__primary';
      start.disabled = !affordable || reserving;
      return;
    }

    choices.classList.add('rdo-wettsaufen__choices--drinks');
    for (const key of Object.keys(DRINKS) as DrinkType[]) {
      const config = DRINKS[key];
      const button = d.button('', async () => {
        if (playing || !game.roundActive || !d.isOpen) return;
        const failChance = 10 + game.player.intoxication * .45;
        const roll = Math.random() * 100;
        const quality = roll < failChance ? 'miss' : roll < failChance + 50 ? 'good' : 'perfect';
        const result = game.executeRound(key, quality);
        playing = true;
        roundDrink = key;
        resultLabel = result.winner ? result.message : 'Du · ' + qualities[quality] + '   /   ' + game.opponent.name + ' · ' + qualities[result.opponentResult.qte];
        stage?.playRound(key, quality, result.opponentResult.qte);
        d.status.textContent = result.message;
        if (result.winner) activeWager = 0;
        render();
        roundTimer = window.setTimeout(() => {
          if (dialog !== d || !d.isOpen) return;
          playing = false;
          render();
        }, 2200);
        if (result.payout > 0) {
          await WalletService.settlePot(result.payout, 'wettsaufen-win');
          render();
        }
      }, choices);
      button.title = config.flavour;
      const image = document.createElement('img');
      image.src = BarAnimationController.getWettsaufenDrinkAssets(key).thumb;
      image.alt = '';
      button.append(image);
      const label = text('span', '', button);
      text('strong', config.name, label);
      text('small', '−' + config.energyCost + ' Standfestigkeit · +' + config.alcoholPct + ' % Rausch', label);
    }
  };

  return {
    get isOpen() { return Boolean(dialog?.isOpen); },
    open() {
      if (dialog?.isOpen) return;
      const d = new VenueDialog(parent, 'Wettsaufen am Tresen · Saloon-Duell', () => {
        window.clearTimeout(roundTimer);
        playing = false;
        stage?.dispose();
        stage = undefined;
        void refundActiveWager();
        game.roundActive = false;
        game.player = { ...game.player, energy: config.initialEnergy, intoxication: 0, drinksConsumed: 0 };
        game.opponent = { ...game.opponent, energy: config.initialEnergy, intoxication: 0, drinksConsumed: 0 };
        resultLabel = '';
        roundDrink = 'beer';
        dialog = undefined;
      }, 'Tresen verlassen');
      dialog = d;
      d.panel.classList.add('rdo-wettsaufen');
      d.content.classList.add('rdo-wettsaufen__content');
      const header = text('header', '', d.content);
      text('h2', 'Wettsaufen am Tresen', header);
      balance = text('span', '', header);
      const tableau = text('div', '', d.content);
      tableau.className = 'rdo-wettsaufen__stage';
      const view = text('div', '', tableau);
      view.className = 'rdo-wettsaufen__view';
      const slate = text('div', '', tableau);
      slate.className = 'rdo-wettsaufen__slate';
      round = text('span', '', slate);
      drink = text('span', '', slate);
      score = text('div', '', tableau);
      score.className = 'rdo-wettsaufen__score';
      controls = text('div', '', d.content);
      controls.className = 'rdo-wettsaufen__controls';
      if (typeof WebGLRenderingContext !== 'undefined') {
        try { stage = new WettsaufenStage(view, bartender); }
        catch { d.status.textContent = 'Die 3D-Szene konnte nicht geladen werden.'; }
      }
      render();
    },
    dispose() { dialog?.close(); }
  };
}
