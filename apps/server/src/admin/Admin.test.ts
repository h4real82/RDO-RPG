import { AccountError } from '../accounts/AccountStore';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import express from 'express';
import { hashPassword, verifyPassword } from '../accounts/ScryptAuth.js';
import { AdminStore, detectCycle, findCyclePath, AdminError } from './AdminStore.js';
import { LiveOpsTelemetry } from './LiveOpsTelemetry.js';
import { createAdminRouter } from './AdminHttp.js';
import { PGlite } from '@electric-sql/pglite';
import { migrateAccounts } from '../accounts/AccountMigrations.js';
import { AccountStore } from '../accounts/AccountStore.js';
import { seedInitialOwner } from '../accounts/InitialOwnerSeed.js';
import type { Database } from '../accounts/AccountStore.js';

test('ScryptAuth hashes and verifies passwords securely', async () => {
  const password = 'CorrectHorseBatteryStaple1899!';
  const hash = await hashPassword(password);

  assert.ok(hash.startsWith('scrypt:'), 'Hash must start with scrypt:');
  const parts = hash.split(':');
  assert.equal(parts.length, 3, 'Hash must contain 3 parts: scrypt, salt, derivedKey');

  const valid = await verifyPassword(password, hash);
  assert.equal(valid, true, 'Correct password must verify successfully');

  const wrong = await verifyPassword('WrongPassword123!', hash);
  assert.equal(wrong, false, 'Wrong password must fail verification');

  const malformed = await verifyPassword(password, 'invalid-hash-string');
  assert.equal(malformed, false, 'Malformed hash must fail verification');
});

test('AdminStore detectCycle accurately identifies cycles in node graphs', () => {
  // Acyclic DAG: Node 1 -> Node 2 -> Node 3
  const acyclic = [
    { id: 'n1', connections: [{ targetNodeId: 'n2' }] },
    { id: 'n2', connections: [{ targetNodeId: 'n3' }] },
    { id: 'n3', connections: [] }
  ];
  assert.equal(detectCycle(acyclic), false, 'Linear DAG must not have a cycle');

  // Forking acyclic DAG: Node 1 -> Node 2, Node 1 -> Node 3, Node 2 -> Node 4, Node 3 -> Node 4
  const diamond = [
    { id: 'n1', connections: [{ targetNodeId: 'n2' }, { targetNodeId: 'n3' }] },
    { id: 'n2', connections: [{ targetNodeId: 'n4' }] },
    { id: 'n3', connections: [{ targetNodeId: 'n4' }] },
    { id: 'n4', connections: [] }
  ];
  assert.equal(detectCycle(diamond), false, 'Diamond DAG must not have a cycle');

  // Cyclic graph: Node 1 -> Node 2 -> Node 3 -> Node 1
  const cyclic = [
    { id: 'n1', connections: [{ targetNodeId: 'n2' }] },
    { id: 'n2', connections: [{ targetNodeId: 'n3' }] },
    { id: 'n3', connections: [{ targetNodeId: 'n1' }] }
  ];
  assert.equal(detectCycle(cyclic), true, 'Circular graph must be detected');

  // Self-cycle: Node 1 -> Node 1
  const selfCycle = [
    { id: 'n1', connections: [{ targetNodeId: 'n1' }] }
  ];
  assert.equal(detectCycle(selfCycle), true, 'Self-referencing node must be detected as cycle');
});

test('AdminStore rejects saving logic nodes with circular dependencies', async () => {
  const dummyDb: Database = {
    query: async () => ({ rows: [] }),
    transaction: async (fn) => fn(dummyDb)
  };
  const store = new AdminStore(dummyDb);

  const cyclicNodes: any[] = [
    { id: 'n1', graphId: 'test_graph', nodeType: 'trigger', title: 'Start', implementationStatus: 'implemented', config: {}, connections: [{ targetNodeId: 'n2' }] },
    { id: 'n2', graphId: 'test_graph', nodeType: 'action', title: 'Step 2', implementationStatus: 'implemented', config: {}, connections: [{ targetNodeId: 'n1' }] }
  ];

  await assert.rejects(
    async () => {
      await store.saveLogicNodes('test_graph', cyclicNodes);
    },
    (err: any) => {
      assert.ok(err instanceof AdminError);
      assert.equal(err.code, 'circular_dependency_detected');
      assert.equal(err.status, 400);
      return true;
    }
  );
});

