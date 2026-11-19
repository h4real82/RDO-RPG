import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createServer, type Server } from 'node:http';
import { accountRuntime } from '../accounts/AccountRuntime.js';
import { EditorStore } from './EditorStore.js';
import { createEditorRouter } from './EditorHttp.js';

interface TestContext {
  server: Server;
  baseUrl: string;
  origin: string;
  store: EditorStore;
  db: any;
  getCookie: (email: string, pass: string) => Promise<string>;
}

function createPlacement(id: string, catalogId: string, targetId: string = 'valentine:hotel:upper') {
  return {
    id,
    catalogId,
    targetId,
    position: { x: 1, y: 0, z: 1 },
    size: { x: 1, y: 1, z: 1 },
    yaw: 0,
    elevation: 0,
    materialAssignments: {},
    collisionProfile: 'solid' as const,
    wallMounted: false,
    keepOpaque: false,
    provenance: { source: 'authored-gameplay' as const },
    classification: 'authored-gameplay' as const,
  };
}

async function setupTestApp(): Promise<TestContext> {
  const origin = 'http://127.0.0.1:4180';
  process.env.PUBLIC_ORIGIN = origin;

  const app = express();
  app.use(express.json({ limit: '16kb' }));

  const accounts = accountRuntime({ devMode: true, dataDir: 'memory' });
  await accounts.ready;

  const store = new EditorStore(accounts.db!);
  app.use('/api/editor', createEditorRouter({
    store,
    requireSession: accounts.requireSession,
    origin,
  }));
  app.use('/api', accounts.router);

  const server = createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as any).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  const getCookie = async (email: string, pass: string): Promise<string> => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin,
        'x-rdo-request': '1',
      },
      body: JSON.stringify({ email, password: pass }),
    });
    assert.equal(res.status, 200, `Login failed for ${email}`);
    const setCookie = res.headers.get('set-cookie');
    assert.ok(setCookie, 'Missing set-cookie on login');
    const match = setCookie.match(/rdo_session=([^;]+)/);
    assert.ok(match, 'Missing rdo_session in cookie');
    return `rdo_session=${match[1]}`;
  };

  return { server, baseUrl, origin, store, db: accounts.db, getCookie };
}

