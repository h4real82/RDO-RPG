/**
 * Regenerates the saloon drink thumbnails from the real Tripo models.
 *
 * The 15 PNGs under `apps/client/public/assets/drinks` were once byte-identical
 * placeholders, so the drink card and the serving animation showed the same
 * profile-style image for every drink. This script renders each bottle/glass GLB
 * through the dev-only `/drink-thumb.html` harness and writes a transparent
 * 256x320 product shot.
 *
 * Usage: node scripts/render-drink-thumbs.mjs [nameFilter]
 */
import { execFileSync, spawn } from 'node:child_process';
import http from 'node:http';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = 4195;
const url = `http://127.0.0.1:${port}`;
const modelDir = path.join(root, 'data/runtime/tripo/drinks');
const outDir = path.join(root, 'apps/client/public/assets/drinks');
const filter = process.argv[2];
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
      await new Promise((resolve, reject) => http.get(url, (r) => (r.statusCode === 200 ? resolve() : reject(new Error(String(r.statusCode))))).on('error', reject));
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
    ? ['/d', '/s', '/c', `pnpm --filter @rdo-rpg/client dev --host 127.0.0.1 --port ${port}`]
    : ['--filter', '@rdo-rpg/client', 'dev', '--host', '127.0.0.1', '--port', String(port)];
  server = spawn(command, args, { cwd: root, stdio: 'ignore' });
  await waitForServer();

  const names = ['bottle_absinth', 'bottle_heineken', 'bottle_jack_daniels', 'bottle_jaegermeister',
    'bottle_jim_beam', 'bottle_luebzer', 'bottle_mezcal', 'bottle_paulaner', 'bottle_schnaps',
    'bottle_wikueler', 'glass_absinth_flame', 'glass_shot_kurze', 'glass_whiskey_tumbler',
    'bartender_safety_gear'].filter((name) => !filter || name.includes(filter));

  const browser = await chromium.launch({ headless: true });
  const failures = [];
  try {
    const page = await browser.newPage({ viewport: { width: 320, height: 400 } });
    for (const name of names) {
      const model = path.join(modelDir, `${name}.glb`);
      if (!existsSync(model)) {
        failures.push(`missing model: ${name}.glb`);
        continue;
      }
      await page.goto(`${url}/drink-thumb.html?model=${encodeURIComponent(`/runtime/tripo/drinks/${name}.glb`)}`, { waitUntil: 'domcontentloaded' });
      try {
        await page.waitForFunction(() => window.__thumbReady === true || window.__thumbError, undefined, { timeout: 30000 });
      } catch {
        failures.push(`timeout: ${name}`);
        continue;
      }
      const error = await page.evaluate(() => window.__thumbError);
      if (error) {
        failures.push(`render error ${name}: ${error}`);
        continue;
      }
      await page.waitForTimeout(180);
      await page.locator('#thumb').screenshot({ path: path.join(outDir, `${name}.png`), omitBackground: true });
      console.log(`rendered ${name}.png`);
    }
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
    console.log('Drink thumbnails rendered from the real models.');
  }
} finally {
  stopServer();
}
