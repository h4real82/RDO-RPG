import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { X509Certificate, createHash } from 'node:crypto';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { request as upstreamRequest } from 'node:http';
import { createServer, request } from 'node:https';
import { tmpdir } from 'node:os';
import { join as joinPath } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const applicationId = '100000000000000001';
const activityId = 'local-discord-activity-contract';
const userIds = ['100000000000000002', '100000000000000003'];
const discordOrigin = 'https://discord.com';
const fixtureHost = 'valentine-fixture.test';
const renderEvidence = process.env.RDO_SESSION_EVIDENCE;
const startupProfile = process.env.RDO_DISCORD_STARTUP_PROFILE;
const startupLimitMs = Number(process.env.RDO_DISCORD_STARTUP_LIMIT_MS ?? 30000);
const startupMibPerSecond = Number(process.env.RDO_DISCORD_STARTUP_MIBPS ?? 0);

async function recordStartup(client) {
  return client.frame.evaluate(() => {
    const round = Math.round;
    const marks = Object.fromEntries(performance.getEntriesByType('mark')
      .filter(entry => entry.name.startsWith('fixture:'))
      .map(entry => [entry.name, round(entry.startTime)]));
    const resources = performance.getEntriesByType('resource').map(entry => ({
      path: new URL(entry.name).pathname,
      startMs: round(entry.startTime),
      endMs: round(entry.responseEnd),
      transferBytes: entry.transferSize,
      encodedBytes: entry.encodedBodySize,
      decodedBytes: entry.decodedBodySize,
    }));
    return { timeOriginMs: Math.round(performance.timeOrigin), marks, resources };
  });
}

const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const scene = client => client.frame.evaluate(() => window.__rdoPreview.getSessionPairs());

