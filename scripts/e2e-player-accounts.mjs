import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { INITIAL_OWNER_CONFIG } = require('../apps/server/dist/accounts/InitialOwnerSeed.js');
const serverEntry = resolve('apps/server/dist/index.js');
const vite = resolve('apps/client/node_modules/vite/bin/vite.js');
const output = resolve(process.env.RDO_ACCOUNT_EVIDENCE_DIR ?? 'data/runtime/valentine/account-evidence');
const secret = () => randomBytes(24).toString('base64url');
const ownerPassword = secret();
const playerPassword = secret();
const sessionKey = randomBytes(32).toString('base64');
const dir = await mkdtemp(join(tmpdir(), 'rdo-account-browser-'));

async function localPort() {
  const listener = createServer().listen(0, '127.0.0.1');
  await once(listener, 'listening');
  const { port } = listener.address();
  listener.close();
  await once(listener, 'close');
  return port;
}

function launch(args, env, ipc = false) {
  const child = spawn(process.execPath, args, {
    env: { ...process.env, ...env },
    stdio: ['ignore', 'pipe', 'pipe', ...(ipc ? ['ipc'] : [])],
  });
  let log = '';
  child.stdout.on('data', data => { log += data; });
  child.stderr.on('data', data => { log += data; });
  return { child, log: () => log };
}

async function ready(service, url) {
  for (let attempt = 0; attempt < 120; attempt++) {
    if (service.child.exitCode !== null) break;
    const result = await fetch(url, { signal: AbortSignal.timeout(1000) }).catch(() => null);
    if (result?.ok) return;
    await delay(100);
  }
  throw new Error('Startup failed at ' + url + '\n' + service.log());
}

async function stop(service) {
  const child = service?.child;
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, 'exit');
  const timer = setTimeout(() => child.kill(), 5000);
  try {
    if (child.connected) child.send('shutdown');
    else child.kill();
    await exited;
  } finally {
    clearTimeout(timer);
  }
}

const serverPort = await localPort();
const clientPort = await localPort();
const api = 'http://127.0.0.1:' + serverPort;
const web = 'http://127.0.0.1:' + clientPort;
const startServer = () => launch([
  '-e', "process.on('message', () => process.emit('SIGTERM')); require(process.argv[1]);", serverEntry,
], {
  NODE_ENV: 'production',
  RDO_SERVER_HOST: '127.0.0.1',
  PORT: String(serverPort),
  PUBLIC_ORIGIN: web,
  RDO_TRUSTED_ORIGINS: '',
  DATABASE_URL: 'pglite',
  PGLITE_DATA_DIR: dir,
  ACCOUNT_SESSION_KEY: sessionKey,
  RDO_INITIAL_OWNER_PASSWORD: ownerPassword,
}, true);

async function expectStatus(response, status) {
  assert.equal(response.status(), status, response.url());
  return response.json();
}

