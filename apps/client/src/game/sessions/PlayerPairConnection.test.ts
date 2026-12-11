// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlayerPairConnection } from './PlayerPairConnection';

const transport = vi.hoisted(() => ({ open: vi.fn(), reconnect: vi.fn() }));
vi.mock('colyseus.js', () => ({
  Client: class { create = transport.open; reconnect = transport.reconnect; },
  ErrorCode: { MATCHMAKE_INVALID_ROOM_ID: 4212 },
  MatchMakeError: class extends Error {},
}));

function fakeRoom() {
  const messages = new Map<string, (value: unknown) => void>();
  const leaves = new Set<(code: number) => void>();
  const replies: Record<string, [string, unknown]> = {
    commit_player_pair: ['player_pair_result', { status: 'joined' }],
    request_player_pairs: ['player_pair_snapshot', []],
    request_mount_waste: ['mount_waste_snapshot', { objects: [] }],
  };
  return {
    id: 'admitted-room',
    sessionId: 'same-player', reconnectionToken: 'token',
    onLeave: Object.assign((fn: (code: number) => void) => leaves.add(fn), { remove: leaves.delete.bind(leaves) }),
    onMessage: (key: string, fn: (value: unknown) => void) => {
      messages.set(key, fn);
      return () => messages.delete(key);
    },
    send: vi.fn((key: string) => {
      const reply = replies[key];
      if (reply) messages.get(reply[0])?.(reply[1]);
    }),
    drop: (code: number) => { for (const fn of [...leaves]) fn(code); },
    leave: vi.fn(async () => {}),
  };
}

async function connect() {
  const original = fakeRoom();
  transport.open.mockResolvedValueOnce(original);
  const connection = await PlayerPairConnection.connect({ mode: 'multiplayer' }, new AbortController().signal);
  await connection.commit({ player: { x: 0, y: 0, z: 0 }, mount: { x: 2, y: 0, z: 0 },
    footprint: { halfWidth: .5, halfLength: 1, height: 2 } });
  const status = vi.fn();
  connection.observeConnection(status);
  return { original, connection, status };
}

afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe('private pair reconnect', () => {
  it('exposes an admitted transport only after commit and again after reconnect resynchronization', async () => {
    vi.useFakeTimers();
    const original = fakeRoom();
    transport.open.mockResolvedValueOnce(original);
    const connection = await PlayerPairConnection.connect({ mode: 'multiplayer' }, new AbortController().signal);
    const observe = vi.fn();
    connection.observeAdmittedRoom(observe);
    expect(observe.mock.calls).toEqual([[undefined, false]]);
    await connection.commit({ player: { x: 0, y: 0, z: 0 }, mount: { x: 2, y: 0, z: 0 },
      footprint: { halfWidth: .5, halfLength: 1, height: 2 } });
    expect(observe).toHaveBeenLastCalledWith(original, false);
    const next = fakeRoom();
    transport.reconnect.mockResolvedValueOnce(next);
    original.drop(4001);
    expect(observe).toHaveBeenLastCalledWith(undefined, true);
    await vi.advanceTimersByTimeAsync(0);
    expect(observe).toHaveBeenLastCalledWith(next, false);
    connection.dispose();
    expect(observe).toHaveBeenLastCalledWith(undefined, false);
  });

  it('runs one recovery and synchronizes both snapshots before reopening input', async () => {
    vi.useFakeTimers();
    const { original, connection, status } = await connect();
    const next = fakeRoom();
    transport.reconnect.mockResolvedValueOnce(next);
    const waste = vi.fn();
    connection.mountWaste.observe?.(waste);
    original.drop(4001);
    original.drop(4001);
    await vi.advanceTimersByTimeAsync(0);
    expect(transport.reconnect).toHaveBeenCalledTimes(1);
    expect(next.send.mock.calls.map(([name]) => name)).toEqual(['request_player_pairs', 'request_mount_waste']);
    expect(waste).toHaveBeenCalledTimes(1);
    expect(status.mock.calls).toEqual([['reconnecting'], ['connected']]);
    connection.dispose();
  });

  it.each([4000, 4002])('does not reconnect after terminal close %s', async code => {
    const { original, connection, status } = await connect();
    original.drop(code);
    expect(transport.reconnect).not.toHaveBeenCalled();
    expect(status.mock.calls).toEqual([['disconnected']]);
    connection.dispose();
  });

  it('recovers a second transient drop during snapshot synchronization', async () => {
    vi.useFakeTimers();
    const { original, connection, status } = await connect();
    const interrupted = fakeRoom();
    interrupted.reconnectionToken = 'next-token';
    interrupted.send.mockImplementation(() => {});
    const final = fakeRoom();
    transport.reconnect.mockResolvedValueOnce(interrupted).mockResolvedValueOnce(final);
    original.drop(4001);
    await vi.advanceTimersByTimeAsync(0);
    interrupted.drop(4001);
    await vi.advanceTimersByTimeAsync(0);
    expect(transport.reconnect.mock.calls).toEqual([['token'], ['next-token']]);
    expect(status.mock.calls).toEqual([['reconnecting'], ['connected']]);
    connection.dispose();
  });

  it('closes a recovered transport when the waste snapshot fails', async () => {
    vi.useFakeTimers();
    const { original, connection, status } = await connect();
    const next = fakeRoom();
    const send = next.send.getMockImplementation()!;
    next.send.mockImplementation(name => {
      if (name !== 'request_mount_waste') send(name);
    });
    connection.mountWaste.observe?.(vi.fn());
    transport.reconnect.mockResolvedValueOnce(next);
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      original.drop(4001);
      await vi.advanceTimersByTimeAsync(7500);
      expect(status.mock.calls).toEqual([['reconnecting'], ['disconnected']]);
      expect(next.leave).toHaveBeenCalledOnce();
    } finally {
      logged.mockRestore();
      connection.dispose();
    }
  });

  it('expires a pending transport at 25 seconds and closes late arrivals', async () => {
    vi.useFakeTimers();
    const { original, connection, status } = await connect();
    const next = fakeRoom();
    let resolve!: (room: typeof next) => void;
    transport.reconnect.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
    original.drop(4001);
    await vi.advanceTimersByTimeAsync(24_999);
    expect(status.mock.calls).toEqual([['reconnecting']]);
    await vi.advanceTimersByTimeAsync(1);
    expect(status.mock.calls).toEqual([['reconnecting'], ['disconnected']]);
    resolve(next);
    await vi.advanceTimersByTimeAsync(0);
    expect(next.leave).toHaveBeenCalledOnce();
    expect(next.send).not.toHaveBeenCalled();
    connection.dispose();
  });
});
