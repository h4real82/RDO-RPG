import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const origin = process.argv[2] ?? 'http://127.0.0.1:4318';
const evidence = process.argv[3];
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1100, height: 720 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    // Keep software WebGL focused on raycasts and streaming until the capture.
    window.drawTacticalSmokeFrame = false;
    for (const method of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const draw = WebGL2RenderingContext.prototype[method];
      WebGL2RenderingContext.prototype[method] = function (...args) {
        if (window.drawTacticalSmokeFrame) draw.apply(this, args);
      };
    }
  });
  await page.goto(origin + '/map-preview.html');
  await page.locator('[data-game-ready=true]').waitFor({ state: 'attached', timeout: 90_000 });
  await page.evaluate(() => window.__rdoPreview.waitForChunks());

  const result = await page.evaluate(async () => {
    const preview = window.__rdoPreview;
    const atlas = await preview.getTacticalAtlas();
    if (!atlas?.terrain) throw new Error('No compatible tactical terrain');
    const { terrain } = atlas;
    const samples = [[-196, -652], [-260, -744], [-340, -728], [-308, -832], [-280, -912], [-232, -808]];
    const compared = [];
    for (const [x, z] of samples) {
      const index = ((z - terrain.origin[1]) / terrain.step) * terrain.columns + (x - terrain.origin[0]) / terrain.step;
      const baked = terrain.heights[index];
      if (baked == null) throw new Error('No baked height at ' + x + ', ' + z);
      preview.teleport({ x, y: baked, z });
      await new Promise(requestAnimationFrame);
      await preview.waitForChunks();
      compared.push({ x, z, baked, live: preview.sampleGround(x, z) });
    }
    return {
      sectors: atlas.sectors.map(sector => sector.id),
      station: atlas.references.find(ref => ref.referenceId === '1')?.entrances[0]?.floorId,
      cinema: atlas.references.find(ref => ref.referenceId === '22')?.building?.id,
      samples: compared,
    };
  });

  assert.deepEqual(result.sectors, ['A', 'B', 'C', 'D']);
  assert.equal(result.station, 'ground');
  assert.equal(result.cinema, 'val-07-magiclantern-ext');
  for (const point of result.samples) {
    assert.ok(Number.isFinite(point.live) && Number.isFinite(point.baked), JSON.stringify(point));
    assert.ok(Math.abs(point.live - point.baked) <= 0.02, JSON.stringify(point));
  }
  assert.deepEqual(errors, []);
  if (evidence) {
    await mkdir(evidence, { recursive: true });
    await page.evaluate(() => {
      window.drawTacticalSmokeFrame = true;
      return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    await page.screenshot({ path: join(evidence, 'valentine-tactical-terrain.png') });
  }
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
}
