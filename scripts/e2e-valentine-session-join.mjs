import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { chromium } from 'playwright';
import { parseArgs } from 'node:util';
import { projectNpcTrack } from '../packages/shared/dist/index.js';

const { positionals, values } = parseArgs({ allowPositionals: true, options: {
  scenario: { type: 'string' }, evidence: { type: 'string' },
} });
const [origin = 'http://127.0.0.1:4268', selection] = positionals;
const npcScenario = values.scenario === 'npc';
assert.ok(!values.scenario || npcScenario, 'Use --scenario npc for the patrol smoke');
const evidence = process.env.RDO_RECONNECT_EVIDENCE;
const soloEvidence = process.env.RDO_SOLO_EVIDENCE;
const soloBaseline = process.env.RDO_SOLO_BASELINE === '1';
const reconnectRuns = Number(process.env.RDO_RECONNECT_RUNS ?? 1);
assert.ok(Number.isInteger(reconnectRuns) && reconnectRuns > 0, 'Reconnect run count must be a positive integer');
assert.ok(!selection || ['solo', 'private', 'solo-smoke'].includes(selection), 'Select solo, private or solo-smoke, or omit to check both sessions');
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--disable-background-timer-throttling'] });
const action = (page, name) => page.locator(`[data-action="${name}"]`);
const ready = page => page.locator('[data-game-ready=true]').waitFor({ state: 'attached', timeout: 90000 });
const readMount = page => page.evaluate(() => window.__rdoPreview.getMountPilot());
const tactical = async (page, count) => {
  await page.waitForFunction(count => {
    const state = window.__rdoPreview?.getTacticalSession();
    return state?.status === 'ready' && state.players.length === count;
  }, count, { timeout: 45_000 });
  return page.evaluate(async () => ({
    ...window.__rdoPreview.getTacticalSession(),
    geometry: await window.__rdoPreview.getTacticalGeometryKey(),
  }));
};
const mountState = (page, state) => page.waitForFunction(state => window.__rdoPreview?.getMountPilot()?.state === state, state, { timeout: 45000 });
const remote = (page, count) => page.waitForFunction(
  count => Number(document.querySelector('[data-game-ready=true]')?.dataset.remotePairs ?? 0) === count,
  count, { timeout: 90000 },
);
const profile = async (skipDraws = false) => {
  const page = await browser.newPage({ viewport: { width: 960, height: 620 } });
  page.on('pageerror', error => console.error(error.message));
  page.on('console', message => {
    if (message.type() === 'error' || /colyseus.js/.test(message.text())) console.error(message.text());
  });
  await page.addInitScript(skipDraws => {
    // The two-window network flow asserts real scene objects and sockets.
    // Skip software rasterization for that flow to keep both windows responsive.
    if (skipDraws) {
      window.drawSessionFrame = false;
      for (const method of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
        const draw = WebGL2RenderingContext.prototype[method];
        Object.defineProperty(WebGL2RenderingContext.prototype, method, {
          configurable: true,
          value(...args) { if (window.drawSessionFrame) draw.apply(this, args); },
        });
      }
    }
    localStorage.setItem('rdo-rpg:model-preview:guest:characters', 'cowboy-01');
    localStorage.setItem('rdo-rpg:model-preview:guest:horses', 'horse-03');
    const NativeSocket = window.WebSocket;
    window.sessionSockets = [];
    window.sessionSocketTimings = new WeakMap();
    window.WebSocket = class extends NativeSocket {
      constructor(...args) {
        super(...args);
        if (new URL(this.url).pathname.startsWith('/colyseus/')) {
          window.sessionSockets.push(this);
          this.addEventListener('open', () => {
            const timings = { opened: performance.now(), ready: undefined };
            window.sessionSocketTimings.set(this, timings);
            if (window.sessionSockets.length === 1) return;
            const observer = new MutationObserver(() => {
              const resumed = document.querySelector('[data-action="resume"]:enabled');
              const peerVisible = document.querySelector('[data-game-ready=true]')?.dataset.remotePairs === '1';
              if (resumed && peerVisible) {
                timings.ready = performance.now();
                observer.disconnect();
              }
            });
            observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true });
            this.addEventListener('close', () => observer.disconnect(), { once: true });
          }, { once: true });
        }
      }
    };
  }, skipDraws);
  await page.goto(origin);
  return page;
};
const join = async (page, invite) => {
  await action(page, 'private-lobby').click();
  await page.locator('input[name=invite]').fill(invite);
  await page.locator('[data-pair-invite] button[type=submit]').click();
};

