import{expect,it}from'vitest';import{BoxGeometry,Group,Mesh,MeshBasicMaterial}from'three';import{cinemaScreenPose}from'./CinemaScreen';import{OrthographicFollowCamera}from'../player/OrthographicFollowCamera';
it('frames the physical projection cloth from its front without mirroring the movie',()=>{
 const group=new Group(),cloth=new Mesh(new BoxGeometry(4,2.25,.03),new MeshBasicMaterial());group.position.set(-348,117,-693);group.rotation.y=Math.PI+.26;group.add(cloth);group.updateMatrixWorld(true);
 const camera=new OrthographicFollowCamera(1200/850),viewport={left:0,top:0,width:1200,height:850};const goal=cinemaScreenPose(cloth,camera.camera,viewport).goal;camera.setContextGoal(goal);
 for(let i=0;i<120;i++)camera.update({x:-348,y:116,z:-700},1/60);
 const pose=cinemaScreenPose(cloth,camera.camera,viewport),[a,b,c]=pose.corners;
 expect(b.x).toBeGreaterThan(a.x);expect(c.y).toBeGreaterThan(a.y);expect(Math.hypot(c.x-a.x,c.y-a.y)).toBeGreaterThan(200);for(const p of pose.corners){expect(p.x).toBeGreaterThan(0);expect(p.x).toBeLessThan(1200);expect(p.y).toBeGreaterThan(0);expect(p.y).toBeLessThan(850);}
 cloth.geometry.dispose();cloth.material.dispose();
});
