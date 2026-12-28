import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { ServerTelemetry, TARGET_TICK_HZ, TARGET_TICK_MS } from './ServerTelemetry';

test('ServerTelemetry measures SRV1-SRV4 without guessed host fallbacks', async () => {
  const telemetry = new ServerTelemetry();
  const tempDir = mkdtempSync(join(tmpdir(), 'rdo-telemetry-'));
  const priorDb = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  try {
    telemetry.registerRoom('world-1', 'world_room', () => 3, TARGET_TICK_HZ);
    telemetry.registerRoom('priv-1', 'private_session', () => 2, null);
    for (const delta of [50, 50, 52, 48, 55]) {
      telemetry.recordRoomTick('world-1', delta);
    }

    telemetry.recordWsOpen();
    telemetry.recordWsOpen();
    telemetry.recordWsClose();
    telemetry.recordWsReconnect();

    telemetry.recordHttpResponse(200);
    telemetry.recordHttpResponse(404);
    telemetry.recordHttpResponse(429);
    telemetry.recordHttpResponse(503);

    const noDisk = await telemetry.snapshot(undefined);
    assert.equal(noDisk.host.disk, null);
    assert.equal(noDisk.host.ramBytes, null);
    assert.deepEqual(noDisk.host.containers, {
      server: null,
      client: null,
      caddy: null,
      dashboard: null,
    });

    const withDisk = await telemetry.snapshot(tempDir);
    assert.equal(withDisk.targetTickHz, TARGET_TICK_HZ);
    assert.equal(withDisk.targetTickMs, TARGET_TICK_MS);
    assert.equal(withDisk.process.nodeVersion, process.version);
    assert.ok(withDisk.process.heapUsedBytes > 0);
    assert.ok(withDisk.process.heapTotalBytes >= withDisk.process.heapUsedBytes);
    assert.ok(withDisk.process.rssBytes > 0);
    assert.ok(withDisk.process.externalBytes >= 0);

    assert.equal(withDisk.rooms.length, 2);
    const world = withDisk.rooms.find(r => r.roomId === 'world-1')!;
    assert.equal(world.clients, 3);
    assert.equal(world.targetHz, 20);
    assert.ok(world.tickRateHz !== null && Math.abs(world.tickRateHz - (1000 / 51)) < 0.01);
    assert.deepEqual(world.driftMs, { min: 0, avg: 1.8, max: 5, p95: 2 });

    const priv = withDisk.rooms.find(r => r.roomId === 'priv-1')!;
    assert.equal(priv.clients, 2);
    assert.equal(priv.targetHz, null);
    assert.equal(priv.tickRateHz, null);
    assert.equal(priv.driftMs, null);

    assert.equal(withDisk.host.disk?.status, 'ok');
    assert.ok((withDisk.host.disk?.totalBytes ?? 0) > 0);

    const missingDisk = await telemetry.snapshot(join(tempDir, 'missing-dir'));
    assert.equal(missingDisk.host.disk?.status, 'unreachable');

    assert.deepEqual(withDisk.network.ws, {
      openConnections: 1,
      disconnects: 1,
      reconnects: 1,
    });
    assert.deepEqual(withDisk.network.http, {
      totalRequests: 4,
      status4xx: 2,
      status5xx: 1,
      status429: 1,
      rate4xxPercent: 50,
      rate5xxPercent: 25,
    });

    telemetry.unregisterRoom('world-1');
    const afterDispose = await telemetry.snapshot();
    assert.equal(afterDispose.rooms.length, 1);

    telemetry.recordSingleplayerHeartbeat({ sessionId: '11111111-1111-1111-1111-111111111111', displayName: 'SoloA', state: 'playing' });
    telemetry.recordSingleplayerHeartbeat({ sessionId: '22222222-2222-2222-2222-222222222222', displayName: 'SoloB', state: 'paused' });
    const spSnap = await telemetry.snapshot();
    assert.equal(spSnap.singleplayer.length, 2);
    telemetry.removeSingleplayerSession('11111111-1111-1111-1111-111111111111');
    assert.equal(telemetry.singleplayerSessions().length, 1);
  } finally {
    telemetry.close();
    rmSync(tempDir, { recursive: true, force: true });
    if (priorDb === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = priorDb;
  }
});