async function captureScene(page, path) {
  await page.evaluate(() => {
    window.drawSessionFrame = true;
    return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  try {
    await page.screenshot({ path, timeout: 20_000 });
  } finally {
    await page.evaluate(() => { window.drawSessionFrame = false; });
  }
}

const roomPatrolId = 'officer-malloy-sr';
const sessionTrack = state => state.streams.npcs.entries.find(track => track.npcId === roomPatrolId);

async function observePatrol(page, source) {
  const npcId = source === 'room' ? roomPatrolId : 'officer-miller';
  await page.waitForFunction(({ npcId, source }) => {
    const state = window.__rdoPreview?.getTacticalNpcs();
    const marker = state?.markers.find(entry => entry.track.npcId === npcId);
    return marker?.source === source && marker.track.action === 'patrol'
      && state.rendered.some(entry => entry.track.npcId === npcId && entry.track.action === 'patrol');
  }, { npcId, source }, { timeout: 25_000 }).catch(async cause => {
    throw new Error(JSON.stringify(await page.evaluate(() => ({
      world: window.__rdoPreview.getTacticalNpcs().world, stream: window.__rdoPreview.getTacticalSession().streams?.npcs,
    }))), { cause });
  });
  return page.evaluate(npcId => {
    const { world, markers, rendered } = window.__rdoPreview.getTacticalNpcs();
    return {
      world: world.find(actor => actor.id === npcId),
      marker: markers.find(entry => entry.track.npcId === npcId),
      rendered: rendered.find(entry => entry.track.npcId === npcId),
    };
  }, npcId);
}

function assertWorldAndMap({ world, marker, rendered }) {
  assert.ok(world?.visible && marker && rendered);
  assert.deepEqual(world.pose, { ...marker.track.pose, y: marker.y });
  assert.equal(world.action, marker.track.action);
  const { x, z } = marker.track.pose;
  assert.ok(Math.hypot(x - rendered.track.pose.x, z - rendered.track.pose.z) < .35);
}

async function checkRoomPatrol(host, guest) {
  const [a, b] = await Promise.all([observePatrol(host, 'room'), observePatrol(guest, 'room')]);
  assertWorldAndMap(a);
  assertWorldAndMap(b);
  assert.equal(a.marker.track.startedAtMs, b.marker.track.startedAtMs);
  const t = Math.max(a.marker.track.serverTimeMs, b.marker.track.serverTimeMs);
  assert.ok(Math.abs(a.marker.track.serverTimeMs - b.marker.track.serverTimeMs) < 350);
  assert.deepEqual(projectNpcTrack(a.marker.track, a.marker.route, t)?.pose,
    projectNpcTrack(b.marker.track, b.marker.route, t)?.pose);
  const move = await host.waitForFunction(({ npcId, pose }) => {
    const marker = window.__rdoPreview.getTacticalNpcs().markers.find(entry => entry.track.npcId === npcId);
    return marker && Math.hypot(marker.track.pose.x - pose.x, marker.track.pose.z - pose.z) > .6;
  }, { npcId: roomPatrolId, pose: a.marker.track.pose });
  await move.dispose();
  if (values.evidence) {
    await guest.keyboard.press('l');
    await guest.getByRole('dialog', { name: 'Valentine · Taktikkarte' }).waitFor();
    await captureScene(guest, values.evidence + '-room.png');
    await guest.keyboard.press('Escape');
  }
  console.log('Room NPC: both clients apply the same epoch and position at the same simulation time.');
}

async function soloPatrol() {
  const page = await profile(true);
  try {
    await page.getByRole('button', { name: 'Start Solo Lobby' }).click();
    await action(page, 'spawn-station-road').click();
    await action(page, 'launch-solo').click();
    await ready(page);
    assertWorldAndMap(await observePatrol(page, 'solo'));
    if (values.evidence) {
      await page.keyboard.press('l');
      await page.getByRole('dialog', { name: 'Valentine · Taktikkarte' }).waitFor();
      await captureScene(page, values.evidence + '-solo.png');
    }
    console.log('Solo NPC: local patrol, grounded world pose and rendered map marker agree.');
  } finally { await page.close(); }
}

async function privateSession() {
  const host = await profile(true);
  await action(host, 'private-lobby').click();
  await action(host, 'create-private').click();
  await ready(host);
  console.log('Host loaded.');
  assert.equal(await host.locator('[data-player-mount]').getAttribute('data-player-mount'), 'horse-03');
  await host.keyboard.press('Escape');
  const invite = await host.getByRole('textbox', { name: 'Einladungscode' }).inputValue();
  assert.match(invite, /^.+\.[0-9A-F]{32}$/i);

  const guest = await profile(true);
  await join(guest, invite);
  await guest.locator('[data-pair-models]').waitFor();
  await action(guest, 'leave').click();
  await action(guest, 'private-lobby').waitFor();
  await remote(host, 0);
  await join(guest, invite);
  const conflict = guest.locator('[data-pair-models]');
  assert.equal(await guest.evaluate(() => window.__rdoPreview?.getTacticalSession()), undefined);
  await conflict.locator('[name=horses]').selectOption('horse-04');
  await conflict.getByRole('button', { name: 'OK', exact: true }).click();
  await ready(guest);
  console.log('Guest loaded.');
  await Promise.all([remote(host, 1), remote(guest, 1)]);
  const [hostMap, guestMap] = await Promise.all([tactical(host, 2), tactical(guest, 2)]);
  assert.deepEqual(hostMap.scope, guestMap.scope);
  assert.equal(hostMap.geometry, guestMap.geometry);
  assert.equal(hostMap.players.find(pin => !pin.local).id, guestMap.players.find(pin => pin.local).id);
  assert.equal(hostMap.streams.activities.seq, 0);
  if (npcScenario) {
    assert.equal(sessionTrack(hostMap).startedAtMs, sessionTrack(guestMap).startedAtMs);
    await checkRoomPatrol(host, guest);
  }
  let guestGeneration = guestMap.generation;
  const hostVariant = await host.locator('[data-game-ready=true]').getAttribute('data-player-character-variant');
  const guestVariant = await guest.locator('[data-game-ready=true]').getAttribute('data-player-character-variant');
  assert.match(hostVariant ?? '', /character-variants.*_var_\d+\.glb$/);
  assert.match(guestVariant ?? '', /character-variants.*_var_\d+\.glb$/);
  assert.notEqual(hostVariant, guestVariant);
  assert.equal(hostVariant.replace(/_var_\d+\.glb$/, ''), guestVariant.replace(/_var_\d+\.glb$/, ''),
    'Both appearances must come from the same base model');
  const [hostSha256, guestSha256] = await Promise.all([hostVariant, guestVariant].map(async url => {
    const response = await fetch(new URL(url, origin));
    assert.ok(response.ok, 'Expected a downloadable GLB for ' + url);
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(bytes.toString('ascii', 0, 4), 'glTF');
    return createHash('sha256').update(bytes).digest('hex');
  }));
  assert.notEqual(hostSha256, guestSha256, 'Host and guest must use different GLB bytes');
  console.log(JSON.stringify({ room: guestMap.scope.roomId, hostVariant, hostSha256, guestVariant, guestSha256 }));
  console.log('Both players loaded.');
  assert.equal(await guest.locator('[data-player-mount]').getAttribute('data-player-mount'), 'horse-04');
  if (process.env.RDO_SHIRE_REMOTE_SMOKE === '1') {
    await guest.bringToFront();
    await guest.evaluate(() => window.__rdoPreview.waitForChunks());
    await guest.getByRole('button', { name: 'Aufsteigen · F', exact: true }).waitFor();
    const observed = (state, animation) => host.waitForFunction(({ state, animation }) => {
      const peer = window.__rdoPreview?.getSessionPairs().peers[0];
      return peer?.state === state && peer.animation === animation && peer.saddle?.y > peer.mount.y + 1.4;
    }, { state, animation }, { timeout: 35_000 });
    await guest.keyboard.press('f');
    await Promise.all([mountState(guest, 'riding'), observed('mounting', 'Mount')]).catch(async cause => {
      throw new Error(JSON.stringify({ guest: await readMount(guest), host: await host.evaluate(() => window.__rdoPreview.getSessionPairs()) }), { cause });
    });
    await observed('riding', 'Idle');
    await host.waitForFunction(() => {
      const peer = window.__rdoPreview.getSessionPairs().peers[0];
      const pin = window.__rdoPreview.getTacticalSession().players.find(pin => !pin.local);
      return pin?.mountState === 'riding' && peer && Math.hypot(pin.x - peer.mount.x, pin.z - peer.mount.z) < .15;
    }, null, { timeout: 20_000 });
    await guest.keyboard.press('f');
    await Promise.all([mountState(guest, 'standing'), observed('dismounting', 'Dismount')]);
    await observed('standing', 'Idle');
    console.log('Remote Shire: rig, saddle, mount and dismount verified through the private room.');
  }
  if (evidence) await captureScene(guest, `${evidence}-before.png`);
  const timings = [];
  const readyAfterOpen = [];
  for (let run = 0; run < reconnectRuns; run++) {
    const started = performance.now();
    const connectedBefore = await guest.evaluate(() => window.sessionSockets.length);
    await guest.evaluate(() => window.sessionSockets.at(-1).close(4001, 'browser transport test'));
    await guest.waitForFunction(count => window.sessionSockets.length > count, connectedBefore);
    await guest.locator('[data-action="resume"]:enabled').waitFor({ timeout: 90000 }).catch(async error => {
      throw new Error((await guest.locator('.app-overlay').innerText()).slice(0, 650), { cause: error });
    });
    const socketSessionIds = await guest.evaluate(() => window.sessionSockets.map(socket => new URL(socket.url).searchParams.get('sessionId')));
    assert.ok(socketSessionIds[connectedBefore - 1]);
    assert.equal(socketSessionIds.at(-1), socketSessionIds[connectedBefore - 1]);
    await Promise.all([remote(host, 1), remote(guest, 1)]);
    const recovered = await tactical(guest, 2);
    assert.deepEqual(recovered.scope, guestMap.scope);
    assert.equal(recovered.geometry, guestMap.geometry);
    assert.ok(recovered.generation > guestGeneration);
    const recoveredVariant = await guest.locator('[data-game-ready=true]').getAttribute('data-player-character-variant');
    assert.equal(recoveredVariant, guestVariant, 'Reconnect must preserve the guest variant URL');
    console.log(JSON.stringify({ room: recovered.scope.roomId, generationBefore: guestGeneration,
      generationAfter: recovered.generation, guestVariant, recoveredVariant, variantPreserved: true }));
    if (npcScenario) {
      assert.equal(sessionTrack(recovered).startedAtMs, sessionTrack(guestMap).startedAtMs);
      assertWorldAndMap(await observePatrol(guest, 'room'));
    }
    guestGeneration = recovered.generation;
    timings.push(performance.now() - started);
    readyAfterOpen.push(await guest.evaluate(() => {
      const timings = window.sessionSocketTimings.get(window.sessionSockets.at(-1));
      if (timings?.ready === undefined) throw new Error('Missing reconnect readiness timestamp');
      return timings.ready - timings.opened;
    }));
    console.log(`Reconnect ${run + 1}/${reconnectRuns}: ${Math.round(timings.at(-1))} ms.`);
  }
  const sorted = timings.toSorted((left, right) => left - right);
  const p95 = sorted[Math.ceil(sorted.length * .95) - 1];
  const sortedReady = readyAfterOpen.toSorted((left, right) => left - right);
  const readyP95 = sortedReady[Math.ceil(sortedReady.length * .95) - 1];
  console.log(`Open to ready samples: ${readyAfterOpen.map(ms => Math.round(ms)).join(', ')} ms. p95: ${Math.round(readyP95)} ms.`);
  console.log(`Reconnect samples: ${timings.map(ms => Math.round(ms)).join(', ')} ms. p95: ${Math.round(p95)} ms.`);
  if (evidence) {
    await action(guest, 'resume').click();
    await captureScene(guest, `${evidence}-after.png`);
    await guest.keyboard.press('Escape');
  }
  await guest.evaluate(() => {
    setTimeout(() => document.querySelector('[data-action="leave"]')?.click(), 0);
  });
  await remote(host, 0);
  assert.equal((await tactical(host, 1)).players[0].local, true);
  await guest.close();
  await host.close();
  console.log('Private Session: Host, Join, Konflikt, Abbruch, Reconnect und Freigabe geprüft.');
}

async function soloRide() {
  const spawn = 'station-road';
  const rider = await profile(true);
  await rider.getByRole('button', { name: 'Start Solo Lobby' }).click();
  await action(rider, `spawn-${spawn}`).click();
  await action(rider, 'launch-solo').click();
  await ready(rider).catch(async error => {
    const detail = await rider.locator('.app-overlay').innerText({ timeout: 2_000 }).catch(() => '');
    throw new Error(detail.trim() || 'Solo scene did not become ready', { cause: error });
  });
  const prompt = rider.getByRole('button', { name: 'Aufsteigen · F', exact: true });
  if (!(await prompt.isVisible())) await rider.keyboard.press('h');
  await prompt.waitFor({ timeout: 20_000 });
  const original = await readMount(rider);
  const waitMounted = () => mountState(rider, 'riding').catch(async error => {
    const { notice } = await readMount(rider);
    throw new Error(notice || 'Mount did not enter riding state', { cause: error });
  });
  await rider.keyboard.press('f');
  await waitMounted();
  await rider.keyboard.down('Shift');
  await rider.keyboard.down('s');
  try {
    await rider.waitForFunction(() => {
      const mount = window.__rdoPreview.getMountPilot();
      return mount.gait === 'gallop' && mount.stamina < .96;
    }, null, { timeout: 65000 }).catch(async error => {
      const diag = await rider.evaluate(() => {
        const mount = window.__rdoPreview?.getMountPilot();
        if (!mount) return null;
        const groundY = window.__rdoPreview?.sampleGround?.(mount.position.x, mount.position.z, mount.position.y);
        return {
          state: mount.state,
          gait: mount.gait,
          speed: Number(mount.speed.toFixed(3)),
          stamina: Number(mount.stamina.toFixed(4)),
          yaw: Number(mount.yaw.toFixed(3)),
          position: mount.position,
          groundY: groundY === undefined ? null : Number(groundY.toFixed(4)),
          groundDelta: groundY === undefined ? null : Number((mount.position.y - groundY).toFixed(4)),
          notice: mount.notice,
        };
      }).catch(() => null);
      throw new Error(`Solo gallop/stamina timeout (${spawn}, input=Shift+s): ${JSON.stringify(diag)}`, { cause: error });
    });
    const gallop = await readMount(rider);
    assert.ok(gallop.speed >= 8.25);
    const hudStamina = Number(await rider.getByRole('progressbar', { name: 'Pferdeausdauer' }).getAttribute('value'));
    assert.ok(hudStamina < 100);
    await rider.keyboard.press('f');
    await mountState(rider, 'standing');
    assert.ok((await readMount(rider)).speed < .08);
    console.log(`Solo gallop metrics (${spawn}): speed=${gallop.speed.toFixed(2)} m/s, stamina=${gallop.stamina.toFixed(3)}, hud=${hudStamina}%`);
  } finally {
    await rider.keyboard.up('s');
    await rider.keyboard.up('Shift');
  }
  const stopped = await readMount(rider);
  assert.ok(Math.hypot(stopped.position.x - original.position.x, stopped.position.z - original.position.z) > 5);
  await rider.waitForFunction(() => window.__rdoPreview.getMountPilot().stamina === 1);

  // Move the avatar back along the already traversed open route. The horse
  // receives H through the real input handler and must navigate back itself.
  const originOnTrail = {
    x: stopped.position.x + (original.position.x - stopped.position.x) * .22,
    y: stopped.position.y,
    z: stopped.position.z + (original.position.z - stopped.position.z) * .22,
  };
  await rider.evaluate(point => {
    const y = window.__rdoPreview.sampleGround(point.x, point.z, point.y);
    if (y === undefined) throw new Error('Pferderuf-Test benötigt begehbaren Boden');
    window.__rdoPreview.teleport({ ...point, y });
  }, originOnTrail);
  await rider.keyboard.press('h');
  await rider.waitForFunction(() => window.__rdoPreview.getMountPilot().calling);
  await rider.waitForFunction(() => !window.__rdoPreview.getMountPilot().calling, null, { timeout: 45000 });
  const recalled = await readMount(rider);
  assert.ok(Math.hypot(recalled.position.x - stopped.position.x, recalled.position.z - stopped.position.z) > 1);
  await rider.keyboard.press('f');
  await waitMounted();
  console.log('Solo: F-Auf-/Absteigen, Galopp, Ausdauerverbrauch, Regeneration und H-Pferderuf geprüft.');
}

async function soloSmoke() {
  for (const start of ['station-road', 'main-street']) {
    const page = await profile(true);
    try {
      await page.getByRole('button', { name: 'Start Solo Lobby' }).or(action(page, 'start')).click();
      await action(page, `spawn-${start}`).click();
      await action(page, 'launch-solo').click();
      const capture = () => soloEvidence && captureScene(page, `${soloEvidence}-${start}.png`);
      if (soloBaseline && start === 'station-road') {
        const error = page.locator('[data-error-detail]');
        await error.waitFor({ timeout: 90_000 });
        assert.match(await error.textContent(), /Am Bahnhof.*nicht begehbar/);
        await capture();
        console.log('BASELINE station-road: missing walkable ground');
        continue;
      }

      await ready(page);
      const localMap = await tactical(page, 1);
      assert.match(localMap.scope.roomId, /^local:/);
      assert.equal(localMap.players[0].local, true);
      const player = await page.evaluate(() => window.__rdoPreview.getState().player);
      if (start === 'station-road') {
        assert.ok(Math.hypot(player.x + 199.9033, player.z + 651.4024) < .1);
        assert.ok(Math.abs(player.y - 111.8192) < .1);
        await page.keyboard.down('s');
        try {
          await page.waitForFunction(origin => {
            const next = window.__rdoPreview.getState().player;
            return Math.hypot(next.x - origin.x, next.z - origin.z) >= .25;
          }, player, { timeout: 5_000 });
        } finally {
          await page.keyboard.up('s');
        }
        await capture();
        console.log('PASS station-road: spawn and WASD movement');
        continue;
      }

      await page.getByRole('button', { name: 'Aufsteigen · F', exact: true }).waitFor();
      const horse = await readMount(page);
      await page.keyboard.press('f');
      if (soloBaseline) {
        await page.getByText('Auf dieser Seite fehlt ein freier Standplatz.', { exact: true }).waitFor();
        await capture();
        console.log('BASELINE main-street: first F reports blocked mount side');
        continue;
      }
      await mountState(page, 'mounting');
      await mountState(page, 'riding').catch(async cause => {
        throw new Error(`Mount transition stalled: ${JSON.stringify(await readMount(page))}`, { cause });
      });
      assert.equal((await tactical(page, 1)).players[0].mountState, 'riding');
      await page.evaluate(() => window.__rdoPreview.waitForChunks());
      await page.keyboard.down('s');
      try {
        await page.waitForFunction(origin => {
          const next = window.__rdoPreview.getMountPilot().position;
          return Math.hypot(next.x - origin.x, next.z - origin.z) >= .5;
        }, horse.position, { timeout: 8_000 });
      } finally {
        await page.keyboard.up('s');
      }
      await capture();
      await page.keyboard.press('f');
      await mountState(page, 'standing');
      console.log('PASS main-street: first F, ride and dismount');
    } finally {
      await page.close();
    }
  }
}

try {
  if (npcScenario) {
    if (selection !== 'solo') await privateSession();
    if (selection !== 'private') await soloPatrol();
  } else if (selection === 'solo-smoke') {
    await soloSmoke();
  } else {
    if (selection !== 'solo') await privateSession();
    if (selection !== 'private') await soloRide();
  }
} finally {
  await browser.close();
}
