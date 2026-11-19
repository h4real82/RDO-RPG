import {expect,it} from 'vitest';
import {scorePoint,Leg301,SECTORS} from './StandardRules';
it('scores every sector from the same clockwise numbering used by the board',()=>{SECTORS.forEach((n,i)=>{const a=i*Math.PI/10;expect(scorePoint(Math.sin(a)*.5,Math.cos(a)*.5).points).toBe(n);expect(scorePoint(Math.sin(a)*.61,Math.cos(a)*.61).points).toBe(n*3);expect(scorePoint(Math.sin(a)*.98,Math.cos(a)*.98).points).toBe(n*2);});});
it('scores bulls, outer edge and misses',()=>{expect(scorePoint(0,0).points).toBe(50);expect(scorePoint(.06,0).points).toBe(25);expect(scorePoint(1.01,0).points).toBe(0);});
it('restores the whole visit on bust',()=>{const l=new Leg301(['Du']);l.remaining[0]=50;l.begin();l.hit(20);l.hit(40);expect(l.remaining[0]).toBe(50);expect(l.visitOver).toBe(true);expect(l.winner).toBe(null);});
it('allows single one and ends immediately on exact zero',()=>{const l=new Leg301(['Du']);l.remaining[0]=1;l.begin();l.hit(1);expect(l.winner).toBe(0);expect(l.hit(20)).toBe(false);});
it('counts misses and rotates after three darts',()=>{const l=new Leg301(['A','B']);l.hit(0);l.hit(0);l.hit(0);expect(l.visitOver).toBe(true);l.next();expect(l.active).toBe(1);expect(l.remaining).toEqual([301,301]);});

