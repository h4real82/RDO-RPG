import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { HorseRaceRoom } from './HorseRaceRoom.js';

function createMockClient(sessionId: string) {
  const sentMessages: { type: string; data?: any }[] = [];
  return {
    sessionId,
    send: (type: string, data?: any) => {
      sentMessages.push({ type, data });
    },
    enqueueRaw: (data: any) => {},
    raw: (data: any) => {},
    leave: () => {},
    sentMessages,
  } as any;
}

describe('HorseRaceRoom Server Authority', () => {
  it('prevents forward movement before countdown finishes (Start vor Countdown verhindert)', () => {
    const room = new HorseRaceRoom();
    room.onCreate({ totalLaps: 1, skipSimulationInterval: true });

    const client = createMockClient('client-1');
    room.onJoin(client, { username: 'Outlaw' });

    const rider = room.state.participants.get('client-1')!;
    const initialZ = rider.z;

    // Phase is 'waiting'
    assert.strictEqual(room.state.phase, 'waiting');

    // Attempt to move before race starts
    (room as any).onMessageHandlers.update_position(client, {
      x: rider.x,
      y: rider.y,
      z: rider.z + 10,
      heading: 0,
      speed: 15
    });

    // Position must remain unchanged
    assert.strictEqual(rider.z, initialZ);
    assert.strictEqual(rider.speed, 0);

    room.onDispose();
  });

  it('rejects checkpoint skipping and out-of-order passage claims', () => {
    const room = new HorseRaceRoom();
    room.onCreate({ totalLaps: 1, skipSimulationInterval: true });

    const client = createMockClient('client-1');
    room.onJoin(client, { username: 'Outlaw' });

    // Manually start race
    room.state.phase = 'racing';
    room.state.raceStartTimeServerMs = Date.now() - 5000;

    const rider = room.state.participants.get('client-1')!;
    assert.strictEqual(rider.currentGate, 0);

    // Client attempts to claim Gate 5 directly (skipping Gates 1, 2, 3, 4)
    (room as any).onMessageHandlers.checkpoint_pass(client, { gateIndex: 5 });

    // Claim must be rejected, gate remains 0
    assert.strictEqual(rider.currentGate, 0);
    const warning = client.sentMessages.find((m: any) => m.type === 'race_warning');
    assert.ok(warning, 'Expected race_warning for skipped checkpoint');
    assert.strictEqual(warning.data.reason, 'CHECKPOINT_SKIPPED');

    room.onDispose();
  });

  it('detects teleportation and applies +5s penalty with safe recovery', () => {
    const room = new HorseRaceRoom();
    room.onCreate({ totalLaps: 1, skipSimulationInterval: true });

    const client = createMockClient('client-1');
    room.clients.push(client);
    room.onJoin(client, { username: 'Outlaw' });

    room.state.phase = 'racing';
    room.state.raceStartTimeServerMs = Date.now() - 5000;

    const rider = room.state.participants.get('client-1')!;
    const initialZ = rider.z;

    // Teleport jump > 15 meters
    (room as any).onMessageHandlers.update_position(client, {
      x: rider.x,
      y: rider.y,
      z: rider.z + 50, // 50m jump!
      heading: 0,
      speed: 20
    });

    // Must trigger penalty and recovery
    assert.strictEqual(rider.penaltySeconds, 5);
    const recovered = client.sentMessages.find((m: any) => m.type === 'rider_recovered');
    assert.ok(recovered, 'Expected rider_recovered message');
    assert.strictEqual(recovered.data.penaltySeconds, 5);

    room.onDispose();
  });

  it('calculates server-authoritative finish time and ignores client time', () => {
    const room = new HorseRaceRoom();
    room.onCreate({ totalLaps: 1, skipSimulationInterval: true });

    const client = createMockClient('client-1');
    room.clients.push(client);
    room.onJoin(client, { username: 'Outlaw' });

    room.state.phase = 'racing';
    const serverStart = Date.now() - 45000; // 45 seconds ago
    room.state.raceStartTimeServerMs = serverStart;

    const rider = room.state.participants.get('client-1')!;
    rider.currentGate = room.state.totalGates - 1; // 23
    rider.penaltySeconds = 5; // Has 5s penalty

    // Position rider close to the final gate 24 (% 24 = 0)
    const targetGate = (room as any).gates[0];
    rider.x = targetGate.x;
    rider.z = targetGate.z;

    // Pass the final gate (24)
    (room as any).onMessageHandlers.checkpoint_pass(client, { gateIndex: room.state.totalGates });

    assert.strictEqual(rider.isFinished, true);
    assert.strictEqual(rider.currentGate, room.state.totalGates);
    // Finish time must be around 45s + 5s = 50s (50000ms), strictly server-computed
    assert.ok(rider.finishTimeMs >= 49000 && rider.finishTimeMs <= 55000);

    const finishMsg = client.sentMessages.find((m: any) => m.type === 'race_finished');
    assert.ok(finishMsg, 'Expected race_finished message');
    assert.strictEqual(finishMsg.data.finishTimeMs, rider.finishTimeMs);
    assert.strictEqual(finishMsg.data.rank, 1);

    room.onDispose();
  });

  it('handles two clients, disconnect, and deterministic tie ranking (Zeitgleichheit)', () => {
    const room = new HorseRaceRoom();
    room.onCreate({ totalLaps: 1, skipSimulationInterval: true });

    const clientA = createMockClient('client-A');
    const clientB = createMockClient('client-B');
    const clientC = createMockClient('client-C');

    room.onJoin(clientA, { username: 'Rider A' });
    room.onJoin(clientB, { username: 'Rider B' });
    room.onJoin(clientC, { username: 'Rider C' });

    room.state.phase = 'racing';
    room.state.raceStartTimeServerMs = Date.now();

    const riderA = room.state.participants.get('client-A')!;
    const riderB = room.state.participants.get('client-B')!;
    const riderC = room.state.participants.get('client-C')!;

    // 1. Client C disconnects mid-race
    room.onLeave(clientC);
    assert.strictEqual(riderC.isDisconnected, true);
    assert.strictEqual(room.state.phase, 'racing', 'Race must continue for remaining clients');

    // 2. Both Rider A and Rider B finish with exact same millisecond time (Zeitgleichheit)
    room.finishRider(riderA, 62500);
    room.finishRider(riderB, 62500);

    // Both must be tied at rank 1!
    assert.strictEqual(riderA.rank, 1);
    assert.strictEqual(riderB.rank, 1);
    assert.strictEqual(riderA.finishTimeMs, riderB.finishTimeMs);

    // Race should now be marked completed as all participants either finished or disconnected
    assert.strictEqual(room.state.phase, 'finished');

    room.onDispose();
  });
});
