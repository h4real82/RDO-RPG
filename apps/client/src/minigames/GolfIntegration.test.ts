// @vitest-environment happy-dom
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {MINIGAMES} from './MinigameRegistry';

beforeEach(()=>{
 // Frame navigation is disabled in happy-dom; unexpected errors must still fail.
 vi.spyOn(console,'error').mockImplementation((...args)=>{
  if(String(args[0]).includes('Iframe page loading is disabled.'))return;
  throw new Error(args.map(String).join(' '));
 });
});
afterEach(()=>{vi.restoreAllMocks();});

it('opens the delivered 19-hole Valentine game from the public Cross Golf entry',async()=>{
 const parent=document.createElement('main');document.body.append(parent);
 const resolved=MINIGAMES.resolve('mini-golf','cross-golf');
 const module=await resolved.load();
 const game=module.create(parent,resolved.variant,{buildingId:'test',floorId:'test',actionId:'golf'});
 try{
  game.open();
  const frame=parent.querySelector('iframe');
  expect(frame,'Cross Golf must load the delivered game, not the old swing counter').not.toBeNull();
  expect(frame?.getAttribute('src')).toBe('/minigames/gemini/golf.html');
  expect(parent.textContent).toContain('19 markierte Löcher');
 }finally{game.dispose();parent.remove();}
});
