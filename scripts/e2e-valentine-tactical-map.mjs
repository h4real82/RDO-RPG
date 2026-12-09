import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';
import { TACTICAL_RACE_GRANT, TACTICAL_RACE_REQUEST, TACTICAL_REQUEST, TACTICAL_SNAPSHOT } from '../packages/shared/dist/index.js';

const { values } = parseArgs({ options: {
  scenario: { type: 'string', default: 'rendering' },
  origin: { type: 'string', default: 'http://127.0.0.1:4318' },
  evidence: { type: 'string' },
} });
assert.ok(['rendering', 'activity'].includes(values.scenario), 'Choose rendering or activity');
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-background-timer-throttling'] });
const results = [];

async function serveSoloSession(page) {
  const manifestUrl = '/runtime/valentine/verified-scene/rdo_world_manifest.json';
  const manifest = await readFile(new URL('../data' + manifestUrl, import.meta.url));
  const manifestSha256 = createHash('sha256').update(manifest).digest('hex');
  await page.route('**/api/**', route => route.fulfill({ json: { accounts: false, discordLink: false } }));
  await page.route('**/api/session-profiles/default/singleplayer', route => route.fulfill({ json: {
    profile: { id: 'tactical-smoke', name: 'Valentine', revision: {
      id: 'tactical-smoke', number: 1, baseRevision: 'sha256:' + manifestSha256,
      content: { kind: 'configured-valentine', manifestUrl, manifestSha256, publishedRevisions: {} },
    } },
  } }));
  await page.route('**/api/session-profiles/revisions/tactical-smoke/manifest', route =>
    route.fulfill({ body: manifest, contentType: 'application/json' }));
}

async function renderedFrames(frame, count) {
  const start = await frame.evaluate(() => window.__rdoPreview.getState().frame);
  await frame.waitForFunction(target => window.__rdoPreview.getState().frame >= target, start + count);
}

async function capture(page, frame, name, clip) {
  const path = values.evidence && join(values.evidence, name + '.png');
  const screenshot = await page.screenshot({ path, clip, timeout: 45_000 });
  return frame.evaluate(async encoded => {
    const response = await fetch('data:image/png;base64,' + encoded);
    const bitmap = await createImageBitmap(await response.blob());
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    const { data } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
    let terrain = 0, pale = 0, gold = 0, dark = 0;
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      if (r < 90 && g >= 59 && b > r + 16) terrain++;
      if (r > 140 && g > 170 && b > 140) pale++;
      if (r > 160 && g > 130 && r > b + 22) gold++;
      if (r < 30 && g < 51 && b < 65) dark++;
    }
    bitmap.close();
    return { terrain, pale, gold, dark };
  }, screenshot.toString('base64'));
}

async function stationPixel(frame, surface) {
  const box = await surface.boundingBox();
  const offset = await frame.evaluate(async ({ width, height }) => {
    const atlas = await window.__rdoPreview.getTacticalAtlas();
    const { terrain } = atlas;
    const station = atlas.references.find(ref => ref.referenceId === '1').proxies[0];
    const average = values => values.reduce((a, b) => a + b, 0) / values.length;
    const x = average(station.footprint.map(point => point[0]));
    const z = average(station.footprint.map(point => point[1]));
    const heights = terrain.heights.filter(Number.isFinite);
    const datum = (Math.min(...heights) + Math.max(...heights)) / 2;
    const angle = Math.atan2(275, 650);
    const scale = height / (560 * Math.max(1, .83 * height / width));
    return {
      x: width / 2 + (x - terrain.origin[0] - (terrain.columns - 1) * terrain.step / 2) * scale,
      y: height / 2 + ((z - terrain.origin[1] - (terrain.rows - 1) * terrain.step / 2)
        * Math.cos(angle) - (station.maxY - datum) * Math.sin(angle)) * scale,
    };
  }, { width: box.width, height: box.height });
  return { x: box.x + offset.x, y: box.y + offset.y };
}