async function playTogether(host, guest, revisionId) {
  await mkdir(renderEvidence, { recursive: true });
  const evidence = [];
  const capture = async (label, actor, observer) => {
    const [own, remote] = await Promise.all([scene(actor), scene(observer)]);
    const draws = await observer.frame.evaluate(() => window.__rdoPreview.getPerformance().drawCalls);
    assert.ok(draws > 0, 'WebGL must render the observed scene');
    await observer.app.locator('canvas').screenshot({ path: joinPath(renderEvidence, label + '.png'), timeout: 30000 });
    evidence.push({ label, drawCalls: draws, own, remote });
  };
  const waitOn = async (client, condition, value, label, timeout = 25000) => {
    try { await client.frame.waitForFunction(condition, value, { timeout }); }
    catch (cause) {
      const diagnostic = await client.frame.evaluate(() => ({
        pairs: window.__rdoPreview.getSessionPairs(), mount: window.__rdoPreview.getMountPilot(), state: window.__rdoPreview.getState(),
      })).catch(() => undefined);
      throw new Error(label + ': ' + JSON.stringify(diagnostic), { cause });
    }
  };
  const awaitPose = async (actor, observer, field = 'player') => {
    const { local, localId } = await scene(actor);
    await waitOn(observer, ({ id, field, target, yaw }) => {
      const peer = window.__rdoPreview.getSessionPairs().peers.find(pair => pair.id === id);
      const point = peer?.[field];
      return point && Math.hypot(point.x - target.x, point.y - target.y, point.z - target.z) < .24
        && (field !== 'player' || Math.cos(peer.yaw - yaw) > .97);
    }, { id: localId, field, target: local[field], yaw: local.yaw }, 'Remote transform');
  };
  const move = async (actor, keys, field = 'player', minimum = .45) => {
    const origin = (await scene(actor)).local[field];
    for (const key of keys) await actor.page.keyboard.down(key);
    try {
      await waitOn(actor, ({ field, origin, minimum }) => {
        const point = window.__rdoPreview.getSessionPairs().local[field];
        return Math.hypot(point.x - origin.x, point.z - origin.z) >= minimum;
      }, { field, origin, minimum }, 'Local keyboard movement');
    } finally { for (const key of keys) await actor.page.keyboard.up(key); }
  };
  const reconnect = async client => {
    const { localId } = await scene(client);
    await client.frame.evaluate(() => window.fixtureSockets.at(-1).close(4001, 'fixture reconnect'));
    await waitOn(client, () => window.fixtureSockets.length >= 2, null, 'Replacement socket');
    await client.app.getByRole('button', { name: 'Fortsetzen', exact: true }).click({ timeout: 30000 });
    assert.equal((await scene(client)).localId, localId);
  };
  for (const [label, actor, observer] of [['host', host, guest], ['guest', guest, host]]) {
    console.log('Rendering acceptance:', label);
    const { localId, revisionId: loadedRevision } = await scene(actor);
    assert.equal(loadedRevision, revisionId);
    assert.equal((await scene(observer)).peers[0].id, localId);
    await actor.page.bringToFront();
    await actor.app.locator('canvas').focus();
    await actor.frame.evaluate(() => window.__rdoPreview.waitForChunks());
    const prompt = actor.app.getByRole('button', { name: 'Aufsteigen · F', exact: true });
    if (!(await prompt.isVisible())) await actor.page.keyboard.press('h');
    await prompt.waitFor({ timeout: 30000 });
    const observeMount = (state, attached = false) => waitOn(observer, ({ id, state, attached }) => {
      const pair = window.__rdoPreview.getSessionPairs().peers.find(peer => peer.id === id);
      return pair?.state === state && (!attached || pair.blend > .99 && pair.saddle
        && Math.hypot(pair.player.x - pair.saddle.x, pair.player.z - pair.saddle.z) < .25);
    }, { id: localId, state, attached }, 'Remote ' + state);
    await actor.page.keyboard.press('f');
    await Promise.all([
      waitOn(actor, () => window.__rdoPreview.getMountPilot().state === 'mounting', null, 'Local mounting'),
      observeMount('mounting'),
    ]);
    await observeMount('riding', true);
    console.log(label + ' mounted and peer rider is attached to the saddle.');
    if (actor === guest) {
      await reconnect(actor);
      assert.equal((await scene(actor)).local.state, 'riding');
      await observeMount('riding', true);
      console.log('Guest resumed with its original session ID and rider still in the saddle.');
    }
    const horseStart = (await scene(actor)).local.mount;
    await move(actor, ['s'], 'mount');
    await awaitPose(actor, observer, 'mount');
    await observeMount('riding', true);
    assert.ok(distance(horseStart, (await scene(observer)).peers[0].mount) > .25);
    await capture(label + '-riding-from-peer', actor, observer);
    await actor.page.keyboard.press('f');
    await observeMount('dismounting');
    await observeMount('standing');
    console.log(label + ' dismounted.');
    await awaitPose(actor, observer);

    await move(actor, ['s']);
    await awaitPose(actor, observer);
    const facing = (await scene(actor)).local.yaw;
    await move(actor, ['d']);
    await awaitPose(actor, observer);
    assert.ok(Math.cos((await scene(observer)).peers[0].yaw - facing) < .8, 'Peer must see the turn');
    await capture(label + '-walking-from-peer', actor, observer);
  }

  // Place both clients on the authored road near the chunk line, then cross by keyboard.
  for (const [actor, observer, x, z, key] of [[host, guest, -251.4, -890.7, 'd'], [guest, host, -248.6, -891.6, 'a']]) {
    await actor.page.bringToFront();
    await actor.app.locator('canvas').focus();
    const approach = await actor.frame.evaluate(({ x, z }) => {
      const game = window.__rdoPreview;
      const y = game.sampleGround(x, z);
      if (y === undefined) throw new Error('Chunk crossing fixture has no support');
      game.teleport({ x, y, z });
      return Math.floor(x / 250) + ':' + Math.floor(z / 250);
    }, { x, z });
    await awaitPose(actor, observer);
    await actor.page.keyboard.press('0');
    await actor.page.keyboard.down(key);
    try {
      await waitOn(actor, previous => {
        const state = window.__rdoPreview.getSessionPairs();
        return state.chunk !== previous && state.ready;
      }, approach, 'Chunk crossing');
    } finally { await actor.page.keyboard.up(key); }
    await awaitPose(actor, observer);
    evidence.push({ label: 'chunk-crossing', from: approach, to: await scene(actor), remote: await scene(observer) });
    console.log('Chunk crossed:', approach, '→', (await scene(actor)).chunk);
  }

  await capture('guest-reconnected-from-host', guest, host);
  await capture('host-after-reconnect-from-guest', host, guest);
  await writeFile(joinPath(renderEvidence, 'scene-transforms.json'), JSON.stringify(evidence, null, 2));
  console.log('Rendered movement, turns, mount, ride, dismount, chunk crossing and reconnect passed in both directions.');
}