test('AdminStore getServerMetrics returns 20Hz target and live memory stats', () => {
  const dummyDb: Database = {
    query: async () => ({ rows: [] }),
    transaction: async (fn) => fn(dummyDb)
  };
  const store = new AdminStore(dummyDb);
  const metrics = store.getServerMetrics();

  assert.equal(metrics.targetTickRateHz, 20);
  assert.ok(metrics.memory.heapUsedMb > 0);
  assert.ok(metrics.uptimeSeconds >= 0);
  assert.ok(Array.isArray(metrics.activeRooms));
  assert.ok(metrics.activeRooms.some(r => r.roomId === 'world_room'));
});

test('AdminStore asset manager methods: listAssets, getAsset, and offline fallbacks', async () => {
  const dummyDb: Database = {
    query: async (queryText: string) => {
      if (queryText.includes('select count(*)')) {
        return { rows: [{ count: 0 }] };
      }
      return { rows: [] };
    },
    transaction: async (fn) => fn(dummyDb)
  };
  const store = new AdminStore(dummyDb);

  const assets = await store.listAssets();
  assert.ok(Array.isArray(assets));
  assert.ok(assets.length > 0, 'Should fall back to default assets when DB is offline or empty');

  const bedAsset = await store.getAsset('prop_hotel_bed_double');
  assert.ok(bedAsset, 'Should retrieve asset by slug');
  assert.equal(bedAsset?.category, 'furniture_rooms');
  assert.equal(bedAsset?.lodClass, 'high');
  assert.ok(bedAsset?.vertexCount && bedAsset.vertexCount > 0);
  assert.ok(bedAsset?.polyCount && bedAsset.polyCount > 0);

  const missing = await store.getAsset('non_existent_asset_xyz');
  assert.equal(missing, null);
});

test('AdminStore asset manager patchAsset merges and updates properties', async () => {
  const dummyDb: Database = {
    query: async (queryText: string) => {
      return { rows: [] };
    },
    transaction: async (fn) => fn(dummyDb)
  };
  const store = new AdminStore(dummyDb);

  const patched = await store.patchAsset('prop_hotel_bed_double', {
    name: 'Patched Bed Name',
    tags: ['hotel', 'patched'],
    status: 'in_review'
  });

  assert.equal(patched.name, 'Patched Bed Name');
  assert.deepEqual(patched.tags, ['hotel', 'patched']);
  assert.equal(patched.status, 'in_review');
});

test('findCyclePath returns exact circular sequence when cycle exists', () => {
  const nodes = [
    { id: 'node_a', connections: [{ targetNodeId: 'node_b' }] },
    { id: 'node_b', connections: [{ targetNodeId: 'node_c' }] },
    { id: 'node_c', connections: [{ targetNodeId: 'node_a' }] }
  ];

  const cycle = findCyclePath(nodes);
  assert.ok(cycle !== null, 'Cycle must be detected');
  assert.deepEqual(cycle, ['node_a', 'node_b', 'node_c', 'node_a']);

  const acyclic = [
    { id: 'node_a', connections: [{ targetNodeId: 'node_b' }] },
    { id: 'node_b', connections: [] }
  ];
  assert.equal(findCyclePath(acyclic), null);
});

test('AdminStore logic objects: list, get, and patch property ranges & situational states', async () => {
  const dummyDb: Database = {
    query: async () => ({ rows: [] }),
    transaction: async (fn) => fn(dummyDb)
  };
  const store = new AdminStore(dummyDb);

  const objects = await store.getGameObjects();
  assert.ok(objects.length >= 4, 'Should load default game objects');

  const bed = await store.getGameObject('obj-hotel-bed');
  assert.ok(bed, 'Must find hotel bed object');
  assert.equal(bed?.assetId, 'prop_hotel_bed_double');

  const comfortProp = bed?.properties.find(p => p.key === 'comfort_rating');
  assert.ok(comfortProp, 'Comfort property must exist');
  assert.equal(comfortProp?.min, 0);
  assert.equal(comfortProp?.max, 100);
  assert.ok(comfortProp?.triggers.some(t => t.event === 'onMax'));

  const situationalProp = bed?.properties.find(p => p.isSituational === true);
  assert.ok(situationalProp, 'Situational property must exist');
  assert.equal(situationalProp?.isInactive, true, 'Situational property should be inactive by default outside context');

  // Patch bounds and situational state
  const updated = await store.patchGameObject('obj-hotel-bed', {
    properties: bed!.properties.map(p =>
      p.key === 'comfort_rating' ? { ...p, min: 10, max: 95 } : p
    )
  });
  const updatedComfort = updated.properties.find(p => p.key === 'comfort_rating');
  assert.equal(updatedComfort?.min, 10);
  assert.equal(updatedComfort?.max, 95);
});

