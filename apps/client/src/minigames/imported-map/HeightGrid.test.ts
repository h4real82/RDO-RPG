import {expect,it} from 'vitest';
import {gridHeight} from './HeightGrid';
it('interpolates canonical authored height samples without inventing out-of-grid elevations',()=>{
 const grid={origin:{x:-10,z:-20},columns:2,rows:2,step:2,heights:[100,104,102,106]};
 expect(gridHeight(grid,-9,-19)).toBe(103);
 expect(gridHeight(grid,-11,-19)).toBeUndefined();
 expect(gridHeight({...grid,heights:[100,NaN,102,106]},-9,-19)).toBeUndefined();
});
