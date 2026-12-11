import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import express from 'express';
import { Server, matchMaker } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { WorldRoom } from './WorldRoom';
import { RoomMessage, TACTICAL_REQUEST, TACTICAL_SNAPSHOT, type TacticalSnapshot } from '@rdo-rpg/shared';
import { PrivateSessionRoom } from './PrivateSessionRoom';

const requireClient = createRequire(path.resolve(__dirname, '../../../client/package.json'));
const { Client: ColyseusClient } = requireClient('colyseus.js');

test('a reconnecting tactical client keeps its scope, and a fresh room on the same revision starts empty', async () => {
  const httpServer = createServer(express());
  const server = new Server({ transport: new WebSocketTransport({ server: httpServer }), greet: false });
  class TacticalSessionRoom extends PrivateSessionRoom {
    protected override reconnectionTimeoutSeconds = 1;
    static loadProfileRevision = async () => ({
      id: 'same-profile', profileId: 'default', number: 1, baseRevision: 'test', configRevision: 'test', createdAt: '',
      content: { kind: 'base-only' as const, manifestUrl: '/manifest', manifestSha256: null, publishedRevisions: {} },
    });
  }
  server.define('private_session', TacticalSessionRoom);
  await new Promise<void>(resolve => httpServer.listen(0, '127.0.0.1', resolve));
  const address = httpServer.address();
  assert.ok(address && typeof address !== 'string');
  const client = new ColyseusClient(`ws://127.0.0.1:${address.port}`);
  const request = <T>(room: {
    onMessage(type: string, handler: (value: T) => void): () => void;
    send(type: string, body?: unknown): void;
  }, name: string, reply: string, body?: unknown): Promise<T> => new Promise((resolve, reject) => {
    const timer = setTimeout(() => { off(); reject(new Error(`Missing ${reply}`)); }, 2_000);
    const off = room.onMessage(reply, value => { clearTimeout(timer); off(); resolve(value); });
    room.send(name, body);
  });
  const create = async () => {
    const room = await client.create('private_session', { pairedJoin: true });
    room.onMessage('player_pairs', () => {});
    assert.deepEqual((await request<{ status: string }>(room, 'reserve_player_pair', 'player_pair_result',
      { characterId: 'cowboy-01', horseId: 'horse-01', characterColor: 'original' })).status, 'reserved');
    assert.deepEqual((await request<{ status: string }>(room, 'commit_player_pair', 'player_pair_result', {
      player: { x: -310, y: 115, z: -788 }, mount: { x: -308, y: 115, z: -788 },
      footprint: { halfWidth: .5, halfLength: 1, height: 2 },
    })).status, 'joined');
    return room;
  };
  try {
    const first = await create();
    const initial = await request<TacticalSnapshot>(first, TACTICAL_REQUEST, TACTICAL_SNAPSHOT);
    const room = await matchMaker.getRoomById(first.id);
    const allow = room.allowReconnection.bind(room);
    let enteredGrace!: () => void;
    const grace = new Promise<void>(resolve => { enteredGrace = resolve; });
    room.allowReconnection = (peer, seconds) => {
      const result = allow(peer, seconds);
      enteredGrace();
      return result;
    };
    const token = first.reconnectionToken;
    await first.leave(false);
    await grace;
    const reconnected = await client.reconnect(token);
    assert.equal(reconnected.sessionId, first.sessionId);
    assert.deepEqual((await request<TacticalSnapshot>(reconnected, TACTICAL_REQUEST, TACTICAL_SNAPSHOT)).scope, initial.scope);
    await reconnected.leave();

    const next = await create();
    const fresh = await request<TacticalSnapshot>(next, TACTICAL_REQUEST, TACTICAL_SNAPSHOT);
    assert.equal(fresh.scope.profileRevisionId, initial.scope.profileRevisionId);
    assert.notEqual(fresh.scope.roomId, initial.scope.roomId);
    assert.deepEqual(fresh.streams, { npcs: { seq: 0, entries: [] }, activities: { seq: 0, entries: [] } });
    await next.leave();
  } finally {
    await server.gracefullyShutdown(false);
    httpServer.close();
  }
});

