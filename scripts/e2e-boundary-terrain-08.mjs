import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const base = process.argv[2] ?? 'http://127.0.0.1:4178';
const evidence = path.join(root, 'data/runtime/valentine/issues-analysis-2026-10-17');
const receipt = JSON.parse(await readFile(path.join(root, 'data/runtime/valentine/boundary-gap-08/receipt.json'), 'utf8'));
const before = JSON.parse(await readFile(path.join(root, 'data/runtime/valentine/boundary-gap-08/baseline.json'), 'utf8'));
const checkpoints = before.browserBoundary.meshGroundSamples.filter(p => p.height === null).map((point) => ({
  id: `before-missing-grid:${point.x}:${point.z}`, x: point.x, z: point.z,
  candidateHashes: receipt.models.filter(({bounds:b}) => point.x >= b.minX && point.x <= b.maxX && point.z >= b.minZ && point.z <= b.maxZ).map(m=>m.archetypeHash),
})).filter(p=>p.candidateHashes.length);
const output = path.join(root, 'data/runtime/valentine/test-artifacts/boundary-gap-08');
await mkdir(output, { recursive: true });
const report = { timestamp: new Date().toISOString(), scope: 'Three acquired terrain tiles, previously missing grid samples and local walks; bounds do not promise complete mesh coverage', errors: [], tiles: [], checkpoints: [] };
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.on('pageerror', (error) => report.errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') report.errors.push(message.text()); });
  page.on('response', (response) => { if (response.status() >= 400) report.errors.push(`HTTP ${response.status()} ${response.url()}`); });
  await page.goto(`${base}/?view=inspector`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelector('[data-map-ready="true"]'));
  const inspector = await page.evaluate(() => window.__rdoMapInspector.state());
  report.inspector = { count: inspector.entities.length, errors: inspector.errors, manifestUrl: inspector.manifestUrl };
  for (const source of receipt.models) {
    const entry = inspector.entities.find((item) => item.model === source.model);
    if (!entry) throw new Error(`New source terrain not loaded: ${source.model}`);
    await page.evaluate((model) => window.__rdoMapInspector.focusModel(model, 110), source.model);
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(output, `${source.model}.png`) });
    report.tiles.push({ model: source.model, archetypeHash: source.archetypeHash, position: entry.position, bounds: entry.bounds });
  }
  await page.goto(base, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => document.querySelector('[data-game-ready="true"]'));
  await page.evaluate(() => window.__rdoPreview.waitForChunks());
  const scene = await page.evaluate(() => window.__rdoPreview.getSceneState());
  report.manifestCount = scene.placements.length;
  report.terrainCount = scene.placements.filter((item) => item.layer === 'terrain').length;
  report.sameManifest = scene.manifestUrl === inspector.manifestUrl;
  report.transforms = await page.evaluate(() => window.__rdoPreview.getLoadedTransforms());
  report.checkpoints = await page.evaluate((points) => points.map((point) => ({ ...point,
    height: window.__rdoPreview.sampleGround(point.x, point.z) ?? null })), checkpoints);
  for (const tile of report.tiles) {
    const segment = await page.evaluate(({ bounds }) => {
      const api = window.__rdoPreview;
      const cx = (bounds.min[0] + bounds.max[0]) / 2, cz = (bounds.min[2] + bounds.max[2]) / 2;
      for (const ox of [0, -12, 12, -20, 20]) for (const oz of [0, -12, 12, -20, 20]) {
        const a = { x: cx + ox - 1.5, z: cz + oz }, b = { x: cx + ox + 1.5, z: cz + oz };
        if (a.x <= bounds.min[0] + 1 || b.x >= bounds.max[0] - 1 || a.z <= bounds.min[2] + 1 || a.z >= bounds.max[2] - 1) continue;
        a.y = api.sampleGround(a.x, a.z); b.y = api.sampleGround(b.x, b.z);
        if (a.y === undefined || b.y === undefined) continue;
        if (api.probeMove(a, b).allowed && api.probeMove(b, a).allowed) return { from: a, to: b };
      }
      return null;
    }, tile);
    tile.segment = segment;
    if (!segment) { tile.walkFailure = 'No clear source-derived segment found'; continue; }
    // Teleport initializes the case only. Both measured directions use keys.
    await page.evaluate((start) => window.__rdoPreview.teleport(start), segment.from);
    await page.waitForTimeout(80);
    const walk = async (key, target) => {
      await page.keyboard.down(key);
      let state;
      try {
        for (let tick = 0; tick < 30; tick++) {
          await page.waitForTimeout(100);
          state = await page.evaluate(() => window.__rdoPreview.getState());
          if (Math.abs(state.player.x - target.x) < 0.65) return { reached: true, player: state.player };
        }
        return { reached: false, player: state?.player };
      } finally { await page.keyboard.up(key); }
    };
    tile.walkForward = await walk('d', segment.to);
    tile.walkReverse = await walk('a', segment.from);
    tile.collisionEnabled = true; tile.noclip = false;
    await page.screenshot({ path: path.join(output, `${tile.model}-walk.png`) });
    console.log(`${tile.model}: ${tile.walkForward.reached && tile.walkReverse.reached ? 'walk passed' : 'walk failed'}`);
  }
  report.passed = report.tiles.length === receipt.models.length && report.checkpoints.length > 0
    && receipt.models.every(source => report.checkpoints.some(point => point.candidateHashes.includes(source.archetypeHash) && point.height !== null))
    && report.tiles.every((tile) => tile.walkForward?.reached && tile.walkReverse?.reached)
    && report.sameManifest && report.terrainCount === receipt.terrainCount && !report.errors.length && !report.inspector.errors.length
    && report.transforms.length > 0 && report.transforms.every((item) => item.determinant > 0);
  if (!report.passed) process.exitCode = 1;
} finally {
  await writeFile(path.join(output, 'report.json'), `${JSON.stringify(report, null, 2)}\n`);
  await browser.close();
}
console.log(JSON.stringify({ passed: report.passed, count: report.manifestCount, terrain: report.terrainCount,
  checkpoints: report.checkpoints.length, errors: report.errors, output }, null, 2));
