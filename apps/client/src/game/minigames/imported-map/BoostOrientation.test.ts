import {expect,it} from 'vitest';
import {Euler,Vector3} from 'three';
import courses from '../../../../../../data/reference/minigames/valentine-courses/courses.json';
import {boostPlaneRotation} from './CourseGeometry';
it('draws the chevron forward for all 24 marked boost directions',()=>{
 for(const boost of courses.tracks.flatMap(track=>track.boosts)){
  const arrow=new Vector3(0,1,0).applyEuler(new Euler(-Math.PI/2,0,boostPlaneRotation(boost.direction)));
  expect(arrow.dot(new Vector3(boost.direction.x,0,boost.direction.z).normalize())).toBeGreaterThan(.999999);
 }
});