async function checkActivities() {
  const stable = 'action:val-03-stable-ext/ground/horse-dealer';
  const action = (page, name) => page.locator(`[data-action="${name}"]`);
  const pages = [];
  const rooms = [];
  const provision = async (horse, skipDraws = false) => {
    const page = await browser.newPage({ viewport: { width: 1100, height: 720 }, reducedMotion: 'reduce' });
    pages.push(page);
    page.on('pageerror', error => console.error(error.message));
    await page.addInitScript(({ horse, skipDraws }) => {
      localStorage.setItem('rdo-rpg:model-preview:guest:characters', 'cowboy-01');
      localStorage.setItem('rdo-rpg:model-preview:guest:horses', horse);
      window.drawActivityFrames = !skipDraws;
      for (const method of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
        const draw = WebGL2RenderingContext.prototype[method];
        WebGL2RenderingContext.prototype[method] = function (...args) {
          if (window.drawActivityFrames) draw.apply(this, args);
        };
      }
    }, { horse, skipDraws });
    await page.goto(values.origin);
    return page;
  };
  const ready = page => page.locator('[data-game-ready=true]').waitFor({ state: 'attached', timeout: 90_000 });
  const state = (page, status, eventCount) => page.waitForFunction(({ stable, status, eventCount }) => {
    const preview = window.__rdoPreview;
    if (preview?.getTacticalSession().status !== 'ready') return false;
    const marker = preview.getTacticalActivities().find(({ offer }) => offer.id === stable);
    return (marker?.status ?? 'unknown') === status && (marker?.events.length ?? 0) === eventCount
      && { marker: marker ?? null };
  }, { stable, status, eventCount }, { polling: 150, timeout: 15_000 }).then(async handle => (await handle.jsonValue()).marker)
    .catch(async cause => {
      const observed = await page.evaluate(id => ({
        marker: window.__rdoPreview?.getTacticalActivities().find(({ offer }) => offer.id === id),
        stream: window.__rdoPreview?.getTacticalSession().streams?.activities,
      }), stable);
      throw new Error(`Expected stable status ${status} with ${eventCount} events. Observed ${JSON.stringify(observed)}`, { cause });
    });
  const { Client } = createRequire(new URL('../apps/client/package.json', import.meta.url))('colyseus.js');
  const endpoint = new URL('/colyseus', values.origin);
  endpoint.protocol = endpoint.protocol === 'https:' ? 'wss:' : 'ws:';
  const driver = new Client(endpoint.href);
  const request = (room, message, reply, body) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => { off(); reject(new Error(`Missing ${reply}`)); }, 5000);
    const off = room.onMessage(reply, data => { clearTimeout(timer); off(); resolve(data); });
    room.send(message, body);
  });
  async function commit(room, x) {
    assert.equal((await request(room, 'reserve_player_pair', 'player_pair_result', {
      characterId: 'cowboy-03', horseId: 'horse-01', characterColor: 'original',
    })).status, 'reserved');
    assert.equal((await request(room, 'commit_player_pair', 'player_pair_result', {
      player: { x, y: 115, z: -788 }, mount: { x: x + 2, y: 115, z: -788 },
      footprint: { halfWidth: .5, halfLength: 1, height: 2 },
    })).status, 'joined');
  }
  try {
    const host = await provision('horse-03', true);
    await action(host, 'private-lobby').click();
    await action(host, 'create-private').click();
    await ready(host);
    await host.keyboard.press('Escape');
    const invite = await host.getByRole('textbox', { name: 'Einladungscode' }).inputValue();
    const [roomId, inviteCode] = invite.split('.');
    assert.ok(roomId && inviteCode);
    await host.keyboard.press('Escape');
    console.log('Activity: host ready.');

    const guest = await provision('horse-04', true);
    await action(guest, 'private-lobby').click();
    await guest.locator('input[name=invite]').fill(invite);
    await guest.locator('[data-pair-invite] button[type=submit]').click();
    const models = guest.locator('[data-pair-models]');
    await Promise.race([ready(guest), models.waitFor({ timeout: 90_000 })]);
    if (await models.isVisible()) {
      await models.locator('[name=horses]').selectOption('horse-04');
      await models.getByRole('button', { name: 'OK', exact: true }).click();
    }
    await ready(guest);
    await Promise.all([state(host, 'unknown', 0), state(guest, 'unknown', 0)]);
    assert.ok(await guest.evaluate(() => window.__rdoPreview.getTacticalActivities().some(({ offer }) => offer.catalogAvailable)));
    console.log('Activity: catalog offers are visible without implying an active room race.');

    const rider = await driver.joinById(roomId, { pairedJoin: true, inviteCode });
    rooms.push(rider);
    rider.onMessage('*', () => {});
    const isolated = await driver.create('private_session', { pairedJoin: true });
    rooms.push(isolated);
    const leaked = [];
    isolated.onMessage('tactical_delta', delta => { if (delta.stream === 'activities') leaked.push(delta); });
    isolated.onMessage('*', () => {});
    assert.equal(await request(rider, TACTICAL_RACE_REQUEST, TACTICAL_RACE_GRANT), null);
    await commit(rider, -310);
    await commit(isolated, -320);
    const grant = await request(rider, TACTICAL_RACE_REQUEST, TACTICAL_RACE_GRANT, { roomId: isolated.id, status: 'inProgress' });
    assert.ok(typeof grant === 'string');
    const race = await driver.create('horse_race', { tacticalRaceGrant: grant });
    rooms.push(race);
    race.onMessage('*', () => {});
    await assert.rejects(() => driver.joinById(race.id, { tacticalRaceGrant: grant }), /TACTICAL_RACE_ADMISSION_REQUIRED/);
    const foreign = await request(isolated, TACTICAL_RACE_REQUEST, TACTICAL_RACE_GRANT);
    await assert.rejects(() => driver.joinById(race.id, { tacticalRaceGrant: foreign }), /TACTICAL_RACE_ADMISSION_REQUIRED/);
    assert.equal((await state(guest, 'available', 0)).personal, false);
    console.log('Activity: the admitted race lobby is visible.');

    const started = await request(race, 'start_race', 'race_started');
    const snapshot = await request(rider, TACTICAL_REQUEST, TACTICAL_SNAPSHOT);
    assert.equal(snapshot.scope.roomId, roomId);
    assert.ok(snapshot.streams.activities.entries.some(entry => entry.kind === 'event' && entry.startsAtMs === started.startTime));
    console.log('Activity: the race room published the start and its event.');
    const live = await Promise.all([state(host, 'inProgress', 1), state(guest, 'inProgress', 1)]);
    assert.deepEqual(live[0], live[1]);
    assert.ok(snapshot.streams.activities.entries.some(entry => entry.id === live[0].events[0].id));
    assert.deepEqual((await request(isolated, TACTICAL_REQUEST, TACTICAL_SNAPSHOT)).streams.activities.entries, []);
    console.log('Activity: both clients see the same server round and event; foreign scope excluded.');

    await host.bringToFront();
    await host.evaluate(() => { window.drawActivityFrames = true; });
    await host.locator('[data-tactical-open]').click();
    await renderedFrames(host, 3);
    const surface = host.locator('.tactical-map__surface');
    const box = await surface.boundingBox();
    const { x, z } = live[0].offer.position;
    const { datum, centreX, centreZ, projectedY } = await host.evaluate(async ({ x, y, z }) => {
      const { tacticalTerrainHeight } = await import('/src/game/tactical/TacticalAtlas.ts');
      const { terrain } = await window.__rdoPreview.getTacticalAtlas();
      const heights = terrain.heights.filter(Number.isFinite);
      return {
        datum: (Math.min(...heights) + Math.max(...heights)) / 2,
        centreX: terrain.origin[0] + (terrain.columns - 1) * terrain.step / 2,
        centreZ: terrain.origin[1] + (terrain.rows - 1) * terrain.step / 2,
        projectedY: (tacticalTerrainHeight(terrain, x, z) ?? y) + 8,
      };
    }, live[0].offer.position);
    const angle = Math.atan2(275, 650);
    const scale = box.height / (560 * Math.max(1, .83 * box.height / box.width));
    await host.mouse.click(
      box.x + box.width / 2 + (x - centreX) * scale,
      box.y + box.height / 2 + ((z - centreZ) * Math.cos(angle) - (projectedY - datum) * Math.sin(angle)) * scale,
    );
    const selected = host.locator('[data-tactical-selection]');
    await selected.filter({ hasText: /Runde läuft im Raum.*Aktives Raumereignis/ }).waitFor();
    if (values.evidence) await host.screenshot({ path: join(values.evidence, 'rdo-34-activity.png'), timeout: 45_000 });

    await request(race, 'retire', 'race_completed');
    await Promise.all([state(host, 'unavailable', 0), state(guest, 'unavailable', 0)]);
    await selected.filter({ hasText: /Raum nicht verfügbar/ }).waitFor();
    await race.leave();
    await state(host, 'unknown', 0);
    assert.deepEqual(leaked, []);
    console.log('Activity: the round and hotspot disappear on completion; catalog offers stay independent.');
  } finally {
    await Promise.allSettled(pages.map(page => page.close()));
    for (const room of rooms) if (room.connection?.isOpen) room.connection.close();
  }
}