test('AdminStore NPC spawn matrix: retrieves configs with Special Functions, Preferences, Scenes, and Special Scenes', async () => {
  const dummyDb: Database = {
    query: async () => ({ rows: [] }),
    transaction: async (fn) => fn(dummyDb)
  };
  const store = new AdminStore(dummyDb);

  const spawns = await store.getNpcSpawns();
  assert.ok(spawns.length >= 3, 'Must have default NPC spawn configs');

  const sheriff = spawns.find(s => s.npcKey === 'npc_sheriff_malloy');
  assert.ok(sheriff, 'Sheriff Curtis Malloy must exist in matrix');
  assert.equal(sheriff?.spawnType, 'schedule');
  assert.equal(sheriff?.implementationStatus, 'implemented');

  // Verify dedicated sections: Special Functions, Preferences, Scenes, Special Scenes
  assert.ok(Array.isArray(sheriff?.specialFunctions), 'Special Functions must be an array');
  assert.ok(sheriff!.specialFunctions.length >= 2);
  assert.ok(sheriff!.specialFunctions.some(f => f.name.includes('Bounty Claim')));

  assert.ok(sheriff?.preferences, 'Preferences must exist');
  assert.equal(sheriff?.preferences.combatStyle, 'defensive');
  assert.ok(sheriff?.preferences.preferredLocations.includes("Sheriff's Office"));

  assert.ok(Array.isArray(sheriff?.scenes), 'Scenes must be an array');
  assert.ok(sheriff!.scenes.some(s => s.name.includes('Morning Cell Inspection')));

  assert.ok(Array.isArray(sheriff?.specialScenes), 'Special Scenes must be an array');
  assert.ok(sheriff!.specialScenes.some(s => s.cinematicKey === 'cin_bank_heist_climax'));
});

test('AdminStore snapshots: create snapshot and restore', async () => {
  const dummyDb: Database = {
    query: async () => ({ rows: [] }),
    transaction: async (fn) => fn(dummyDb)
  };
  const store = new AdminStore(dummyDb);

  const initialNodes = await store.getLogicNodes('main_game_loop');
  assert.ok(initialNodes.length > 0);

  const snapshot = await store.createSnapshot('main_game_loop', 'v2.0-test-snapshot', {
    nodes: initialNodes
  });
  assert.equal(snapshot.versionTag, 'v2.0-test-snapshot');

  const restored = await store.restoreSnapshot('main_game_loop', 'v2.0-test-snapshot');
  assert.equal(restored.length, initialNodes.length);
});

test('AdminStore LiveOps: getServerMetrics returns V8 health, CPU, Colyseus room baselines', () => {
  const dummyDb: Database = {
    query: async () => ({ rows: [] }),
    transaction: async (fn) => fn(dummyDb)
  };
  const store = new AdminStore(dummyDb);
  const metrics = store.getServerMetrics();

  assert.equal(metrics.targetTickRateHz, 20);
  assert.equal(metrics.telemetrySource, 'unmeasured');
  assert.equal(metrics.actualTickRateHz, 0);
  assert.ok(typeof metrics.cpuPercent === 'number');
  assert.ok(metrics.memory.heapUsedMb > 0);
  assert.ok(metrics.memory.heapTotalMb >= metrics.memory.heapUsedMb);
  assert.ok(metrics.activeRooms.length >= 6);
  assert.equal(metrics.totalConnections, 0);

  const worldRoom = metrics.activeRooms.find(r => r.roomId === 'world_room');
  assert.ok(worldRoom, 'world_room baseline must be registered');
  assert.equal(worldRoom?.maxClients, 64);
  assert.equal(worldRoom?.status, 'ready');
});

