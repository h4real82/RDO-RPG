import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes } from 'node:crypto';
import { accountRuntime } from '../accounts/AccountRuntime';
import { hashPassword } from '../accounts/ScryptAuth';
import { ServerTelemetry } from './ServerTelemetry';
import { projectAppInsightsForRole, readAppInsights, resolveModerationReport } from './AppInsights';

test('AppInsights aggregates I1-I7, persists moderation reports, and enforces RBAC projections', async () => {
  const prevDb = process.env.DATABASE_URL;
  process.env.DATABASE_URL = 'memory';
  const accounts = accountRuntime();
  if (prevDb === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = prevDb;

  try {
    await accounts.ready;
    const owner = await accounts.store!.registerNative({
      email: 'insights-owner@example.test',
      displayName: 'Insights Owner',
      passwordHash: await hashPassword(randomBytes(16).toString('hex')),
    });
    await accounts.db!.query('update public.player_profiles set is_owner=true where account_id=$1', [owner.id]);

    const repRes = await accounts.db!.query(
      `insert into public.moderation_reports
         (room_id, reporter_session_id, reporter_username, target_session_id, target_username, reason, details)
       values ('world-1', 'sess-1', 'Arthur', 'sess-2', 'Micah', 'Griefing', 'Dynamite in saloon')
       returning id`
    );
    const reportId = String(repRes.rows[0].id);

    const telemetry = new ServerTelemetry();
    telemetry.registerRoom('world-1', 'world_room', () => 3, 20);
    telemetry.recordSingleplayerHeartbeat({ sessionId: 'sp-1', displayName: 'John', saveId: null });
    telemetry.recordChatRateLimit();
    telemetry.recordMatchEvent('horse_race', 'started');
    telemetry.recordMatchEvent('horse_race', 'completed');

    const full = await readAppInsights({
      db: accounts.db!,
      telemetry,
      matchMakerRooms: async () => [
        { roomId: 'world-1', name: 'world_room', clients: 3, maxClients: 24, locked: false },
      ],
    });

    assert.equal(full.roleScope, 'owner');
    assert.equal(full.i1Rooms.multiplayerRooms.length, 1);
    assert.equal(full.i1Rooms.multiplayerRooms[0].maxClients, 24);
    assert.equal(full.i1Rooms.singleplayerCount, 1);
    assert.equal(full.i4Economy?.singleplayerWallets, 1);
    assert.equal(full.i5Moderation.openReports, 1);
    assert.equal(full.i5Moderation.chatRateLimitsHit, 1);
    assert.equal(full.i5Moderation.reports[0].targetUsername, 'Micah');
    assert.equal(full.i6Minigames?.catalogCount, 18);
    assert.equal(full.i6Minigames?.matches.horse_race.completed, 1);
    assert.ok(full.i7CreatorAds?.ads !== null);

    const adminView = projectAppInsightsForRole(full, 'admin');
    assert.equal(adminView.roleScope, 'admin');
    assert.equal(adminView.i7CreatorAds?.ads, null);
    assert.ok(adminView.i2Auth !== null);

    const gmView = projectAppInsightsForRole(full, 'gamemaster');
    assert.equal(gmView.roleScope, 'gamemaster');
    assert.equal(gmView.i2Auth, null);
    assert.equal(gmView.i3LeasesSaves, null);
    assert.equal(gmView.i4Economy, null);
    assert.equal(gmView.i6Minigames, null);
    assert.equal(gmView.i7CreatorAds, null);
    assert.equal(gmView.i5Moderation.openReports, 1);

    await resolveModerationReport(accounts.db!, { account_id: owner.id } as any, reportId, 'resolved');
    const afterResolve = await readAppInsights({ db: accounts.db!, telemetry });
    assert.equal(afterResolve.i5Moderation.openReports, 0);
    assert.equal(afterResolve.i5Moderation.resolvedReports, 1);
    telemetry.close();
  } finally {
    await accounts.close?.();
  }
});
