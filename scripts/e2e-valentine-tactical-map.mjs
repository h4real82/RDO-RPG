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
  angle: { type: 'string', default: 'swiftshader' },
  'runtime-root': { type: 'string' },
} });
assert.ok(['rendering', 'activity', 'routing', 'inspector'].includes(values.scenario), 'Choose rendering, activity, routing or inspector');
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', `--use-angle=${values.angle}`, '--disable-background-timer-throttling'] });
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

async function buildingPixel(frame, surface, referenceId) {
  const box = await surface.boundingBox();
  const offset = await frame.evaluate(async ({ width, height, referenceId }) => {
    const atlas = await window.__rdoPreview.getTacticalAtlas();
    const { terrain } = atlas;
    const proxy = atlas.references.find(ref => ref.referenceId === referenceId).proxies[0];
    const average = values => values.reduce((a, b) => a + b, 0) / values.length;
    const x = average(proxy.footprint.map(point => point[0]));
    const z = average(proxy.footprint.map(point => point[1]));
    const roofY = referenceId === '8' ? 134.6269 : proxy.maxY;
    const heights = terrain.heights.filter(Number.isFinite);
    const datum = (Math.min(...heights) + Math.max(...heights)) / 2;
    const angle = Math.atan2(275, 650);
    const scale = height / (560 * Math.max(1, .83 * height / width));
    return {
      x: width / 2 + (x - terrain.origin[0] - (terrain.columns - 1) * terrain.step / 2) * scale,
      y: height / 2 + ((z - terrain.origin[1] - (terrain.rows - 1) * terrain.step / 2)
        * Math.cos(angle) - (roofY - datum) * Math.sin(angle)) * scale,
    };
  }, { width: box.width, height: box.height, referenceId });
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
      localStorage.setItem('rdo-rpg:app-settings:v1', JSON.stringify({ version: 1, reducedMotion: false }));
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
    await host.evaluate(async () => {
      const { TacticalMapRenderer } = await import('/src/game/tactical/TacticalMapRenderer.ts');
      const render = TacticalMapRenderer.prototype.render;
      TacticalMapRenderer.prototype.render = function (...args) {
        render.apply(this, args);
        const rings = markers => [...markers].flatMap(([id, { ring }]) => ring?.visible ? [{
          id, scale: ring.scale.x, opacity: ring.material.opacity, heightBelowPin: -ring.position.y,
        }] : []);
        window.tacticalActorRings = { players: rings(this.markers), npcs: rings(this.npcMarkers) };
      };
      window.drawActivityFrames = true;
    });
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
    const pinX = box.x + box.width / 2 + (x - centreX) * scale;
    const pinY = box.y + box.height / 2 + ((z - centreZ) * Math.cos(angle) - (projectedY - datum) * Math.sin(angle)) * scale;
    const beamPixels = async () => {
      const clip = { x: Math.round(pinX) - 3, y: Math.round(pinY) - 31, width: 7, height: 20 };
      const png = await host.screenshot({ clip });
      return host.evaluate(async encoded => {
        const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,' + encoded)).blob());
        const ctx = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d');
        ctx.drawImage(bitmap, 0, 0);
        const { data } = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
        bitmap.close();
        let warm = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i] > 170 && data[i] > data[i + 1] + 35 && data[i] > data[i + 2] + 60) warm++;
        }
        return warm;
      }, png.toString('base64'));
    };
    await host.mouse.click(pinX, pinY);
    const selected = host.locator('[data-tactical-selection]');
    await selected.filter({ hasText: /Runde läuft im Raum.*Aktives Raumereignis/ }).waitFor();
    const livePixels = await beamPixels();
    assert.ok(livePixels >= 15, `Expected a visible activity beam with reduced motion, got ${livePixels} warm pixels`);
    const readActorRings = () => window.tacticalActorRings;
    const staticRings = await host.evaluate(readActorRings);
    assert.ok(staticRings?.players.length >= 2 && staticRings.npcs.length >= 1, JSON.stringify(staticRings));
    for (const ring of [...staticRings.players, ...staticRings.npcs]) {
      assert.equal(ring.heightBelowPin, 4, 'The ring is anchored directly below its pin.');
      assert.ok(ring.opacity >= .6);
    }
    await renderedFrames(host, 3);
    assert.deepEqual(await host.evaluate(readActorRings), staticRings, 'Reduced motion keeps actor rings static.');
    if (values.evidence) await host.screenshot({ path: join(values.evidence, 'rdo-33-activity-live.png'), timeout: 45_000 });

    await host.emulateMedia({ reducedMotion: 'no-preference' });
    await host.locator('.tactical-map[data-tactical-motion=full]').waitFor({ timeout: 5000 });
    await host.waitForFunction(({ players, npcs }) => {
      const current = window.tacticalActorRings;
      const expanded = (before, after) => before.every(({ id, scale, opacity }) =>
        after.some(ring => ring.id === id && ring.scale > scale + .045 && ring.opacity < opacity - .04));
      return expanded(players, current.players) && expanded(npcs, current.npcs);
    }, staticRings, { timeout: 15_000 });
    if (values.evidence) await host.screenshot({ path: join(values.evidence, 'rdo-33-actor-rings-animated.png'), timeout: 45_000 });
    await host.emulateMedia({ reducedMotion: 'reduce' });
    await renderedFrames(host, 3);
    assert.deepEqual(await host.evaluate(readActorRings), staticRings);
    console.log(`Actor rings: ${staticRings.players.length} players, ${staticRings.npcs.length} NPCs, animated and static briefing verified.`);

    await request(race, 'retire', 'race_completed');
    await Promise.all([state(host, 'unavailable', 0), state(guest, 'unavailable', 0)]);
    await selected.filter({ hasText: /Raum nicht verfügbar/ }).waitFor();
    await renderedFrames(host, 2);
    const endedPixels = await beamPixels();
    assert.ok(endedPixels < 5, `Activity beam persisted after completion (${endedPixels} warm pixels)`);
    if (values.evidence) await host.screenshot({ path: join(values.evidence, 'rdo-33-activity-ended.png'), timeout: 45_000 });
    console.log(`Activity beam pixels: ${livePixels} live, ${endedPixels} after completion.`);
    await race.leave();
    await state(host, 'unknown', 0);
    assert.deepEqual(leaked, []);
    console.log('Activity: the round and hotspot disappear on completion; catalog offers stay independent.');
  } finally {
    await Promise.allSettled(pages.map(page => page.close()));
    for (const room of rooms) if (room.connection?.isOpen) room.connection.close();
  }
}

