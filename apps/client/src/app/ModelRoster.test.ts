import {describe,it,expect} from 'vitest';
import {modelRoster,modelRotation} from './ModelRoster';
describe('model roster',()=>{
 it('uses unique stable IDs and explicit local runtime files for both categories',()=>{expect(modelRoster).toHaveLength(16);expect(new Set(modelRoster.map(m=>m.id)).size).toBe(16);for(const slot of modelRoster)expect(slot.url).toBe(`/runtime/player-models/${slot.kind}/${slot.id}/model.glb`);});
 it('rotates only the selected model and respects reduced motion and tab-time caps',()=>{expect(modelRotation(1,.05,false,false)).toBe(1);expect(modelRotation(1,.05,true,true)).toBe(1);expect(modelRotation(1,.05,true,false)).toBeGreaterThan(1);expect(modelRotation(1,60,true,false)).toBe(modelRotation(1,.1,true,false));});
});
