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
  getCookie: (email: string, pass: string) => Promise<string>;
}

function createTestPlacement(id: string, catalogId: string, targetId: string = 'valentine:hotel:upper') {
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

  return { server, baseUrl, origin, store, getCookie };
}

test('Concurrent application decision: exactly one succeeds, second gets 409 already_decided', async () => {
  const ctx = await setupTestApp();
  try {
    const adminCookie = await ctx.getCookie('admin@valentine.local', 'SecretAdmin123!');
    const guestCookie = await ctx.getCookie('guest@valentine.local', 'SecretGuest123!');

    // Guest submits an application
    const appRes = await fetch(`${ctx.baseUrl}/api/editor/applications`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: guestCookie,
      },
      body: JSON.stringify({
        requestedRole: 'decorator',
        motivation: 'I love furnishing western saloons and hotel rooms with detailed props.',
        portfolioUrls: [],
        targetId: 'valentine:hotel:upper',
      }),
    });
    assert.equal(appRes.status, 200);
    const appBody = await appRes.json() as any;
    const appId = appBody.application.id;

    // Simulate two concurrent admin decision requests
    const [res1, res2] = await Promise.all([
      fetch(`${ctx.baseUrl}/api/editor/applications/${appId}/decision`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: ctx.origin,
          'x-rdo-request': '1',
          cookie: adminCookie,
        },
        body: JSON.stringify({
          decision: 'accepted',
          reviewComment: 'Accepted by Admin 1',
          assignedRole: 'decorator',
        }),
      }),
      fetch(`${ctx.baseUrl}/api/editor/applications/${appId}/decision`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: ctx.origin,
          'x-rdo-request': '1',
          cookie: adminCookie,
        },
        body: JSON.stringify({
          decision: 'declined',
          reviewComment: 'Declined by Admin 2',
        }),
      }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    assert.deepEqual(statuses, [200, 409]);

    const failedRes = res1.status === 409 ? res1 : res2;
    const failedBody = await failedRes.json() as any;
    assert.equal(failedBody.error.code, 'already_decided');
    assert.ok(failedBody.error.message.includes('bereits entschieden'));
  } finally {
    await new Promise<void>(r => ctx.server.close(() => r()));
  }
});

