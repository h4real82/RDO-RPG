import { AccountError } from '../accounts/AccountStore';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import express from 'express';
import { hashPassword, verifyPassword } from '../accounts/ScryptAuth.js';
import { AdminStore, detectCycle, findCyclePath, AdminError } from './AdminStore.js';
import { createAdminRouter } from './AdminHttp.js';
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

test('AdminStore Dashboard: getServerMetrics returns V8 health, CPU, Colyseus room statistics', () => {
  const dummyDb: Database = {
    query: async () => ({ rows: [] }),
    transaction: async (fn) => fn(dummyDb)
  };
  const store = new AdminStore(dummyDb);
  const metrics = store.getServerMetrics();

  assert.equal(metrics.targetTickRateHz, 20);
  assert.equal(metrics.actualTickRateHz, 20.0);
  assert.ok(typeof metrics.cpuPercent === 'number');
  assert.ok(metrics.memory.heapUsedMb > 0);
  assert.ok(metrics.memory.heapTotalMb >= metrics.memory.heapUsedMb);
  assert.ok(metrics.activeRooms.length >= 4);

  const worldRoom = metrics.activeRooms.find(r => r.roomId === 'world_room');
  assert.ok(worldRoom, 'world_room must be active');
  assert.equal(worldRoom?.maxClients, 32);
  assert.ok(typeof worldRoom?.avgPingMs === 'number');
  assert.ok(typeof worldRoom?.errorRatePct === 'number');
});

test('AdminStore Dashboard: list preview users and reject moderation of absent accounts', async () => {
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

  assert.deepEqual(await store.getCampaigns(), []);
  assert.equal((await store.getAdMetricsSummary()).totalBudget, 0);
  const unavailable = new AdminStore({ ...dummyDb, query: async () => { throw new Error('offline'); } });
  await assert.rejects(() => unavailable.getCampaigns(), { code: 'ads_unavailable' });
  await assert.rejects(() => unavailable.getAdMetricsSummary(), { code: 'ads_unavailable' });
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
    const unauthRes = await fetch(`${baseUrl}/dashboard/metrics`);
    assert.equal(unauthRes.status, 401);

    // 2. Regular User -> 403 admin_required
    const userRes = await fetch(`${baseUrl}/dashboard/metrics`, {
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
    assert.equal(statusJson.capabilities.dashboard, false);
    assert.equal(statusJson.capabilities.adsManager, false);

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

    for (const [path, method] of [['metrics', 'GET'], ['users', 'GET'], ['users/example/action', 'POST']]) {
      const retired = await fetch(baseUrl + '/dashboard/' + path, { method, headers: ownerHeaders });
      assert.equal(retired.status, 404);
    }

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
    assert.equal(ownerAdsMetricsJson.summary.totalBudget, 0);
  } finally {
    server.close();
  }
});

test('AdminStore moderation guards, audit logs and auth state pruning', async () => {
  const ownerId = '11111111-1111-4111-8111-111111111111';
  const queries: string[] = [];
  const fakeDb: Database = {
    async query(sql: string) {
      queries.push(sql);
      if (sql.includes('count(*)::int as owners')) {
        return { rows: [{ owners: 0 }] };
      }
      if (sql.includes('delete from public.app_sessions')) {
        return { rows: [{ token_hash: 'expired-sess' }] };
      }
      if (sql.includes('delete from public.auth_tokens')) {
        return { rows: [{ token_hash: 'expired-tok' }] };
      }
      if (sql.includes('delete from public.discord_link_flows')) {
        return { rows: [{ state_hash: 'expired-flow' }] };
      }
      if (sql.includes('count(*)::int as total from public.admin_audit_logs')) {
        return { rows: [{ total: 1 }] };
      }
      if (sql.includes('from public.admin_audit_logs l')) {
        return {
          rows: [{
            id: 'log-1',
            actor_id: ownerId,
            actor_name: 'LoneOwner',
            tool_source: 'dashboard',
            action: 'prune_expired_auth_state',
            target_id: 'auth_state',
            before_state: null,
            after_state: { prunedSessions: 1, prunedTokens: 1, prunedFlows: 1 },
            created_at: '2026-12-26T18:00:00.000Z',
          }],
        };
      }
      return { rows: [] };
    },
    async transaction<T>(fn: (tx: Database) => Promise<T>): Promise<T> {
      return fn(fakeDb);
    },
  };

  const store = new AdminStore(fakeDb);

  await assert.rejects(
    () => store.updateUserRoleAndStatus(ownerId, { isBanned: true }, ownerId),
    (err: unknown) => err instanceof AdminError && err.code === 'cannot_ban_self' && err.status === 400
  );

  await assert.rejects(
    () => store.updateUserRoleAndStatus(ownerId, { isOwner: false }, ownerId),
    (err: unknown) => err instanceof AdminError && err.code === 'last_owner_required' && err.status === 409
  );

  const pruned = await store.pruneExpiredAuthState();
  assert.deepEqual(pruned, { prunedSessions: 1, prunedTokens: 1, prunedFlows: 1 });

  const logs = await store.getAuditLogs({ toolSource: 'dashboard', limit: 10, offset: 0 });
  assert.equal(logs.total, 1);
  assert.equal(logs.logs[0].actorName, 'LoneOwner');
  assert.equal(logs.logs[0].action, 'prune_expired_auth_state');
  assert.ok(queries.some(q => q.includes('l.tool_source = $1')));
});
