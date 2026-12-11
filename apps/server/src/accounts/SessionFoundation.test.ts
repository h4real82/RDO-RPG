import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { AccountStore, type Database, type Db } from './AccountStore';
import { createAccountRouter, hashToken } from './AccountHttp';
import { ensureDatabaseSchema } from './InitialOwnerSeed';
import { SessionStore } from './SessionStore';

const legacyId = '00000000-0000-4000-8000-000000000101';
const authId = '00000000-0000-4000-8000-000000000102';
const characterId = '00000000-0000-4000-8000-000000000103';
const itemId = '00000000-0000-4000-8000-000000000104';
const validManifest = JSON.stringify({
  version: 1, world: 'valentine', placements: [{
    id: 'test-terrain', asset: 'models/test-terrain.glb', position: { x: 0, y: 0, z: 0 },
    rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 }, layer: 'terrain', chunkId: '0:0', lod: 0,
  }],
}, null, 2) + '\n';

function fixture(pglite: PGlite): Database {
  function adapter(connection: Pick<PGlite, 'query' | 'exec'>): Db {
    return {
      query: async (sql, args) => args?.length
        ? connection.query(sql, args)
        : (await connection.exec(sql)).at(-1) ?? { rows: [] },
    };
  }
  return {
    ...adapter(pglite),
    transaction: run => pglite.transaction(tx => run(adapter(tx))),
  };
}

