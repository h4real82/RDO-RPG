import { describe, expect, it, vi } from 'vitest';
import type { RoutePlan } from './RoutePlanner';
import { RouteState, routeLabel, type RouteTarget } from './RouteState';

const start = { x: 0, y: 0, z: 0 }, middle = { x: 3, y: 4, z: 0 }, end = { x: 6, y: 8, z: 0 };
const target: RouteTarget = { kind: 'terrain', point: end, label: 'Geländeziel' };
const scope = { room: 'room', generation: 1, profile: 'profile', geometry: 'graph-version', ready: true };
const create = () => {
  const plan = vi.fn((): RoutePlan => ({ legs: [[start, middle], [middle, end]] }));
  const state = new RouteState(plan);
  state.update(scope, start, 0);
  state.select(target, start, 0);
  return { state, plan };
};

describe('RouteState', () => {
  it('publishes the next waypoint and remaining 3D length through arrival', () => {
    const { state } = create();
    expect(state.read()).toMatchObject({ status: 'active', waypoint: middle, remaining: 10 });
    state.update(scope, { x: 1.5, y: 2, z: 0 }, 100);
    expect(state.read().remaining).toBe(7.5);
    expect(routeLabel(state.read())).toContain('8 m');
    state.update(scope, middle, 200);
    expect(state.read()).toMatchObject({ waypoint: end, remaining: 5 });
    state.update(scope, end, 300);
    expect(state.read()).toMatchObject({ status: 'arrived', remaining: 0, legs: [] });
    state.clear();
    expect(state.read().status).toBe('idle');
  });

  it('suspends on disconnect, revalidates the same room and clears on a different room', () => {
    const { state, plan } = create();
    state.update({ ...scope, ready: false }, start, 100);
    expect(state.read()).toMatchObject({ status: 'waiting', legs: [] });
    plan.mockReturnValueOnce({ reason: 'floor' });
    state.update(scope, start, 200);
    expect(state.read().status).toBe('floor');
    expect(plan).toHaveBeenCalledTimes(2);
    state.update({ ...scope, room: 'other' }, start, 300);
    expect(state.read()).toEqual({ status: 'idle', legs: [] });
  });

  it('revalidates when a same-room reconnect happens between two samples', () => {
    const { state, plan } = create();
    plan.mockReturnValueOnce({ reason: 'unreachable' });
    state.update({ ...scope, generation: 2 }, start, 100);
    expect(plan).toHaveBeenCalledTimes(2);
    expect(state.read()).toMatchObject({ status: 'unreachable', legs: [] });
  });

  it('invalidates on version change and limits retries for missing data', () => {
    const { state, plan } = create();
    plan.mockReturnValue({ reason: 'missing' });
    const changed = { ...scope, geometry: 'new-version' };
    state.update(changed, start, 100);
    expect(state.read()).toMatchObject({ status: 'missing', legs: [] });
    for (let time = 200; time < 8000; time += 100) state.update(changed, start, time);
    expect(plan).toHaveBeenCalledTimes(5);
  });

  it('replans a missing route once world streaming advances even after blind retries are exhausted', () => {
    const { state, plan } = create();
    plan.mockReturnValue({ reason: 'missing' });
    const streaming = { ...scope, streamingRevision: 1 };
    state.update(scope, start, 0);
    state.select(target, start, 0);
    state.update(streaming, start, 100);
    for (let time = 200; time < 8000; time += 100) state.update(streaming, start, time);
    expect(state.read().status).toBe('missing');
    const callsBeforeChunkReady = plan.mock.calls.length;

    plan.mockReturnValue({ legs: [[start, middle], [middle, end]] });
    state.update({ ...streaming, streamingRevision: 2 }, start, 9000);
    expect(plan).toHaveBeenCalledTimes(callsBeforeChunkReady + 1);
    expect(state.read()).toMatchObject({ status: 'active', waypoint: middle, remaining: 10 });
  });

  it('hides a newly blocked route immediately and replans after the cooldown', () => {
    const { state, plan } = create();
    state.update(scope, start, 200, () => false);
    expect(state.read()).toMatchObject({ status: 'waiting', legs: [] });
    expect(plan).toHaveBeenCalledTimes(1);
    state.update(scope, start, 1200);
    expect(plan).toHaveBeenCalledTimes(2);
    expect(state.read().status).toBe('active');
  });
});
