import { describe, expect, it } from 'vitest';
import { DEFAULT_VALENTINE_START_POINT, findValentineStartPoint } from './ValentineStartPoints';

describe('Valentine start point catalog', () => {
  it('only resolves registered IDs and preserves the existing default', () => {
    expect(findValentineStartPoint('station-road')?.position).toEqual({ x: -199.9033, z: -651.4024 });
    expect(findValentineStartPoint('invalid-spawn')).toBeUndefined();
    expect(findValentineStartPoint(undefined)).toBeUndefined();
    expect(DEFAULT_VALENTINE_START_POINT.id).toBe('main-street');
    expect(DEFAULT_VALENTINE_START_POINT.position).toEqual({ x: -310.1441, z: -788.7001 });
  });
});
