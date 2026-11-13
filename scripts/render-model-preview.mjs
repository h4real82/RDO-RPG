/**
 * Renders any runtime GLB through the app's own three.js loader into a PNG.
 *
 * Useful to verify an installed model exactly as the game will see it (skinning,
 * pose, materials) without starting a full session.
 *
 * Usage: node scripts/render-model-preview.mjs <runtimeUrl> [outFile]
 *   <runtimeUrl> is the path the game uses, e.g.
 *   /runtime/valentine/verified-scene/interiors/npcs/female-character-posed.glb
 */
import { execFileSync, spawn } from 'node:child_process';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = 4199;
const url = `http://127.0.0.1:${port}`;
const model = process.argv[2];
const out = process.argv[3] ?? path.join(root, 'data/runtime/valentine/test-artifacts/model-preview.png');
if (!model) {
  console.error('Usage: node scripts/render-model-preview.mjs <runtimeUrl> [outFile]');
  process.exit(1);
}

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
      await new Promise((res, rej) => http.get(url, (r) => (r.statusCode === 200 ? res() : rej(new Error(String(r.statusCode))))).on('error', rej));
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  throw new Error('dev server did not start');
}

const command = process.platform === 'win32' ? process.env.ComSpec : 'pnpm';
const args = process.platform === 'win32'
  ? ['/d', '/s', '/c', `pnpm --filter @rdo-rpg/client dev --host 127.0.0.1 --port ${port}`]
  : ['--filter', '@rdo-rpg/client', 'dev', '--host', '127.0.0.1', '--port', String(port)];
server = spawn(command, args, { cwd: root, stdio: 'ignore' });

try {
  await waitForServer();
  await mkdir(path.dirname(out), { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 320, height: 400 } });
  await page.goto(`${url}/drink-thumb.html?model=${encodeURIComponent(model)}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__thumbReady === true || window.__thumbError, undefined, { timeout: 45000 });
  const error = await page.evaluate(() => window.__thumbError);
  if (error) throw new Error(String(error));
  await page.waitForTimeout(200);
  await page.locator('#thumb').screenshot({ path: out, omitBackground: true });
  console.log(`rendered ${model} -> ${out}`);
  await browser.close();
} finally {
  stopServer();
}