test('LiveOpsTelemetry measures real 20Hz tick samples and aggregates Colyseus rooms', async () => {
  const telemetry = new LiveOpsTelemetry({
    queryRooms: async () => [
      { roomId: 'rm-world-1', name: 'world_room', clients: 3, maxClients: 64, locked: false, private: false },
      { roomId: 'rm-priv-1', name: 'private_session', clients: 2, maxClients: 8, locked: true, private: true }
    ],
    getLocalCcu: () => 5
  });

  telemetry.recordTickSample(1000);
  telemetry.recordTickSample(1050);
  telemetry.recordTickSample(1101);
  telemetry.recordTickSample(1150);

  const tick = telemetry.getTickStats();
  assert.equal(tick.telemetrySource, 'live');
  assert.ok(tick.actualTickRateHz >= 19.5 && tick.actualTickRateHz <= 20.5);
  assert.ok(tick.tickDriftMs <= 1.0);

  const { activeRooms, totalConnections } = await telemetry.collectRoomMetrics();
  assert.equal(totalConnections, 5);
  const worldInstance = activeRooms.find(r => r.roomId === 'rm-world-1');
  assert.ok(worldInstance);
  assert.equal(worldInstance.clientsCount, 3);
  assert.equal(worldInstance.status, 'online');

  const privInstance = activeRooms.find(r => r.roomId === 'rm-priv-1');
  assert.ok(privInstance);
  assert.equal(privInstance.status, 'locked');
  assert.equal(privInstance.private, true);
  assert.ok(activeRooms.some(r => r.roomName === 'horse_race' && r.status === 'ready'));
});

test('AdminStore LiveOps: list preview users and reject moderation of absent accounts', async () => {
  const dummyDb: Database = {
    query: async () => ({ rows: [] }),
    transaction: async (fn) => fn(dummyDb)
  };
  const store = new AdminStore(dummyDb);

  const users = await store.getGlobalUsers();
  assert.ok(users.length >= 5, 'Should load default global users');

  const owner = users.find(u => u.isOwner === true);
  assert.ok(owner, 'Must find owner user in directory');
  assert.equal(owner?.role, 'admin');

  // Search filter
  const searchResults = await store.getGlobalUsers('Arthur');
  assert.equal(searchResults.length, 1);
  assert.equal(searchResults[0].displayName, 'ArthurMorgan');

  await assert.rejects(() => store.updateUserRoleAndStatus('usr-player-004', {
    role: 'gamemaster',
    isMuted: true
  }), { code: 'account_not_found' });

});

test('AdminStore Ads-Management: services, placements, campaign CRUD, and budget tracking', async () => {
  const dummyDb: Database = {
    query: async () => ({ rows: [] }),
    transaction: async (fn) => fn(dummyDb)
  };
  const store = new AdminStore(dummyDb);

  // Services & Placements
  const services = store.getAdServices();
  assert.ok(services.length >= 3, 'Must have connected ad services');
  assert.ok(services.some(s => s.providerType === 'local_asset'));
  assert.ok(services.some(s => s.providerType === 'syndicate_network'));

  const placements = store.getAdPlacements();
  assert.ok(placements.length >= 4, 'Must have physical placements');
  assert.ok(placements.some(p => p.placementKind === 'billboard_wood'));
  assert.ok(placements.some(p => p.placementKind === 'cinema_lantern'));
  assert.ok(placements.some(p => p.placementKind === 'saloon_table'));
  assert.ok(placements.some(p => p.placementKind === 'wanted_board'));

  // Campaigns & Budget
  const campaigns = await store.getCampaigns();
  assert.ok(campaigns.length >= 4, 'Must have default campaigns');

  const summary = await store.getAdMetricsSummary();
  assert.ok(summary.totalCampaigns >= 4);
  assert.ok(summary.totalBudget > 0);
  assert.ok(summary.totalSpent > 0);
  assert.ok(summary.remainingBudget >= 0);
  assert.equal(summary.remainingBudget, summary.totalBudget - summary.totalSpent);
  assert.ok(summary.burnRatePct.includes('%'));
  assert.ok(summary.overallCtr.includes('%'));

  // Create new campaign
  const created = await store.upsertCampaign({
    name: 'New Valentine Saloon Beer Card',
    placement: 'saloon_table',
    targetLocation: 'smithfields_saloon',
    adMediaUrl: '/runtime/valentine/ads/saloon_beer.png',
    status: 'active',
    rotationWeight: 2,
    budgetTotal: 250,
    budgetSpent: 50
  });
  assert.ok(created.id);
  assert.equal(created.name, 'New Valentine Saloon Beer Card');

  // Patch campaign
  const patched = await store.patchCampaign(created.id, {
    budgetTotal: 400,
    budgetSpent: 100,
    status: 'paused'
  });
  assert.equal(patched.budgetTotal, 400);
  assert.equal(patched.budgetSpent, 100);
  assert.equal(patched.status, 'paused');

  // Delete campaign
  await store.deleteCampaign(created.id);
  const afterDelete = await store.getCampaign(created.id);
  assert.equal(afterDelete, null);
});