async function createTlsFixture(upstream, directory) {
  const gitOpenSsl = 'C:/Program Files/Git/usr/bin/openssl.exe';
  const openssl = process.env.RDO_OPENSSL ?? (process.platform === 'win32' && existsSync(gitOpenSsl) ? gitOpenSsl : 'openssl');
  const keyFile = joinPath(directory, 'key.pem');
  const certFile = joinPath(directory, 'cert.pem');
  execFileSync(openssl, ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
    '-subj', '/CN=' + fixtureHost, '-addext', 'subjectAltName=DNS:' + fixtureHost,
    '-keyout', keyFile, '-out', certFile], { stdio: 'ignore' });
  const [key, cert] = await Promise.all([readFile(keyFile), readFile(certFile)]);
  const spki = new X509Certificate(cert).publicKey.export({ type: 'spki', format: 'der' });
  const fingerprint = createHash('sha256').update(spki).digest('base64');
  const socketUpgrades = [];
  const sockets = new Set();
  const proxy = createServer({ key, cert }, (incoming, outgoing) => {
    const forward = upstreamRequest(upstream + incoming.url, { method: incoming.method, headers: incoming.headers }, response => {
      outgoing.writeHead(response.statusCode, response.headers);
      response.pipe(outgoing);
    });
    forward.on('error', () => { if (!outgoing.headersSent) outgoing.writeHead(502); outgoing.end(); });
    incoming.pipe(forward);
  });
  proxy.on('connection', socket => {
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
  });
  proxy.on('upgrade', (incoming, downstream, initial) => {
    const forward = upstreamRequest(upstream + incoming.url, { headers: incoming.headers });
    forward.on('error', () => downstream.destroy());
    forward.on('response', response => { response.resume(); downstream.destroy(); });
    forward.on('upgrade', (response, socket, head) => {
      socketUpgrades.push({ pathname: new URL(incoming.url, upstream).pathname, status: response.statusCode });
      const headers = ['HTTP/1.1 101 Switching Protocols'];
      for (let index = 0; index < response.rawHeaders.length; index += 2)
        headers.push(response.rawHeaders[index] + ': ' + response.rawHeaders[index + 1]);
      downstream.write([...headers, '', ''].join('\r\n'));
      if (initial.length) socket.write(initial);
      if (head.length) downstream.write(head);
      downstream.once('close', () => socket.destroy());
      socket.once('close', () => downstream.destroy());
      socket.on('error', () => downstream.destroy());
      downstream.on('error', () => socket.destroy());
      socket.pipe(downstream).pipe(socket);
    });
    forward.end();
  });
  await new Promise((resolve, reject) => {
    proxy.once('error', reject);
    proxy.listen(0, '127.0.0.1', resolve);
  });
  const port = proxy.address().port;
  const origin = 'https://' + fixtureHost + ':' + port;
  const probe = (path, method = 'GET', headers = {}) => new Promise((resolve, reject) => {
    const call = request({ hostname: '127.0.0.1', port, path, method, ca: cert, servername: fixtureHost,
      headers: { Host: new URL(origin).host, ...headers } }, response => {
      const body = [];
      response.on('data', chunk => body.push(chunk));
      response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, body: Buffer.concat(body).toString() }));
    });
    call.setTimeout(5000, () => call.destroy(new Error('TLS probe timed out: ' + path)));
    call.on('error', reject);
    call.end();
  });
  return { origin, fingerprint, socketUpgrades, probe, close() { sockets.forEach(socket => socket.destroy()); proxy.close(); } };
}

function mockDiscordApi() {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.origin !== discordOrigin) return realFetch(input, init);
    if (url.pathname === '/api/oauth2/token') {
      const code = init.body.get('code');
      if (userIds.includes(code)) return Response.json({ access_token: code });
    }
    if (url.pathname === '/api/v10/users/@me') {
      const id = new Headers(init.headers).get('authorization')?.slice(7);
      if (userIds.includes(id)) return Response.json({ id, username: `Rider ${id.at(-1)}` });
    }
    if (url.pathname === `/api/v10/applications/${applicationId}/activity-instances/${activityId}` &&
        new Headers(init.headers).get('authorization') === 'Bot activity-test-token') {
      return Response.json({ application_id: applicationId, instance_id: activityId, users: userIds });
    }
    return Response.json({ error: 'fixture_not_found' }, { status: 404 });
  };
}