async function serveRuntimeFixtures(page) {
  if (values['runtime-root']) {
    const fixtureFiles = [
      ['player-models/characters/cowboy-01/model.glb', 'model/gltf-binary'],
      ['player-models/horses/horse-03/model.glb', 'model/gltf-binary'],
      ['valentine/local-preview/ground-truth-traces.json', 'application/json'],
    ];
    for (const [file, contentType] of fixtureFiles) {
      const path = join(values['runtime-root'], file);
      await page.route('**/runtime/' + file, route => route.fulfill({ path, contentType }));
    }
  }
}

async function checkRouting() {
  const page = await browser.newPage({ viewport: { width: 1300, height: 900 }, reducedMotion: 'reduce' });
  const errors = [];
  const diagnostics = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') diagnostics.push(message.text()); });
  await page.addInitScript(() => {
    localStorage.setItem('rdo-rpg:model-preview:guest:characters', 'cowboy-01');
    localStorage.setItem('rdo-rpg:model-preview:guest:horses', 'horse-03');
  });
  try {
    await serveSoloSession(page);
    await serveRuntimeFixtures(page);
    await page.goto(values.origin + '/?view=app-concept');
    for (const action of ['modes', 'start', 'spawn-station-road', 'launch-solo']) {
      await page.locator(`[data-action=${action}]`).click();
    }
    const open = page.locator('[data-tactical-open]');
    await open.waitFor({ timeout: 120_000 });
    console.log('Routing: station session loaded.');
    await renderedFrames(page, 25);
    await open.click();
    await renderedFrames(page, 5);
    const surface = page.locator('.tactical-map__surface');
    const bank = await buildingPixel(page, surface, '11');
    const briefing = page.locator('[data-tactical-route=briefing]');
    const compact = page.locator('[data-tactical-route=compact]');
    const hud = page.locator('[data-tactical-route=hud]');
    const start = await page.evaluate(() => window.__rdoPreview.getState().player);
    await page.mouse.click(bank.x, bank.y);
    await page.locator('[data-route-selection]').click();
    await page.waitForFunction(() => window.__rdoPreview.getTacticalRoute()?.status === 'active', null, { timeout: 20_000 })
      .catch(async cause => { throw new Error('Station → bank: ' + await briefing.textContent(), { cause }); });
    const planned = await page.evaluate(() => window.__rdoPreview.getTacticalRoute());
    assert.match(await briefing.textContent(), /Bank · Eingang · \d+ m · Wegpunkt/);
    const path = planned.legs.flat();
    assert.ok(Math.hypot(path[0].x + 199.9033, path[0].z + 651.4024) < 15);
    assert.ok(path.some(point => Math.hypot(point.x + 310.1441, point.z + 788.7001) < 24),
      'The route reaches the main street');
    assert.ok(planned.remaining > 100 && planned.waypoint);
    assert.equal(await briefing.textContent(), await hud.textContent());
    assert.equal(await compact.textContent(), await hud.textContent());
    assert.deepEqual(await page.evaluate(() => window.__rdoPreview.getState().player), start);
    if (values.evidence) await page.screenshot({ path: join(values.evidence, 'rdo-35-briefing.png') });
    await page.keyboard.press('Escape');
    await renderedFrames(page, 4);
    assert.equal(await compact.textContent(), await hud.textContent());
    if (values.evidence) await page.screenshot({ path: join(values.evidence, 'rdo-35-hud.png') });

    await open.click();
    await renderedFrames(page, 2);
    await page.keyboard.press('r');
    await page.waitForFunction(() => {
      const target = window.__rdoPreview.getTacticalRoute()?.target;
      return target && target.referenceId !== '11';
    });
    const box = await surface.boundingBox();
    await page.mouse.click(box.x + 10, box.y + box.height * .45);
    await page.waitForFunction(() => window.__rdoPreview.getTacticalRoute()?.target?.kind === 'unavailable'
      && document.querySelector('[data-tactical-route=briefing]').dataset.routeStatus === 'unreachable');
    assert.match(await briefing.textContent(), /nicht erreichbar/);
    assert.equal(await briefing.textContent(), await hud.textContent());
    await page.keyboard.press('Delete');
    await page.waitForFunction(() => document.querySelector('[data-tactical-route=briefing]').dataset.routeStatus === 'idle');
    assert.equal(await hud.textContent(), '');
    assert.deepEqual(errors, []);
    results.push({ fixture: 'routing', distance: planned.remaining, waypoint: planned.waypoint });
  } catch (error) {
    console.error('Routing diagnostics:', diagnostics.slice(-12), (await page.locator('body').innerText()).slice(-900));
    throw error;
  } finally { await page.close(); }
}