test('Full Release Lifecycle: draft -> submitted -> approved -> published -> reverted', async () => {
  const ctx = await setupTestApp();
  try {
    const ownerCookie = await ctx.getCookie('owner@valentine.local', 'SecretOwner123!');
    const draftId = 'draft-hotel-lifecycle-test';

    // 1. Initial State: published endpoint returns published: false
    const initialPubRes = await fetch(`${ctx.baseUrl}/api/editor/targets/valentine:hotel:upper/published`);
    assert.equal(initialPubRes.status, 200);
    const initialPub = await initialPubRes.json() as any;
    assert.equal(initialPub.published, false);
    assert.equal(initialPub.activeRevisionId, null);
    assert.equal(initialPub.revision, null);

    // 2. Create Draft (status 'draft')
    const putRes = await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: ownerCookie,
      },
      body: JSON.stringify({
        baseRevision: 'base-initial',
        changes: {
          placements: {
            added: [createPlacement('fixture-1', 'deluxe-bed', 'valentine:hotel:upper')],
            updated: [],
            removed: [],
          },
        },
      }),
    });
    assert.equal(putRes.status, 200);
    const putBody = await putRes.json() as any;
    assert.equal(putBody.draft.status, 'draft');

    // 3. Submit Draft -> submitted
    const submitRes = await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}/submit`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: ownerCookie,
      },
      body: JSON.stringify({ comment: 'Ready for inspection' }),
    });
    assert.equal(submitRes.status, 200);
    const submitBody = await submitRes.json() as any;
    assert.equal(submitBody.draft.status, 'submitted');

    // 4. Approve Draft -> approved
    const approveRes = await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}/approve`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: ownerCookie,
      },
      body: JSON.stringify({ comment: 'Approved by hotel proprietor' }),
    });
    assert.equal(approveRes.status, 200);
    const approveBody = await approveRes.json() as any;
    assert.equal(approveBody.draft.status, 'approved');

    // 5. Publish Draft -> published
    const publishRes = await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}/publish`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: ownerCookie,
      },
      body: JSON.stringify({ comment: 'Release to live world' }),
    });
    assert.equal(publishRes.status, 200);
    const publishBody = await publishRes.json() as any;
    assert.equal(publishBody.status, 'published');
    assert.equal(publishBody.target.id, 'valentine:hotel:upper');
    assert.ok(publishBody.publishedRevision);

    // 6. Verify live target published endpoint
    const livePubRes = await fetch(`${ctx.baseUrl}/api/editor/targets/valentine:hotel:upper/published`);
    assert.equal(livePubRes.status, 200);
    const livePub = await livePubRes.json() as any;
    assert.equal(livePub.published, true);
    assert.equal(livePub.targetId, 'valentine:hotel:upper');
    assert.equal(livePub.activeRevisionId, publishBody.publishedRevision);
    assert.ok(livePub.revision);
    assert.equal(livePub.revision.changes.placements.added[0].id, 'fixture-1');

    // 7. Revert Draft -> reverted
    const revertRes = await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}/revert`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: ownerCookie,
      },
      body: JSON.stringify({ reason: 'Rolling back to default layout' }),
    });
    assert.equal(revertRes.status, 200);
    const revertBody = await revertRes.json() as any;
    assert.equal(revertBody.status, 'reverted');
    assert.equal(revertBody.draft.revertReason, 'Rolling back to default layout');

    // 8. Verify live target reverted to default
    const revertedPubRes = await fetch(`${ctx.baseUrl}/api/editor/targets/valentine:hotel:upper/published`);
    assert.equal(revertedPubRes.status, 200);
    const revertedPub = await revertedPubRes.json() as any;
    assert.equal(revertedPub.published, false);
    assert.equal(revertedPub.activeRevisionId, null);
    assert.equal(revertedPub.revision, null);

    // 9. Forensisches Revisions-Audit-Log: All 4 events must exist
    const auditRes = await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}/audit-log`, {
      headers: { cookie: ownerCookie },
    });
    assert.equal(auditRes.status, 200);
    const auditBody = await auditRes.json() as any;
    assert.equal(auditBody.draftId, draftId);
    assert.equal(auditBody.entries.length, 4);

    const events = auditBody.entries.map((e: any) => e.event);
    assert.deepEqual(events, ['reverted', 'published', 'approved', 'submitted']);
    assert.equal(auditBody.entries[0].comment, 'Rolling back to default layout');
    assert.equal(auditBody.entries[1].comment, 'Release to live world');
    assert.equal(auditBody.entries[2].comment, 'Approved by hotel proprietor');
    assert.equal(auditBody.entries[3].comment, 'Ready for inspection');
  } finally {
    await new Promise<void>(r => ctx.server.close(() => r()));
  }
});

test('Status-Gate: Publishing unapproved draft returns 409 invalid_status', async () => {
  const ctx = await setupTestApp();
  try {
    const ownerCookie = await ctx.getCookie('owner@valentine.local', 'SecretOwner123!');
    const draftId = 'draft-hotel-status-gate';

    // 1. Create Draft (status 'draft')
    await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: ownerCookie,
      },
      body: JSON.stringify({
        baseRevision: 'base-1',
        changes: {
          placements: { added: [createPlacement('fixture-gate', 'chair', 'valentine:hotel:upper')], updated: [], removed: [] },
        },
      }),
    });

    // 2. Direct publish attempt from 'draft' status -> must be blocked with 409
    const directPubRes = await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}/publish`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: ownerCookie,
      },
      body: JSON.stringify({ comment: 'Premature publish' }),
    });
    assert.equal(directPubRes.status, 409);
    const directPubBody = await directPubRes.json() as any;
    assert.equal(directPubBody.error.code, 'invalid_status');

    // 3. Submit draft -> status 'submitted'
    await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}/submit`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: ownerCookie,
      },
      body: JSON.stringify({ comment: 'Submitted now' }),
    });

    // 4. Publish attempt from 'submitted' status -> must be blocked with 409
    const submittedPubRes = await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}/publish`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: ownerCookie,
      },
      body: JSON.stringify({ comment: 'Still unapproved publish' }),
    });
    assert.equal(submittedPubRes.status, 409);
    const submittedPubBody = await submittedPubRes.json() as any;
    assert.equal(submittedPubBody.error.code, 'invalid_status');
  } finally {
    await new Promise<void>(r => ctx.server.close(() => r()));
  }
});

