// @vitest-environment happy-dom
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {mountModelSelectors} from './ModelSelector';

// These lifecycle tests do not need GPU contexts or asynchronous asset requests.
const previewModels=vi.hoisted(()=>[
 {id:'cowboy-01',kind:'characters',label:'Lucky Luke',url:'/cowboy-01.glb',source:''},
 {id:'cowboy-02',kind:'characters',label:'Bravestarr',url:'/cowboy-02.glb',source:''},
]);
vi.mock('./ModelRoster',()=>({modelRoster:previewModels,modelRotation:(angle:number)=>angle}));
let root:HTMLElement,button:HTMLButtonElement,grid:HTMLElement,stop:()=>void;
beforeEach(()=>{
 vi.stubGlobal('IntersectionObserver',class{observe(){}disconnect(){}});
 root=document.createElement('section');
 root.innerHTML='<button data-model-motion="characters"></button><span data-model-motion-status="characters"></span><div data-model-kind="characters"></div>';
 document.body.append(root);
 button=root.querySelector('button')!;grid=root.querySelector('[data-model-kind]')!;
 stop=mountModelSelectors(root,()=>true);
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
it('loads only the initially selected model and shares it with the turntable',async()=>{
 stop();
 grid.innerHTML=previewModels.map((model,index)=>`<button data-model-id="${model.id}" aria-pressed="${index===0}"><span class="app-model-preview"></span><small data-model-status></small></button>`).join('');
 root.insertAdjacentHTML('beforeend','<div data-model-turntable="characters"></div>');
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true}));
 const load=vi.spyOn(GLTFLoader.prototype,'loadAsync').mockRejectedValue(new Error('test loader stop'));
 stop=mountModelSelectors(root,()=>true);
 await vi.waitFor(()=>expect(load).toHaveBeenCalledTimes(1));
 expect(load).toHaveBeenCalledWith('/cowboy-01.glb');
 expect(load).not.toHaveBeenCalledWith('/cowboy-02.glb');
 expect(fetch).not.toHaveBeenCalled();
 grid.querySelector<HTMLButtonElement>('[data-model-id="cowboy-02"]')!.click();
 await vi.waitFor(()=>expect(load).toHaveBeenCalledTimes(2));
 expect(load).toHaveBeenCalledWith('/cowboy-02.glb');
 load.mockRestore();
});
