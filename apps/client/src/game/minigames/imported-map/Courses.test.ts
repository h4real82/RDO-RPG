import {expect,it} from 'vitest';
import courses from '../../../../../../data/reference/minigames/valentine-courses/courses.json';
import {insideLoop,insideTrack} from './CourseGeometry';
it('binds five complete marked courses and all nineteen holes to the registered map',()=>{
 expect(courses.tracks).toHaveLength(5);expect(courses.holes).toHaveLength(19);
 expect(courses.tracks.reduce((n,t)=>n+t.pickups.length,0)).toBe(44);
 expect(courses.tracks.reduce((n,t)=>n+t.boosts.length,0)).toBe(24);
 for(const track of courses.tracks){
  expect(track.centerline[0]).toEqual(track.centerline.at(-1));
  for(const p of [...track.centerline,...track.pickups,...track.boosts,...track.checkpoints])
   expect(insideTrack(p,track.boundaryLoops),track.id+': '+JSON.stringify(p)).toBe(true);
 }
 for(const hole of courses.holes){
  expect(insideLoop(hole.tee,courses.mapBoundary)).toBe(true);expect(insideLoop(hole.cup,courses.mapBoundary)).toBe(true);
 }
 expect(courses.tracks[4].branchFree).toBe(true);
 expect(courses.tracks[4].boundaryLoops).toHaveLength(3);
});
