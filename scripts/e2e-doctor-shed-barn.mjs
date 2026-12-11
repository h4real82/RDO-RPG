/**
 * Doctor-yard barn easter egg: the roll-up door must actually open, the player
 * must be able to walk into the shed, and the barn-find must start driving.
 *
 * Runs against a fresh Vite dev server, so it validates the real game and not
 * the static map preview.
 */
import { execFileSync, spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const url = 'http://127.0.0.1:4191';
let server;

function stopServer() {
  if (!server?.pid) return;
  if (process.platform === 'win32') execFileSync('taskkill', ['/pid', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
  else server.kill();
}

async function waitForServer() {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    try {
      await new Promise((resolve, reject) => http.get(url, (response) => (response.statusCode === 200 ? resolve() : reject(new Error(String(response.statusCode))))).on('error', reject));
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
  throw new Error('Valentine dev server did not become available.');
}

async function main() {
  const command = process.platform === 'win32' ? process.env.ComSpec : 'pnpm';
  const args = process.platform === 'win32'
    ? ['/d', '/s', '/c', 'pnpm --filter @rdo-rpg/client dev --host 127.0.0.1 --port 4191']
    : ['--filter', '@rdo-rpg/client', 'dev', '--host', '127.0.0.1', '--port', '4191'];
  server = spawn(command, args, { cwd: root, stdio: 'ignore' });
  await waitForServer();

  const browser = await chromium.launch({ headless: true });
  const failures = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1180, height: 740 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.locator('[data-game-ready=true]').waitFor({ timeout: 120000 });
    await page.evaluate(() => window.__rdoPreview.waitForChunks());
    await page.locator('canvas').hover();

    const probeInto = () => page.evaluate(() => {
      const api = window.__rdoPreview;
      const from = api.getState().player;
      return api.probeMove(from, { x: from.x, y: from.y, z: from.z - 2.4 });
    });

    // 1. Park the player in front of the closed roll-up door.
    await page.evaluate(() => window.__rdoPreview.teleport({ x: -297.48, y: 117.7, z: -816.5 }));
    await page.waitForTimeout(500);
    const closed = await probeInto();
    if (closed.allowed) failures.push('The closed roll-up door did not block the opening.');

    // 2. Open it: the door collision must be gone afterwards.
    await page.keyboard.press('f');
    await page.waitForTimeout(1200);
    const opened = await probeInto();
    if (!opened.allowed) failures.push(`The opened roll-up door still blocked the way: ${JSON.stringify(opened.hit)}`);

    // 3. Walk in and confirm the indoor context.
    await page.keyboard.down('w');
    await page.waitForTimeout(5200);
    await page.keyboard.up('w');
    await page.waitForTimeout(300);
    const inside = await page.evaluate(() => window.__rdoPreview.getState());
    if (inside.context.mode !== 'indoor' || inside.context.buildingId !== 'doctor-yard-map-shed') {
      failures.push(`Player did not reach the shed interior: ${JSON.stringify(inside.context)} at z=${inside.player.z}`);
    }

    // 4. The barn-find must be reachable and start driving in first person.
    await page.evaluate((stand) => window.__rdoPreview.teleport({ x: stand.x, y: 118.67, z: stand.z }),
      { x: -298.3, z: -819.6 });
    await page.waitForTimeout(700);
    await page.keyboard.press('f');
    await page.waitForTimeout(1200);
    const driving = await page.evaluate(() => window.__rdoPreview.getState());
    const atCar = Math.hypot(driving.player.x - -297.5704, driving.player.z - -822.2218) < 1.2;
    if (!atCar) failures.push(`Entering the Mazda did not start driving (player at ${driving.player.x.toFixed(2)}/${driving.player.z.toFixed(2)}).`);
    const hudVisible = await page.locator('.rdo-mazda-hud').count();
    if (hudVisible === 0) failures.push('The Mazda cockpit HUD did not appear.');

    // 5. Entering must never fall back to the old instrument card.
    const hudText = await page.locator('.rdo-mazda-hud').innerText().catch(() => '');
    if (!/Gas\/Bremse/.test(hudText)) failures.push(`Cockpit HUD lacks the driving hints: ${hudText}`);
    if (await page.locator('[role="dialog"]').count()) {
      failures.push('Entering the Mazda opened a modal card instead of the 3D cockpit.');
    }

    // 6. Nothing about the escort stops may leak while driving around normally.
    if (!(await page.locator('.rdo-mazda-escort-prompt').isHidden())) {
      failures.push('The escort invitation was visible although no building stop was discovered.');
    }

    // 7. F leaves the car again when no invitation is offered, and the
    //    passenger-door fixture enters the cockpit (no card, no dead end).
    await page.keyboard.press('f');
    await page.waitForTimeout(800);
    if (await page.locator('.rdo-mazda-hud').count()) {
      failures.push('F did not leave the cockpit when no escort invitation was offered.');
    }
    await page.evaluate((stand) => window.__rdoPreview.teleport({ x: stand.x, y: 118.67, z: stand.z }),
      { x: -296.1, z: -819.5 });
    await page.waitForTimeout(700);
    await page.keyboard.press('f');
    await page.waitForTimeout(1000);
    const second = await page.locator('.rdo-mazda-hud').count();
    if (second === 0) failures.push('The "In Mazda einsteigen" fixture at the passenger door did not enter the cockpit.');
    if (await page.locator('[role="dialog"]').count()) {
      const text = await page.locator('[role="dialog"]').first().innerText().catch(() => '?');
      failures.push(`The passenger-door fixture opened a modal card: ${text}`);
    }

    if (errors.length) failures.push(`Runtime errors: ${errors.join('; ')}`);
  } finally {
    await browser.close();
  }
  return failures;
}

try {
  const failures = await main();
  if (failures.length) {
    console.error(failures.join('\n'));
    process.exitCode = 1;
  } else {
    console.log('Doctor-yard barn easter egg passed: door rolls up, shed is walkable, Mazda drives.');
  }
} finally {
  stopServer();
}