test('HTTP Admin RBAC & Owner Isolation: strictly blocks non-owners with 403 owner_required', async () => {
  const dummyDb: Database = {
    query: async () => ({ rows: [] }),
    transaction: async (fn) => fn(dummyDb)
  };
  const adminStore = new AdminStore(dummyDb);

  const tokenMap: Record<string, { accountId: string; role: any; isOwner: boolean; displayName: string }> = {
    'user-token-12345678901234567890123456789012': {
      accountId: 'acc-user',
      role: 'user',
      isOwner: false,
      displayName: 'Arthur'
    },
    'admin-token-1234567890123456789012345678901': {
      accountId: 'acc-admin',
      role: 'admin',
      isOwner: false,
      displayName: 'Malloy'
    },
    'owner-token-1234567890123456789012345678901': {
      accountId: 'acc-owner',
      role: 'admin',
      isOwner: true,
      displayName: 'Mongo Peter'
    }
  };

  const mockAccountStore: any = {
    db: dummyDb,
    profile: async (accountId: string) => {
      const found = Object.values(tokenMap).find(t => t.accountId === accountId);
      if (!found) return null;
      return {
        id: found.accountId,
        displayName: found.displayName,
        role: found.role,
        isOwner: found.isOwner
      };
    },
    revoke: async () => {}
  };

  const app = express();
  app.use(express.json());
  app.use('/api/admin', createAdminRouter({
    accountStore: mockAccountStore,
    adminStore,
    requireSession: async req => {
      const token = req.get('authorization')?.replace(/^Bearer /, '') ?? '';
      const account = tokenMap[token];
      if (!account) throw new AccountError('sign_in_required', 401);
      return {
        account_id: account.accountId, hash: '', recovery: false,
        profile: await mockAccountStore.profile(account.accountId),
      };
    }
  }));

  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const baseUrl = `http://127.0.0.1:${port}/api/admin`;

  try {
    // 1. Unauthenticated -> 401
    const unauthRes = await fetch(`${baseUrl}/live-ops/metrics`);
    assert.equal(unauthRes.status, 401);

    // 2. Regular User -> 403 admin_required
    const userRes = await fetch(`${baseUrl}/live-ops/metrics`, {
      headers: { Authorization: 'Bearer user-token-12345678901234567890123456789012' }
    });
    assert.equal(userRes.status, 403);
    const userJson = await userRes.json();
    assert.equal(userJson.error, 'admin_required');

    // 3. Standard Admin (non-owner) -> 403 owner_required on Live Ops & Ads
    const adminHeaders = { Authorization: 'Bearer admin-token-1234567890123456789012345678901' };

    // Standard Admin CAN access status, assets, logic
    const statusRes = await fetch(`${baseUrl}/status`, { headers: adminHeaders });
    assert.equal(statusRes.status, 200);
    const statusJson = await statusRes.json();
    assert.equal(statusJson.capabilities.liveOps, false);
    assert.equal(statusJson.capabilities.adsManager, false);

    // Standard Admin is BLOCKED on Live Ops metrics
    const adminLiveOpsRes = await fetch(`${baseUrl}/live-ops/metrics`, { headers: adminHeaders });
    assert.equal(adminLiveOpsRes.status, 403);
    const adminLiveOpsJson = await adminLiveOpsRes.json();
    assert.equal(adminLiveOpsJson.error, 'owner_required');

    // Standard Admin is BLOCKED on Live Ops users
    const adminUsersRes = await fetch(`${baseUrl}/live-ops/users`, { headers: adminHeaders });
    assert.equal(adminUsersRes.status, 403);

    // Standard Admin is BLOCKED on Ads services
    const adminAdsSrvRes = await fetch(`${baseUrl}/ads/services`, { headers: adminHeaders });
    assert.equal(adminAdsSrvRes.status, 403);

    // Standard Admin is BLOCKED on Ads campaigns
    const adminCampaignsRes = await fetch(`${baseUrl}/ads/campaigns`, { headers: adminHeaders });
    assert.equal(adminCampaignsRes.status, 403);

    // Standard Admin is BLOCKED on Ads metrics
    const adminAdsMetricsRes = await fetch(`${baseUrl}/ads/metrics`, { headers: adminHeaders });
    assert.equal(adminAdsMetricsRes.status, 403);

    // 4. Owner Admin -> Full Access (200 OK)
    const ownerHeaders = {
      Authorization: 'Bearer owner-token-1234567890123456789012345678901',
      'Content-Type': 'application/json'
    };

    const ownerLiveOpsRes = await fetch(`${baseUrl}/live-ops/metrics`, { headers: ownerHeaders });
    assert.equal(ownerLiveOpsRes.status, 200);
    const ownerLiveOpsJson = await ownerLiveOpsRes.json();
    assert.ok(ownerLiveOpsJson.metrics);
    assert.equal(ownerLiveOpsJson.metrics.targetTickRateHz, 20);

    const ownerUsersRes = await fetch(`${baseUrl}/live-ops/users`, { headers: ownerHeaders });
    assert.equal(ownerUsersRes.status, 200);
    const ownerUsersJson = await ownerUsersRes.json();
    assert.ok(Array.isArray(ownerUsersJson.users));

    // Owner checks ads services & campaigns
    const ownerAdsSrvRes = await fetch(`${baseUrl}/ads/services`, { headers: ownerHeaders });
    assert.equal(ownerAdsSrvRes.status, 200);
    const ownerAdsSrvJson = await ownerAdsSrvRes.json();
    assert.ok(Array.isArray(ownerAdsSrvJson.services));
    assert.ok(Array.isArray(ownerAdsSrvJson.placements));

    const ownerCampaignsRes = await fetch(`${baseUrl}/ads/campaigns`, { headers: ownerHeaders });
    assert.equal(ownerCampaignsRes.status, 200);

    const ownerAdsMetricsRes = await fetch(`${baseUrl}/ads/metrics`, { headers: ownerHeaders });
    assert.equal(ownerAdsMetricsRes.status, 200);
    const ownerAdsMetricsJson = await ownerAdsMetricsRes.json();
    assert.ok(ownerAdsMetricsJson.summary);
    assert.ok(ownerAdsMetricsJson.summary.totalBudget > 0);

    // Standard Admin is BLOCKED on audit logs and session maintenance
    const adminAuditRes = await fetch(`${baseUrl}/live-ops/audit-logs`, { headers: adminHeaders });
    assert.equal(adminAuditRes.status, 403);
    const adminPruneRes = await fetch(`${baseUrl}/live-ops/maintenance/prune-sessions`, {
      method: 'POST',
      headers: adminHeaders
    });
    assert.equal(adminPruneRes.status, 403);
  } finally {
    server.close();
  }
});

