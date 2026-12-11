import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const origin = process.argv[2] ?? 'http://127.0.0.1:4277';
const evidence = process.argv[3];
if (evidence) await mkdir(evidence, { recursive: true });

const buildingFile = async (id, path) => JSON.parse(await readFile(
  new URL(`../data/reference/valentine/buildings/${id}/${path}`, import.meta.url), 'utf8',
));
const worldPosition = (layout, point) => {
  const dx = point.x - layout.x, dz = point.z - layout.z;
  const yaw = layout.yaw ?? 0;
  return {
    x: layout.x + dx * Math.cos(yaw) + dz * Math.sin(yaw),
    y: point.y,
    z: layout.z - dx * Math.sin(yaw) + dz * Math.cos(yaw),
  };
};
const actionPosition = async (id, actionId) => {
  const building = await buildingFile(id, 'building.json');
  const { layout } = await buildingFile(id, 'floors/ground.json');
  const point = building.actions.find(action => action.id === actionId).interactionPosition;
  return worldPosition(layout, point);
};

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 720 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    // Let software WebGL draw only the frames used for visual evidence.
    window.drawTownFrame = false;
    for (const method of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const draw = WebGL2RenderingContext.prototype[method];
      WebGL2RenderingContext.prototype[method] = function (...args) {
        if (window.drawTownFrame) draw.apply(this, args);
      };
    }
  });
  const capture = async name => {
    if (!evidence) return;
    await page.evaluate(() => {
      window.drawTownFrame = true;
      return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    await page.screenshot({ path: join(evidence, name) });
    await page.evaluate(() => { window.drawTownFrame = false; });
  };
  await page.goto(origin);
  const action = name => page.locator(`[data-action="${name}"]`);
  await page.getByRole('button', { name: 'Start Solo Lobby' }).or(action('start')).click();
  await action('spawn-station-road').click();
  await action('launch-solo').click();
  await page.locator('[data-game-ready=true]').waitFor({ state: 'attached', timeout: 90_000 });

  const dialog = page.locator('[data-venue="town-routine"]');
  await page.evaluate(async () => {
    const preview = window.__rdoPreview;
    await preview.waitForChunks();
    const x = -194.7;
    const z = -645.25;
    const y = preview.sampleGround(x, z);
    if (y === undefined) throw new Error('Station patrol approach has no ground');
    preview.teleport({ x, y, z });
  });
  const prompt = page.getByRole('button', { name: /Mit .*Miller reden/ });
  await prompt.waitFor({ timeout: 30_000 });
  assert.match(await prompt.textContent(), /· F$/);
  await capture('station-patrol-prompt.png');
  await page.keyboard.press('e');
  assert.equal(await dialog.count(), 0);
  await page.keyboard.press('f');
  await dialog.waitFor();
  assert.match(await dialog.textContent(), /Ich gehe meine Runde/);
  await capture('station-patrol-dialog.png');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  console.log('PASS Bahnhofspatrouille: F-Prompt, Dialog, Esc und kein E-Dialog');

  const placePlayer = position => page.evaluate(position => window.__rdoPreview.teleport(position), position);
  await placePlayer(await actionPosition('station', 'station-master'));
  await page.waitForFunction(() => window.__rdoPreview.getState().context.buildingId === 'station');
  await page.keyboard.press('f');
  const station = page.locator('[data-venue="station_master"]');
  await station.waitFor({ timeout: 10_000 });
  assert.match(await station.textContent(), /Der Güterzug wird erwartet/);
  await capture('station-conductor.png');
  await page.keyboard.press('Escape');
  await station.waitFor({ state: 'hidden' });
  console.log('PASS Schaffner: F-Dialog mit Status des Güterzugs');

  await placePlayer({ x: -310.27, y: 117.99, z: -802.58 });
  await page.waitForFunction(() => window.__rdoPreview.getState().context.buildingId === 'smithfields-saloon');
  await page.getByRole('button', { name: 'Mit Clara reden', exact: true }).waitFor({ timeout: 20_000 });
  await capture('saloon-patron-prompt.png');
  await page.keyboard.press('f');
  await dialog.waitFor();
  assert.match(await dialog.textContent(), /Nach der Arbeit/);
  await capture('saloon-patron-dialog.png');
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  console.log('PASS Saloon: sichtbarer Gast mit F-Dialog');

  await placePlayer(await actionPosition('gunsmith', 'gunsmith-service'));
  await page.waitForFunction(() => window.__rdoPreview.getState().context.buildingId === 'gunsmith');
  await page.keyboard.press('f');
  const gunsmith = page.locator('[data-venue="gunsmith"]');
  await gunsmith.waitFor({ timeout: 10_000 });
  await page.keyboard.press('Escape');
  await gunsmith.waitFor({ state: 'hidden' });
  console.log('PASS Büchsenmacher: F öffnet das bestehende Angebot');

  const { layout: office } = await buildingFile('val-03-jail-ext', 'floors/ground.json');
  const desk = office.fixtures.find(fixture => fixture.id === 'sheriff-desk');
  await placePlayer(worldPosition(office, {
    x: desk.position.x + desk.size.x / 2 + 1.4,
    y: office.floorY,
    z: desk.position.z - 1.3,
  }));
  await page.waitForFunction(() => window.__rdoPreview.getState().context.buildingId === 'val-03-jail-ext');
  await page.getByRole('button', { name: 'Mit der Polizistin reden', exact: true }).waitFor({ timeout: 40_000 });
  await page.keyboard.press('f');
  const sheriff = page.locator('[data-venue="sheriff"]');
  await sheriff.waitFor({ timeout: 10_000 });
  await capture('sheriff-dialog.png');
  await page.keyboard.press('Escape');
  await sheriff.waitFor({ state: 'hidden' });
  console.log('PASS Sheriffbüro: F öffnet den Dialog der Polizistin');

  await page.evaluate(async () => {
    const preview = window.__rdoPreview;
    const x = -336, z = -792;
    preview.teleport({ x, y: 116.9, z });
    await preview.waitForChunks();
    const y = preview.sampleGround(x, z);
    if (y === undefined) throw new Error('Worker camp approach has no ground');
    preview.teleport({ x, y, z });
  });
  await page.getByRole('button', { name: /Mit Jack .* reden/ }).waitFor({ timeout: 25_000 });
  await page.keyboard.press('f');
  await dialog.waitFor();
  assert.match(await dialog.textContent(), /warten wir auf den nächsten Auftrag/);
  await capture('repair-crew-dialog.png');
  console.log('PASS Reparaturteam: F-Dialog über den aktuellen Arbeitsstatus');

  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