test('RBAC Authorization Matrix: Modeler/Decorator/Guest blocked (403), Owner scoped, Admin global', async () => {
  const ctx = await setupTestApp();
  try {
    const adminCookie = await ctx.getCookie('admin@valentine.local', 'SecretAdmin123!');
    const ownerCookie = await ctx.getCookie('owner@valentine.local', 'SecretOwner123!');
    const modelerCookie = await ctx.getCookie('modeler@valentine.local', 'SecretModeler123!');
    const decoratorCookie = await ctx.getCookie('decorator@valentine.local', 'SecretDecorator123!');
    const guestCookie = await ctx.getCookie('guest@valentine.local', 'SecretGuest123!');

    // Setup an approved draft for hotel upper
    const draftId = 'draft-hotel-rbac-test';
    await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: ownerCookie,
      },
      body: JSON.stringify({
        baseRevision: 'base-1',
        changes: { placements: { added: [createPlacement('p-1', 'bench', 'valentine:hotel:upper')], updated: [], removed: [] } },
      }),
    });
    await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}/submit`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ctx.origin, 'x-rdo-request': '1', cookie: ownerCookie },
    });
    await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}/approve`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ctx.origin, 'x-rdo-request': '1', cookie: ownerCookie },
    });

    // 1. Modeler cannot publish or revert (403)
    const modelerPub = await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}/publish`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ctx.origin, 'x-rdo-request': '1', cookie: modelerCookie },
    });
    assert.equal(modelerPub.status, 403);
    const modelerRev = await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}/revert`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ctx.origin, 'x-rdo-request': '1', cookie: modelerCookie },
      body: JSON.stringify({ reason: 'unauthorized' }),
    });
    assert.equal(modelerRev.status, 403);

    // 2. Decorator cannot publish or revert (403)
    const decPub = await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}/publish`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ctx.origin, 'x-rdo-request': '1', cookie: decoratorCookie },
    });
    assert.equal(decPub.status, 403);

    // 3. Guest cannot publish or revert (403)
    const guestPub = await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}/publish`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ctx.origin, 'x-rdo-request': '1', cookie: guestCookie },
    });
    assert.equal(guestPub.status, 403);

    // 4. Foreign target (valentine:bank:ground): remove bank assignment from owner to test foreign target scoping
    const ownerProfileRes = await ctx.db.query("SELECT account_id FROM public.player_profiles WHERE display_name = 'Estate Owner'");
    const ownerAccountId = ownerProfileRes.rows[0].account_id;
    await ctx.db.query("DELETE FROM public.editor_assignments WHERE account_id = $1 AND target_id = 'valentine:bank:ground'", [ownerAccountId]);

    const bankDraftId = 'draft-bank-foreign-test';
    await fetch(`${ctx.baseUrl}/api/editor/drafts/${bankDraftId}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', origin: ctx.origin, 'x-rdo-request': '1', cookie: adminCookie },
      body: JSON.stringify({
        baseRevision: 'base-bank',
        changes: { placements: { added: [createPlacement('bank-p1', 'safe', 'valentine:bank:ground')], updated: [], removed: [] } },
      }),
    });
    await fetch(`${ctx.baseUrl}/api/editor/drafts/${bankDraftId}/submit`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ctx.origin, 'x-rdo-request': '1', cookie: adminCookie },
    });
    await fetch(`${ctx.baseUrl}/api/editor/drafts/${bankDraftId}/approve`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ctx.origin, 'x-rdo-request': '1', cookie: adminCookie },
    });

    // Owner attempts to publish foreign target -> 403 Forbidden!
    const ownerBankPub = await fetch(`${ctx.baseUrl}/api/editor/drafts/${bankDraftId}/publish`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ctx.origin, 'x-rdo-request': '1', cookie: ownerCookie },
    });
    assert.equal(ownerBankPub.status, 403);

    // 5. Server-Admin can publish foreign target -> 200 OK
    const adminBankPub = await fetch(`${ctx.baseUrl}/api/editor/drafts/${bankDraftId}/publish`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ctx.origin, 'x-rdo-request': '1', cookie: adminCookie },
    });
    assert.equal(adminBankPub.status, 200);

    // 6. Owner can publish own target (Hotel Veranda) -> 200 OK
    const verandaDraftId = 'draft-hotel-veranda-rbac-test';
    await fetch(`${ctx.baseUrl}/api/editor/drafts/${verandaDraftId}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', origin: ctx.origin, 'x-rdo-request': '1', cookie: ownerCookie },
      body: JSON.stringify({
        baseRevision: 'base-veranda',
        changes: { placements: { added: [createPlacement('veranda-b1', 'veranda-bench-1', 'valentine:hotel:veranda')], updated: [], removed: [] } },
      }),
    });
    await fetch(`${ctx.baseUrl}/api/editor/drafts/${verandaDraftId}/submit`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ctx.origin, 'x-rdo-request': '1', cookie: ownerCookie },
    });
    await fetch(`${ctx.baseUrl}/api/editor/drafts/${verandaDraftId}/approve`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ctx.origin, 'x-rdo-request': '1', cookie: ownerCookie },
    });
    const ownerVerandaPub = await fetch(`${ctx.baseUrl}/api/editor/drafts/${verandaDraftId}/publish`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: ctx.origin, 'x-rdo-request': '1', cookie: ownerCookie },
    });
    assert.equal(ownerVerandaPub.status, 200);
  } finally {
    await new Promise<void>(r => ctx.server.close(() => r()));
  }
});