test('graceful reconnection preserves player state, position and prevents duplicate players/items', async () => {
  const app = express();
  const httpServer = createServer(app);
  const server = new Server({
    transport: new WebSocketTransport({ server: httpServer }),
    greet: false
  });

  server.define('world_room', class extends WorldRoom { protected override reconnectionTimeoutSeconds = 1; });

  await new Promise<void>((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => resolve());
  });

  const port = (httpServer.address() as any).port;
  const colyseusClient = new ColyseusClient(`ws://127.0.0.1:${port}`);

  try {
    // 1. Join room with initial player state
    const room = await colyseusClient.joinOrCreate('world_room', {
      username: 'ArthurMorgan'
    });

    const sessionId = room.sessionId;
    const token = room.reconnectionToken;
    assert.ok(sessionId, 'Room must provide a valid sessionId');
    assert.ok(token, 'Room must provide a reconnectionToken');

    // Wait until local player exists in room state
    const wait = (ms: number) => new Promise((res) => setTimeout(res, ms));
    const deadline = Date.now() + 4000;
    while (!room.state.players.get(sessionId)) {
      if (Date.now() > deadline) throw new Error('Timeout waiting for player state');
      await wait(25);
    }

    const player = room.state.players.get(sessionId);
    assert.equal(player.username, 'ArthurMorgan');
    assert.equal(player.inventory.length, 1);
    assert.equal(player.inventory[0].quantity, 3);

    // 2. Simulate movement
    room.send(RoomMessage.MOVE, {
      x: player.position.x,
      y: player.position.y,
      vx: 0,
      vy: 0,
      heading: 0,
      isMoving: false
    });
    await wait(50);

    // 3. Simulate unexpected network loss (unconsented close)
    (room.connection.transport as any).ws.close(4001, 'Network dropped');
    await wait(100);

    // 4. Verify player is STILL retained on server during the reconnection grace period
    const serverRoom = (await matchMaker.getRoomById(room.id)) as any;
    assert.ok(serverRoom, 'Server room must still exist');
    const retainedPlayer = serverRoom.state.players.get(sessionId);
    assert.ok(retainedPlayer, 'Player must be retained in room state during graceful reconnection window');
    assert.equal(retainedPlayer.username, 'ArthurMorgan');
    assert.equal(serverRoom.state.players.size, 1, 'No duplicate players during disconnect window');

    // 5. Gracefully reconnect using reconnectionToken
    const reconnectedRoom = await colyseusClient.reconnect(token);
    assert.equal(reconnectedRoom.sessionId, sessionId, 'Session ID must match original session');
    assert.equal(reconnectedRoom.id, room.id, 'Room ID must match original room');

    const reconnectDeadline = Date.now() + 4000;
    while (!reconnectedRoom.state.players.get(sessionId)) {
      if (Date.now() > reconnectDeadline) throw new Error('Timeout waiting for reconnected state');
      await wait(25);
    }

    // 6. Verify player state, inventory, and stats are preserved without duplicates
    const reconnectedPlayer = reconnectedRoom.state.players.get(sessionId);
    assert.ok(reconnectedPlayer, 'Player state must exist after reconnection');
    assert.equal(reconnectedPlayer.username, 'ArthurMorgan');
    assert.equal(reconnectedPlayer.inventory.length, 1, 'Inventory must not be duplicated');
    assert.equal(reconnectedPlayer.inventory[0].quantity, 3, 'Inventory quantities must be intact');
    assert.equal(reconnectedRoom.state.players.size, 1, 'Exactly one player exists in room');

    // Clean leave
    await reconnectedRoom.leave();
  } finally {
    await server.gracefullyShutdown(false);
    httpServer.close();
  }
});

test('unconsented disconnect expires and cleans up player when reconnection window elapses', async () => {
  const app = express();
  const httpServer = createServer(app);
  const server = new Server({
    transport: new WebSocketTransport({ server: httpServer }),
    greet: false
  });

  server.define('world_room', class extends WorldRoom { protected override reconnectionTimeoutSeconds = 1; });

  await new Promise<void>((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => resolve());
  });

  const port = (httpServer.address() as any).port;
  const colyseusClient = new ColyseusClient(`ws://127.0.0.1:${port}`);

  try {
    const room = await colyseusClient.joinOrCreate('world_room', {
      username: 'JohnMarston',
      reconnectionTimeout: 1 // 1 second timeout
    });

    const sessionId = room.sessionId;
    const token = room.reconnectionToken;
    const wait = (ms: number) => new Promise((res) => setTimeout(res, ms));
    const deadline = Date.now() + 4000;
    while (!room.state.players.get(sessionId)) {
      if (Date.now() > deadline) throw new Error('Timeout waiting for player state');
      await wait(25);
    }

    const serverRoom = (await matchMaker.getRoomById(room.id)) as any;
    assert.ok(serverRoom, 'Server room must exist');
    assert.equal(serverRoom.state.players.size, 1);

    // Drop connection
    (room.connection.transport as any).ws.close(4001, 'Drop');

    // Wait 1.5s for reconnection window (1s) to expire
    await wait(1500);

    // Player must be deleted from server state
    assert.equal(serverRoom.state.players.get(sessionId), undefined, 'Player must be deleted after timeout');
    assert.equal(serverRoom.state.players.size, 0, 'Room must be empty after timeout expiration');

    // Attempting to reconnect with expired token must fail
    await assert.rejects(async () => {
      await colyseusClient.reconnect(token);
    }, 'Reconnection with expired token must reject');

  } finally {
    await server.gracefullyShutdown(false);
    httpServer.close();
  }
});

