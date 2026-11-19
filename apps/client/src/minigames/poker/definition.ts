import { VenueDialog, text } from '../../game/venues/VenueDialog';
import { PokerPractice, parsePokerVariant, formatCard } from './PokerRules';
import { pokerView } from './PokerView';
import { PokerScene } from './PokerScene';
import type { Venue } from '../types';
import './Poker.css';

/** Isolated practice; coin tables require the separate authoritative table service. */
export function create(parent: HTMLElement, variant: unknown, _venue: Venue) {
  const config = { ...parsePokerVariant(variant), startingChips: 1000, smallBlind: 5, bigBlind: 10 };
  let dialog: VenueDialog | undefined, scene: PokerScene | undefined;
  let game: PokerPractice | undefined;
  let stacks: [number, number] = [1000, 1000];
  let handNumber = 0, busy = false, timer: ReturnType<typeof setTimeout> | undefined;
  let stage: HTMLDivElement, actions: HTMLDivElement, info: HTMLDivElement, score: HTMLDivElement, readable: HTMLDivElement;

  const release = () => {
    clearTimeout(timer); scene?.dispose(); scene = undefined; game = undefined; busy = false;
  };
  const start = (reset = false) => {
    if (!dialog?.isOpen) return;
    if (reset) stacks = [1000, 1000];
    if (stacks[1] === 0) stacks[1] = 1000;
    game = new PokerPractice(undefined, config, stacks);
    handNumber++;
    render(true);
  };
  const act = (action: 'fold' | 'call' | 'check' | 'raise', amount?: number) => {
    if (!dialog?.isOpen || !game || game.finished || busy) return;
    try {
      game.act(action, amount);
      if (game.finished) stacks = [game.stacks[0], game.stacks[1]];
      busy = true;
      render();
      timer = setTimeout(() => {
        try { if (!dialog?.isOpen) return; busy = false; render(); }
        catch (error) { console.error('Poker animation completion failed', error); }
      }, 540);
    } catch (error) { dialog.status.textContent = error instanceof Error ? error.message : 'Aktion nicht möglich.'; }
  };
  const render = (fresh = false) => {
    if (!dialog?.isOpen || !game) return;
    const d = dialog, view = pokerView(game);
    scene?.setView(view, fresh);
    stage.dataset.street = view.street;
    score.replaceChildren();
    text('span', `DOC HOLLIDAY · BOT  ${view.stacks[1].toLocaleString('de-DE')}`, score).className = 'poker3d__opponent';
    const pot = text('div', view.finished ? 'HAND BEENDET' : `POT  ${view.pot}`, score);
    pot.className = 'poker3d__pot';
    text('small', view.street.toUpperCase(), pot);
    text('span', `DU  ${view.stacks[0].toLocaleString('de-DE')}`, score).className = 'poker3d__player';
    readable.replaceChildren();
    for (const [label, cards] of [['Doc Holliday', view.opponent], ['Gemeinschaftskarten', view.board], ['Deine Karten', view.player]] as const) {
      const row = text('div', label + ': ', readable);
      for (const card of cards) {
        const c = formatCard(card), face = text('span', c.text.replace('T','10'), row);
        face.dataset.red = String(c.red);
        face.setAttribute('aria-label', card === '??' ? 'Verdeckte Karte' : c.text);
      }
      if (!cards.length) text('span', 'noch keine', row);
    }
    info.replaceChildren();
    const own = text('span', 'Deine Hand  ', info);
    view.player.forEach(card => {
      const c = formatCard(card), face = text('b', c.text.replace('T','10'), own);
      face.dataset.red = String(c.red);
    });
    text('strong', view.hand, info);
    text('span', `Hand ${handNumber} · Blinds 5 / 10`, info);
    actions.replaceChildren();
    const button = (label: string, run: () => void, primary = false) => {
      const control = d.button(label, run, actions);
      control.disabled = busy;
      if (primary) control.classList.add('poker3d__primary');
      return control;
    };
    if (!view.finished) {
      button('Passen', () => act('fold'));
      button(game.toCall ? `Mitgehen · ${Math.min(game.toCall,game.stacks[0])}` : 'Check', () => act(game!.toCall ? 'call' : 'check'), true);
      const max = game.stacks[0] + game.bets[0], min = Math.min(game.bets[1] + config.bigBlind, max);
      if (max > game.bets[1]) {
        const label = text('label', 'Erhöhen auf', actions);
        const input = document.createElement('input');
        input.type = 'number'; input.value = String(min); input.min = String(min); input.max = String(max); input.step = '1';
        input.disabled = busy; label.append(input);
        button('Erhöhen', () => act('raise', Number(input.value)));
        button('All-in', () => act('raise', max));
      }
      d.status.textContent = busy ? `${view.street} · Karten werden gegeben …` : game.toCall ? `Du bist am Zug. ${game.toCall} Übungschips zum Mitgehen.` : 'Du bist am Zug. Doc checkt – checke oder erhöhe.';
    } else {
      if (stacks[0] > 0) button('Nächste Hand', () => start(), true);
      button('Übungschips auf 1.000 zurücksetzen', () => start(true));
      d.status.textContent = game.result + (stacks[0] === 0 ? ' Dein Stack ist leer. Du kannst die Übung neu starten.' : '');
    }
  };
  return {
    get isOpen() { return Boolean(dialog?.isOpen); },
    open() {
      if (dialog?.isOpen) return;
      dialog = new VenueDialog(parent, 'Poker · Valentine', release);
      const d = dialog;
      d.panel.classList.add('poker3d');
      const paper = d.panel.querySelector<HTMLElement>('.rdo-venue__paper');
      if (!paper) { d.close(); return; }
      const header = document.createElement('header');
      const title = document.createElement('div');
      text('small', 'SMITHFIELD’S SALOON · VALENTINE', title);
      text('h2', 'Texas Hold’em', title); header.append(title);
      const controls = document.createElement('div');
      text('span', 'ÜBUNG · 1 MENSCH + 1 BOT', controls);
      d.button('Tisch verlassen', () => d.close(), controls); header.append(controls);
      paper.replaceChildren(header, d.content, d.status);
      d.content.className = 'poker3d__content';
      stage = document.createElement('div'); stage.className = 'poker3d__stage';
      stage.setAttribute('role', 'img'); stage.setAttribute('aria-label', 'Perspektivischer Pokertisch mit Handkarten, Gemeinschaftskarten und Chipstapeln');
      score = document.createElement('div'); score.className = 'poker3d__scores'; stage.append(score);
      const brand = text('div', 'VALENTINE', stage); brand.className = 'poker3d__brand'; text('small', 'TEXAS HOLD’EM', brand);
      readable = document.createElement('div'); readable.className = 'poker3d__readable';
      info = document.createElement('div'); info.className = 'poker3d__info';
      actions = document.createElement('div'); actions.className = 'poker3d__actions';
      const details = document.createElement('details');
      text('summary', 'Karten lesen & Spielhinweise', details);
      text('p', 'Lokale Heads-up-Übung mit 1.000 Übungschips. Doc checkt oder geht mit. Zwei Handkarten, fünf gemeinsame Karten; die beste Fünferhand gewinnt. Kein Zugriff auf deine Spiel-Coins. Freunderunden und weitere Plätze folgen separat.', details);
      details.append(readable);
      d.content.replaceChildren(stage, info, actions, details);
      try { scene = new PokerScene(stage, () => { stage.classList.add('poker3d__fallback'); details.open = true; }); }
      catch (error) { console.error('Poker 3D unavailable', error); stage.classList.add('poker3d__fallback'); details.open = true; }
      handNumber = 0; stacks = [1000, 1000]; start();
    },
    dispose() { dialog?.close(); release(); dialog = undefined; },
  };
}
