// @vitest-environment happy-dom
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {mountModelSelectors} from './ModelSelector';

// These lifecycle tests do not need GPU contexts or asynchronous asset requests.
vi.mock('./ModelRoster',()=>({modelRoster:[],modelRotation:(angle:number)=>angle}));
let root:HTMLElement,button:HTMLButtonElement,grid:HTMLElement,stop:()=>void;
beforeEach(()=>{
 vi.stubGlobal('IntersectionObserver',class{observe(){}disconnect(){}});
 root=document.createElement('section');
 root.innerHTML='<button data-model-motion="characters"></button><span data-model-motion-status="characters"></span><div data-model-kind="characters"></div>';
 document.body.append(root);
 button=root.querySelector('button')!;grid=root.querySelector('[data-model-kind]')!;
 stop=mountModelSelectors(root,'guard-test',()=>true);
});
afterEach(()=>{stop();root.remove();button.remove();vi.unstubAllGlobals();});

it('allows an explicit rotation toggle on the mounted roster with reduced motion',()=>{
 expect(button.getAttribute('aria-pressed')).toBe('false');
 button.click();expect(button.getAttribute('aria-pressed')).toBe('true');
 button.click();expect(button.getAttribute('aria-pressed')).toBe('false');
});
it('ignores clicks retained by a detached selector root',()=>{
 root.remove();button.click();expect(button.getAttribute('aria-pressed')).toBe('false');
});
it('ignores a motion control moved outside its selector root',()=>{
 document.body.append(button);button.click();expect(button.getAttribute('aria-pressed')).toBe('false');
});
it('ignores a motion control after its roster grid has been detached',()=>{
 grid.remove();button.click();expect(button.getAttribute('aria-pressed')).toBe('false');
});
