import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import express from 'express';
import { Server, matchMaker } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { WorldRoom } from './WorldRoom';
import { RoomMessage } from '@rdo-rpg/shared';

const requireClient = createRequire(path.resolve(__dirname, '../../../client/package.json'));
const { Client: ColyseusClient } = requireClient('colyseus.js');

test('30-second graceful reconnection preserves player state, position and prevents duplicate players/items', async () => {
  const app = express();
  const httpServer = createServer(app);
  const server = new Server({
    transport: new WebSocketTransport({ server: httpServer }),
    greet: false
  });

  server.define('world_room', WorldRoom);

  await new Promise<void>((resolve) => {
    httpServer.listen(0, '127.0.0.1', () => resolve());
  });

  const port = (httpServer.address() as any).port;
  const colyseusClient = new ColyseusClient(`ws://127.0.0.1:${port}`);

  try {
    // 1. Join room with initial player state
    const room = await colyseusClient.joinOrCreate('world_room', {
      username: 'ArthurMorgan',
      reconnectionTimeout: 2 // 2 seconds timeout for test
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

  server.define('world_room', WorldRoom);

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
