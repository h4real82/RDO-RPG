import {expect,it} from 'vitest';
import {Raycaster,Vector2,Vector3} from 'three';
import {OrthographicFollowCamera} from './OrthographicFollowCamera';

it('keeps terrain in front of the near plane at the bottom edge when zoomed out and tilted',()=>{
 for(const tilt of [0,-.48,.4]){
  const controller=new OrthographicFollowCamera(16/9);
  controller.adjustZoom(10000);controller.tilt(tilt);
  for(let i=0;i<120;i++)controller.update({x:0,y:120,z:0},1/60);
  const camera=controller.camera,ray=new Raycaster();
  ray.setFromCamera(new Vector2(0,-.99),camera);
  const distance=(120-ray.ray.origin.y)/ray.ray.direction.y;
  expect(distance,'bottom-edge ray must reach the terrain ahead of the camera').toBeGreaterThan(camera.near);
  const point=ray.ray.at(distance,new Vector3()).project(camera);
  expect(point.z).toBeGreaterThan(-1);expect(point.z).toBeLessThan(1);
 }
});
