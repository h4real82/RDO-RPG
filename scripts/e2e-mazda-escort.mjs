/**
 * Barn-find escort easter egg: the special stops must stay secret until the car
 * is parked in front of the building, the ladies must walk out and board first,
 * and only then the privacy filter may cover the screen.
 *
 * Runs against a fresh Vite dev server, so it validates the real game.
 */
import { execFileSync, spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const url = 'http://127.0.0.1:4192';
const shots = path.join(root, 'data/runtime/valentine/test-artifacts/shed-inspection');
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

async function waitForPrompt(page, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await page.locator('.rdo-mazda-escort-prompt').isVisible().catch(() => false)) return true;
    await page.waitForTimeout(200);
  }
  return false;
}

async function main() {
  const command = process.platform === 'win32' ? process.env.ComSpec : 'pnpm';
  const args = process.platform === 'win32'
    ? ['/d', '/s', '/c', 'pnpm --filter @rdo-rpg/client dev --host 127.0.0.1 --port 4192']
    : ['--filter', '@rdo-rpg/client', 'dev', '--host', '127.0.0.1', '--port', '4192'];
  server = spawn(command, args, { cwd: root, stdio: 'ignore' });
  await waitForServer();
  await mkdir(shots, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const failures = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1180, height: 740 } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(`console: ${message.text()}`);
    });
    await page.goto(url, { waitUntil: 'networkidle' });
    await page.locator('[data-game-ready=true]').waitFor({ timeout: 120000 });
    await page.evaluate(() => window.__rdoPreview.waitForChunks());
    await page.locator('canvas').hover();

    // Open the roll-up door and enter the barn-find.
    await page.evaluate(() => window.__rdoPreview.teleport({ x: -297.48, y: 117.7, z: -816.5 }));
    await page.waitForTimeout(600);
    await page.keyboard.press('f');
    await page.waitForTimeout(1400);
    await page.evaluate(() => window.__rdoPreview.teleport({ x: -298.3, y: 118.67, z: -819.6 }));
    await page.waitForTimeout(700);
    await page.keyboard.press('f');
    await page.waitForTimeout(1000);
    const driving = await page.evaluate(() => window.__rdoPreview.getVehicleState());
    if (!driving.driving) failures.push('The barn-find did not start driving.');

    // Overload: only a full cabin (driver + passenger + three rear places) drags
    // the rear arches and throws sparks while rolling forwards.
    await page.evaluate(() => window.__rdoPreview.setVehicleOccupancy(['driver', 'passenger', 'back-left', 'back-middle', 'back-right']));
    // Chase camera: the rear arches stay in frame, so the shower is capturable.
    await page.keyboard.press('c');
    await page.keyboard.down('w');
    await page.waitForTimeout(1400);
    const loaded = await page.evaluate(() => window.__rdoPreview.getVehicleState());
    const drivingHud = await page.locator('.rdo-mazda-hud').innerText().catch(() => '');
    if (!drivingHud.includes('Verfolger')) failures.push(`The chase camera did not engage: ${JSON.stringify(drivingHud)}`);
    if (!drivingHud.includes('Sitze 5/5')) failures.push(`The HUD did not report the full cabin: ${JSON.stringify(drivingHud)}`);
    await page.screenshot({ path: path.join(shots, 'overload-sparks.png') });
    await page.keyboard.up('w');
    // Back to the cockpit view the escort run below expects.
    await page.keyboard.press('c');
    if (!loaded.occupancy?.overloaded) {
      failures.push(`A full cabin did not overload the rear bench: ${JSON.stringify(loaded.occupancy)}`);
    }
    if (!loaded.occupancy?.sparks?.emitting) {
      failures.push(`No rear-arch sparks while driving loaded: ${JSON.stringify(loaded.occupancy)}`);
    }
    await page.evaluate(() => window.__rdoPreview.setVehicleOccupancy(['driver']));
    await page.waitForTimeout(300);
    const unloaded = await page.evaluate(() => window.__rdoPreview.getVehicleState());
    if (unloaded.occupancy?.sparks?.emitting) {
      failures.push(`The spark shower kept running with one occupant: ${JSON.stringify(unloaded.occupancy)}`);
    }

    // Discover the authored stop from the building registry (never from a menu).
    const stop = await page.evaluate(() => {
      const hotel = window.__rdoPreview.getBuildingLayouts().find((building) => building.id === 'hotel');
      const escort = hotel?.vehicleEscort;
      if (!escort) return undefined;
      const yaw = Math.atan2(escort.exit.x - escort.stop.x, escort.exit.z - escort.stop.z);
      return { ...escort, yaw };
    });
    if (!stop) {
      failures.push('The hotel has no authored vehicle escort stop.');
      return failures;
    }

    // 1. Nowhere near: nothing is offered.
    const before = await page.evaluate(() => window.__rdoPreview.getVehicleState());
    if (before.escort?.phase !== 'idle') failures.push(`Escort left its idle phase early: ${JSON.stringify(before.escort)}`);

    // 2. Park right in front of the hotel.
    await page.evaluate((target) => window.__rdoPreview.driveTo(target.stop, target.yaw), stop);
    await page.evaluate(() => window.__rdoPreview.waitForChunks());
    const prompt = page.locator('.rdo-mazda-escort-prompt');
    if (!(await waitForPrompt(page))) {
      const parkedState = await page.evaluate(() => window.__rdoPreview.getVehicleState());
      failures.push(`Parking in front of the hotel did not reveal any invitation: ${JSON.stringify({ parkedState, stop: stop.stop, radius: stop.radius })}`);
    }
    const promptText = await prompt.innerText().catch(() => '');
    if (!promptText.includes(stop.invite)) failures.push(`Unexpected invitation text: ${promptText}`);
    await page.screenshot({ path: path.join(shots, 'escort-discovered.png') });

    // 3. Trigger it: the ladies must walk first, the filter must come later.
    await page.keyboard.press('f');
    await page.waitForTimeout(300);
    const walking = await page.evaluate(() => window.__rdoPreview.getVehicleState());
    if (walking.escort?.phase !== 'walking-in') failures.push(`The escort did not start walking: ${JSON.stringify(walking.escort)}`);
    if (!(walking.escort?.walkers > 0)) failures.push('No pedestrian was spawned for the escort.');
    if (await page.locator('.rdo-censorship-overlay').count()) {
      failures.push('The privacy filter was applied before the ladies reached the car.');
    }
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(shots, 'escort-walking.png') });

    // 4. Boarding happens first, then the filter, then the walk back.
    const phases = new Set();
    let overlaySeen = false;
    for (let tick = 0; tick < 320 && !overlaySeen; tick += 1) {
      const state = await page.evaluate(() => window.__rdoPreview.getVehicleState());
      phases.add(state.escort?.phase);
      overlaySeen = (await page.locator('.rdo-censorship-overlay').count()) > 0;
      if (!overlaySeen) await page.waitForTimeout(125);
    }
    if (!overlaySeen) failures.push(`The privacy filter never appeared (phases: ${[...phases].join(' -> ')}).`);
    await page.screenshot({ path: path.join(shots, 'escort-censored.png') });
    const seated = await page.evaluate(() => window.__rdoPreview.getVehicleState());
    if (seated.escort?.phase !== 'private') failures.push(`Filter ran without boarding: ${JSON.stringify(seated.escort)}`);

    await page.locator('.rdo-censorship-overlay').first().waitFor({ state: 'detached', timeout: 15000 });
    const after = new Set();
    let exited = false;
    for (let tick = 0; tick < 480 && !exited; tick += 1) {
      const state = await page.evaluate(() => window.__rdoPreview.getVehicleState());
      after.add(state.escort?.phase);
      exited = state.escort?.phase === 'idle';
      if (!exited) await page.waitForTimeout(125);
    }
    if (!exited) failures.push(`The escort never returned to idle (phases: ${[...after].join(' -> ')}).`);
    await page.screenshot({ path: path.join(shots, 'escort-finished.png') });
    if (await prompt.isVisible()) failures.push('The same stop was offered again while still parked in front of it.');

    // 5. Leaving and returning re-arms the discovery.
    await page.evaluate(() => window.__rdoPreview.driveTo({ x: -322.7, y: 115.6, z: -802 }, 0));
    await page.waitForTimeout(900);
    await page.evaluate((target) => window.__rdoPreview.driveTo(target.stop, target.yaw), stop);
    if (!(await waitForPrompt(page))) failures.push('The stop was not discoverable again after driving away.');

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
    console.log('Mazda escort passed: secret stop, walking ladies, boarding before the privacy filter.');
  }
} finally {
  stopServer();
}
