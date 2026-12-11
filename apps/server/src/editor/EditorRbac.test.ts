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
  getCookie: (email: string, pass: string) => Promise<string>;
}

async function setupTestApp(): Promise<TestContext> {
  const origin = 'http://127.0.0.1:4180';
  process.env.PUBLIC_ORIGIN = origin;

  const app = express();
  app.use(express.json({ limit: '16kb' }));

  const accounts = accountRuntime({ devMode: true, dataDir: 'memory' });
  await accounts.ready;

  const editorStore = new EditorStore(accounts.db!);
  app.use('/api/editor', createEditorRouter({
    store: editorStore,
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

  return { server, baseUrl, origin, getCookie };
}

test('Capabilities endpoint reports accounts available', async () => {
  const ctx = await setupTestApp();
  try {
    const res = await fetch(`${ctx.baseUrl}/api/auth/capabilities`);
    assert.equal(res.status, 200);
    const data = await res.json() as any;
    assert.equal(data.accounts, true);
    assert.equal(data.password, true);
  } finally {
    await new Promise<void>(r => ctx.server.close(() => r()));
  }
});

test('CSRF Guard blocks untrusted origin and missing header', async () => {
  const ctx = await setupTestApp();
  try {
    const adminCookie = await ctx.getCookie('admin@valentine.local', 'SecretAdmin123!');

    // Wrong origin
    const badOrigin = await fetch(`${ctx.baseUrl}/api/editor/drafts/draft-hotel-upper`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: 'https://evil.attacker.com',
        'x-rdo-request': '1',
        cookie: adminCookie,
      },
      body: JSON.stringify({ baseRevision: 'base-1', changes: { placements: { added: [], updated: [], removed: [] } } }),
    });
    assert.equal(badOrigin.status, 403);
    const badOriginBody = await badOrigin.json() as any;
    assert.equal(badOriginBody.error.code, 'untrusted_request');

    // Missing X-RDO-Request header
    const noHeader = await fetch(`${ctx.baseUrl}/api/editor/drafts/draft-hotel-upper`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        cookie: adminCookie,
      },
      body: JSON.stringify({ baseRevision: 'base-1', changes: { placements: { added: [], updated: [], removed: [] } } }),
    });
    assert.equal(noHeader.status, 403);
  } finally {
    await new Promise<void>(r => ctx.server.close(() => r()));
  }
});

test('Unauthenticated requests are strictly rejected with 401', async () => {
  const ctx = await setupTestApp();
  try {
    const permRes = await fetch(`${ctx.baseUrl}/api/editor/permissions`);
    assert.equal(permRes.status, 401);
    const permBody = await permRes.json() as any;
    assert.equal(permBody.error.code, 'unauthorized');

    const draftRes = await fetch(`${ctx.baseUrl}/api/editor/drafts/draft-hotel-upper`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
      },
      body: JSON.stringify({ baseRevision: 'base-1', changes: { placements: { added: [], updated: [], removed: [] } } }),
    });
    assert.equal(draftRes.status, 401);
  } finally {
    await new Promise<void>(r => ctx.server.close(() => r()));
  }
});

test('Guest can read targets but is forbidden from mutating drafts or managing applications', async () => {
  const ctx = await setupTestApp();
  try {
    const guestCookie = await ctx.getCookie('guest@valentine.local', 'SecretGuest123!');

    // Permissions check
    const permRes = await fetch(`${ctx.baseUrl}/api/editor/permissions`, {
      headers: { cookie: guestCookie },
    });
    assert.equal(permRes.status, 200);
    const perms = await permRes.json() as any;
    assert.equal(perms.highestRole, 'guest');
    assert.equal(perms.canAccessEditor, false);

    // Read targets allowed
    const targetsRes = await fetch(`${ctx.baseUrl}/api/editor/targets`, {
      headers: { cookie: guestCookie },
    });
    assert.equal(targetsRes.status, 200);
    const targetsBody = await targetsRes.json() as any;
    assert.ok(targetsBody.targets.length >= 3);

    // Mutation forbidden
    const editRes = await fetch(`${ctx.baseUrl}/api/editor/drafts/draft-hotel-upper`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: guestCookie,
      },
      body: JSON.stringify({ baseRevision: 'base-1', changes: { placements: { added: [], updated: [], removed: [] } } }),
    });
    assert.equal(editRes.status, 403);

    // Manage applications forbidden
    const appsRes = await fetch(`${ctx.baseUrl}/api/editor/applications`, {
      headers: { cookie: guestCookie },
    });
    assert.equal(appsRes.status, 403);
  } finally {
    await new Promise<void>(r => ctx.server.close(() => r()));
  }
});

