import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 760 } });
  await page.goto(process.env.RDO_TEST_URL ?? 'http://127.0.0.1:3000/map-preview.html');
  await page.locator('[data-game-ready=true]').waitFor({ timeout: 45_000 });
  await page.evaluate(() => window.__rdoPreview.waitForChunks());
  await page.mouse.move(550, 380);
  await page.mouse.wheel(0, 10_000);
  await page.waitForFunction(() => window.__rdoPreview.getState().viewHeight > 104.9);

  const targets = await page.evaluate(() => {
    const api = window.__rdoPreview;
    const origin = api.getState().player;
    const candidates = [];
    // Find an outdoor ground point beyond the former 30 m limit using the
    // walking physics independently of click picking.
    for (let index = 0; index < 72; index++) {
      const angle = index * Math.PI / 36;
      const x = origin.x + Math.cos(angle) * 35;
      const z = origin.z + Math.sin(angle) * 35;
      const y = api.sampleGround(x, z);
      if (y === undefined) continue;
      const target = { x, y, z };
      const projection = api.project(target);
      const screen = { x: Math.round(projection.x), y: Math.round(projection.y) };
      if (screen.x < 35 || screen.x > innerWidth - 35 || screen.y < 80 || screen.y > innerHeight - 35) continue;
      if (!(document.elementFromPoint(screen.x, screen.y) instanceof HTMLCanvasElement)) continue;
      const movement = api.probeMove(origin, target);
      if (!movement.allowed || Math.abs(movement.position.y - y) >= 0.08) continue;
      candidates.push(screen);
    }
    return candidates;
  });
  assert.ok(targets.length, 'Fixture needs a visible, walkable point 35 m from spawn');
  const menu = page.getByRole('dialog', { name: 'POI-Interaktion' });
  let destination;
  for (const screen of targets) {
    const picked = await page.evaluate(({ x, y }) => {
      const api = window.__rdoPreview;
      const point = api.probeClick(x, y).point;
      const { player } = api.getState();
      return point && Math.hypot(point.x - player.x, point.z - player.z) > 32 ? point : null;
    }, screen);
    if (!picked) continue;
    await page.mouse.click(screen.x, screen.y, { button: 'right' });
    await menu.waitFor({ timeout: 5000 });
    if (await menu.getByRole('button', { name: 'LAUFEN', exact: true }).count()) {
      destination = picked;
      break;
    }
    await page.keyboard.press('Escape');
  }
  assert.ok(destination, 'No distant target offered LAUFEN in the actual context menu');
  await page.getByRole('button', { name: 'RENNEN', exact: true }).click();
  await page.waitForFunction(() => window.__rdoPreview.getState().travelMode === 'run');
  await page.waitForFunction(({ x, z }) => {
    const { player } = window.__rdoPreview.getState();
    return Math.hypot(player.x - x, player.z - z) < 0.35;
  }, destination, { timeout: 25_000 });
  console.log('Maximaler Zoom-out: LAUFEN und RENNEN verfügbar, Fernziel erreicht.');
} finally {
  await browser.close();
}
