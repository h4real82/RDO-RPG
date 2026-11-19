import {expect,it} from 'vitest';
import {aimAt} from './AimMotion';
it('makes the challenge visible and reproducible without hidden spread',()=>{
 const p={x:0,y:.61};expect(aimAt(p,2)).toEqual(aimAt(p,2));
 const samples=Array.from({length:180},(_,i)=>aimAt(p,i/60));
 expect(Math.max(...samples.map(s=>s.x))-Math.min(...samples.map(s=>s.x))).toBeGreaterThan(.18);
 expect(Math.max(...samples.map(s=>s.y))-Math.min(...samples.map(s=>s.y))).toBeGreaterThan(.14);
});