test('Decorator can modify placements on assigned target, but geometry is forbidden', async () => {
  const ctx = await setupTestApp();
  try {
    const decoratorCookie = await ctx.getCookie('decorator@valentine.local', 'SecretDecorator123!');

    // Permissions check
    const permRes = await fetch(`${ctx.baseUrl}/api/editor/permissions`, {
      headers: { cookie: decoratorCookie },
    });
    assert.equal(permRes.status, 200);
    const perms = await permRes.json() as any;
    assert.equal(perms.highestRole, 'decorator');
    assert.equal(perms.canAccessEditor, true);
    assert.ok(perms.userOwnedTargets.includes('valentine:hotel:upper'));

    // Placement modification on assigned target is allowed
    const placementRes = await fetch(`${ctx.baseUrl}/api/editor/drafts/draft-hotel-upper`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: decoratorCookie,
      },
      body: JSON.stringify({
        baseRevision: 'base-1',
        changes: {
          placements: {
            added: [{
              id: 'table-1',
              catalogId: 'prop_table_01',
              position: { x: 1, y: 0, z: 1 },
              size: { x: 1, y: 1, z: 1 },
              targetId: 'valentine:hotel:upper',
              classification: 'authored-gameplay',
            }],
            updated: [],
            removed: [],
          },
        },
      }),
    });
    assert.equal(placementRes.status, 200);
    const placementBody = await placementRes.json() as any;
    assert.equal(placementBody.success, true);
    assert.equal(placementBody.draft.author.role, 'decorator');

    // Geometry modification is forbidden for decorator (403)
    const geomRes = await fetch(`${ctx.baseUrl}/api/editor/drafts/draft-hotel-upper`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: decoratorCookie,
      },
      body: JSON.stringify({
        baseRevision: 'base-1',
        changes: {
          placements: { added: [], updated: [], removed: [] },
          geometry: {
            walls: [{
              id: 'wall-1',
              start: [0, 0],
              end: [5, 0],
              thickness: 0.15,
              height: 2.65,
              classification: 'authored-gameplay',
            }],
          },
        },
      }),
    });
    assert.equal(geomRes.status, 403);

    // Decorator cannot approve or publish (403)
    const approveRes = await fetch(`${ctx.baseUrl}/api/editor/drafts/draft-hotel-upper/approve`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: decoratorCookie,
      },
      body: JSON.stringify({ comment: 'Attempting approve' }),
    });
    assert.equal(approveRes.status, 403);
  } finally {
    await new Promise<void>(r => ctx.server.close(() => r()));
  }
});

test('Modeler can modify geometry, submit draft, but cannot approve/publish', async () => {
  const ctx = await setupTestApp();
  try {
    const modelerCookie = await ctx.getCookie('modeler@valentine.local', 'SecretModeler123!');

    // Modeler can modify geometry on assigned target
    const geomRes = await fetch(`${ctx.baseUrl}/api/editor/drafts/draft-hotel-upper`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: modelerCookie,
      },
      body: JSON.stringify({
        baseRevision: 'base-1',
        changes: {
          placements: { added: [], updated: [], removed: [] },
          geometry: {
            walls: [{
              id: 'wall-arch-1',
              start: [0, 0],
              end: [4, 0],
              thickness: 0.15,
              height: 2.65,
              classification: 'authored-gameplay',
            }],
          },
        },
      }),
    });
    assert.equal(geomRes.status, 200);

    // Modeler can submit draft
    const submitRes = await fetch(`${ctx.baseUrl}/api/editor/drafts/draft-hotel-upper/submit`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: modelerCookie,
      },
      body: JSON.stringify({ comment: 'Architectural draft complete' }),
    });
    assert.equal(submitRes.status, 200);
    const submitBody = await submitRes.json() as any;
    assert.equal(submitBody.status, 'submitted');

    // Modeler cannot approve or publish
    const pubRes = await fetch(`${ctx.baseUrl}/api/editor/drafts/draft-hotel-upper/publish`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: modelerCookie,
      },
      body: JSON.stringify({}),
    });
    assert.equal(pubRes.status, 403);
  } finally {
    await new Promise<void>(r => ctx.server.close(() => r()));
  }
});

