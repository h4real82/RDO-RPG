import { spawn, execFileSync } from 'node:child_process';
import http from 'node:http';
import { chromium } from 'playwright';

function stopProcess(proc) {
  if (!proc?.pid) return;
  if (process.platform === 'win32') {
    try {
      execFileSync('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
    } catch {}
  } else {
    proc.kill();
  }
}

async function waitForUrl(url, timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.status === 200) return true;
    } catch {}
    await new Promise(r => setTimeout(r, 300));
  }
  throw new Error(`Timeout waiting for ${url}`);
}

async function main() {
  console.log('[1/4] Starting "pnpm run dev" ...');
  const proc = spawn('pnpm', ['run', 'dev'], { shell: true, stdio: 'inherit' });

  try {
    console.log('[2/4] Waiting for servers to be ready ...');
    await waitForUrl('http://localhost:3000/');
    console.log('Client Vite server is ready on http://localhost:3000');
    await waitForUrl('http://localhost:2567/health');
    console.log('Server API is ready on http://localhost:2567/health');

    console.log('[3/4] Verifying HTTP endpoints return 200 ...');
    const testUrls = [
      'http://localhost:3000/',
      'http://localhost:3000/map-preview.html',
      'http://localhost:3000/runtime/valentine/verified-scene/rdo_world_manifest.json',
      'http://localhost:3000/runtime/valentine/rdo_world_manifest.json',
      'http://localhost:3000/runtime/valentine/pois.json',
      'http://localhost:3000/runtime/valentine/frontier-ui/solo-emblem.png',
      'http://localhost:3000/runtime/valentine/frontier-ui/posse-emblem.png',
      'http://localhost:3000/runtime/valentine/frontier-ui/discord-emblem.png',
      'http://localhost:3000/runtime/valentine/frontier-ui/outlaw-portrait.png',
      'http://localhost:3000/runtime/valentine/frontier-ui/start-main-street.jpg',
      'http://localhost:3000/runtime/valentine/frontier-ui/start-station-road.jpg',
      'http://localhost:3000/frontier/outlaw-portrait.png',
      'http://localhost:3000/frontier/saloon-backdrop.jpg',
      'http://localhost:3000/runtime/minigames/darts/room-v2.png',
      'http://localhost:3000/runtime/minigames/poker/saloon-table-v1.png'
    ];

    for (const u of testUrls) {
      const res = await fetch(u);
      if (res.status !== 200) {
        throw new Error(`Endpoint ${u} returned status ${res.status}`);
      }
      console.log(`  ✓ HTTP 200: ${u.replace('http://localhost:3000', '')}`);
    }

    console.log('[4/4] Launching headless browser for End-to-End validation ...');
    const browser = await chromium.launch({ headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
      const pageErrors = [];
      page.on('pageerror', err => pageErrors.push(err.message));

      // Test 1: Valentine Map Load at http://localhost:3000/
      console.log('  Navigating to http://localhost:3000/ ...');
      await page.goto('http://localhost:3000/', { waitUntil: 'domcontentloaded' });

      let ready = false;
      for (let i = 0; i < 30; i++) {
        await page.waitForTimeout(1000);
        const alert = await page.$('p[role="alert"], section[role="alert"]');
        if (alert) {
          const text = await alert.innerText();
          throw new Error(`Map failed with alert message: "${text}"`);
        }
        const readyEl = await page.$('[data-game-ready="true"]');
        if (readyEl) {
          ready = true;
          break;
        }
      }

      if (!ready) {
        throw new Error('Valentine map did not reach [data-game-ready="true"] within 30s');
      }
      console.log('  ✓ Valentine map initialized successfully without errors.');

      // Test 2: Return to Main Menu via UI button (#dev-app-entry)
      console.log('  Clicking "#dev-app-entry" (Hauptmenü öffnen →) ...');
      const devMenuBtn = page.locator('#dev-app-entry');
      await devMenuBtn.waitFor({ state: 'visible', timeout: 5000 });
      await devMenuBtn.click();
      await page.waitForURL('**/?view=app-concept**', { timeout: 10000 });
      await page.waitForTimeout(1500);

      const menuImages = await page.evaluate(() => {
        return Array.from(document.querySelectorAll('img')).map(img => ({
          src: img.src,
          naturalWidth: img.naturalWidth,
          complete: img.complete
        }));
      });

      console.log(`  Found ${menuImages.length} images on Main Menu.`);
      if (menuImages.length === 0) {
        throw new Error('No images found on Main Menu');
      }
      for (const img of menuImages) {
        if (!img.complete || img.naturalWidth <= 0) {
          throw new Error(`Main menu image failed to render: ${img.src}`);
        }
      }
      console.log('  ✓ All Main Menu images rendered with naturalWidth > 0.');

      // Test 3: Start Points Picker images
      console.log('  Testing Start Points Picker images ...');
      const modesBtn = page.locator('[data-action="modes"]');
      await modesBtn.click();
      await page.waitForTimeout(500);
      const startBtn = page.locator('[data-action="start"]');
      await startBtn.click();
      await page.waitForTimeout(500);

      const spawnImages = await page.evaluate(() => {
        return Array.from(document.querySelectorAll('.app-start-points img')).map(img => ({
          src: img.src,
          naturalWidth: img.naturalWidth,
          complete: img.complete
        }));
      });

      console.log(`  Found ${spawnImages.length} spawn point images.`);
      if (spawnImages.length === 0) {
        throw new Error('No images found in Start Points Picker');
      }
      for (const img of spawnImages) {
        if (!img.complete || img.naturalWidth <= 0) {
          throw new Error(`Spawn image failed to render: ${img.src}`);
        }
      }
      console.log('  ✓ All Spawn Point images rendered with naturalWidth > 0.');

      // Return from spawn view back to ledger menu
      const backBtn = page.locator('[data-action="spawn-back"]');
      await backBtn.click();
      await page.waitForTimeout(500);

      // Test 4: Character Selection images
      console.log('  Testing Character Selection images ...');
      const charBtn = page.locator('[data-action="character"]');
      await charBtn.click();
      await page.waitForTimeout(500);

      const charImages = await page.evaluate(() => {
        return Array.from(document.querySelectorAll('.app-character-directory img')).map(img => ({
          src: img.src,
          naturalWidth: img.naturalWidth,
          complete: img.complete
        }));
      });

      console.log(`  Found ${charImages.length} character directory images.`);
      if (charImages.length === 0) {
        throw new Error('No images found in Character Directory');
      }
      for (const img of charImages) {
        if (!img.complete || img.naturalWidth <= 0) {
          throw new Error(`Character image failed to render: ${img.src}`);
        }
      }
      console.log('  ✓ All Character view images rendered with naturalWidth > 0.');

      // Test 5: Minigames Activities images
      console.log('  Testing Minigame Activities guide images ...');
      const actBtn = page.locator('[data-action="activities"]');
      await actBtn.click();
      await page.waitForTimeout(500);

      const actImages = await page.evaluate(() => {
        return Array.from(document.querySelectorAll('.app-minigame-guide img')).map(img => ({
          src: img.src,
          naturalWidth: img.naturalWidth,
          complete: img.complete
        }));
      });

      console.log(`  Found ${actImages.length} minigame guide images.`);
      if (actImages.length === 0) {
        throw new Error('No images found in Minigame Activities');
      }
      for (const img of actImages) {
        if (!img.complete || img.naturalWidth <= 0) {
          throw new Error(`Minigame guide image failed to render: ${img.src}`);
        }
      }
      console.log('  ✓ All Minigame guide images rendered with naturalWidth > 0.');

      if (pageErrors.length > 0) {
        throw new Error(`Browser page errors detected: ${pageErrors.join(', ')}`);
      }

    } finally {
      await browser.close();
    }

    console.log('\n======================================================');
    console.log('  SUCCESS: Map load and UI asset verification PASSED!');
    console.log('======================================================\n');
  } finally {
    stopProcess(proc);
  }
}

main().catch(err => {
  console.error('\nE2E VERIFICATION FAILED:', err);
  process.exit(1);
});
