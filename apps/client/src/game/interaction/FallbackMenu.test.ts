// @vitest-environment happy-dom
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {FallbackMenu} from './FallbackMenu';

let menu:FallbackMenu;
beforeEach(()=>{menu=new FallbackMenu();});
afterEach(()=>{menu.close();document.body.replaceChildren();vi.restoreAllMocks();});
const panel=()=>document.querySelector<HTMLElement>('.rdo-context')!;
const buttons=(root:HTMLElement)=>Array.from(root.querySelectorAll<HTMLButtonElement>('button'));

it('runs a mounted action once and closes its own menu',()=>{
 const run=vi.fn();menu.open('Available action',[{label:'Act',run}]);
 buttons(panel())[0].click();expect(run).toHaveBeenCalledOnce();expect(menu.isOpen).toBe(false);
});

it.each([0,1])('ignores control %i moved outside its current menu',index=>{
 const run=vi.fn();menu.open('Current menu',[{label:'Act',run}]);
 const current=panel(),control=buttons(current)[index];document.body.append(control);control.click();
 expect(run).not.toHaveBeenCalled();expect(menu.isOpen).toBe(true);expect(panel()).toBe(current);
});

it.each([0,1])('ignores old control %i reattached inside a newer menu',index=>{
 const run=vi.fn();menu.open('Old menu',[{label:'Old action',run}]);
 const control=buttons(panel())[index];menu.open('Current menu');
 const current=panel();current.append(control);control.click();
 expect(run).not.toHaveBeenCalled();expect(menu.isOpen).toBe(true);expect(panel()).toBe(current);
});

it('does not let a reattached old panel close the current menu with Escape',()=>{
 menu.open('Old menu');const old=panel();menu.open('Current menu');const current=panel();document.body.append(old);
 const event=new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true});old.dispatchEvent(event);
 expect(event.defaultPrevented).toBe(false);expect(menu.isOpen).toBe(true);expect(current.isConnected).toBe(true);
});

it('keeps Tab navigation and Escape dismissal in a normal fallback menu',()=>{
 menu.open('Unknown category');const current=panel(),close=buttons(current)[0];
 const tab=new KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true});current.dispatchEvent(tab);
 expect(tab.defaultPrevented).toBe(true);expect(document.activeElement).toBe(close);
 close.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));expect(menu.isOpen).toBe(false);
});

it('contains action errors and allows a fresh menu to close normally',()=>{
 const error=vi.spyOn(console,'error').mockImplementation(()=>{});
 menu.open('Failing action',[{label:'Act',run:()=>{throw new Error('injected');}}]);buttons(panel())[0].click();
 expect(error).toHaveBeenCalledOnce();menu.open('Recovered menu');buttons(panel())[0].click();expect(menu.isOpen).toBe(false);
});

it('does not swallow an outside pointer event after its panel was detached',()=>{
 menu.open('Removed menu');panel().remove();
 const outside=document.createElement('button');document.body.append(outside);
 const received=vi.fn();outside.addEventListener('pointerdown',received);
 const event=new PointerEvent('pointerdown',{bubbles:true,cancelable:true});outside.dispatchEvent(event);
 expect(event.defaultPrevented).toBe(false);expect(received).toHaveBeenCalledOnce();
});

it('does not dismiss the menu for a target removed during capture',()=>{
 const outside=document.createElement('button');document.body.append(outside);
 const remove=(event:Event)=>{try{if(event)outside.remove();}catch{}};
 document.addEventListener('pointerdown',remove,true);
 try{
  menu.open('Current menu');const event=new PointerEvent('pointerdown',{bubbles:true,cancelable:true});outside.dispatchEvent(event);
  expect(event.defaultPrevented).toBe(false);expect(menu.isOpen).toBe(true);
 }finally{document.removeEventListener('pointerdown',remove,true);}
});

it('leaves an already consumed outside pointer event to its owner',()=>{
 menu.open('Current menu');const outside=document.createElement('button');document.body.append(outside);
 const event=new PointerEvent('pointerdown',{bubbles:true,cancelable:true});event.preventDefault();outside.dispatchEvent(event);
 expect(menu.isOpen).toBe(true);
});

it('still consumes the first outside pointer event to close a mounted menu',()=>{
 menu.open('Current menu');const outside=document.createElement('button');document.body.append(outside);
 const received=vi.fn();outside.addEventListener('pointerdown',received);
 const event=new PointerEvent('pointerdown',{bubbles:true,cancelable:true});outside.dispatchEvent(event);
 expect(event.defaultPrevented).toBe(true);expect(received).not.toHaveBeenCalled();expect(menu.isOpen).toBe(false);
});

it.each([false,true])('ignores a stale panel context menu, reattached=%s',reattach=>{
 menu.open('Old menu');const old=panel();menu.open('Current menu');const current=panel();
 if(reattach)document.body.append(old);
 const event=new MouseEvent('contextmenu',{bubbles:true,cancelable:true});old.dispatchEvent(event);
 expect(event.defaultPrevented).toBe(false);expect(menu.isOpen).toBe(true);expect(current.isConnected).toBe(true);
});

it('suppresses the native context menu on its current panel',()=>{
 menu.open('Current menu');const event=new MouseEvent('contextmenu',{bubbles:true,cancelable:true});panel().dispatchEvent(event);
 expect(event.defaultPrevented).toBe(true);expect(menu.isOpen).toBe(true);
});