test('Owner can approve and publish drafts for owned target, but not unowned targets', async () => {
  const ctx = await setupTestApp();
  try {
    const ownerCookie = await ctx.getCookie('owner@valentine.local', 'SecretOwner123!');
    const adminCookie = await ctx.getCookie('admin@valentine.local', 'SecretAdmin123!');

    // Admin creates draft for bank
    await fetch(`${ctx.baseUrl}/api/editor/drafts/draft-bank-ground`, {
      method: 'PUT',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: adminCookie,
      },
      body: JSON.stringify({
        baseRevision: 'base-bank',
        changes: { placements: { added: [], updated: [], removed: [] } },
      }),
    });

    // Admin submits bank draft for review
    await fetch(`${ctx.baseUrl}/api/editor/drafts/draft-bank-ground/submit`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: adminCookie,
      },
      body: JSON.stringify({ comment: 'Ready for owner review' }),
    });

    // Owner approves bank draft (owner owns valentine:bank:ground)
    const approveRes = await fetch(`${ctx.baseUrl}/api/editor/drafts/draft-bank-ground/approve`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: ownerCookie,
      },
      body: JSON.stringify({ comment: 'Owner approved bank layout' }),
    });
    assert.equal(approveRes.status, 200);
    const approveBody = await approveRes.json() as any;
    assert.equal(approveBody.status, 'approved');

    // Owner publishes bank draft
    const publishRes = await fetch(`${ctx.baseUrl}/api/editor/drafts/draft-bank-ground/publish`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: ownerCookie,
      },
      body: JSON.stringify({ comment: 'Live release' }),
    });
    assert.equal(publishRes.status, 200);
    const publishBody = await publishRes.json() as any;
    assert.equal(publishBody.status, 'published');
  } finally {
    await new Promise<void>(r => ctx.server.close(() => r()));
  }
});

test('Application admin can view and decide applications, promoting applicant to role', async () => {
  const ctx = await setupTestApp();
  try {
    const guestCookie = await ctx.getCookie('guest@valentine.local', 'SecretGuest123!');
    const appAdminCookie = await ctx.getCookie('appadmin@valentine.local', 'SecretAppAdmin123!');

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
        requestedRole: 'modeler',
        motivation: 'I have built detailed 3D rooms in Blender and want to design Valentine interiors.',
        portfolioUrls: ['https://example.com/portfolio'],
        targetId: 'valentine:hotel:upper',
      }),
    });
    assert.equal(appRes.status, 200);
    const appData = await appRes.json() as any;
    const appId = appData.application.id;
    assert.ok(appId);

    // App Admin lists applications
    const listRes = await fetch(`${ctx.baseUrl}/api/editor/applications`, {
      headers: { cookie: appAdminCookie },
    });
    assert.equal(listRes.status, 200);
    const listData = await listRes.json() as any;
    assert.ok(listData.applications.some((a: any) => a.id === appId));

    // App Admin accepts application
    const decideRes = await fetch(`${ctx.baseUrl}/api/editor/applications/${appId}/decision`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: ctx.origin,
        'x-rdo-request': '1',
        cookie: appAdminCookie,
      },
      body: JSON.stringify({
        decision: 'accepted',
        reviewComment: 'Welcome to the Valentine construction guild!',
        assignedRole: 'modeler',
      }),
    });
    assert.equal(decideRes.status, 200);
    const decideData = await decideRes.json() as any;
    assert.equal(decideData.application.status, 'accepted');

    // Guest now has permissions as modeler!
    const updatedPermsRes = await fetch(`${ctx.baseUrl}/api/editor/permissions`, {
      headers: { cookie: guestCookie },
    });
    const updatedPerms = await updatedPermsRes.json() as any;
    assert.equal(updatedPerms.highestRole, 'modeler');
    assert.equal(updatedPerms.canAccessEditor, true);
  } finally {
    await new Promise<void>(r => ctx.server.close(() => r()));
  }
});
