import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { QuakeValentineRoom } from './QuakeValentineRoom.js';

function createMockClient(sessionId: string) {
  const sentMessages: { type: string; data?: any }[] = [];
  return {
    sessionId,
    send: (type: string, data?: any) => {
      sentMessages.push({ type, data });
    },
    enqueueRaw: () => {},
    raw: () => {},
    leave: () => {},
    sentMessages,
  } as any;
}

describe('QuakeValentineRoom Server Authority', () => {
  it('manages warmup -> countdown -> active -> fraglimit victory', () => {
    const room = new QuakeValentineRoom();
    room.onCreate({ fragLimit: 1, timeLimitSec: 600, skipSimulationInterval: true });
    room.autoDispose = false;

    const c1 = createMockClient('p1');
    const c2 = createMockClient('p2');
    room.onJoin(c1, { username: 'Wyatt' });
    room.onJoin(c2, { username: 'Doc' });

    assert.strictEqual(room.state.phase, 'QUEUE_WARMUP');
    assert.strictEqual(room.state.players.size, 2);

    (room as any).onMessageHandlers.qv_start_match(c1, {});
    assert.strictEqual(room.state.phase, 'COUNTDOWN');

    // Finish countdown manually via state for fast deterministic check
    room.state.phase = 'ACTIVE';
    (room as any).onMessageHandlers.qv_hit(c1, { victimId: 'p2', damage: 100, weaponId: 6 });

    assert.strictEqual(room.state.players.get('p1')?.frags, 1);
    assert.strictEqual(room.state.phase, 'POST_MATCH');
    assert.strictEqual(room.state.winnerName, 'Wyatt');

    room.onDispose();
  });
});
