import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { accountRuntime } from '../accounts/AccountRuntime';
import { ServerTelemetry } from './ServerTelemetry';
import { EXPECTED_ROOM_TYPES, projectServiceHealthForRole, readServiceHealth } from './ServiceHealth';

test('ServiceHealth probes SVC1-SVC6 and redacts admin projection', async () => {
  const prevDb = process.env.DATABASE_URL;
  process.env.DATABASE_URL = 'memory';
  const accounts = accountRuntime();
  if (prevDb === undefined) delete process.env.DATABASE_URL;
  else process.env.DATABASE_URL = prevDb;

  const tempRoot = await mkdtemp(join(tmpdir(), 'rdo70-svchealth-'));
  try {
    await accounts.ready;
    await accounts.db!.query(
      `insert into public.ad_campaigns (name, placement, ad_media_url, status, impressions_count, clicks_count)
       values ('Saloon Promo', 'saloon_table', 'https://example.test/ad.png', 'active', 42, 7)`
    );

    await mkdir(join(tempRoot, 'infra'), { recursive: true });
    await mkdir(join(tempRoot, 'data/runtime'), { recursive: true });
    const samplePayload = Buffer.from('{"pois":[]}');
    const sampleHash = createHash('sha256').update(samplePayload).digest('hex');
    await writeFile(join(tempRoot, 'data/runtime/sample.json'), samplePayload);
    await writeFile(join(tempRoot, 'infra/valentine-runtime.sha256'), `${sampleHash}  data/runtime/sample.json\n`);

    const telemetry = new ServerTelemetry();
    telemetry.recordMailAttempt('account', true);
    telemetry.recordMailAttempt('staging_invite', false);

    const full = await readServiceHealth({
      db: accounts.db!,
      telemetry,
      repoRoot: tempRoot,
      env: {
        PUBLIC_ORIGIN: 'https://staging.rdo-rpg.de',
        RDO_DASHBOARD_ORIGIN: 'https://dashboard-staging.rdo-rpg.de',
        RDO_STAGING_INVITE_KEY: 'a'.repeat(44),
        RDO_STAGING_COOKIE_KEY: 'b'.repeat(44),
        DISCORD_CLIENT_ID: '123456789012345678',
        DISCORD_CLIENT_SECRET: 'secret-value',
        DISCORD_BOT_TOKEN: 'bot-token',
        RDO_MAIL_API_KEY: 're_test_key',
        RDO_MAIL_FROM: 'noreply@rdo-rpg.de',
        RDO_EMAIL_AUTH_REQUIRED: '1',
      } as NodeJS.ProcessEnv,
      registeredRoomTypes: () => [...EXPECTED_ROOM_TYPES],
      activeTicketCount: () => 2,
      probeHttp: async () => 200,
      probeTls: async () => ({ validTo: new Date(Date.now() + 30 * 86_400_000).toISOString(), daysRemaining: 30 }),
    });

    assert.equal(full.roleScope, 'owner');
    assert.equal(full.svc1Edge.status, 'reachable');
    assert.equal(full.svc1Edge.tlsDaysRemaining, 30);
    assert.equal(full.svc1Edge.publicOrigin.origin, 'https://staging.rdo-rpg.de');
    assert.equal(full.svc2Matchmaker.status, 'reachable');
    assert.equal(full.svc2Matchmaker.missingRoomTypes.length, 0);
    assert.equal(full.svc3Discord.status, 'configured');
    assert.equal(full.svc3Discord.activeActivityTickets, 2);
    assert.equal(full.svc4Mail.status, 'configured');
    assert.equal(full.svc4Mail.sentCount, 1);
    assert.equal(full.svc4Mail.failedCount, 1);
    assert.equal(full.svc5Runtime.status, 'ok');
    assert.equal(full.svc5Runtime.verifiedFiles, 1);
    assert.equal(full.svc6Ads.status, 'reachable');
    assert.equal(full.svc6Ads.totalCampaigns, 1);
    assert.deepEqual(full.svc6Ads.activePlacements, ['saloon_table']);

    const adminView = projectServiceHealthForRole(full, 'admin');
    assert.equal(adminView.roleScope, 'admin');
    assert.equal(adminView.svc1Edge.publicOrigin.origin, null);
    assert.equal(adminView.svc1Edge.dashboardOrigin.origin, null);
    assert.equal(adminView.svc1Edge.stagingGate.activeInvites, null);
    assert.equal(adminView.svc5Runtime.manifestPath, null);
    assert.deepEqual(adminView.svc6Ads, { status: 'reachable' });

    await writeFile(join(tempRoot, 'data/runtime/sample.json'), Buffer.from('tampered'));
    const mismatchSnap = await readServiceHealth({
      db: accounts.db!,
      telemetry,
      repoRoot: tempRoot,
      env: {} as NodeJS.ProcessEnv,
      probeHttp: async () => 200,
      probeTls: async () => null,
    });
    assert.equal(mismatchSnap.svc5Runtime.status, 'mismatch');
    assert.equal(mismatchSnap.svc5Runtime.mismatchFiles, 1);
    telemetry.close();
  } finally {
    await accounts.close?.();
    await rm(tempRoot, { recursive: true, force: true });
  }
});
