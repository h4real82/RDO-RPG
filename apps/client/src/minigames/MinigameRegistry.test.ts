import { expect,it } from 'vitest';
import { MINIGAMES,createMinigameRegistry } from './MinigameRegistry';
it('exposes connected local games and validates game and variant identities',()=>{
  expect(MINIGAMES.all.map(game=>game.id)).toContain('duel');
  expect(MINIGAMES.resolve('darts','valentine-saloon-practice').load).toBeTypeOf('function');
  expect(()=>MINIGAMES.resolve('darts','missing')).toThrow(/variante/i);
  expect(MINIGAMES.resolve('poker','valentine-holdem-practice').load).toBeTypeOf('function');
  expect(()=>MINIGAMES.resolve('poker','missing')).toThrow(/variante/i);
  expect(MINIGAMES.resolve('boxing','saloon-brawl').load).toBeTypeOf('function');
  expect(MINIGAMES.resolve('valentine-kart','valentine-routes').load).toBeTypeOf('function');
  expect(MINIGAMES.resolve('duel','artillery-outlaws').load).toBeTypeOf('function');
  expect(()=>MINIGAMES.resolve('duel','missing')).toThrow(/variante/i);
  expect(MINIGAMES.resolve('wettsaufen','counter-duel').load).toBeTypeOf('function');
  expect(()=>MINIGAMES.resolve('missing','missing')).toThrow(/verfügbar/);
  expect(()=>createMinigameRegistry([MINIGAMES.all[0],MINIGAMES.all[0]])).toThrow(/Duplicate/);
});
