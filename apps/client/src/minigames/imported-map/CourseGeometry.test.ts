import {expect,it} from 'vitest';
import {crossesFinish,insideTrack,slideTrack} from './CourseGeometry';
const square=(a:number,b:number)=>[{x:a,z:a},{x:b,z:a},{x:b,z:b},{x:a,z:b}];
const loops=[square(-20,20),square(-8,8)];
it('requires the marked finish line to be crossed forward within its width',()=>{
 const start={x:0,z:0},direction={x:0,z:1};
 expect(crossesFinish({x:2,z:-3},{x:2,z:4},start,direction,4)).toBe(true);
 expect(crossesFinish({x:0,z:3},{x:0,z:-3},start,direction,4)).toBe(false);
 expect(crossesFinish({x:0,z:1},{x:0,z:3},start,direction,4)).toBe(false);
 expect(crossesFinish({x:8,z:-3},{x:8,z:3},start,direction,4)).toBe(false);
});
it('allows the road and rejects both the infield island and map exterior',()=>{
 expect(insideTrack({x:12,z:0},loops)).toBe(true);
 expect(insideTrack({x:0,z:0},loops)).toBe(false);
 expect(insideTrack({x:25,z:0},loops)).toBe(false);
});
it('slides a glancing hit along the bales without a full stop or tunnelling',()=>{
 const p=slideTrack({x:18,z:0},{x:25,z:10},loops,1);
 expect(p.x).toBeLessThanOrEqual(19);expect(p.z).toBeGreaterThan(8);
 expect(p.contacts).toBeGreaterThan(0);expect(insideTrack(p,loops)).toBe(true);
});
it('retains a free branch and blocks its additional inner island',()=>{
 const branch=[square(-30,30),square(-8,8),[{x:12,z:12},{x:18,z:12},{x:18,z:18},{x:12,z:18}]];
 expect(insideTrack({x:10,z:15},branch)).toBe(true);
 expect(insideTrack({x:15,z:15},branch)).toBe(false);
});
