import{expect,it}from'vitest';
import{BUILDINGS}from'./BuildingRegistry';
import{MINIGAMES}from'../../minigames/MinigameRegistry';
import pois from '../../../../../data/runtime/valentine/pois.json';

it('provides a valid authored venue anchor for every playable minigame',()=>{
 for(const game of MINIGAMES.all.filter(g=>g.load&&g.modes.includes('local-practice'))){
  const anchors=BUILDINGS.playable.flatMap(b=>b.actions.filter(a=>a.gameId===game.id).map(a=>({b,a})));
  const outdoor = pois.filter(poi => poi.category === game.id);
  expect(anchors.length + outdoor.length,game.id).toBeGreaterThan(0);
  for (const poi of outdoor) {
   expect(poi.manifestRef).toBeTruthy();
   expect(Object.values(poi.position).every(Number.isFinite)).toBe(true);
   expect(poi.radius).toBeGreaterThan(0);
  }
  for(const{b,a}of anchors){expect(b.floors.some(f=>f.id===a.floorId)).toBe(true);expect(()=>MINIGAMES.resolve(a.gameId!,a.variantId!)).not.toThrow();expect(a.interactionPosition).toBeDefined();}
 }
});