async function run() {
  const previewOrigin = 'http://127.0.0.1:4269';
  const serverOrigin = 'http://127.0.0.1:4270';
  const browsers = [];
  let tls;
  let server;
  let preview;
  const directory = await mkdtemp(joinPath(tmpdir(), 'rdo-discord-tls-'));
  const eventually = async (url, check) => {
    for (let i = 0; i < 70; i++) {
      const response = await fetch(url, { signal: AbortSignal.timeout(1000) }).catch(() => null);
      if (response && await check(response)) return;
      if (server.exitCode !== null || preview.exitCode !== null) throw new Error('Production fixture exited');
      await delay(300);
    }
    throw new Error(`Endpoint failed to become ready: ${url}`);
  };
  try {
    tls = await createTlsFixture(previewOrigin, directory);
    const { origin, probe } = tls;
    const output = renderEvidence ? ['--outDir', joinPath(directory, 'fixture-build')] : [];
    if (renderEvidence) {
      execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', ...output], {
        cwd: 'apps/client', env: { ...process.env, VITE_RDO_SESSION_EVIDENCE: '1' }, stdio: ['ignore', 'ignore', 'inherit'],
      });
    }
    server = spawn(process.execPath, ['--import', import.meta.url, 'apps/server/dist/index.js'], {
      env: {
        ...process.env, NODE_ENV: 'production', DATABASE_URL: 'pglite', PGLITE_DATA_DIR: joinPath(directory, 'accounts'),
        PORT: '4270', RDO_SERVER_HOST: '127.0.0.1', RDO_INITIAL_OWNER_PASSWORD: '',
        PUBLIC_ORIGIN: origin,
        DISCORD_CLIENT_ID: applicationId, DISCORD_CLIENT_SECRET: 'activity-test-secret',
        DISCORD_BOT_TOKEN: 'activity-test-token', RDO_ACTIVITY_FIXTURE: '1',
      },
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    preview = spawn(process.execPath, [
      'node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4269', '--strictPort', ...output,
    ], {
      cwd: 'apps/client',
      env: { ...process.env, RDO_DISCORD_PREVIEW: '1', RDO_API_TARGET: serverOrigin, RDO_PREVIEW_ALLOWED_HOST: fixtureHost },
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    await eventually(serverOrigin + '/health', response => response.ok);
    await eventually(previewOrigin + '/', response => response.ok);
    const html = await probe('/');
    assert.equal(html.status, 200, 'Vite preview must accept the configured public Host through TLS');
    assert.match(html.headers['content-type'], /^text\/html/);
    assert.match(html.headers['content-security-policy'] ?? '', /frame-ancestors .*https:\/\/discord\.com/);
    const config = await probe('/api/discord/activity-config');
    assert.equal(config.status, 200);
    assert.equal(JSON.parse(config.body).applicationId, applicationId);
    const profile = await probe('/api/session-profiles/default/discord');
    assert.equal(profile.status, 200);
    const revision = JSON.parse(profile.body).profile.revision;
    const manifest = await probe('/api/session-profiles/revisions/' + revision.id + '/manifest');
    assert.equal(manifest.status, 200);
    assert.equal(createHash('sha256').update(manifest.body).digest('hex'), revision.content.manifestSha256);
    const capabilities = await probe('/api/auth/capabilities');
    assert.equal(capabilities.status, 200);
    assert.equal(JSON.parse(capabilities.body).accounts, true);
    assert.equal((await probe('/api/admin/users')).status, 404);
    const horse = await probe('/runtime/player-models/horses/horse-04/model.glb', 'HEAD');
    assert.equal(horse.status, 200);
    assert.equal(horse.headers['content-type'], 'model/gltf-binary');
    const launchBrowser = () => chromium.launch({
      args: ['--enable-unsafe-swiftshader', '--disable-features=LocalNetworkAccessChecks',
        ...(startupProfile ? ['--use-angle=swiftshader'] : []),
        '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
        '--host-resolver-rules=MAP ' + fixtureHost + ' 127.0.0.1',
        '--ignore-certificate-errors-spki-list=' + tls.fingerprint],
    });
    const browser = await launchBrowser();
    browsers.push(browser);
    if (renderEvidence || startupProfile) browsers.push(await launchBrowser());

    if (!renderEvidence && !startupProfile) {
      const soloPage = await browser.newPage({ viewport: { width: 960, height: 620 } });
      const soloRequests = [];
      soloPage.on('request', request => soloRequests.push(request.url()));
      await soloPage.addInitScript(() => {
        for (const method of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
          Object.defineProperty(WebGL2RenderingContext.prototype, method, { configurable: true, value() {} });
        }
      });
      await soloPage.goto(origin);
      await soloPage.getByRole('button', { name: 'Start Solo Lobby' }).click();
      await soloPage.getByRole('button', { name: 'Singleplayer starten' }).click();
      await soloPage.locator('[data-game-ready=true], [data-error-detail]').first().waitFor({ timeout: 90000 });
      if (await soloPage.locator('[data-error-detail]').count()) throw new Error(await soloPage.locator('[data-error-detail]').textContent());
      const soloInteriorRequests = soloRequests.filter(url => url.includes('/runtime/valentine/verified-scene/interiors/'));
      assert.ok(soloInteriorRequests.length < 51,
        `Outdoor singleplayer startup should not download every interior appearance (${soloInteriorRequests.length}: ${soloInteriorRequests.join(', ')}).`);
      await soloPage.close();
    }

    const join = async (id, horse) => {
      const size = renderEvidence || startupProfile ? { width: 760, height: 440 } : { width: 960, height: 620 };
      const owner = renderEvidence || startupProfile ? browsers[userIds.indexOf(id)] : browser;
      const context = await owner.newContext({ viewport: size });
      const page = await context.newPage();
      if (startupProfile && startupMibPerSecond > 0) {
        const cdp = await context.newCDPSession(page);
        await cdp.send('Network.emulateNetworkConditions', {
          offline: false, latency: 100, downloadThroughput: startupMibPerSecond * 1024 ** 2, uploadThroughput: -1,
        });
      }
      const requests = [];
      const responses = [];
      const socketFrames = [];
      page.on('request', request => requests.push(request.url()));
      page.on('response', response => responses.push({ url: response.url(), method: response.request().method(), status: response.status() }));
      page.on('websocket', socket => socket.on('framereceived', () => socketFrames.push(socket.url())));
      page.on('pageerror', error => console.error(error.message));
      page.on('requestfailed', request => {
        if (request.isNavigationRequest()) console.error(request.failure()?.errorText);
      });
      page.on('console', message => {
        if (message.type() === 'error' && !/\b(401|404)\b/.test(message.text())) console.error(message.text());
      });
      await page.addInitScript(({ horse, origin, rendering, profiling }) => {
        if (location.origin !== origin) return;
        if (profiling) {
          performance.setResourceTimingBufferSize(4000);
          document.addEventListener('click', event => {
            try {
              if (!(event?.target instanceof Element)) return;
              if (event.target.closest('button[data-action="join-discord"]')) performance.mark('fixture:join-click');
            } catch (error) { console.error('Could not measure the join click.', error); }
          }, { capture: true });
          let markedReady = false;
          let markedPeer = false;
          const observer = new MutationObserver(() => {
            try {
              if (!markedReady && document.querySelector('[data-session-state="playing"]')) {
                performance.mark('fixture:ready');
                markedReady = true;
              }
              if (!markedPeer && document.querySelector('[data-remote-pairs="1"]')) {
                performance.mark('fixture:peer-visible');
                markedPeer = true;
              }
              if (markedReady && markedPeer) observer.disconnect();
            } catch (error) { console.error('Could not measure the session state.', error); }
          });
          observer.observe(document, { subtree: true, attributes: true, attributeFilter: ['data-session-state', 'data-remote-pairs'] });
          for (const method of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
            const draw = WebGL2RenderingContext.prototype[method];
            WebGL2RenderingContext.prototype[method] = function (...args) {
              draw.apply(this, args);
              if (!window.fixtureFirstDraw) {
                window.fixtureFirstDraw = true;
                const info = this.getExtension('WEBGL_debug_renderer_info');
                window.fixtureRenderer = info && this.getParameter(info.UNMASKED_RENDERER_WEBGL);
                performance.mark('fixture:first-draw');
              }
            };
          }
        }
        localStorage.setItem('rdo-rpg:model-preview:guest:horses', horse);
        if (rendering) {
          localStorage.setItem('rdo-rpg:app-settings:v1', JSON.stringify({ version: 1, pixelRatioCap: 1, reducedMotion: true }));
          const NativeWebSocket = window.WebSocket;
          window.fixtureSockets = [];
          window.WebSocket = class extends NativeWebSocket {
            constructor(...args) {
              super(...args);
              if (new URL(this.url).pathname.startsWith('/colyseus/')) window.fixtureSockets.push(this);
            }
          };
          return;
        }
        for (const method of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
          Object.defineProperty(WebGL2RenderingContext.prototype, method, { configurable: true, value() {} });
        }
      }, { horse, origin, rendering: Boolean(renderEvidence || startupProfile), profiling: Boolean(startupProfile) });
      const frameUrl = `${origin}/?frame_id=test&instance_id=${activityId}&platform=desktop`;
      await page.route(discordOrigin + '/activity-contract-test', route => route.fulfill({
        contentType: 'text/html',
        body: `<script>
          window.commands = [];
          const user = { id: ${JSON.stringify(id)}, username: 'Rider', discriminator: '0', public_flags: 0 };
          addEventListener('message', event => {
            if (event.origin !== ${JSON.stringify(origin)} || !Array.isArray(event.data)) return;
            const [opcode, request] = event.data;
            const reply = body => event.source.postMessage([1, body], event.origin);
            if (opcode === 0) {
              commands.push('READY');
              reply({ cmd: 'DISPATCH', evt: 'READY', nonce: null,
                data: { v: 1, user, config: { api_endpoint: 'discord.com', environment: 'production' } } });
            } else if (opcode === 1 && request.cmd === 'AUTHORIZE') {
              commands.push('AUTHORIZE');
              reply({ cmd: request.cmd, evt: null, nonce: request.nonce, data: { code: user.id } });
            } else if (opcode === 1 && request.cmd === 'AUTHENTICATE') {
              commands.push('AUTHENTICATE');
              reply({ cmd: request.cmd, evt: null, nonce: request.nonce, data: {
                access_token: request.args.access_token, user, scopes: ['identify', 'guilds'],
                expires: '2099-01-01', application: { id: ${JSON.stringify(applicationId)}, description: '', name: 'Valentine' }
              } });
            }
          });
        </script><iframe title="Activity" width="${size.width - 12}" height="${size.height - 16}" src="${frameUrl}"></iframe>`,
      }));
      await page.goto(discordOrigin + '/activity-contract-test');
      const app = page.frameLocator('iframe[title=Activity]');
      await app.getByRole('button', { name: 'Discord-Session beitreten' }).click();
      const frame = page.frames().find(item => item.url().startsWith(origin + '/'));
      return { page, app, frame, requests, responses, socketFrames };
    };
    const ready = async ({ app, frame }) => {
      await app.locator('[data-game-ready=true], [data-error-detail]').first().waitFor({ timeout: 90000 }).catch(async error => {
        throw new Error((await app.locator('body').innerText()).slice(-900), { cause: error });
      });
      const error = app.locator('[data-error-detail]');
      if (await error.count()) throw new Error(await error.textContent());
      if (startupProfile) {
        await app.locator('[data-session-state=playing]').waitFor({ timeout: 90000 });
        await frame.waitForFunction(() => window.fixtureFirstDraw, null, { timeout: 90000, polling: 100 });
        assert.match(await frame.evaluate(() => window.fixtureRenderer), /SwiftShader/i);
      }
    };
    const host = await join(userIds[0], 'horse-03');
    await ready(host);
    const hostInteriorRequests = host.requests.filter(url => url.includes('/runtime/valentine/verified-scene/interiors/'));
    assert.ok(hostInteriorRequests.length < 51,
      `Outdoor Discord startup should not download every interior appearance (${hostInteriorRequests.length}: ${hostInteriorRequests.join(', ')}).`);
    console.log('Embedded SDK host entered Valentine.');
    const guest = await join(userIds[1], 'horse-04');
    await ready(guest);
    const assignedAppearances = await Promise.all([host, guest].map(({ app }) =>
      app.locator('[data-game-ready=true]').getAttribute('data-player-character-variant')));
    assert.ok(assignedAppearances.every(url => /^\/runtime\/valentine\/character-variants\//.test(url ?? '')));
    assert.notEqual(assignedAppearances[0], assignedAppearances[1]);
    let saveStartupProfile;
    if (startupProfile) {
      const headers = {};
      const script = /src="(\/assets\/[^"]+\.js)"/.exec(html.body)?.[1];
      for (const path of ['/', script, '/api/session-profiles/revisions/' + revision.id + '/manifest',
        '/runtime/player-models/horses/horse-04/model.glb',
        '/runtime/valentine/verified-scene/models/authored/valentine-landscape-v2.glb'].filter(Boolean)) {
        const method = path.startsWith('/runtime/') ? 'HEAD' : 'GET';
        const { status, headers: response } = await probe(path, method, { 'Accept-Encoding': 'gzip, br' });
        headers[path] = { status, cache: response['cache-control'], encoding: response['content-encoding'],
          length: response['content-length'], etag: response.etag, vary: response.vary };
      }
      await mkdir(startupProfile, { recursive: true });
      saveStartupProfile = async () => {
        const [hostTiming, guestTiming] = await Promise.all([recordStartup(host), recordStartup(guest)]);
        await writeFile(joinPath(startupProfile, 'startup.json'), JSON.stringify({
          host: hostTiming, guest: guestTiming, headers, startupLimitMs, startupMibPerSecond,
        }, null, 2));
        return [hostTiming, guestTiming];
      };
      const [hostTiming, guestTiming] = await saveStartupProfile();
      console.log('Start to ready / first WebGL draw (ms):', hostTiming.marks, guestTiming.marks);
      for (const { marks } of [hostTiming, guestTiming]) {
        assert.ok(marks['fixture:ready'] < startupLimitMs, 'Spawn must be ready within ' + startupLimitMs + ' ms');
        assert.ok(marks['fixture:first-draw'] < startupLimitMs, 'First WebGL draw must start within ' + startupLimitMs + ' ms');
      }
    }
    let timings;
    try {
      await Promise.all([host, guest].map(({ app }) => app.locator('[data-game-ready=true][data-remote-pairs="1"]')
        .waitFor({ timeout: renderEvidence ? 60000 : 30000 })));
    } finally {
      timings = await saveStartupProfile?.();
    }
    if (timings) {
      const [, guestTiming] = timings;
      const guestReadyAt = guestTiming.timeOriginMs + guestTiming.marks['fixture:ready'];
      const visibilityMs = timings.map(({ timeOriginMs, marks }) => Math.max(0, timeOriginMs + marks['fixture:peer-visible'] - guestReadyAt));
      console.log('Peer visible after both clients were ready (ms):', visibilityMs);
      assert.ok(visibilityMs.every(ms => ms < 30000), 'Both clients must display the peer pair within 30 seconds of readiness');
    }
    for (const { page, responses, socketFrames } of [host, guest]) {
      assert.deepEqual(await page.evaluate(() => window.commands), ['READY', 'AUTHORIZE', 'AUTHENTICATE']);
      assert.ok(responses.some(({ url, method, status }) => url === origin + '/api/token' && method === 'POST' && status === 200));
      assert.ok(responses.some(({ url, method, status }) => url === origin + '/colyseus/matchmake/joinOrCreate/discord_valentine' && method === 'POST' && status === 200));
      assert.ok(responses.some(({ url, status }) => url === origin + '/api/session-profiles/revisions/' + revision.id + '/manifest' && status === 200));
      assert.ok(socketFrames.some(url => url.startsWith(origin.replace('https:', 'wss:') + '/colyseus/')));
    }
    assert.equal(tls.socketUpgrades.filter(({ pathname, status }) => pathname.startsWith('/colyseus/') && status === 101).length, 2);
    console.log('TLS preview: HTML/CSP, OAuth and instance, profile/manifest, GLB, matchmake and WSS passed with two Discord fixture contexts.');
    if (startupProfile) {
      for (const [label, { app }] of [['host', host], ['guest', guest]]) {
        await app.locator('canvas').screenshot({ path: joinPath(startupProfile, label + '.png'), timeout: 15000 })
          .catch(() => console.warn('Startup screenshot failed for ' + label));
      }
    }
    if (renderEvidence) await playTogether(host, guest, revision.id);
  } finally {
    await Promise.all(browsers.map(browser => browser.close()));
    tls?.close();
    await Promise.all([server, preview].map(async child => {
      if (!child || child.exitCode !== null || child.signalCode !== null) return;
      const exited = once(child, 'exit');
      child.kill();
      await exited;
    }));
    await rm(directory, { recursive: true, force: true });
  }
}

if (process.env.RDO_ACTIVITY_FIXTURE === '1') mockDiscordApi();
else await run();
