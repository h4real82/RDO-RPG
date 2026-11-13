import {expect,it} from 'vitest';
import {RaceSimulation,makeCourse,parseRaceVariant} from './RaceSimulation';
import actualCourse from '../../../../../../data/reference/minigames/horse-race/course.json';
import * as raceView from './RaceView';
const points=Array.from({length:120},(_,i)=>({x:Math.sin(i/120*Math.PI*2)*45,y:0,z:Math.cos(i/120*Math.PI*2)*45}));
const variant=parseRaceVariant({mode:'time-trial',laps:1,rivals:0,halfWidth:4});
const input={throttle:1,steer:0,brake:false,gallop:false,drift:false,item:false};
const arcadeVariant=parseRaceVariant({mode:'arcade',laps:3,rivals:0,halfWidth:4});
const wallCourse=makeCourse([{x:0,y:0,z:0},{x:0,y:0,z:40},{x:0,y:0,z:80},{x:40,y:0,z:80},{x:80,y:0,z:80},{x:80,y:0,z:40},{x:80,y:0,z:0},{x:40,y:0,z:0}]);
function approachingWall(side:number,angle:number){const sim=new RaceSimulation(wallCourse,arcadeVariant),p=wallCourse.at(20);Object.assign(sim.player,{x:p.x+side*3.68,z:p.z,heading:p.heading+side*angle,speed:12,lastS:20,progress:20,gates:1});sim.phase='racing';return sim;}
it.each([-1,1])('glides along wall %s at a shallow angle and can steer away',side=>{
 const sim=approachingWall(side,.18);for(let i=0;i<120;i++)sim.step(input,1/60);
 expect(sim.player.progress).toBeGreaterThan(37);expect(sim.player.speed).toBeGreaterThan(9);expect(Math.abs(wallCourse.project(sim.player).lateral)).toBeLessThanOrEqual(4);
 for(let i=0;i<30;i++)sim.step({...input,steer:side},1/60);
 expect(Math.abs(wallCourse.project(sim.player).lateral)).toBeLessThan(3.4);
});
it('slows a frontal impact more than a shallow scrape',()=>{
 const glancing=approachingWall(1,.18),frontal=approachingWall(1,Math.PI/2);
 for(let i=0;i<60;i++){glancing.step(input,1/60);frontal.step(input,1/60);}
 expect(frontal.player.speed).toBeLessThan(glancing.player.speed*.5);
});
it('keeps wall response comparable at different simulation step sizes',()=>{
 const fine=approachingWall(1,.18),coarse=approachingWall(1,.18);
 for(let i=0;i<120;i++)fine.step(input,1/60);for(let i=0;i<60;i++)coarse.step(input,1/30);
 expect(Math.abs(fine.player.speed-coarse.player.speed)).toBeLessThan(1);
 expect(Math.abs(fine.player.progress-coarse.player.progress)).toBeLessThan(1);
});
it('does not spin in place when steering a stationary arcade horse',()=>{
 const sim=new RaceSimulation(wallCourse,arcadeVariant);sim.phase='racing';const heading=sim.player.heading;
 for(let i=0;i<60;i++)sim.step({...input,throttle:0,steer:1},1/60);
 expect(angleDistance(sim.player.heading,heading)).toBeLessThan(.001);
});
function angleDistance(a:number,b:number){return Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));}
it('gives a controlled arcade turn at racing speed',()=>{
 const sim=new RaceSimulation(wallCourse,arcadeVariant),p=wallCourse.at(20);Object.assign(sim.player,{...p,speed:12,lastS:20,progress:20,gates:1});sim.phase='racing';const heading=sim.player.heading;
 for(let i=0;i<30;i++)sim.step({...input,steer:1},1/60);
 expect(angleDistance(sim.player.heading,heading)).toBeGreaterThan(.3);expect(angleDistance(sim.player.heading,heading)).toBeLessThan(.65);
});
it.each([-1,1])('keeps arcade riders inside the course at boundary %s',side=>{
 const course=makeCourse(points),sim=new RaceSimulation(course,arcadeVariant),p=course.at(0);
 Object.assign(sim.player,{x:p.x+Math.cos(p.heading)*side*4.8,z:p.z-Math.sin(p.heading)*side*4.8,speed:2});sim.phase='racing';
 sim.step({...input,throttle:0},1/60);
 expect(Math.abs(course.project(sim.player).lateral)).toBeLessThanOrEqual(4);
});
it('gives a boost when an arcade rider crosses a dash pad',()=>{
 const course=makeCourse(points),sim=new RaceSimulation(course,arcadeVariant),pad=course.at(course.gateSpacing*.5);
 Object.assign(sim.player,{x:pad.x,y:pad.y,z:pad.z,heading:pad.heading,lastS:course.gateSpacing*.5,progress:course.gateSpacing*.5,speed:5});sim.phase='racing';
 sim.step(input,1/60);
 expect(sim.player.boost).toBeGreaterThan(0);
});
it.each([[1,1],[-1,-1]])('steers toward the camera-relative side for input %s', (steer, expectedSide)=>{
 const sim=new RaceSimulation(makeCourse(points),variant);sim.phase='racing';sim.player.speed=5;
 const {x,z,heading}=sim.player;
 sim.step({...input,steer},1/30);
 const screenRight=(sim.player.x-x)*-Math.cos(heading)+(sim.player.z-z)*Math.sin(heading);
 expect(screenRight*expectedSide).toBeGreaterThan(0);
});
it('points the horse asset toward the simulated forward axis',()=>{
 // The preserved horse-01 skeleton places the muzzle on negative X relative to its pelvis.
 const yaw=(raceView as unknown as {HORSE_MODEL_YAW:number}).HORSE_MODEL_YAW;
 const forwardZ=Math.sin(yaw); // Rotating source direction (-1, 0, 0) about Y.
 expect(forwardZ).toBeGreaterThan(.99);
});
it('requires a countdown; held throttle cannot move before the start',()=>{
 const s=new RaceSimulation(makeCourse(points),variant);const x=s.player.x;s.start();s.step(input,1/60);expect(s.phase).toBe('countdown');expect(s.player.x).toBe(x);expect(s.elapsed).toBe(0);
});
it('finishes only after physically traversing an ordered complete lap',()=>{
 const s=new RaceSimulation(makeCourse(points),variant);s.start();
 for(let i=0;i<60*75&&s.phase!=='finished';i++)s.step(s.pilot(s.player),1/60);
 expect(s.phase).toBe('finished');expect(s.player.gates).toBe(s.course.gateCount);expect(s.elapsed).toBeGreaterThan(12);
});
it('rejects remote jumps and does not award a skipped checkpoint',()=>{
 const s=new RaceSimulation(makeCourse(points),variant);s.start();for(let i=0;i<181;i++)s.step({...input,throttle:0},1/60);
 const far=s.course.at(s.course.length*.7);s.player.x=far.x;s.player.z=far.z;s.step(input,1/60);
 expect(s.player.gates).toBe(0);expect(s.player.penalty).toBeGreaterThan(0);
});
it('pause freezes race time and restart clears previous results and effects',()=>{
 const s=new RaceSimulation(makeCourse(points),variant);s.start();for(let i=0;i<250;i++)s.step(s.pilot(s.player),1/60);s.pause();const t=s.elapsed;s.step(input,.02);expect(s.elapsed).toBe(t);s.start();expect(s.elapsed).toBe(0);expect(s.player.gates).toBe(0);expect(s.player.boost).toBe(0);
});
it('time trial has no item economy; malformed variants fail safely',()=>{
 const s=new RaceSimulation(makeCourse(points),variant);expect(s.pickups).toHaveLength(0);expect(()=>parseRaceVariant({mode:'arcade',laps:-1})).toThrow();expect(()=>makeCourse([{x:0,y:0,z:0}])).toThrow();
});
it.each(['time-trial','arcade'] as const)('finishes the actual source-street adapted course in %s',mode=>{
 const s=new RaceSimulation(makeCourse(actualCourse.points),parseRaceVariant({mode,laps:mode==='arcade'?3:1,rivals:mode==='arcade'?3:0,halfWidth:4}));s.start();
 for(let i=0;i<60*240&&s.phase!=='finished';i++)s.step(s.pilot(s.player),1/60);
 expect(s.phase,JSON.stringify({progress:s.player.progress,gates:s.player.gates,penalty:s.player.penalty})).toBe('finished');expect(s.player.penalty).toBe(0);
});
it('can recover in the third lap without triggering repeated relocation penalties',()=>{
 const s=new RaceSimulation(makeCourse(points),parseRaceVariant({mode:'arcade',laps:3,rivals:0,halfWidth:4}));s.start();for(let i=0;i<181;i++)s.step(input,1/60);
 s.player.gates=s.course.gateCount*2+5;s.recover();const progress=s.player.progress;s.step({...input,throttle:0},1/60);expect(s.player.penalty).toBe(5);expect(s.player.progress).toBeCloseTo(progress,3);
});
it('recovers a missed ordered passage with a penalty instead of running forever',()=>{
 const s=new RaceSimulation(makeCourse(points),variant);s.start();for(let i=0;i<181;i++)s.step({...input,throttle:0},1/60);
 const distance=s.course.gateSpacing+9,p=s.course.at(distance);Object.assign(s.player,p,{progress:distance,lastS:distance});s.step({...input,throttle:0},1/60);
 expect(s.player.gates).toBe(0);expect(s.player.progress).toBeCloseTo(0);expect(s.player.penalty).toBe(5);expect(s.message).toMatch(/passage|tor/i);
});
