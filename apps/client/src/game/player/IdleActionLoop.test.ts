import { describe, expect, it, vi } from 'vitest';
import { IdleActionLoop } from './IdleActionLoop';

const rule = { action: 'event', minimum: 2, extraWait: 0, duration: 1, marker: .6 } as const;

describe('idle action loop', () => {
  it('requires uninterrupted idle time and cancels before the animation marker', () => {
    const fire = vi.fn();
    const loop = new IdleActionLoop([rule], () => 0, () => 'first', fire);
    expect(loop.update(1.8, true)).toBeUndefined();
    expect(loop.update(.5, false)).toBeUndefined();
    expect(loop.update(1.9, true)).toBeUndefined();
    expect(loop.update(.1, true)?.action).toBe('event');
    expect(loop.update(.5, true)?.progress).toBeCloseTo(.5);
    expect(loop.update(.1, false)).toBeUndefined();
    expect(loop.pose?.influence).toBeGreaterThan(0);
    expect(loop.pose?.influence).toBeLessThan(1);
    loop.update(.1, false);
    expect(loop.pose).toBeUndefined();
    expect(fire).not.toHaveBeenCalled();
  });

  it('emits the selected marker once, including when a frame crosses its exact time', () => {
    const fire = vi.fn();
    const loop = new IdleActionLoop([rule], () => 0, () => 'unique', fire);
    loop.update(2, true);
    loop.update(.8, true);
    loop.update(.1, true);
    loop.update(.2, true);
    expect(fire).toHaveBeenCalledOnce();
    expect(fire).toHaveBeenCalledWith({ action: 'event', id: 'unique' });
  });
});