test('Concurrent draft approval: exactly one succeeds, second gets 409 already_decided', async () => {
  const ctx = await setupTestApp();
  try {
    const adminCookie = await ctx.getCookie('admin@valentine.local', 'SecretAdmin123!');
    const draftId = 'draft-hotel-upper-cas';

    // Create draft
    await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: adminCookie,
      },
      body: JSON.stringify({
        baseRevision: 'base-initial',
        changes: { placements: { added: [], updated: [], removed: [] } },
      }),
    });

    // Submit draft
    const submitRes = await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}/submit`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: adminCookie,
      },
      body: JSON.stringify({ comment: 'Ready for approval' }),
    });
    assert.equal(submitRes.status, 200);

    // Two parallel approvals
    const [res1, res2] = await Promise.all([
      fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}/approve`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: ctx.origin,
          'x-rdo-request': '1',
          cookie: adminCookie,
        },
        body: JSON.stringify({ comment: 'Approved by Approver 1' }),
      }),
      fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}/approve`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          origin: ctx.origin,
          'x-rdo-request': '1',
          cookie: adminCookie,
        },
        body: JSON.stringify({ comment: 'Approved by Approver 2' }),
      }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    assert.deepEqual(statuses, [200, 409]);

    const failedRes = res1.status === 409 ? res1 : res2;
    const failedBody = await failedRes.json() as any;
    assert.equal(failedBody.error.code, 'already_decided');
  } finally {
    await new Promise<void>(r => ctx.server.close(() => r()));
  }
});

test('Optimistic Concurrency Control (OCC): Stale baseRevision returns 409 revision_conflict with serverRevision', async () => {
  const ctx = await setupTestApp();
  try {
    const adminCookie = await ctx.getCookie('admin@valentine.local', 'SecretAdmin123!');
    const draftId = 'draft-hotel-upper-occ';

    // 1. Initial save -> Revision 1
    const save1 = await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: adminCookie,
      },
      body: JSON.stringify({
        baseRevision: 'base-0',
        changes: { placements: { added: [], updated: [], removed: [] } },
      }),
    });
    assert.equal(save1.status, 200);
    const body1 = await save1.json() as any;
    const rev1Id = body1.draft.id;

    // 2. Editor A saves Revision 2 on baseRevision rev1Id
    const save2 = await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: adminCookie,
      },
      body: JSON.stringify({
        baseRevision: rev1Id,
        changes: {
          placements: {
            added: [createTestPlacement('chair-1', 'chair_wood_01')],
            updated: [],
            removed: [],
          },
        },
      }),
    });
    assert.equal(save2.status, 200);
    const body2 = await save2.json() as any;
    const rev2Id = body2.draft.id;

    // 3. Editor B tries to save with stale baseRevision rev1Id (current is rev2Id)
    const save3 = await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: adminCookie,
      },
      body: JSON.stringify({
        baseRevision: rev1Id, // Stale!
        changes: {
          placements: {
            added: [createTestPlacement('bed-1', 'bed_single_01')],
            updated: [],
            removed: [],
          },
        },
      }),
    });
    assert.equal(save3.status, 409);
    const conflictBody = await save3.json() as any;
    assert.equal(conflictBody.error.code, 'revision_conflict');
    assert.equal(conflictBody.error.details.currentRevisionId, rev2Id);
    assert.equal(conflictBody.error.details.clientBaseRevision, rev1Id);
    assert.equal(conflictBody.error.details.serverRevision.id, rev2Id);
  } finally {
    await new Promise<void>(r => ctx.server.close(() => r()));
  }
});

test('Draft branching: POST /api/editor/drafts/:id/branch creates new private draft branch', async () => {
  const ctx = await setupTestApp();
  try {
    const adminCookie = await ctx.getCookie('admin@valentine.local', 'SecretAdmin123!');
    const originalDraftId = 'draft-hotel-upper-parent';

    // 1. Initial draft
    await fetch(`${ctx.baseUrl}/api/editor/drafts/${originalDraftId}`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: adminCookie,
      },
      body: JSON.stringify({
        baseRevision: 'base-0',
        changes: { placements: { added: [], updated: [], removed: [] } },
      }),
    });

    // 2. Branch into new draft
    const newDraftId = 'draft-hotel-upper-branch-1';
    const branchRes = await fetch(`${ctx.baseUrl}/api/editor/drafts/${originalDraftId}/branch`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: adminCookie,
      },
      body: JSON.stringify({
        newDraftId,
        baseRevision: 'base-0',
        changes: {
          placements: {
            added: [createTestPlacement('table-branch', 'table_wood_01')],
            updated: [],
            removed: [],
          },
        },
        branchComment: 'Branch created due to conflict resolution',
      }),
    });

    assert.equal(branchRes.status, 200);
    const branchBody = await branchRes.json() as any;
    assert.equal(branchBody.success, true);
    assert.equal(branchBody.originalDraftId, originalDraftId);
    assert.equal(branchBody.newDraft.draftId, newDraftId);
    assert.equal(branchBody.newDraft.revisionNumber, 1);
  } finally {
    await new Promise<void>(r => ctx.server.close(() => r()));
  }
});

test('Leases and Heartbeats: active collaborators tracking and lease expiration/release', async () => {
  const ctx = await setupTestApp();
  try {
    const adminCookie = await ctx.getCookie('admin@valentine.local', 'SecretAdmin123!');
    const modelerCookie = await ctx.getCookie('modeler@valentine.local', 'SecretModeler123!');
    const draftId = 'draft-hotel-upper-leases';

    // 1. Modeler sends heartbeat
    const hb1 = await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}/heartbeat`, {
      method: 'POST',
      headers: {
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: modelerCookie,
      },
    });
    assert.equal(hb1.status, 200);
    const hb1Body = await hb1.json() as any;
    assert.equal(hb1Body.success, true);
    assert.equal(hb1Body.activeCollaborators.length, 0); // No OTHER collaborator yet

    // 2. Admin sends heartbeat -> should see Modeler as active collaborator!
    const hb2 = await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}/heartbeat`, {
      method: 'POST',
      headers: {
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: adminCookie,
      },
    });
    assert.equal(hb2.status, 200);
    const hb2Body = await hb2.json() as any;
    assert.equal(hb2Body.success, true);
    assert.equal(hb2Body.activeCollaborators.length, 1);
    assert.equal(hb2Body.activeCollaborators[0].role, 'modeler');

    // 3. Modeler releases lease
    const rel = await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}/lease`, {
      method: 'DELETE',
      headers: {
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: modelerCookie,
      },
    });
    assert.equal(rel.status, 200);

    // 4. Admin checks collaborators
    const collabRes = await fetch(`${ctx.baseUrl}/api/editor/drafts/${draftId}/collaborators`, {
      headers: { cookie: adminCookie },
    });
    assert.equal(collabRes.status, 200);
    const collabBody = await collabRes.json() as any;
    // Modeler is gone, only Admin remains in activeCollaborators
    assert.equal(collabBody.activeCollaborators.length, 1);
    assert.equal(collabBody.activeCollaborators[0].role, 'server_admin');
  } finally {
    await new Promise<void>(r => ctx.server.close(() => r()));
  }
});