try {
  if (values.evidence) await mkdir(values.evidence, { recursive: true });
  if (values.scenario === 'activity') await checkActivities();
  else for (const fixture of [
    { name: 'desktop', width: 1100, height: 720, dpr: 1 },
    { name: 'embedded', width: 560, height: 710, dpr: 2 },
  ]) {
    const page = await browser.newPage({
      viewport: { width: fixture.width, height: fixture.height },
      reducedMotion: 'reduce', deviceScaleFactor: fixture.dpr,
      hasTouch: fixture.name === 'embedded',
    });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (/Could not update game frame|THREE\.WebGLProgram|Taktikkarten-Eingabe fehlgeschlagen/.test(message.text())) errors.push(message.text());
    });
    const origin = values.origin;
    if (fixture.name === 'embedded') {
      await page.route('**/blank-tactical-host', route => route.fulfill({
        contentType: 'text/html',
        body: '<iframe title="Valentine" style="position:absolute;left:34px;top:45px;width:486px;height:610px;border:0" src="/map-preview.html"></iframe>',
      }));
      await page.goto(origin + '/blank-tactical-host');
    } else {
      await serveSoloSession(page);
      await page.goto(origin + '/?view=app-concept');
      for (const action of ['modes', 'new-solo', 'launch-solo']) await page.locator(`[data-action=${action}]`).click();
    }
    const frame = fixture.name === 'embedded'
      ? await (await page.locator('iframe').elementHandle()).contentFrame()
      : page.mainFrame();
    const open = frame.locator('[data-tactical-open]');
    const close = frame.locator('[data-tactical-close]');
    const map = frame.locator('.tactical-map');
    const surface = map.locator('.tactical-map__surface');
    await open.waitFor({ timeout: 120_000 });
    await renderedFrames(frame, 10);
    assert.equal(await map.getAttribute('data-tactical-motion'), 'reduced');
    const compactImage = await capture(page, frame, fixture.name + '-compact', await surface.boundingBox());
    assert.ok(compactImage.terrain > 100 && compactImage.gold > 4, JSON.stringify(compactImage));
    const baseline = await frame.evaluate(() => window.__rdoPreview.getTacticalRendererState());

    await open.focus();
    await (fixture.name === 'embedded' ? open.tap() : page.keyboard.press('l'));
    await close.waitFor();
    assert.equal(await close.evaluate(el => el === document.activeElement), true);
    await renderedFrames(frame, 3);
    const surfaceBox = await surface.boundingBox();
    if (fixture.name === 'embedded') assert.equal(surfaceBox.x, 34);
    const station = await stationPixel(frame, surface);
    if (fixture.name === 'embedded') {
      const touch = await page.context().newCDPSession(page);
      const start = { x: 268, y: 310 };
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...start, x: start.x + 45 }] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await renderedFrames(frame, 2);
      await page.touchscreen.tap(station.x + 45, station.y);
    } else {
      await page.mouse.click(station.x, station.y);
    }
    const selected = frame.locator('[data-tactical-selection]');
    assert.equal(await selected.textContent(), '1 · Bahnhof');
    const briefingImage = await capture(page, frame, fixture.name + '-briefing', surfaceBox);
    assert.ok(briefingImage.terrain > 4000 && briefingImage.pale > 400 && briefingImage.dark > 1000, JSON.stringify(briefingImage));
    const state = await frame.evaluate(() => window.__rdoPreview.getState());
    await page.keyboard.down('w');
    await page.keyboard.press('f');
    await page.keyboard.press('ArrowRight');
    await renderedFrames(frame, 4);
    await page.keyboard.up('w');
    const during = await frame.evaluate(() => window.__rdoPreview.getState());
    assert.deepEqual(during.player, state.player);
    assert.deepEqual(during.cameraPosition, state.cameraPosition);
    const active = await frame.evaluate(() => window.__rdoPreview.getTacticalRendererState());
    assert.deepEqual(active, baseline);
    await frame.getByRole('checkbox', { name: 'Sektoren' }).uncheck();
    await page.keyboard.press('Escape');
    await open.waitFor();
    assert.equal(await open.evaluate(el => el === document.activeElement), true);
    assert.equal(await frame.getByText('Spielmenü · Valentine', { exact: true }).count(), 0);
    if (fixture.name === 'desktop') assert.equal(await page.locator('.app-concept').getAttribute('data-session-state'), 'playing');
    await open.click();
    assert.equal(await frame.getByRole('checkbox', { name: 'Sektoren' }).isChecked(), false);
    assert.equal(await selected.textContent(), '1 · Bahnhof');

    if (fixture.name === 'desktop') {
      await frame.evaluate(() => {
        const canvas = document.querySelector('.app-world > canvas');
        window.tacticalLoss = canvas.getContext('webgl2').getExtension('WEBGL_lose_context');
        window.tacticalLoss.loseContext();
      });
      const fallback = frame.getByText(/Grafikverbindung unterbrochen/);
      await fallback.waitFor();
      await frame.evaluate(() => window.tacticalLoss.restoreContext());
      await fallback.waitFor({ state: 'hidden' });
      await renderedFrames(frame, 3);
      const restored = await capture(page, frame, 'desktop-restored', await surface.boundingBox());
      assert.ok(restored.terrain > 4000, JSON.stringify(restored));
      assert.deepEqual(await frame.evaluate(() => window.__rdoPreview.getTacticalRendererState()), baseline);
      await page.keyboard.press('Escape');
      await page.keyboard.press('Escape');
      await page.locator('[data-action=leave]').click();
      assert.equal(await map.count(), 0);
    }
    assert.deepEqual(errors, []);
    results.push({ fixture: fixture.name, compactImage, briefingImage });
    await page.close();
  }
  console.log(JSON.stringify(results));
} finally {
  await browser.close();
}