test('LiveOps DB integration: real PGlite metrics, user filtering, self-ban/last-owner guards, session pruning and persistent audit logs', async () => {
  const pg = new PGlite();
  const db: Database = {
    query: async (text: string, values?: unknown[]) => {
      if (!values || values.length === 0) {
        const res = await pg.exec(text);
        const last = Array.isArray(res) ? res[res.length - 1] : res;
        return { rows: last?.rows ?? [] };
      }
      const res = await pg.query(text, values as any[]);
      return { rows: res.rows };
    },
    transaction: async <T>(run: (tx: any) => Promise<T>): Promise<T> => {
      return pg.transaction(async (tx) => run({
        query: async (text: string, values?: unknown[]) => {
          if (!values || values.length === 0) {
            const res = await tx.exec(text);
            const last = Array.isArray(res) ? res[res.length - 1] : res;
            return { rows: last?.rows ?? [] };
          }
          const res = await tx.query(text, values as any[]);
          return { rows: res.rows };
        }
      }));
    }
  };

  try {
    await migrateAccounts(db);
    const accountStore = new AccountStore(db);
    const ownerSeed = await seedInitialOwner(db, 'OwnerSecretPassword123!');
    const player = await accountStore.registerNative({
      email: 'outlaw@valentine.test',
      displayName: 'DocHolliday',
      passwordHash: await hashPassword('DocPassword123!')
    });

    // Seed an active session and an expired session
    await db.query(
      `insert into public.app_sessions(token_hash, account_id, provider_cipher, persistent, expires_at, absolute_expires_at)
       values ('tok_active_1', $1, 'cipher', false, now() + interval '1 hour', now() + interval '12 hours'),
              ('tok_expired_1', $1, 'cipher', false, now() - interval '1 hour', now() + interval '12 hours')`,
      [player.id]
    );

    const telemetry = new LiveOpsTelemetry({
      queryRooms: async () => [
        { roomId: 'live-world-1', name: 'world_room', clients: 2, maxClients: 64, locked: false, private: false }
      ],
      getLocalCcu: () => 2
    });
    const adminStore = new AdminStore(db, telemetry);

    const app = express();
    app.use(express.json());
    app.use('/api/admin', createAdminRouter({
      accountStore,
      adminStore,
      requireSession: async () => ({
        account_id: ownerSeed.accountId,
        hash: '',
        recovery: false,
        profile: await accountStore.profile(ownerSeed.accountId)
      })
    }));

    const server = createServer(app);
    await new Promise<void>(resolve => server.listen(0, resolve));
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    const baseUrl = `http://127.0.0.1:${port}/api/admin`;

    try {
      // 1. Live metrics report DB status and live room count
      const metricsRes = await fetch(`${baseUrl}/live-ops/metrics`);
      assert.equal(metricsRes.status, 200);
      const { metrics } = await metricsRes.json();
      assert.equal(metrics.dbStatus.connected, true);
      assert.equal(metrics.dbStatus.registeredAccounts, 2);
      assert.equal(metrics.dbStatus.activeSessions, 1);
      assert.equal(metrics.totalConnections, 2);
      assert.ok(metrics.activeRooms.some((r: any) => r.roomId === 'live-world-1' && r.clientsCount === 2));

      // 2. Live users search returns [] (not fake DEFAULT_GLOBAL_USERS) on miss, and redacts tokenHash on hit
      const missRes = await fetch(`${baseUrl}/live-ops/users?search=ArthurMorgan`);
      assert.equal(missRes.status, 200);
      const missJson = await missRes.json();
      assert.deepEqual(missJson.users, []);
      assert.equal(missJson.total, 0);

      const hitRes = await fetch(`${baseUrl}/live-ops/users?search=DocHolliday`);
      assert.equal(hitRes.status, 200);
      const hitJson = await hitRes.json();
      assert.equal(hitJson.users.length, 1);
      assert.equal(hitJson.users[0].activeSession?.tokenHash, 'active');
      assert.equal(hitJson.users[0].activeSessionCount, 1);

      // 3. Cannot ban self or demote last owner
      const selfBanRes = await fetch(`${baseUrl}/live-ops/users/${ownerSeed.accountId}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-RDO-Request': '1' },
        body: JSON.stringify({ action: 'set_ban', isBanned: true })
      });
      assert.equal(selfBanRes.status, 400);
      assert.equal((await selfBanRes.json()).error, 'cannot_ban_self');

      const lastOwnerRes = await fetch(`${baseUrl}/live-ops/users/${ownerSeed.accountId}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-RDO-Request': '1' },
        body: JSON.stringify({ action: 'update_role', isOwner: false })
      });
      assert.equal(lastOwnerRes.status, 409);
      assert.equal((await lastOwnerRes.json()).error, 'last_owner_required');

      // 4. Mute + Ban player -> revokes session & records persistent audit trail with beforeState
      const muteRes = await fetch(`${baseUrl}/live-ops/users/${player.id}/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-RDO-Request': '1' },
        body: JSON.stringify({ action: 'set_mute', isMuted: true })
      });
      assert.equal(muteRes.status, 200);

      // 5. Prune expired sessions
      const pruneRes = await fetch(`${baseUrl}/live-ops/maintenance/prune-sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-RDO-Request': '1' }
      });
      assert.equal(pruneRes.status, 200);
      const pruneJson = await pruneRes.json();
      assert.equal(pruneJson.prunedSessions, 1);

      // 6. Audit logs endpoint returns persisted entries with actorDisplayName and before/after state
      const auditRes = await fetch(`${baseUrl}/live-ops/audit-logs?toolSource=live_ops`);
      assert.equal(auditRes.status, 200);
      const auditJson = await auditRes.json();
      assert.ok(auditJson.logs.length >= 2);
      assert.equal(auditJson.logs[0].actorDisplayName, 'h4real82');
      assert.ok(auditJson.logs.some((l: any) => l.action === 'user_moderation:set_mute' && l.beforeState?.isMuted === false));
      assert.ok(auditJson.logs.some((l: any) => l.action === 'prune_expired_auth_state'));
    } finally {
      server.close();
    }
  } finally {
    await pg.close();
  }
});