test('session foundation preserves legacy data, pins content and secures named saves', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'rdo-session-foundation-'));
  const manifestPath = join(directory, 'manifest.json');
  const pglite = new PGlite({ extensions: { pgcrypto } });
  const db = fixture(pglite);
  const accounts = new AccountStore(db);
  const sessions = new SessionStore(db, manifestPath);
  try {
    await writeFile(manifestPath, validManifest);
    await t.test('pre-migration wallet, inventory and history remain singleplayer across repeated initialization', async () => {
      await db.query(`
        create table public.player_profiles (
          account_id uuid primary key default gen_random_uuid(),
          auth_user_id text unique,
          display_name text not null,
          updated_at timestamptz not null default now()
        );
        create table public.characters (
          id uuid primary key default gen_random_uuid(),
          account_id uuid not null unique references public.player_profiles(account_id),
          username text not null
        );
        create table public.coin_accounts (
          account_id uuid primary key references public.player_profiles(account_id), balance bigint not null default 0
        );
        create table public.inventory_items (
          id uuid primary key default gen_random_uuid(), character_id uuid not null references public.characters(id),
          item_id text not null, quantity integer not null, slot_index integer not null
        );
        create table public.coin_entries (
          id uuid primary key default gen_random_uuid(), account_id uuid not null references public.player_profiles(account_id),
          event_id text not null, amount bigint not null, reason text not null, created_at timestamptz not null default now()
        );
        insert into public.player_profiles(account_id,auth_user_id,display_name) values('${legacyId}','${authId}','Legacy');
        insert into public.characters(id,account_id,username) values('${characterId}','${legacyId}','legacy');
        insert into public.coin_accounts(account_id,balance) values('${legacyId}',173);
        insert into public.inventory_items(id,character_id,item_id,quantity,slot_index)
          values('${itemId}','${characterId}','potion_red',2,0);
        insert into public.coin_entries(account_id,event_id,amount,reason) values('${legacyId}','old-event',173,'legacy');
      `);
      await ensureDatabaseSchema(db);
      await ensureDatabaseSchema(db);
      const legacy = await accounts.ensureAccount({ id: authId, displayName: 'Legacy' });
      assert.equal(legacy.coins, '173');
      assert.deepEqual(legacy.inventory, [{ id: itemId, itemId: 'potion_red', quantity: 2, slot: 0 }]);
      assert.deepEqual((await accounts.entries(legacyId)).map(row => row.event_id), ['old-event']);
      assert.equal((await accounts.profile(legacyId, 'discord')).coins, '0');
      assert.deepEqual((await accounts.profile(legacyId, 'multiplayer')).inventory, []);
    });

    await t.test('coin entries and item events are isolated and idempotent per mode', async () => {
      const multiItem = (await db.query(`insert into public.inventory_items(character_id,item_id,quantity,slot_index,game_mode)
        values($1,'potion_red',2,0,'multiplayer') returning id`, [characterId])).rows[0].id;
      const discordItem = (await db.query(`insert into public.inventory_items(character_id,item_id,quantity,slot_index,game_mode)
        values($1,'potion_red',2,0,'discord') returning id`, [characterId])).rows[0].id;
      await assert.rejects(accounts.consumeItem(legacyId, multiItem, 'not-my-mode', 'discord'), /item_unavailable/);
      await assert.rejects(accounts.sellItem(legacyId, itemId, 'cannot-sell', 'multiplayer'), /item_unavailable/);
      await accounts.book(legacyId, 'shared-id', 19, 'play', 'discord');
      await accounts.book(legacyId, 'shared-id', 19, 'play', 'discord');
      await accounts.book(legacyId, 'shared-id', 20, 'play', 'multiplayer');
      await accounts.sellItem(legacyId, multiItem, 'shared-sale', 'multiplayer');
      await accounts.sellItem(legacyId, multiItem, 'shared-sale', 'multiplayer');
      await accounts.consumeItem(legacyId, discordItem, 'shared-sale', 'discord');
      await accounts.consumeItem(legacyId, discordItem, 'shared-sale', 'discord');
      assert.equal((await accounts.profile(legacyId, 'singleplayer')).coins, '173');
      assert.equal((await accounts.profile(legacyId, 'multiplayer')).coins, '45');
      assert.equal((await accounts.profile(legacyId, 'discord')).coins, '19');
      assert.equal((await accounts.profile(legacyId, 'multiplayer')).inventory[0].quantity, 1);
      assert.equal((await accounts.profile(legacyId, 'discord')).inventory[0].quantity, 1);
      assert.equal((await accounts.entries(legacyId, 'multiplayer')).length, 2);
      assert.equal((await accounts.entries(legacyId, 'discord')).length, 1);
    });

    const target = 'valentine:scene';
    await db.query(`insert into public.editor_drafts(id,target_id,status,created_by)
      values('test-draft',$1,'published',$2)`, [target, legacyId]);
    const editorRevision = async (id: string, number: number) => {
      await db.query(`insert into public.editor_draft_revisions
        (id,draft_id,target_id,revision_number,base_revision,author_id,author_name,author_role,status,changes,validation_result)
        values($1,'test-draft',$2,$3,'base',$4,'Test','server_admin','published',$5::jsonb,'{}')`,
        [id, target, number, legacyId, JSON.stringify({ number })]);
    };
    await editorRevision('revision-one', 1);
    await db.query('insert into public.editor_target_publications(target_id,active_revision_id) values($1,$2)',
      [target, 'revision-one']);
    await sessions.seedInitialProfile();
    const initial = await sessions.getDefault('singleplayer');
    await editorRevision('revision-two', 2);
    await db.query("update public.editor_draft_revisions set status='reverted' where id='revision-one'");
    await db.query("update public.editor_target_publications set active_revision_id='revision-two' where target_id=$1", [target]);
    await sessions.seedInitialProfile();
    assert.deepEqual(await sessions.getDefault('singleplayer'), initial);

    const admin = await accounts.ensureAccount({ id: 'session-test-admin', displayName: 'Admin' });
    const other = await accounts.ensureAccount({ id: 'session-test-other', displayName: 'Other' });
    await db.query("update public.player_profiles set role='admin' where account_id=$1", [admin.id]);
    async function tokenFor(id: string): Promise<string> {
      const token = randomBytes(32).toString('base64url');
      const cipher = Buffer.from(JSON.stringify({ native: true })).toString('base64url');
      await accounts.createSession(hashToken(token), id, cipher, false);
      return token;
    }
    const [playerToken, adminToken, otherToken] = await Promise.all([tokenFor(legacyId), tokenFor(admin.id), tokenFor(other.id)]);
    const app = express();
    app.use(express.json());
    app.use('/api', createAccountRouter({ origin: 'http://localhost:4180', store: accounts, sessionManifestPath: manifestPath }));
    const server = createServer(app);
    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    assert.ok(address && typeof address === 'object');
    const { port } = address;
    async function api(path: string, method = 'GET', token?: string, body?: unknown, origin = 'http://localhost:4180') {
      const response = await fetch(`http://127.0.0.1:${port}/api${path}`, {
        method,
        headers: { origin, 'x-rdo-request': '1', 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
      return { status: response.status, data: await response.json() };
    }
    try {
      await t.test('HTTP rejects untrusted origin, guests, foreign saves and malformed payloads', async () => {
        assert.equal((await api('/game-saves/singleplayer')).status, 401);
        assert.equal((await api('/session-profiles', 'POST', adminToken, { name: 'A' }, 'https://example.invalid')).status, 403);
        assert.equal((await api('/session-profiles', 'POST', playerToken, { name: 'A' })).status, 403);
        assert.equal((await api('/game-saves/sandbox', 'GET', playerToken)).status, 400);
        assert.equal((await api('/me/bank?mode=unknown', 'GET', playerToken)).status, 400);
        assert.equal((await api('/me/wallet?mode=multiplayer', 'GET', playerToken)).data.coins, '45');
        assert.equal((await api('/me/bank?mode=discord', 'GET', playerToken)).data.profile.coins, '19');
        assert.equal((await api('/me/inventory', 'GET', playerToken)).data.inventory[0].id, itemId);
        assert.equal((await api('/me/bank/sell?mode=discord','POST',playerToken,{itemId,requestId:'wrong-mode-sale'})).status, 409);
        assert.equal((await api('/game-saves/singleplayer/not-a-uuid', 'GET', playerToken)).status, 400);
      });

      await t.test('confirmed saves roundtrip, retry safely and keep pinned content after profile reassignment', async () => {
        const publicationPath = `/session-profiles/revisions/${initial.revision.id}/publications/${encodeURIComponent(target)}`;
        const publication = await api(publicationPath);
        assert.equal(publication.status, 200);
        assert.deepEqual(publication.data.publication, { id: 'revision-one', targetId: target, changes: { number: 1 } });
        assert.equal(initial.name, 'Session_Profil_Random');
        const manifestResponse = await fetch(`http://127.0.0.1:${port}/api/session-profiles/revisions/${initial.revision.id}/manifest`);
        assert.equal(manifestResponse.status, 200);
        const actualHash = createHash('sha256').update(Buffer.from(await manifestResponse.arrayBuffer())).digest('hex');
        assert.equal(actualHash, initial.revision.content.manifestSha256);
        const fresh = (await api('/session-profiles', 'POST', adminToken, { name: 'Fresh' })).data.profile;
        assert.equal(fresh.revision.content.kind, 'base-only');
        assert.deepEqual(fresh.revision.content.publishedRevisions, {});
        assert.equal((await api(`/session-profiles/revisions/${fresh.revision.id}/publications/${encodeURIComponent(target)}`)).status, 404);
        const renamed = (await api(`/session-profiles/${fresh.id}`, 'PATCH', adminToken, { name: 'Fresh name' })).data.profile;
        assert.equal(renamed.name, 'Fresh name');
        assert.equal(renamed.revision.id, fresh.revision.id);
        const assigned = await api('/session-profiles/default/singleplayer', 'PUT', adminToken, { profileId: fresh.id });
        assert.equal(assigned.data.profile.id, fresh.id);
        assert.equal((await api('/session-profiles/default/singleplayer')).data.profile.id, fresh.id);
        assert.equal((await api('/session-profiles', 'GET', adminToken)).data.defaults.discord, initial.id);
        const pose = { x: 2.4, y: 53.6, z: -17.5, facing: Math.PI, buildingId: 'saloon', floorId: 'ground' };
        const create = { name: 'First save', pose, activeTimeMs: 2500, requestId: 'first-request', profileRevisionId: initial.revision.id };
        for (const bad of [
          { ...create, accountId: other.id },
          { ...create, pose: { ...pose, y: 999_999_999 } },
          { ...create, pose: { ...pose, arbitraryScene: {} } },
          { ...create, pose: { ...pose, floorId: null } },
          { ...create, activeTimeMs: -1 },
        ]) assert.equal((await api('/game-saves/singleplayer', 'POST', playerToken, bad)).status, 400);
        assert.equal((await api('/game-saves/discord', 'POST', playerToken, { ...create, profileRevisionId: fresh.revision.id })).status, 404);
        const [created, retry] = await Promise.all([
          api('/game-saves/singleplayer', 'POST', playerToken, create),
          api('/game-saves/singleplayer', 'POST', playerToken, create),
        ]);
        assert.equal(created.status, 201);
        const first = created.data.save;
        assert.deepEqual(first, retry.data.save);
        assert.equal(first.version, 1);
        assert.deepEqual(first.revision, initial.revision);
        assert.deepEqual(first.pose, pose);
        const second = await api('/game-saves/singleplayer', 'POST', playerToken, {
          ...create, name: 'Second save', requestId: 'second-request', profileRevisionId: fresh.revision.id,
        });
        assert.equal(second.status, 201);
        assert.equal(second.data.save.revision.id, fresh.revision.id);
        assert.notEqual(second.data.save.id, first.id);
        const path = `/game-saves/singleplayer/${first.id}`;
        assert.equal((await api(path, 'GET', otherToken)).status, 404);
        assert.equal((await api(`/game-saves/discord/${first.id}`, 'GET', playerToken)).status, 404);
        const update = { name: 'Updated', pose: { ...pose, x: 64 }, activeTimeMs: 3150, expectedVersion: 1, requestId: 'updated-request' };
        assert.equal((await api(path, 'PUT', otherToken, update)).status, 404);
        const updated = await api(path, 'PUT', playerToken, update);
        assert.equal(updated.status, 200);
        assert.equal(updated.data.save.version, 2);
        assert.deepEqual(updated.data.save.revision, initial.revision);
        assert.equal(updated.data.save.activeTimeMs, 3150);
        assert.deepEqual((await api(path, 'PUT', playerToken, update)).data.save, updated.data.save);
        assert.equal((await api(path, 'PUT', playerToken, { ...update, name: 'Other value' })).status, 409);
        assert.equal((await api(path, 'PUT', playerToken, { ...update, requestId: 'stale-request' })).status, 409);
        assert.equal((await api(path, 'PUT', playerToken, { ...update, requestId: 'clock-request', activeTimeMs: 2, expectedVersion: 2 })).status, 400);
        assert.deepEqual((await api(path, 'GET', playerToken)).data.save, updated.data.save);
        assert.equal((await api('/game-saves/singleplayer', 'GET', playerToken)).data.saves.length, 2);
        assert.deepEqual((await api('/game-saves/singleplayer', 'GET', otherToken)).data.saves, []);
        assert.equal((await api(`/game-saves/singleplayer/${first.id}`, 'DELETE', otherToken)).status, 404);
        assert.equal((await api(`/game-saves/discord/${first.id}`, 'DELETE', playerToken)).status, 404);
        assert.equal((await api('/game-saves/singleplayer/not-a-uuid', 'DELETE', playerToken)).status, 400);
        assert.equal((await api(`/game-saves/singleplayer/${first.id}`, 'DELETE', playerToken)).status, 200);
        assert.equal((await api('/game-saves/singleplayer', 'GET', playerToken)).data.saves.length, 1);
        assert.equal((await api(`/game-saves/singleplayer/${first.id}`, 'DELETE', playerToken)).status, 404);
        assert.equal((await accounts.profile(legacyId)).coins, '173');
        assert.equal((await accounts.profile(legacyId)).inventory[0].quantity, 2);
      });
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  } finally {
    await pglite.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('missing manifest defers initial capture and a later boot repairs unavailable legacy defaults', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'rdo-manifest-recovery-'));
  const manifestPath = join(directory, 'manifest.json');
  const pglite = new PGlite({ extensions: { pgcrypto } });
  const db = fixture(pglite);
  const accounts = new AccountStore(db);
  const initialProfileId = '00000000-0000-4000-8000-0000000000a1';
  try {
    await ensureDatabaseSchema(db);
    const firstBoot = new SessionStore(db, manifestPath);
    await firstBoot.seedInitialProfile();
    assert.equal((await db.query('select id from public.session_profiles')).rows.length, 0);
    await assert.rejects(firstBoot.getDefault('singleplayer'), /manifest_unavailable/);
    await assert.rejects(firstBoot.listProfiles(), { code: 'manifest_unavailable', status: 503 });
    await assert.rejects(firstBoot.createProfile('Missing input'), /manifest_unavailable/);
    const account = await accounts.ensureAccount({ id: 'recovery-account', displayName: 'Recovery account' });
    assert.equal((await accounts.profile(account.id)).coins, '5000');

    await writeFile(manifestPath, '{"version":1,"world":"valentine","placements":[]}');
    await new SessionStore(db, manifestPath).seedInitialProfile();
    assert.equal((await db.query('select id from public.session_profiles')).rows.length, 0);
    await assert.rejects(firstBoot.createProfile('Malformed input'), /manifest_unavailable/);

    // Model an unavailable immutable revision written by the prior implementation.
    await db.query("insert into public.session_profiles(id,name) values($1,'Session_Profil_Random')", [initialProfileId]);
    const unavailable = (await db.query(`insert into public.session_profile_revisions
      (profile_id,revision_number,base_revision,config_revision,content)
      values($1,1,'valentine-verified-scene:unavailable','legacy','{}') returning id`, [initialProfileId])).rows[0].id;
    await db.query("insert into public.session_profile_defaults(mode,profile_id) values('singleplayer',$1)", [initialProfileId]);
    await db.query("insert into public.session_profile_mode_revisions(mode,revision_id) values('singleplayer',$1)", [unavailable]);
    const request = {
      name: 'Future save', requestId: 'after-restoration', profileRevisionId: unavailable, activeTimeMs: 0,
      pose: { x: 0, y: 0, z: 0, facing: 0, buildingId: null, floorId: null },
    };
    await assert.rejects(firstBoot.getDefault('singleplayer'), /manifest_unavailable/);
    await assert.rejects(firstBoot.listProfiles(), { code: 'manifest_unavailable', status: 503 });
    await assert.rejects(firstBoot.createSave(account.id, 'singleplayer', request), /manifest_unavailable/);
    assert.deepEqual(await firstBoot.listSaves(account.id, 'singleplayer'), []);

    await writeFile(manifestPath, validManifest);
    const secondBoot = new SessionStore(db, manifestPath);
    await secondBoot.seedInitialProfile();
    const repaired = await secondBoot.getDefault('singleplayer');
    assert.equal(repaired.id, initialProfileId);
    assert.deepEqual((await secondBoot.listProfiles()).defaults, {
      singleplayer: initialProfileId, multiplayer: initialProfileId, discord: initialProfileId,
    });
    assert.equal(repaired.revision.number, 2);
    assert.notEqual(repaired.revision.id, unavailable);
    assert.equal(repaired.revision.content.manifestSha256, createHash('sha256').update(validManifest).digest('hex'));
    assert.equal(await secondBoot.loadManifest(repaired.revision.id), validManifest);
    const saved = await secondBoot.createSave(account.id, 'singleplayer', { ...request, profileRevisionId: repaired.revision.id });
    assert.equal(saved.revision.id, repaired.revision.id);
    await assert.rejects(secondBoot.loadManifest(unavailable), /manifest_unavailable/);
    assert.equal((await db.query('select revision_number from public.session_profile_revisions order by revision_number')).rows.length, 2);

    await writeFile(manifestPath, 'corrupted source after successful archive');
    const thirdBoot = new SessionStore(db, manifestPath);
    await thirdBoot.seedInitialProfile();
    assert.deepEqual(await thirdBoot.getDefault('singleplayer'), repaired);
    assert.equal(await thirdBoot.loadManifest(repaired.revision.id), validManifest);
  } finally {
    await pglite.close();
    await rm(directory, { recursive: true, force: true });
  }
});
