// @vitest-environment happy-dom
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {MINIGAMES} from './MinigameRegistry';

beforeEach(()=>{
  vi.spyOn(console,'error').mockImplementation((...args)=>{
    if(String(args[0]).includes('Iframe page loading is disabled.'))return;
    throw new Error(args.map(String).join(' '));
  });
});
afterEach(()=>{vi.restoreAllMocks();});

it('opens the delivered Valentine UNO from the existing Western UNO entry',async()=>{
  const parent=document.createElement('main');document.body.append(parent);
  const resolved=MINIGAMES.resolve('color-cards','western-uno');
  const module=await resolved.load();
  const game=module.create(parent,resolved.variant,{buildingId:'test',floorId:'test',actionId:'uno'});
  try{
    game.open();
    const frame=parent.querySelector('iframe');
    expect(frame,'Western UNO must open the delivered 3D game').not.toBeNull();
    expect(frame?.getAttribute('src')).toBe('/minigames/gemini/uno.html');
    expect(frame?.getAttribute('sandbox')).toBe('allow-scripts');
    expect(parent.textContent).toContain('Valentine UNO');
  }finally{game.dispose();parent.remove();}
});