try {
  if (values.evidence) await mkdir(values.evidence, { recursive: true });
  if (values.scenario === 'activity') await checkActivities();
  else if (values.scenario === 'routing') await checkRouting();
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
    await serveRuntimeFixtures(page);
    await page.addInitScript(() => {
      localStorage.setItem('rdo-rpg:model-preview:guest:characters', 'cowboy-01');
      localStorage.setItem('rdo-rpg:model-preview:guest:horses', 'horse-03');
    });
    await serveSoloSession(page);
    const origin = values.origin;
    if (fixture.name === 'embedded') {
      await page.route('**/blank-tactical-host', route => route.fulfill({
        contentType: 'text/html',
        body: '<iframe title="Valentine" style="position:absolute;left:34px;top:45px;width:486px;height:610px;border:0" src="/?view=app-concept"></iframe>',
      }));
      await page.goto(origin + '/blank-tactical-host');
    } else {
      await page.addInitScript(() => {
        localStorage.setItem('rdo-rpg:app-settings:v1', JSON.stringify({ version: 1, reducedMotion: false }));
        const gl = WebGL2RenderingContext.prototype;
        const getUniformLocation = gl.getUniformLocation;
        const uniform1f = gl.uniform1f;
        const drawArrays = gl.drawArrays;
        const useProgram = gl.useProgram;
        const particlePrograms = new WeakSet();
        const currentPrograms = new WeakMap();
        const effectLocations = new WeakMap();
        window.tacticalEffects = {};
        window.tacticalParticleDraws = 0;
        window.tacticalShadeTreeDraws = 0;
        gl.useProgram = function (program) {
          currentPrograms.set(this, program);
          useProgram.call(this, program);
        };
        gl.drawArrays = function (mode, first, count) {
          if (mode === this.LINES && count === 6 * 62) window.tacticalShadeTreeDraws++;
          if (mode === this.POINTS && count > 0 && particlePrograms.has(currentPrograms.get(this))) {
            window.tacticalParticleDraws++;
          }
          drawArrays.call(this, mode, first, count);
        };
        const radarLocations = new WeakSet();
        window.tacticalRadarRadii = [];
        gl.getUniformLocation = function (program, name) {
          const location = getUniformLocation.call(this, program, name);
          if (location && name === 'radarRadius') radarLocations.add(location);
          if (location && name === 'particleClock') particlePrograms.add(program);
          if (location && ['particleClock', 'glow', 'scanWeight', 'scanOffset'].includes(name)) effectLocations.set(location, name);
          return location;
        };
        gl.uniform1f = function (location, value) {
          if (radarLocations.has(location)) window.tacticalRadarRadii.push(value);
          const effect = effectLocations.get(location);
          if (effect) window.tacticalEffects[effect] = value;
          uniform1f.call(this, location, value);
        };
      });
      await serveSoloSession(page);
      await page.goto(origin + '/?view=app-concept');
    }
    const frame = fixture.name === 'embedded'
      ? await (await page.locator('iframe').elementHandle()).contentFrame()
      : page.mainFrame();
    for (const action of ['modes', 'start', 'spawn-station-road', 'launch-solo']) {
      await frame.locator(`[data-action=${action}]`).click();
    }
    const open = frame.locator('[data-tactical-open]');
    const close = frame.locator('[data-tactical-close]');
    const map = frame.locator('.tactical-map');
    const surface = map.locator('.tactical-map__surface');
    await open.waitFor({ timeout: 120_000 }).catch(async cause => {
      const screen = await frame.locator('.app-concept').getAttribute('data-session-state', { timeout: 1000 }).catch(() => null);
      throw new Error(`Tactical map unavailable in ${fixture.name} (session: ${screen}, errors: ${errors.join('; ')})`, { cause });
    });
    await renderedFrames(frame, 10);
    assert.equal(await map.getAttribute('data-tactical-motion'), 'reduced');
    const compactImage = await capture(page, frame, fixture.name + '-compact', await surface.boundingBox());
    assert.ok(compactImage.terrain > 100 && compactImage.gold > 4, JSON.stringify(compactImage));
    if (fixture.name === 'desktop') assert.equal(await frame.evaluate(() => window.tacticalShadeTreeDraws), 0);
    const baseline = await frame.evaluate(() => window.__rdoPreview.getTacticalRendererState());
    const compactMetrics = await frame.evaluate(() => window.__rdoPreview.getTacticalRenderMetrics());
    assert.equal(compactMetrics.drawCalls.bloomMask, 0);

    await open.focus();
    await (fixture.name === 'embedded' ? open.tap() : page.keyboard.press('l'));
    await close.waitFor();
    assert.equal(await close.evaluate(el => el === document.activeElement), true);
    await renderedFrames(frame, 3);
    const briefingMetrics = await frame.evaluate(() => window.__rdoPreview.getTacticalRenderMetrics());
    assert.ok(briefingMetrics.instances.grid > 1 && briefingMetrics.instances.edges > 1);
    assert.ok(briefingMetrics.drawCalls.map > 0 && briefingMetrics.drawCalls.bloomMask > 0);
    assert.equal(briefingMetrics.drawCalls.composite, 1);
    const surfaceBox = await surface.boundingBox();
    if (fixture.name === 'embedded') assert.equal(surfaceBox.x, 34);
    const station = await buildingPixel(frame, surface, '1');
    if (fixture.name === 'embedded') {
      const touch = await page.context().newCDPSession(page);
      const start = { x: 268, y: 310 };
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start.x + 45, y: start.y - 100 }] });
      await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await renderedFrames(frame, 2);
      await page.touchscreen.tap(station.x + 45, station.y - 100);
    } else {
      await page.mouse.click(station.x, station.y);
    }
    const selected = frame.locator('[data-tactical-selection]');
    assert.match(await selected.textContent(), /^1 · Bahnhof/);
    if (values.scenario === 'inspector') {
      assert.match(await selected.textContent(), /Geschosse: .+ · Eingänge: /);
      const objects = frame.getByRole('combobox', { name: 'Kartenobjekt' });
      assert.equal(await objects.inputValue(), 'building:1');
      const buildings = frame.getByRole('checkbox', { name: 'Gebäude' });
      await buildings.uncheck();
      assert.equal(await selected.textContent(), '');
      assert.equal(await objects.locator('option[value="building:1"]').count(), 0);
      for (const selector of ['players', 'npcs', 'minigames', 'events']) {
        await frame.locator(`[data-layer=${selector}]`).uncheck();
      }
      // With the proxy hidden, the same coordinate can resolve only terrain or a sector.
      const x = station.x + (fixture.name === 'embedded' ? 45 : 0);
      if (fixture.name === 'embedded') await page.touchscreen.tap(x, station.y - 100);
      else await page.mouse.click(x, station.y);
      assert.match(await objects.inputValue(), /^sector:/);
      await objects.focus();
      await objects.press('Home');
      await objects.press('ArrowDown');
      assert.match(await objects.inputValue(), /^sector:/);
      assert.notEqual(await selected.textContent(), '');
      await buildings.check();
      const stationIndex = await objects.locator('option').evaluateAll(options =>
        options.findIndex(option => option.value === 'building:1'));
      assert.ok(stationIndex > 0);
      await objects.focus();
      await objects.press('Home');
      for (let n = 0; n < stationIndex; n++) await objects.press('ArrowDown');
      assert.equal(await objects.inputValue(), 'building:1');
      assert.match(await selected.textContent(), /^1 · Bahnhof/);
      const controls = await map.locator('.tactical-map__tools').boundingBox();
      assert.ok(controls.x >= surfaceBox.x && controls.x + controls.width <= surfaceBox.x + surfaceBox.width);
      assert.ok(controls.height < surfaceBox.height * .45);
      if (values.evidence) await page.screenshot({ path: join(values.evidence, `rdo-36-${fixture.name}.png`) });
    }
    await close.focus();
    const briefingImage = await capture(page, frame, fixture.name + '-briefing', surfaceBox);
    assert.ok(briefingImage.terrain > 4000 && briefingImage.pale > 400 && briefingImage.dark > 1000, JSON.stringify(briefingImage));
    if (fixture.name === 'desktop') assert.ok(await frame.evaluate(() => window.tacticalShadeTreeDraws > 0));
    if (fixture.name === 'desktop') {
      const church = await buildingPixel(frame, surface, '8');
      await page.mouse.click(church.x, church.y);
      assert.equal(await selected.textContent(), '8 · Kirche');
      await renderedFrames(frame, 3);
      await capture(page, frame, 'rdo-30-church-briefing', surfaceBox);
      const saloon = await buildingPixel(frame, surface, '16');
      await page.mouse.click(saloon.x, saloon.y);
      assert.equal(await selected.textContent(), '16 · Smithfields Saloon');
      await renderedFrames(frame, 3);
      await capture(page, frame, 'rdo-30-smithfields-briefing', surfaceBox);
      const freight = await buildingPixel(frame, surface, '5');
      await page.mouse.click(freight.x, freight.y);
      assert.equal(await selected.textContent(), '5 · Güterbahnhof');
      await renderedFrames(frame, 3);
      await capture(page, frame, 'rdo-30-freight-briefing', surfaceBox);
      const bank = await buildingPixel(frame, surface, '11');
      await page.mouse.click(bank.x, bank.y);
      assert.equal(await selected.textContent(), '11 · Bank');
      await renderedFrames(frame, 3);
      await capture(page, frame, 'rdo-30-bank-briefing', surfaceBox);
      const hotel = await buildingPixel(frame, surface, '12');
      await page.mouse.click(hotel.x, hotel.y);
      assert.equal(await selected.textContent(), '12 · Saints Hotel');
      await renderedFrames(frame, 3);
      await capture(page, frame, 'rdo-30-hotel-briefing', surfaceBox);
      await page.mouse.click(station.x, station.y);
      assert.equal(await selected.textContent(), '1 · Bahnhof');

      const readRadar = () => window.tacticalRadarRadii.at(-1);
      const readParticleDraws = () => window.tacticalParticleDraws;
      const reducedDraws = await frame.evaluate(readParticleDraws);
      await renderedFrames(frame, 3);
      assert.equal(await frame.evaluate(readParticleDraws), reducedDraws, 'reduced-motion briefing omits particles');
      assert.equal(await frame.evaluate(readRadar), -1, 'reduced-motion briefing omits the wave');
      assert.equal(await frame.evaluate(() => window.tacticalEffects.scanOffset), 0, 'reduced motion keeps scanlines static');
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      assert.equal(await frame.locator('.app-concept').getAttribute('data-reduced-motion'), 'false');
      await frame.waitForFunction(count => window.tacticalParticleDraws > count, reducedDraws, { timeout: 10_000 });
      const particleClock = await frame.evaluate(() => window.tacticalEffects.particleClock);
      await frame.waitForFunction(clock => window.tacticalEffects.particleClock !== clock, particleClock);
      const effects = await frame.evaluate(() => window.tacticalEffects);
      assert.ok(effects.glow > 0 && effects.scanWeight > 0 && effects.scanOffset > 0);
      await frame.waitForFunction(() => {
        const [previous, current] = window.tacticalRadarRadii.slice(-2);
        return previous >= 0 && current > previous && current >= .16 && current < .45;
      }, undefined, { timeout: 15_000 });
      const animatedImage = await capture(page, frame, 'rdo-31-desktop-briefing-particles', surfaceBox);
      assert.ok(animatedImage.terrain > 4000 && animatedImage.pale > 400 && animatedImage.dark > 1000, JSON.stringify(animatedImage));
      assert.equal(await selected.textContent(), '1 · Bahnhof');
      await frame.waitForFunction(() => window.tacticalRadarRadii.some((radius, index, radii) =>
        radius >= 0 && radius < .25 && radii[index - 1] > .75), undefined, { timeout: 15_000 });
      await page.keyboard.press('Escape');
      await open.waitFor();
      await frame.waitForFunction(() => window.tacticalRadarRadii.at(-1) === -1);
      const compactDraws = await frame.evaluate(readParticleDraws);
      await renderedFrames(frame, 3);
      assert.equal(await frame.evaluate(readRadar), -1, 'compact map omits the wave even with full motion');
      assert.equal(await frame.evaluate(readParticleDraws), compactDraws, 'compact map omits particles');
      assert.equal(await frame.evaluate(() => window.tacticalEffects.glow), 0, 'compact map omits bloom');
      await open.click();
      await frame.waitForFunction(() => window.tacticalRadarRadii.at(-1) >= 0);
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await frame.waitForFunction(() => window.tacticalRadarRadii.at(-1) === -1);
      const switchedDraws = await frame.evaluate(readParticleDraws);
      await renderedFrames(frame, 3);
      assert.equal(await frame.evaluate(readParticleDraws), switchedDraws, 'motion change stops particles in the open briefing');
    }
    const state = await frame.evaluate(() => window.__rdoPreview.getState());
    await page.keyboard.down('w');
    await page.keyboard.press('f');
    await page.keyboard.press('ArrowRight');
    await renderedFrames(frame, 4);
    await page.keyboard.up('w');
    const during = await frame.evaluate(() => window.__rdoPreview.getState());
    assert.deepEqual(during.player, state.player);
    const cameraDelta = Math.hypot(
      during.cameraPosition.x - state.cameraPosition.x,
      during.cameraPosition.y - state.cameraPosition.y,
      during.cameraPosition.z - state.cameraPosition.z,
    );
    assert.ok(cameraDelta <= 1e-8, `Game camera moved ${cameraDelta} m while the briefing was open`);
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
    assert.match(await selected.textContent(), /^1 · Bahnhof/);

    if (fixture.name === 'desktop' && values.evidence) {
      await page.keyboard.press('ArrowLeft');
      const centre = { x: surfaceBox.x + surfaceBox.width / 2, y: surfaceBox.y + surfaceBox.height / 2 };
      await page.mouse.move(station.x, station.y);
      await page.mouse.down();
      await page.mouse.move(centre.x, centre.y, { steps: 4 });
      await page.mouse.up();
      for (let step = 0; step < 5; step++) {
        await page.mouse.wheel(0, -250);
        await renderedFrames(frame, 2);
      }
      const detail = await capture(page, frame, 'rdo-30-station-briefing-detail', await surface.boundingBox());
      assert.ok(detail.gold > briefingImage.gold, 'zoomed station exposes its selected silhouette');
    }

    const emptyPoint = { x: surfaceBox.x + surfaceBox.width * .15, y: surfaceBox.y + surfaceBox.height * .45 };
    if (fixture.name === 'embedded') await page.touchscreen.tap(emptyPoint.x, emptyPoint.y);
    else await page.mouse.click(emptyPoint.x, emptyPoint.y);
    assert.equal(await selected.textContent(), '');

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
    results.push({ fixture: fixture.name, compactImage, briefingImage, compactMetrics, briefingMetrics });
    await page.close();
  }
  console.log(JSON.stringify(results));
} finally {
  await browser.close();
}
