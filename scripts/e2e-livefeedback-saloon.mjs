import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const out = 'data/runtime/valentine/test-artifacts/livefeedback-2026-11-08-saloon';
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  const viewport = { width: 1200, height: 800 };
  const page = await browser.newPage({ viewport, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const drinkModels = new Set();
  page.on('response', response => {
    if (response.ok() && response.url().includes('/smithfields-saloon/shelf-props/')) {
      drinkModels.add(response.url().split('/').at(-1));
    }
  });

  const getState = () => page.evaluate(() => window.__rdoPreview.getState());
  const screenshot = name => page.screenshot({ path: `${out}/${name}.png` });
  const within = (point, target) => Math.hypot(point.x - target.x, point.z - target.z);
  const saloonIsActive = () => {
    const context = window.__rdoPreview.getState().context;
    return context.mode === 'indoor' && context.buildingId === 'smithfields-saloon';
  };
  async function waitForArrival(target) {
    await page.waitForFunction(target => {
      const { player, moveTarget } = window.__rdoPreview.getState();
      return !moveTarget && Math.hypot(player.x - target.x, player.z - target.z) < .32;
    }, target, { timeout: 20_000 });
  }
  async function choosePoint(target) {
    return page.evaluate(target => {
      const api = window.__rdoPreview;
      const screen = api.project(target);
      return {
        screen, pick: api.probeClick(screen.x, screen.y),
        canvas: document.elementFromPoint(screen.x, screen.y)?.tagName === 'CANVAS',
      };
    }, target);
  }
  async function clickWorld(target, entrance = false) {
    for (let step = 0; step < 8; step++) {
      const direct = await choosePoint(target);
      if (direct.canvas && direct.pick.point && (entrance || within(direct.pick.point, target) < .18)) {
        await page.mouse.click(direct.screen.x, direct.screen.y);
        await waitForArrival(direct.pick.point);
        return;
      }
      assert.ok(!entrance, `Unusable entrance click ${JSON.stringify(direct)}`);
      // A nearby activity can temporarily frame out a later waypoint.
      const { player } = await getState();
      let moved = false;
      for (const fraction of [.6, .35]) {
        const intermediate = { x: player.x + (target.x - player.x) * fraction, y: target.y,
          z: player.z + (target.z - player.z) * fraction };
        const { screen, pick, canvas } = await choosePoint(intermediate);
        if (!canvas || !pick.point || within(pick.point, intermediate) >= .18) continue;
        await page.mouse.click(screen.x, screen.y);
        await waitForArrival(pick.point);
        moved = true;
        break;
      }
      assert.ok(moved, `Unusable click ${JSON.stringify({ target, direct, player })}`);
    }
    throw new Error(`Could not reach ${JSON.stringify(target)}`);
  }
  async function assertFullscreen(selector) {
    const rect = await page.locator(selector).boundingBox();
    assert.ok(rect && Math.abs(rect.x) <= 1 && Math.abs(rect.y) <= 1
      && Math.abs(rect.width - viewport.width) <= 1 && Math.abs(rect.height - viewport.height) <= 1,
      `Expected viewport coverage from ${selector}, got ${JSON.stringify(rect)}`);
  }
  async function assertReturned() {
    await page.locator('html:not(.rdo-minigame-active)').waitFor();
    await page.waitForFunction(saloonIsActive);
  }
  async function stepBackFromFocus() {
    await page.keyboard.down('s');
    try {
      await page.waitForFunction(() => window.__rdoPreview.getState().viewHeight > 10, null, { timeout: 8_000 });
    } finally {
      await page.keyboard.up('s');
    }
  }

  await page.goto(process.env.RDO_TEST_URL ?? 'http://127.0.0.1:3000/');
  await page.locator('[data-game-ready=true]').waitFor({ timeout: 60_000 });
  await page.evaluate(() => window.__rdoPreview.waitForChunks());
  const { layout, actions } = await page.evaluate(() => {
    const building = window.__rdoPreview.getBuildingLayouts().find(b => b.id === 'smithfields-saloon');
    return { layout: building.floors[0].layout, actions: building.actions };
  });
  const world = ({ x, y, z }) => {
    const cos = Math.cos(layout.yaw), sin = Math.sin(layout.yaw);
    return {
      x: layout.x + (x - layout.x) * cos + (z - layout.z) * sin,
      y,
      z: layout.z - (x - layout.x) * sin + (z - layout.z) * cos,
    };
  };
  const local = (x, z) => world({ x, y: layout.floorY, z });
  const actionPoint = id => world(actions.find(action => action.id === id).interactionPosition);
  const walk = async (...points) => {
    for (const [x, z] of points) await clickWorld(local(x, z));
  };
  const start = world({ x: layout.doorX, y: 0, z: layout.rampStart + 1.7 });
  await page.evaluate(start => {
    const api = window.__rdoPreview;
    api.teleport({ ...start, y: api.sampleGround(start.x, start.z) });
  }, start);
  await page.waitForFunction(() => window.__rdoPreview.getState().context.buildingId === 'smithfields-saloon');
  await page.mouse.move(600, 400);
  await page.mouse.wheel(0, -2500);
  await page.waitForFunction(() => {
    const { cameraType, cameraPosition, player } = window.__rdoPreview.getState();
    return cameraType === 'PerspectiveCamera' && Math.hypot(cameraPosition.x - player.x, cameraPosition.z - player.z) < 2;
  });
  await screenshot('01-schulter-und-eingang');
  await page.mouse.wheel(0, 1100);
  await page.waitForFunction(() => window.__rdoPreview.getState().cameraType === 'OrthographicCamera');
  await clickWorld(world({ x: layout.doorX, y: layout.floorY + 1.3, z: layout.front }), true);
  await page.waitForFunction(saloonIsActive);
  console.log('Schulterkamera, Übersicht und Eingang geprüft.');

  await page.waitForFunction(() => window.__rdoPreview.getActorProbe()
    .some(actor => actor.service?.dirty.length === 5), null, { timeout: 45_000 });
  await screenshot('10-saloon-leergut');
  await page.waitForFunction(() => window.__rdoPreview.getActorProbe()
    .some(actor => actor.service?.phase === 'cleaning' && actor.service.fixture !== 'bar-counter' && actor.service.held),
  null, { timeout: 85_000 });
  await screenshot('11-saloon-tischreinigung');
  await page.waitForFunction(() => window.__rdoPreview.getActorProbe()
    .some(actor => actor.service?.phase === 'unloading' && actor.service.fixture !== 'bar-counter'), null, { timeout: 55_000 });
  await page.waitForFunction(() => window.__rdoPreview.getActorProbe()
    .some(actor => actor.service?.phase === 'idle' && !actor.service.held), null, { timeout: 15_000 });
  console.log('Leergut auf allen fünf Flächen sowie Abräumen, Wischen und Rückweg geprüft.');

  await clickWorld(actionPoint('uno-table'));
  await page.waitForFunction(() => window.__rdoPreview.getState().viewHeight < 6);
  await screenshot('02-uno-tisch');
  await page.mouse.move(850, 525);
  await page.mouse.wheel(0, 2000);
  await page.waitForFunction(() => window.__rdoPreview.getState().viewHeight > 25);
  await page.keyboard.press('0');
  await page.waitForFunction(() => window.__rdoPreview.getState().viewHeight < 6);
  await page.keyboard.press('f');
  const uno = page.locator('[data-game-id="color-cards"]');
  await uno.waitFor();
  await assertFullscreen('[data-game-id="color-cards"]');
  const unoFrame = uno.frameLocator('iframe');
  await unoFrame.locator('canvas').first().waitFor();
  await unoFrame.locator('#btn-draw-card').waitFor();
  await screenshot('03-uno-vollbild');
  await page.keyboard.press('Escape');
  await uno.waitFor({ state: 'detached' });
  await assertReturned();
  console.log('UNO am Tisch geöffnet und per Escape geschlossen.');

  await walk([-310.2, -803], [-310.2, -805.65]);
  await clickWorld(actionPoint('blackjack'));
  await page.keyboard.press('f');
  const blackjack = page.locator('[data-game-id="blackjack"]');
  await blackjack.waitFor();
  await assertFullscreen('[data-game-id="blackjack"]');
  const cards = blackjack.frameLocator('iframe');
  await cards.locator('[data-chip="5"]').click();
  await cards.locator('#btn-deal').click();
  await screenshot('04-blackjack-vollbild');
  await page.keyboard.press('Escape');
  await blackjack.waitFor({ state: 'detached' });
  await assertReturned();
  console.log('Blackjack ausgeteilt und per Escape geschlossen.');

  await walk([-306.5, -808.4], [-306.5, -810.15]);
  await clickWorld(actionPoint('maexchen-table'));
  const maexchen = page.getByRole('dialog', { name: 'Valentine Mäxchen' });
  await page.keyboard.press('f');
  await maexchen.waitFor();
  await assertFullscreen('[data-game-id="maexchen"]');
  await maexchen.getByRole('button', { name: '🎲 Würfeln', exact: true }).click();
  await maexchen.getByRole('button', { name: /Ansage bestätigen/ }).click();
  await maexchen.getByRole('button', { name: /Glauben & Würfeln|Würfeln/ }).waitFor();
  await screenshot('04b-maexchen-vollbild');
  await page.keyboard.press('Escape');
  await maexchen.waitFor({ state: 'detached' });
  await assertReturned();
  await page.keyboard.press('f');
  await maexchen.getByRole('button', { name: '🎲 Würfeln', exact: true }).waitFor();
  await maexchen.getByRole('button', { name: /Verlassen/ }).click();
  await assertReturned();
  console.log('Mäxchen gewürfelt, angesagt, geschlossen und erneut geöffnet.');

  await walk([-306.5, -810.15], [-306.5, -811.2], [-306.5, -815.6]);
  await clickWorld(actionPoint('darts'));
  await page.keyboard.press('f');
  const darts = page.getByRole('dialog', { name: 'Saloon Darts 301' });
  await darts.waitFor();
  await assertFullscreen('.darts301__paper');
  await darts.getByRole('button', { name: 'Partie starten' }).click();
  await page.keyboard.press('Space');
  await page.keyboard.press('Space');
  await page.waitForFunction(() => JSON.parse(document.querySelector('.darts301')?.dataset.dartsState ?? '{}').darts >= 1);
  await screenshot('05-darts-vollbild');
  await page.keyboard.press('Escape');
  const leaveDarts = darts.getByRole('button', { name: 'Aufgeben und schließen' });
  await page.waitForFunction(() => !document.querySelector('.darts301')
    || !document.querySelector('.darts301__menu')?.hasAttribute('hidden'));
  if (await leaveDarts.isVisible()) await leaveDarts.click();
  await darts.waitFor({ state: 'detached' });
  await assertReturned();
  console.log('Darts gestartet, Pfeil geworfen und Spiel verlassen.');

  await stepBackFromFocus();
  await clickWorld(actionPoint('saloon-art-inspection'));
  await page.waitForFunction(() => window.__rdoPreview.getState().viewHeight < 5);
  await screenshot('06-gemaelde-nahaufnahme');
  await stepBackFromFocus();
  await walk([-310.4, -816.8]);
  await walk([-310.4, -814.2]);
  await page.waitForFunction(() => window.__rdoPreview.getActorProbe()
    .some(actor => actor.name === 'original-bartender-npc' && ['wiping', 'cleaning'].includes(actor.gesture)), null, { timeout: 35_000 });
  await screenshot('07a-bedienung-beim-wischen');
  await walk([-310.4, -812.2]);
  await clickWorld(actionPoint('bartender'));
  await page.waitForFunction(() => window.__rdoPreview.getState().viewHeight < 7);
  assert.ok(drinkModels.has('bottle_luebzer.glb') && drinkModels.has('bottle_jack_daniels.glb'));
  await screenshot('07-tresen-und-regal');
  await page.keyboard.press('f');
  const bar = page.getByRole('dialog', { name: 'Smithfield’s Bar' });
  await bar.waitFor();
  await screenshot('07b-getraenkekarte');
  await bar.locator('[data-drink-id="luebzer-pils"] .rdo-venue__order-btn').click();
  const video = bar.locator('.rdo-saloon-bar__video');
  await video.waitFor();
  await page.waitForFunction(() => {
    const video = document.querySelector('.rdo-saloon-bar__video');
    return video && !video.paused && video.currentTime > 1.6 && video.currentSrc.endsWith('/bottle_luebzer.mp4');
  });
  await screenshot('07c-luebzer-blender');
  await video.waitFor({ state: 'detached' });
  assert.match(await page.getByLabel('Geldbörse').innerText(), /4\.995 Coins/);
  assert.equal(await page.evaluate(() => getComputedStyle(document.body).filter), 'none');
  await page.keyboard.press('Escape');
  await bar.waitFor({ state: 'detached' });
  await assertReturned();

  await stepBackFromFocus();
  await walk([-310.35, -808.8], [-310.35, -806.2], [-310.35, -803.9], [-310.35, -801.8],
    [layout.doorX - 1.6, layout.front - 2.75]);
  await page.getByRole('button', { name: 'Gebäude verlassen' }).click();
  await page.waitForFunction(() => {
    const state = window.__rdoPreview.getState();
    return state.context.mode !== 'indoor' && !state.moveTarget;
  }, null, { timeout: 20_000 });
  assert.notEqual((await getState()).context.mode, 'indoor');
  await screenshot('08-zurueck-auf-der-strasse');
  assert.deepEqual(errors, []);
  console.log('Gemälde, Tresen mit Tripo-Modellen und Rückweg geprüft.');
} finally {
  await browser.close();
}