let browser;
let server;
let preview;
try {
  await mkdir(output, { recursive: true });
  server = startServer();
  await ready(server, api + '/health');
  preview = launch([vite, 'preview', 'apps/client', '--host', '127.0.0.1', '--port', String(clientPort), '--strictPort'], {
    RDO_API_TARGET: api,
    RDO_DISCORD_PREVIEW: '',
  });
  await ready(preview, web + '/api/auth/capabilities');
  browser = await chromium.launch();
  const playerContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const errors = [];
  const page = await playerContext.newPage();
  page.on('pageerror', error => errors.push(error.message));
  const modal = page.getByRole('dialog', { name: 'Kontozugang' });
  const openLogin = () => page.locator('[data-action="open-login-modal"]').click();
  const adminButton = page.locator('nav [data-action="admin"]').first();
  const signedIn = () => page.locator('[data-action="quick-logout"]').waitFor();
  const id = randomBytes(5).toString('hex');
  const playerEmail = 'alpha-player-' + id + '@example.test';
  await page.goto(web);
  await openLogin();
  await modal.waitFor();
  assert.equal(await modal.getByText('Passwort vergessen?').count(), 0);
  assert.equal(await modal.getByRole('button', { name: /Mit (Google|Discord) anmelden/ }).count(), 0);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(output, 'alpha-login.png') });

  await modal.locator('[data-action="auth-tab-register"]').click();
  assert.equal(await modal.getByText(/E-Mail zur Bestätigung/).count(), 0);
  await page.screenshot({ path: join(output, 'alpha-registration.png') });
  await modal.locator('#modal-reg-name').fill('Alpha Spieler');
  await modal.locator('#modal-reg-email').fill(playerEmail);
  await modal.locator('#modal-reg-pw').fill(playerPassword);
  await modal.locator('#modal-reg-pw2').fill(playerPassword);
  const registered = page.waitForResponse(response => response.url().endsWith('/api/auth/register'));
  await modal.locator('form button[type="submit"]').click();
  const registration = await expectStatus(await registered, 201);
  await signedIn();
  assert.equal(registration.profile.role, 'user');
  assert.equal(await adminButton.count(), 0);
  await expectStatus(await page.request.get(web + '/api/admin/status'), 403);
  await page.locator('[data-action="quick-logout"]').click();

  async function login(identifier, password, expected) {
    await modal.locator('#modal-login-identifier').fill(identifier);
    await modal.locator('#modal-login-password').fill(password);
    await modal.getByRole('checkbox', { name: 'Angemeldet bleiben' }).check();
    const response = page.waitForResponse(r => r.url().endsWith('/api/auth/login'));
    await modal.locator('form button[type="submit"]').click();
    return expectStatus(await response, expected);
  }

  await openLogin();
  await login(playerEmail, 'invalid-test-password', 401);
  await modal.getByRole('alert').getByText(/Ungültige Anmeldedaten/).waitFor();
  await login('Alpha Spieler', playerPassword, 200);
  await signedIn();
  const ownerContext = await browser.newContext();
  const headers = { origin: web, 'x-rdo-request': '1' };
  const owner = await expectStatus(await ownerContext.request.post(web + '/api/auth/login', {
    headers, data: { identifier: INITIAL_OWNER_CONFIG.username, password: ownerPassword, remember: true }
  }), 200);
  assert.equal(owner.profile.isOwner, true);
  await expectStatus(await ownerContext.request.get(web + '/api/admin/dashboard/metrics'), 200);

  const moderation = web + '/api/admin/dashboard/users/' + registration.profile.id + '/action';
  const setRole = role => ownerContext.request.post(moderation, { headers, data: { action: 'update_role', role } });
  await expectStatus(await setRole('admin'), 200);
  await page.reload();
  await adminButton.waitFor();
  await page.locator('[data-action="quick-logout"]').click();
  await openLogin();
  const admin = await login(playerEmail, playerPassword, 200);
  assert.equal(admin.profile.role, 'admin');
  assert.equal(admin.profile.isOwner, false);
  await adminButton.click();
  await page.getByRole('heading', { name: 'Admin Dashboard' }).waitFor();
  await expectStatus(await page.request.get(web + '/api/admin/assets/character-variants'), 200);
  await expectStatus(await page.request.get(web + '/api/admin/dashboard/metrics'), 403);
  await page.screenshot({ path: join(output, 'alpha-admin.png') });

  await stop(server);
  server = startServer();
  await ready(server, api + '/health');
  await page.reload();
  await signedIn();
  const profile = await expectStatus(await page.request.get(web + '/api/me'), 200);
  assert.equal(profile.profile.id, registration.profile.id);
  assert.equal(profile.profile.role, 'admin');
  assert.equal((await expectStatus(await ownerContext.request.get(web + '/api/me'), 200)).profile.isOwner, true);
  await expectStatus(await setRole('user'), 200);
  await expectStatus(await page.request.get(web + '/api/admin/status'), 403);
  await page.reload();
  await signedIn();
  assert.equal(await adminButton.count(), 0);
  assert.deepEqual(errors, []);
  console.log('PASS browser registration, invalid and valid login, role boundaries, blocked reset, and profiles after restart');
} finally {
  await browser?.close();
  await stop(preview);
  await stop(server);
  await rm(dir, { recursive: true, force: true });
}
