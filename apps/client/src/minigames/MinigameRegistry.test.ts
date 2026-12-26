import { expect,it } from 'vitest';
import { isPlayableMinigame, MINIGAMES,createMinigameRegistry } from './MinigameRegistry';
import horseRaceArcade from './horse-race/variants/valentine-kart.json';

it('exposes only poker, darts, blackjack and western uno as playable and locks preparation games',()=>{
  const playable = MINIGAMES.all.filter(game=>!game.planned).map(game=>game.id).sort();
  expect(playable).toEqual(['blackjack','color-cards','darts','poker']);
  expect(MINIGAMES.resolve('darts','valentine-saloon-practice').load).toBeTypeOf('function');
  expect(()=>MINIGAMES.resolve('darts','missing')).toThrow(/variante/i);
  expect(MINIGAMES.resolve('poker','valentine-holdem-practice').load).toBeTypeOf('function');
  expect(()=>MINIGAMES.resolve('poker','missing')).toThrow(/variante/i);
  expect(MINIGAMES.resolve('blackjack','valentine-blackjack-table').load).toBeTypeOf('function');
  expect(MINIGAMES.resolve('color-cards','western-uno').load).toBeTypeOf('function');
  for(const id of ['schwimmen','horse-race','valentine-kart','mini-golf','quake-valentine','maexchen','skat','archery','boxing','duel','wettsaufen','cornhole','horse-arena','target-shooter']){
    const entry = MINIGAMES.all.find(game=>game.id===id);
    expect(entry?.planned, id).toBe(true);
    expect(isPlayableMinigame(id), id).toBe(false);
    expect(()=>MINIGAMES.resolve(id,'default')).toThrow(/Vorbereitung/);
  }
  expect(MINIGAMES.all.find(game=>game.id==='schwimmen')?.name).toBe('Schnautz 31');
  expect(MINIGAMES.all.find(game=>game.id==='horse-race')?.name).toBe('Pferderennen');
  expect(MINIGAMES.all.find(game=>game.id==='valentine-kart')?.name).toBe('Valentine Kart');
  expect(horseRaceArcade.name).not.toContain('Valentine Kart');
  expect(()=>MINIGAMES.resolve('missing','missing')).toThrow(/verfügbar/);
  expect(()=>createMinigameRegistry([MINIGAMES.all[0],MINIGAMES.all[0]])).toThrow(/Duplicate/);
});
