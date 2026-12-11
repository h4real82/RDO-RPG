import {expect,it} from 'vitest';
import {throwProfile} from './ThrowProfile';
it('ties strength to windup, follow-through and flight rather than just a displayed number',()=>{const light=throwProfile(10),strong=throwProfile(100);expect(strong.pull).toBeGreaterThan(light.pull*3);expect(strong.follow).toBeGreaterThan(light.follow*3);expect(strong.flight).toBeLessThan(light.flight);expect(strong.drop).toBeLessThan(light.drop);expect(strong.scale).toBeGreaterThan(light.scale);});
it('bounds malformed strength values and keeps every profile finite',()=>{for(const power of [NaN,Infinity,-20,0,50,200]){const p=throwProfile(power);expect(p.power).toBeGreaterThanOrEqual(10);expect(p.power).toBeLessThanOrEqual(100);expect(Object.values(p).every(Number.isFinite)).toBe(true);}});
