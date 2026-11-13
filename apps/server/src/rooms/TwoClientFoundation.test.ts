import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import express from 'express';
import { Server } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { WorldRoom } from './WorldRoom';
import { RoomMessage, PLAYER_WALK_SPEED, TICK_INTERVAL_MS } from '@rdo-rpg/shared';

const requireClient = createRequire(path.resolve(__dirname, '../../../client/package.json'));
const { Client: ColyseusClient } = requireClient('colyseus.js');

test('two clients join world_room, sync 20Hz authoritative state, exchange moves and chat', async () => {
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
  const clientFactory = () => new ColyseusClient(`ws://127.0.0.1:${port}`);

  const wait = (ms: number) => new Promise((res) => setTimeout(res, ms));

  try {
    // 1. Connect Client 1 (Arthur)
    const client1 = clientFactory();
    const room1 = await client1.joinOrCreate('world_room', {
      username: 'ArthurMorgan',
      discordId: 'discord_arthur_1899'
    });

    const deadline1 = Date.now() + 4000;
    while (!room1.state.players.get(room1.sessionId)) {
      if (Date.now() > deadline1) throw new Error('Timeout waiting for Arthur player state');
      await wait(25);
    }

    // 2. Connect Client 2 (John)
    const client2 = clientFactory();
    const room2 = await client2.joinOrCreate('world_room', {
      username: 'JohnMarston',
      discordId: 'discord_john_1899'
    });

    const deadline2 = Date.now() + 4000;
    while (!room2.state.players.get(room2.sessionId)) {
      if (Date.now() > deadline2) throw new Error('Timeout waiting for John player state');
      await wait(25);
    }

    // 3. Verify two distinct players in room state
    assert.notEqual(room1.sessionId, room2.sessionId, 'Session IDs must be distinct');
    const deadlineSync = Date.now() + 4000;
    while (room1.state.players.size < 2 || room2.state.players.size < 2) {
      if (Date.now() > deadlineSync) throw new Error('Timeout waiting for cross-client sync');
      await wait(25);
    }

    assert.equal(room1.state.players.size, 2);
    assert.equal(room2.state.players.size, 2);

    const p1InRoom2 = room2.state.players.get(room1.sessionId);
    const p2InRoom1 = room1.state.players.get(room2.sessionId);
    assert.ok(p1InRoom2, 'Client 2 must observe Client 1');
    assert.ok(p2InRoom1, 'Client 1 must observe Client 2');
    assert.equal(p1InRoom2.username, 'ArthurMorgan');
    assert.equal(p2InRoom1.username, 'JohnMarston');
    assert.equal(p1InRoom2.discordId, 'discord_arthur_1899');
    assert.equal(p2InRoom1.discordId, 'discord_john_1899');

    // 4. Verify 20Hz continuous server tick
    const tick1 = room1.state.tick;
    await wait(150); // ~3 ticks
    const tick2 = room1.state.tick;
    assert.ok(tick2 > tick1, 'Server simulation loop must advance tick counter continuously');

    // 5. Authoritative movement synchronization
    const initialX = p1InRoom2.position.x;
    const initialY = p1InRoom2.position.y;
    const moveStep = (PLAYER_WALK_SPEED * (TICK_INTERVAL_MS / 1000)) + 2;

    room1.send(RoomMessage.MOVE, {
      x: initialX + moveStep,
      y: initialY,
      vx: 1,
      vy: 0,
      heading: 0,
      isMoving: true
    });

    const deadlineMove = Date.now() + 3000;
    while (room2.state.players.get(room1.sessionId)?.position.x === initialX) {
      if (Date.now() > deadlineMove) throw new Error('Timeout waiting for movement broadcast');
      await wait(25);
    }

    const updatedP1 = room2.state.players.get(room1.sessionId);
    assert.equal(updatedP1?.position.x, initialX + moveStep, 'Client 2 must observe Client 1 position change');

    // 6. Chat messaging exchange between clients
    const receivedChat: any[] = [];
    room2.onMessage(RoomMessage.CHAT, (message: any) => {
      receivedChat.push(message);
    });

    room1.send(RoomMessage.CHAT, {
      message: 'Outlaws for life, John.'
    });

    const deadlineChat = Date.now() + 3000;
    while (!receivedChat.some((m) => m.message?.includes('Outlaws for life'))) {
      if (Date.now() > deadlineChat) throw new Error('Timeout waiting for chat message');
      await wait(25);
    }

    const foundChat = receivedChat.find((m) => m.message?.includes('Outlaws for life'));
    assert.equal(foundChat.sender, 'ArthurMorgan');

    // 7. Clean departure
    await room1.leave();
    await wait(100);

    const deadlineLeave = Date.now() + 3000;
    while (room2.state.players.has(room1.sessionId)) {
      if (Date.now() > deadlineLeave) throw new Error('Timeout waiting for departure sync');
      await wait(25);
    }
    assert.equal(room2.state.players.size, 1, 'Room state must reflect departure');

    await room2.leave();
  } finally {
    await server.gracefullyShutdown(false);
    httpServer.close();
  }
});