test('world replacement revokes a disconnected player token and preserves one host', async () => {
  const httpServer = createServer(express());
  const server = new Server({ transport: new WebSocketTransport({ server: httpServer }), greet: false });
  server.define('world_room', WorldRoom);
  await new Promise<void>(resolve => httpServer.listen(0, '127.0.0.1', resolve));
  const address = httpServer.address();
  assert.ok(address && typeof address !== 'string');
  const client = new ColyseusClient(`ws://127.0.0.1:${address.port}`);
  try {
    const first = await client.joinOrCreate('world_room', { discordId: 'test-identity' });
    const third = await client.joinById(first.id, { discordId: 'other-identity' });
    const token = first.reconnectionToken;
    const room = await matchMaker.getRoomById(first.id) as WorldRoom;
    const original = room.allowReconnection.bind(room);
    let resolveGrace!: (seconds: number | 'manual') => void;
    const grace = new Promise<number | 'manual'>(resolve => { resolveGrace = resolve; });
    room.allowReconnection = (peer, seconds) => {
      resolveGrace(seconds);
      return original(peer, seconds);
    };
    await first.leave(false);
    assert.equal(await grace, 30);
    const replacement = await client.joinById(third.id, { discordId: 'test-identity' });
    await assert.rejects(client.reconnect(token));
    assert.deepEqual([...room.state.players.keys()].sort(), [replacement.sessionId, third.sessionId].sort());
    assert.equal([...room.state.players.values()].filter(player => player.role === 'host').length, 1);
    assert.equal(room.state.hostSessionId, replacement.sessionId);
    await replacement.leave();
    await third.leave();
  } finally {
    await server.gracefullyShutdown(false);
    httpServer.close();
  }
});

test('production reconnect accepts at 29s and expires by 31s', {
  skip: process.env.RDO_REALTIME_RECONNECT !== '1',
  timeout: 40_000,
}, async () => {
  const httpServer = createServer(express());
  const server = new Server({ transport: new WebSocketTransport({ server: httpServer }), greet: false });
  server.define('world_room', WorldRoom);
  await new Promise<void>(resolve => httpServer.listen(0, '127.0.0.1', resolve));
  const address = httpServer.address();
  assert.ok(address && typeof address !== 'string');
  const client = new ColyseusClient(`ws://127.0.0.1:${address.port}`);
  try {
    const first = await client.joinOrCreate('world_room', { reconnectionTimeout: 1 });
    const second = await client.joinById(first.id);
    const room = await matchMaker.getRoomById(first.id) as WorldRoom;
    const original = room.allowReconnection.bind(room);
    const waiting = new Map<string, () => void>();
    room.allowReconnection = (peer, seconds) => {
      assert.equal(seconds, 30);
      const pending = original(peer, seconds);
      waiting.get(peer.sessionId)?.();
      return pending;
    };
    await Promise.all([first, second].map(async (peer, index) => {
      const grace = new Promise<void>(resolve => waiting.set(peer.sessionId, resolve));
      const token = peer.reconnectionToken;
      await peer.leave(false);
      await grace;
      await new Promise(resolve => setTimeout(resolve, index === 0 ? 29_000 : 31_000));
      if (index === 0) {
        const recovered = await client.reconnect(token);
        assert.equal(recovered.sessionId, peer.sessionId);
        await recovered.leave();
      } else {
        await assert.rejects(client.reconnect(token));
        assert.equal(room.state.players.has(peer.sessionId), false);
      }
    }));
  } finally {
    await server.gracefullyShutdown(false);
    httpServer.close();
  }
});
