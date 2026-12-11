import { describe, expect, it, vi } from 'vitest';
import { sampleNpcPatrol, TACTICAL_NPC_PATROLS } from '@rdo-rpg/shared';
import type { PlayerPairPose, TacticalDelta, TacticalSnapshot } from '@rdo-rpg/shared';
import { TacticalSessionStore, tacticalPlayerPin, tacticalGeometryKey } from './TacticalSessionStore';

const scope = { mapId: 'valentine', roomId: 'a', profileRevisionId: 'shared-revision' };
const pulse = { kind: 'event' as const, id: 'bell', eventKind: 'town-state' as const, visibility: 'room' as const,
  anchorRef: { kind: 'poi' as const, poiId: 'station' }, startsAtMs: 90, expiresAtMs: 120 };
const snapshot = (seq = 0): TacticalSnapshot => ({
  version: 1, scope, serverTimeMs: 100,
  streams: { npcs: { seq: 0, entries: [] }, activities: { seq, entries: [pulse] } },
});
const delta = (seq: number, patch: TacticalDelta['patch']): TacticalDelta => ({
  version: 1, scope, stream: 'activities', seq, serverTimeMs: 101, patch,
});
const pose: PlayerPairPose = {
  player: { x: 4, y: 5, z: 6, yaw: .4 },
  mount: { x: 14, y: 15, z: 16, yaw: 1.4, speed: 0, phase: 0 },
  mountState: 'standing', seatBlend: 0,
};

describe('tactical session state', () => {
  it('uses the same reader for solo and room play, with a live figure position and heading', () => {
    let local = tacticalPlayerPin('me', pose.player, pose.mountState);
    const store = new TacticalSessionStore(() => local, () => []);
    store.begin({ ...scope, roomId: 'local:1' }, undefined);
    expect(store.read().players).toEqual([{ id: 'me', local: true, x: 4, y: 5, z: 6, heading: .4, mountState: 'standing' }]);
    local = tacticalPlayerPin('me', { ...pose.player, x: 7, yaw: -.7 }, 'riding');
    expect(store.read().players[0]).toMatchObject({ x: 7, heading: -.7, mountState: 'riding' });
    store.leave();
    expect(store.read()).toMatchObject({ status: 'unbound', players: [] });
  });

  it('applies one snapshot then ordered upserts and removals, ignoring duplicates', () => {
    const store = new TacticalSessionStore(() => undefined, () => []);
    const request = vi.fn();
    const gen = store.begin(scope, request);
    expect(store.read().status).toBe('refreshing');
    store.snapshot(gen, snapshot());
    store.delta(gen, delta(1, { op: 'upsert', entry: { ...pulse, expiresAtMs: 150 } }));
    store.delta(gen, delta(1, { op: 'remove', id: pulse.id }));
    expect(store.read().streams?.activities).toMatchObject({ seq: 1, serverTimeMs: 101, entries: [{ expiresAtMs: 150 }] });
    store.delta(gen, delta(2, { op: 'remove', id: pulse.id }));
    expect(store.read().streams?.activities.entries).toEqual([]);
    expect(request).not.toHaveBeenCalled();
  });

  it('refreshes on a gap once, hides dynamics, and rejects late callbacks across reconnect, leave and room switch', () => {
    const peer = tacticalPlayerPin('peer', pose.player, 'riding');
    const store = new TacticalSessionStore(() => undefined, () => [peer]);
    const request = vi.fn();
    const first = store.begin(scope, request);
    store.snapshot(first, snapshot());
    expect(store.read().players).toEqual([{ ...peer, local: false }]);
    store.delta(first, delta(2, { op: 'remove', id: pulse.id }));
    store.delta(first, delta(3, { op: 'remove', id: pulse.id }));
    expect(store.read()).toMatchObject({ status: 'refreshing', players: [] });
    expect(store.read().streams).toBeUndefined();
    expect(request).toHaveBeenCalledOnce();
    store.snapshot(first, snapshot(3));
    store.suspend();
    store.snapshot(first, snapshot());
    expect(store.read()).toMatchObject({ status: 'refreshing', players: [] });
    const reconnect = store.begin(scope, request);
    store.snapshot(reconnect, snapshot(7));
    store.delta(first, delta(8, { op: 'remove', id: pulse.id }));
    expect(store.read().streams?.activities.entries).toHaveLength(1);
    store.leave();
    const moved = { ...scope, roomId: 'b' };
    const second = store.begin(moved, request);
    store.snapshot(second, snapshot(8));
    expect(store.read().status).toBe('refreshing');
    store.snapshot(second, { ...snapshot(), scope: moved });
    expect(store.read()).toMatchObject({ scope: moved, status: 'ready', generation: second });
    expect(second).toBeGreaterThan(reconnect);
  });

  it('keys geometry by digest and publications independently of the room and profile revision', () => {
    expect(tacticalGeometryKey('sha', { scene: '3', saloon: '2' }))
      .toBe(tacticalGeometryKey('sha', { saloon: '2', scene: '3' }));
    expect(tacticalGeometryKey('sha', { saloon: '1' })).not.toBe(tacticalGeometryKey('sha', { saloon: '2' }));
    expect(tacticalGeometryKey('sha2', {})).not.toBe(tacticalGeometryKey('sha', {}));
  });

  it('scopes NPC definitions to the snapshot and advances their room clock across delayed deltas', () => {
    let localTime = 200;
    const route = TACTICAL_NPC_PATROLS[0];
    const track = sampleNpcPatrol(route, 50, 100);
    const store = new TacticalSessionStore(() => undefined, () => [], () => localTime);
    const gen = store.begin(scope, vi.fn());
    const message = snapshot();
    message.streams.npcs.entries = [track];
    message.npcRoutes = [route];
    store.snapshot(gen, message);
    expect(store.readNpcSource()).toEqual({ routes: [route], tracks: [track], serverTimeMs: 100 });
    localTime = 250;
    store.delta(gen, { version: 1, scope, serverTimeMs: 105, stream: 'npcs', seq: 1,
      patch: { op: 'remove', id: route.npcId } });
    expect(store.readNpcSource()).toEqual({ routes: [route], tracks: [], serverTimeMs: 150 });
    store.suspend();
    expect(store.readNpcSource()).toBeUndefined();
    const rejoin = store.begin(scope, vi.fn());
    store.snapshot(rejoin, { ...message, npcRoutes: [{ ...route, version: route.version + 1 }] });
    expect(store.readNpcSource()).toBeUndefined();
  });
});
