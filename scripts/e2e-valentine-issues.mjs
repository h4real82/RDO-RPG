import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

// Start the client dev server first. Teleport initializes each case only;
// every measured route segment is driven by keyboard input with collision on.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = process.argv[2] ?? 'http://127.0.0.1:4178';
const output = path.join(root, 'data/runtime/valentine/test-artifacts/issues-remediation');
await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
const report = { source: base, timestamp: new Date().toISOString(), errors: [], routes: [], contacts: [] };
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', (error) => report.errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') report.errors.push(message.text()); });
  page.on('response', (response) => { if (response.status() >= 400) report.errors.push(`HTTP ${response.status()} ${response.url()}`); });
  await page.goto(`${base}/?view=inspector`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__rdoMapInspector?.state().entities.length && document.querySelector('[data-map-ready="true"]'));
  const inspector = await page.evaluate(() => window.__rdoMapInspector.state());
  console.log(`Inspector loaded: ${inspector.entities.length} placements.`);
  report.inspector = inspector;
  await page.screenshot({ path: path.join(output, 'final-desktop-inspector.png') });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(output, 'final-mobile-inspector.png') });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelector('[data-game-ready="true"]'));
  await page.evaluate(() => window.__rdoPreview.waitForChunks());
  const scene = await page.evaluate(() => window.__rdoPreview.getSceneState());
  const byId = new Map(inspector.entities.map((item) => [item.id, item]));
  report.parity = { manifestUrl: scene.manifestUrl, placements: scene.placements.length,
    identical: scene.manifestUrl === inspector.manifestUrl && byId.size === scene.placements.length
      && scene.placements.every((placement) => JSON.stringify(byId.get(placement.id)?.position) === JSON.stringify(placement.position)) };
  report.transforms = await page.evaluate(() => window.__rdoPreview.getLoadedTransforms());

  async function initialize(point) {
    await page.evaluate((position) => window.__rdoPreview.teleport({ ...position, y: 120 }), point);
    await page.waitForTimeout(120);
    await page.evaluate(() => window.__rdoPreview.waitForChunks());
    const height = await page.evaluate((position) => window.__rdoPreview.sampleGround(position.x, position.z), point);
    if (height === undefined) return false;
    await page.evaluate((position) => window.__rdoPreview.teleport(position), { ...point, y: height });
    await page.waitForTimeout(80);
    return true;
  }
  const source = JSON.parse(await readFile(path.join(root, 'data/runtime/valentine/local-preview/ground-truth-traces.json'), 'utf8'));
  const trace = source.traces.find((item) => item.id === 'valentine:road:0062');
  if (!trace) throw new Error('Missing source road trace valentine:road:0062');
  for (const [from, to] of [[12, 20], [20, 12]]) {
    const route = { traceId: trace.id, from, to, reached: from, collisionEnabled: true, noclip: false };
    if (!await initialize(trace.points[from])) { route.failure = 'missing-source-terrain-at-start'; report.routes.push(route); continue; }
    route.start = (await page.evaluate(() => window.__rdoPreview.getState())).player;
    const pressed = new Set();
    try {
      const direction = Math.sign(to - from);
      for (let index = from + direction; direction > 0 ? index <= to : index >= to; index += direction) {
        const target = trace.points[index];
        let arrived = false, stalled = 0;
        for (let step = 0; step < 130; step++) {
          const current = (await page.evaluate(() => window.__rdoPreview.getState())).player;
          if (Math.hypot(target.x - current.x, target.z - current.z) < 1.7) { arrived = true; route.reached = index; break; }
          const wanted = new Set();
          if (target.x - current.x > 0.6) wanted.add('d');
          if (target.x - current.x < -0.6) wanted.add('a');
          if (target.z - current.z > 0.6) wanted.add('s');
          if (target.z - current.z < -0.6) wanted.add('w');
          for (const key of pressed) if (!wanted.has(key)) await page.keyboard.up(key);
          for (const key of wanted) if (!pressed.has(key)) await page.keyboard.down(key);
          pressed.clear(); for (const key of wanted) pressed.add(key);
          await page.waitForTimeout(250);
          const next = (await page.evaluate(() => window.__rdoPreview.getState())).player;
          stalled = Math.hypot(next.x - current.x, next.z - current.z) < 0.08 ? stalled + 1 : 0;
          if (stalled >= 5) break;
        }
        if (!arrived) {
          route.failure = { index, target, player: (await page.evaluate(() => window.__rdoPreview.getState())).player,
            scene: await page.evaluate(() => ({ blocked: window.__rdoPreview.getSceneState().blocked, reason: window.__rdoPreview.getSceneState().blockedReason })),
            hit: await page.evaluate(() => window.__rdoPreview.getCollisionHit()) };
          break;
        }
      }
    } finally { for (const key of pressed) await page.keyboard.up(key); }
    route.end = (await page.evaluate(() => window.__rdoPreview.getState())).player;
    await page.screenshot({ path: path.join(output, `final-route-${from}-${to}.png`) });
    report.routes.push(route);
    console.log(`Route ${from} -> ${to}: reached ${route.reached}; failure=${JSON.stringify(route.failure ?? null)}`);
  }
  // Original test screenshot L34 supplies its HUD X/Z. The tent anchor is an
  // exact existing source placement. These local contact probes are not a
  // substitute for identifying an original doorway or the full town circuit.
  for (const anchor of [{ label: 'L34', x: -244, z: -763.3 }, { label: 'source-tent', x: -348.3871, z: -698.2033 }]) {
    const contact = { anchor, movement: [] };
    if (!await initialize(anchor)) { contact.failure = 'missing-source-terrain'; report.contacts.push(contact); continue; }
    for (const key of ['w', 's', 'a', 'd']) {
      await initialize(anchor);
      const start = (await page.evaluate(() => window.__rdoPreview.getState())).player;
      await page.keyboard.down(key); await page.waitForTimeout(600); await page.keyboard.up(key);
      const end = (await page.evaluate(() => window.__rdoPreview.getState())).player;
      contact.movement.push({ key, start, end, distance: Math.hypot(end.x - start.x, end.z - start.z),
        blocked: await page.evaluate(() => ({ reason: window.__rdoPreview.getSceneState().blockedReason, hit: window.__rdoPreview.getCollisionHit() })) });
    }
    await page.screenshot({ path: path.join(output, `final-contact-${anchor.label}.png`) });
    report.contacts.push(contact);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: path.join(output, 'final-mobile-gameplay.png') });
  report.accepted = report.parity.identical && !report.errors.length && !inspector.errors.length
    && report.transforms.length > 0 && report.transforms.every((item) => item.determinant > 0)
    && report.routes.every((route) => !route.failure && route.reached === route.to);
  if (!report.accepted) process.exitCode = 1;
} finally {
  await writeFile(path.join(output, 'final-browser-acceptance.json'), `${JSON.stringify(report, null, 2)}\n`);
  await browser.close();
}
console.log(JSON.stringify({ accepted: report.accepted, parity: report.parity, errors: report.errors,
  routes: report.routes, contacts: report.contacts, output }, null, 2));
