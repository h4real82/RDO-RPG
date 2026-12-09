import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';

const { values } = parseArgs({ options: {
  scenario: { type: 'string', default: 'rendering' },
  origin: { type: 'string', default: 'http://127.0.0.1:4318' },
  evidence: { type: 'string' },
} });
assert.equal(values.scenario, 'rendering');
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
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

try {
  if (values.evidence) await mkdir(values.evidence, { recursive: true });
  for (const fixture of [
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
