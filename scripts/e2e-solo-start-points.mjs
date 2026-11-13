import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const dev = process.argv[2] ?? 'http://127.0.0.1:4218';
const production = process.argv[3] ?? 'http://127.0.0.1:4208';
const output = new URL('../data/runtime/valentine/test-artifacts/h4r-158/', import.meta.url);
await mkdir(output, { recursive: true });
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.route('**/api/**', route => route.fulfill({ json: { accounts: false, discordLink: false } }));
  const action = name => page.locator(`[data-action="${name}"]`);
  const screen = name => page.locator(`.app-concept[data-screen="${name}"]`);
  const openPicker = async () => {
    await action('modes').click();
    await action('start').click();
    await screen('spawn').waitFor();
  };
  const start = async () => {
    await action('launch-solo').click();
    await screen('game').waitFor({ timeout: 120000 });
    assert.equal(await page.locator('canvas').count(), 1);
  };
  const leave = async () => {
    await page.keyboard.press('Escape');
    await action('leave').click();
    await screen('directory').waitFor();
    assert.equal(await page.locator('canvas').count(), 0);
  };
  const position = () => page.evaluate(() => window.__rdoPreview.getState().player);

  await page.goto(`${dev}/?view=app-concept`);
  await openPicker();
  assert.equal(await page.locator('canvas').count(), 0);
  await page.keyboard.press('Escape');
  await screen('modes').waitFor();
  assert.equal(await page.locator('canvas').count(), 0);
  await action('start').click();
  assert.equal(await action('spawn-main-street').getAttribute('aria-pressed'), 'true');
  await page.waitForFunction(() => [...document.querySelectorAll('.app-start-point img')].every(image => image.naturalWidth > 0));
  await page.screenshot({ path: fileURLToPath(new URL('startpunkt-desktop.png', output)) });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.locator('.app-overlay').evaluate(el => el.scrollWidth <= el.clientWidth + 1), true);
  await page.setViewportSize({ width: 1280, height: 900 });

  for (const [id, x, z] of [['main-street', -310.1441, -788.7001], ['station-road', -199.9033, -651.4024]]) {
    await action(`spawn-${id}`).click();
    await start();
    const spawned = await position();
    assert.ok(Math.hypot(spawned.x - x, spawned.z - z) < 0.1, `${id}: ${JSON.stringify(spawned)}`);
    let walked = false;
    for (const key of ['w', 'a', 's', 'd']) {
      await page.keyboard.down(key);
      try {
        await page.waitForFunction(
          ({ x, z }) => {
            const player = window.__rdoPreview.getState().player;
            return Math.hypot(player.x - x, player.z - z) > 0.25;
          }, spawned, { timeout: 1600 },
        );
        walked = true;
        break;
      } catch (error) {
        if (error.name !== 'TimeoutError') throw error;
      } finally {
        await page.keyboard.up(key);
      }
    }
    assert.ok(walked, `A movement input can leave ${id}`);
    await leave();
    if (id === 'main-street') await openPicker();
    console.log(`PASS ${id} spawn, movement, leave`);
  }

  await openPicker();
  const manifest = '**/rdo_world_manifest.json';
  const removePlacements = async route => {
    const response = await route.fetch();
    const json = await response.json();
    await route.fulfill({ response, json: { ...json, placements: [] } });
  };
  await page.route(manifest, removePlacements);
  await action('launch-solo').click();
  await screen('error').waitFor({ timeout: 120000 });
  assert.match(await page.locator('[data-error-detail]').textContent(), /nicht begehbar/);
  assert.equal(await page.locator('canvas').count(), 0);
  await page.unroute(manifest, removePlacements);
  await action('start').click();
  await action('spawn-main-street').click();
  await start();
  await page.keyboard.press('Escape');
  await action('recover').click();
  await page.waitForFunction(() => document.querySelector('[data-recovery-status]')?.textContent.includes('geprüften Straßenpunkt'), null, { timeout: 120000 });
  await action('leave').click();
  await screen('directory').waitFor();
  console.log('PASS missing ground, retry and road recovery');

  await page.goto(production);
  await openPicker();
  await action('spawn-station-road').click();
  await start();
  assert.equal(await page.evaluate(() => typeof window.__rdoPreview), 'undefined');
  await leave();
  console.log('PASS production entry and leave');
} finally {
  await browser.close();
}
