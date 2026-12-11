import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import express from 'express';
import { Server, matchMaker } from 'colyseus';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { WorldRoom } from './WorldRoom';
import { PrivateSessionRoom } from './PrivateSessionRoom';
import { RoomMessage, PLAYER_WALK_SPEED, TICK_INTERVAL_MS, type JoinedPlayerPair, type PlayerPairJoinResult, type SessionProfileRevision } from '@rdo-rpg/shared';
import { TACTICAL_REQUEST, TACTICAL_SNAPSHOT, TACTICAL_DELTA, tacticalEntryId, type TacticalDelta, type TacticalSnapshot } from '@rdo-rpg/shared';

const requireClient = createRequire(path.resolve(__dirname, '../../../client/package.json'));
const { Client: ColyseusClient } = requireClient('colyseus.js');

test('paired room pins the world and keeps live committed poses through a real transport reconnect', { timeout: 12000 }, async () => {
  const httpServer = createServer(express());
  const server = new Server({ transport: new WebSocketTransport({ server: httpServer }), greet: false });
  const revision = (id: string): SessionProfileRevision => ({
    id, profileId: id, number: 1, baseRevision: 'test', configRevision: 'test', createdAt: new Date().toISOString(),
    content: { kind: 'base-only', manifestUrl: '/manifest', manifestSha256: null, publishedRevisions: {} },
  });
  let current = revision('first-world');
  current.content.kind = 'configured-valentine';
  class TestPrivateSessionRoom extends PrivateSessionRoom {
    static loadProfileRevision = async () => current;

    publishBell(): void {
      const startsAtMs = Date.now();
      this.tactical?.publish('activities', { op: 'upsert', entry: { kind: 'event', id: 'bell', eventKind: 'town-state',
        anchorRef: { kind: 'poi', poiId: 'station' }, startsAtMs, expiresAtMs: startsAtMs + 60_000, visibility: 'room' } });
    }
  }
  server.define('private_session', TestPrivateSessionRoom);
  await new Promise<void>(resolve => httpServer.listen(0, '127.0.0.1', resolve));
  const address = httpServer.address();
  assert.ok(address && typeof address !== 'string');
  const host = new ColyseusClient(`ws://127.0.0.1:${address.port}/colyseus`);
  const guest = new ColyseusClient(`ws://127.0.0.1:${address.port}/colyseus`);
  const request = <T>(room: { onMessage(name: string, callback: (data: T) => void): () => void; send(name: string, body?: unknown): void },
    name: string, reply: string, body?: unknown): Promise<T> =>
    new Promise((resolve, reject) => {
      const timeout = setTimeout(() => { off(); reject(new Error(`Missing ${reply}`)); }, 2000);
      const off = room.onMessage(reply, data => { clearTimeout(timeout); off(); resolve(data); });
      room.send(name, body);
    });
  const spawn = (x: number) => ({
    player: { x, y: 115, z: -788 }, mount: { x: x + 2, y: 115, z: -788 },
    footprint: { halfWidth: .5, halfLength: 1, height: 2 },
  });
  try {
    const room = await host.create('private_session', { pairedJoin: true, capacity: 3 });
    room.onMessage('player_pairs', () => {});
    const pinned = current;
    current = revision('second-world');
    const inviteCode = await request<string>(room, 'request_pair_invite', 'pair_invite');
    let peer = await guest.joinById(room.id, { pairedJoin: true, inviteCode });
    const option = { characterId: 'cowboy-03', horseId: 'horse-03', characterColor: 'original' };
    peer.onMessage('player_pairs', () => {});
    assert.equal((await request<PlayerPairJoinResult>(peer, 'reserve_player_pair', 'player_pair_result', option)).status, 'reserved');
    await peer.leave();
    peer = await guest.joinById(room.id, { pairedJoin: true, inviteCode });
    peer.onMessage('player_pairs', () => {});
    const owner = peer.sessionId;
    const isolated = await guest.create('private_session', { pairedJoin: true });
    const pending = await guest.joinById(room.id, { pairedJoin: true, inviteCode });
    let leaked = 0;
    for (const name of [TACTICAL_SNAPSHOT, TACTICAL_DELTA, 'player_pairs', 'player_pair_pose']) {
      pending.onMessage(name, () => { leaked++; });
    }
    isolated.onMessage(TACTICAL_DELTA, () => { leaked++; });
    isolated.onMessage('player_pairs', () => {});
    pending.send(TACTICAL_REQUEST);
    for (const client of [room, peer]) assert.deepEqual(await request(client, 'request_pair_profile', 'pair_profile'), pinned);
    const competing = await Promise.all([room, peer].map(client =>
      request<PlayerPairJoinResult>(client, 'reserve_player_pair', 'player_pair_result', option)));
    assert.deepEqual(competing.map(result => result.status).sort(), ['conflict', 'reserved']);
    for (const [client, horseId, color, x] of [
      [room, 'horse-01', 'original', -310],
      [peer, 'horse-02', 'petrol', -317],
    ] as const) {
      assert.equal((await request<PlayerPairJoinResult>(client, 'reserve_player_pair', 'player_pair_result', {
        characterId: 'cowboy-01', horseId, characterColor: color,
      })).status, 'reserved');
      assert.equal((await request<PlayerPairJoinResult>(client, 'commit_player_pair', 'player_pair_result', spawn(x))).status, 'joined');
    }
    assert.equal((await request<PlayerPairJoinResult>(isolated, 'reserve_player_pair', 'player_pair_result', option)).status, 'reserved');
    assert.equal((await request<PlayerPairJoinResult>(isolated, 'commit_player_pair', 'player_pair_result', spawn(-310))).status, 'joined');
    const tactical = await Promise.all([room, peer, isolated].map(client => request<TacticalSnapshot>(client, TACTICAL_REQUEST, TACTICAL_SNAPSHOT)));
    assert.deepEqual(tactical.map(value => value.scope), [
      { mapId: 'valentine', roomId: room.id, profileRevisionId: pinned.id },
      { mapId: 'valentine', roomId: room.id, profileRevisionId: pinned.id },
      { mapId: 'valentine', roomId: isolated.id, profileRevisionId: current.id },
    ]);
    assert.ok(tactical.every(value => value.version === 1 && value.streams.activities.seq === 0));
    assert.ok(tactical[0].npcRoutes?.some(route => route.npcId === 'officer-miller'));
    assert.deepEqual(tactical[0].npcRoutes, tactical[1].npcRoutes);
    assert.ok(tactical.slice(0, 2).every(value => value.streams.npcs.entries.some(entry => 'npcId' in entry)));
    assert.deepEqual(tactical[2].streams.npcs.entries, []);
    const roomUpdates: TacticalDelta[] = [];
    for (const client of [room, peer]) client.onMessage(TACTICAL_DELTA, (update: TacticalDelta) => {
      if (update.stream === 'activities') roomUpdates.push(update);
    });
    const authoritative = await matchMaker.getRoomById(room.id) as TestPrivateSessionRoom;
    authoritative.publishBell();
    const mount = { ...spawn(-317).mount, yaw: .8, speed: 3, phase: .25 };
    const pose = { player: { x: mount.x, y: mount.y, z: mount.z, yaw: mount.yaw },
      mount, mountState: 'riding', seatBlend: 1 };
    let remotePose: unknown;
    room.onMessage('player_pair_pose', (next: unknown) => { remotePose = next; });
    peer.send('update_player_pair_pose', { ...pose, ownerId: room.sessionId });
    await delay(120);
    assert.deepEqual(remotePose, { ownerId: owner, pose });
    assert.equal(leaked, 0);
    assert.equal(roomUpdates.length, 2);
    assert.ok(roomUpdates.every(update => update.scope.roomId === room.id && update.seq === 1 && update.patch.op === 'upsert'));
    peer.send('update_player_pair_pose', { ...pose, mount: { ...mount, x: 10000 } });
    await delay(100);
    assert.deepEqual(remotePose, { ownerId: owner, pose });
    const locked = await request<{ isLocked: boolean }>(room, RoomMessage.LOCK_SESSION, 'session_lock_changed');
    assert.equal(locked.isLocked, true);
    const token = peer.reconnectionToken;
    await peer.leave(false);
    // The remote socket still has to process the close handshake.
    await delay(100);
    peer = await guest.reconnect(token);
    assert.equal(peer.sessionId, owner);
    const pairs = await request<JoinedPlayerPair[]>(peer, 'request_player_pairs', 'player_pair_snapshot');
    assert.deepEqual(pairs.map(pair => pair.horseId).sort(), ['horse-01', 'horse-02']);
    assert.deepEqual(pairs.find(pair => pair.ownerId === owner)?.pose, pose);
    assert.deepEqual(await request(peer, 'request_pair_profile', 'pair_profile'), pinned);
    const renewed = await request<TacticalSnapshot>(peer, TACTICAL_REQUEST, TACTICAL_SNAPSHOT);
    assert.equal(renewed.streams.activities.seq, 1);
    assert.deepEqual(renewed.scope, tactical[0].scope);
    assert.equal(tacticalEntryId(renewed.streams.activities.entries[0]), 'bell');
    const miller = (value: TacticalSnapshot) =>
      value.streams.npcs.entries.filter(entry => 'npcId' in entry).find(entry => entry.npcId === 'officer-miller');
    assert.ok(miller(renewed));
    assert.equal(miller(renewed)?.startedAtMs, miller(tactical[0])?.startedAtMs);
    await pending.leave();
    await isolated.leave();
    await peer.leave();
    const remaining = await request<JoinedPlayerPair[]>(room, 'request_player_pairs', 'player_pair_snapshot');
    assert.equal(remaining.length, 1);
    await room.leave();
    const next = await host.create('private_session', { pairedJoin: true });
    assert.deepEqual(await request(next, 'request_pair_profile', 'pair_profile'), current);
    await next.leave();
  } finally {
    await server.gracefullyShutdown(false);
    httpServer.close();
  }
});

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
    assert.equal(TICK_INTERVAL_MS, 50);
    const serverRoom = await matchMaker.getRoomById(room1.id) as WorldRoom;
    if (process.env.RDO_ROOM_BENCHMARK === '1') {
      const initialTick = serverRoom.state.tick;
      const start = performance.now();
      await delay(5_000);
      const hz = (serverRoom.state.tick - initialTick) * 1_000 / (performance.now() - start);
      console.log(`WorldRoom logical tick rate: ${hz.toFixed(2)} Hz`);
      assert.ok(hz >= 18 && hz <= 22);
    }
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
