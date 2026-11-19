import { spawn, execFileSync } from 'node:child_process';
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
  console.log('[1/4] Starting servers ("pnpm run dev") ...');
  const proc = spawn('pnpm', ['run', 'dev'], { shell: true, stdio: 'inherit' });

  try {
    console.log('[2/4] Waiting for Vite & Server to respond ...');
    await waitForUrl('http://localhost:3000/');
    console.log('Client Vite server is ready on http://localhost:3000');
    await waitForUrl('http://localhost:2567/health');
    console.log('Backend Server is ready on http://localhost:2567/health');

    console.log('[3/4] Launching Chromium to test Admin -> Hotel Editor integration ...');
    const browser = await chromium.launch({ headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
      const pageErrors = [];
      page.on('pageerror', err => {
        console.error('Browser error:', err.message);
        pageErrors.push(err.message);
      });

      // 1. Open app-concept
      console.log('  Navigating to http://localhost:3000/?view=app-concept ...');
      await page.goto('http://localhost:3000/?view=app-concept', { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(1000);

      // 2. Log in as admin (h4real / 1234)
      console.log('  Logging in as admin (h4real) ...');
      const loginBtn = page.locator('button[data-action="open-login-modal"]');
      if (await loginBtn.isVisible()) {
        await loginBtn.click();
        await page.waitForTimeout(400);
        await page.fill('#modal-login-identifier', 'h4real');
        await page.fill('#modal-login-password', '1234');
        await page.click('button[type="submit"].app-auth-submit-btn');
        await page.waitForTimeout(1500);
      }

      // 3. Check Administration button appears in main menu
      console.log('  Checking Administration menu button ...');
      const adminBtn = page.locator('button[data-action="admin"]');
      await adminBtn.waitFor({ state: 'visible', timeout: 5000 });
      await adminBtn.click();
      await page.waitForTimeout(500);

      // 4. In Admin hub, click "Hotel- & Welteditor" card ("Layouts öffnen")
      console.log('  Opening Admin Worldeditor subview ...');
      const worldEditorCardBtn = page.locator('button[data-action="admin-tool-worldeditor"]');
      await worldEditorCardBtn.waitFor({ state: 'visible', timeout: 5000 });
      await worldEditorCardBtn.click();
      await page.waitForTimeout(500);

      // 5. Click "Im 3D-Editor bearbeiten" for Saints Hotel 1. OG
      console.log('  Launching full 3D Worldeditor for Saints Hotel ...');
      const launchHotelBtn = page.locator('button[data-action="admin-launch-worldeditor"][data-target="valentine:hotel:upper"]');
      await launchHotelBtn.waitFor({ state: 'visible', timeout: 5000 });
      await launchHotelBtn.click();

      // 6. Wait for RoomEditor to load
      await page.waitForURL('**/?view=room-editor**', { timeout: 10000 });
      console.log('  ✓ Navigated to RoomEditor URL:', page.url());

      // 7. Verify the advanced editor elements are present:
      // - Canvas in .rdo-room-stage
      // - .rdo-room-tools
      // - Building & Floor selectors
      // - Catalog select
      console.log('  Verifying 3D stage and tool palette ...');
      const canvas = page.locator('.rdo-room-stage canvas');
      await canvas.waitFor({ state: 'visible', timeout: 15000 });
      console.log('  ✓ WebGL Canvas initialized in .rdo-room-stage');

      const tools = page.locator('.rdo-room-tools');
      await tools.waitFor({ state: 'visible', timeout: 5000 });
      console.log('  ✓ Editor tools panel initialized');

      // Check objects dropdown has fixtures
      const objectsSelect = page.locator('select[data-objects]');
      await objectsSelect.waitFor({ state: 'visible', timeout: 5000 });
      const objectOptions = await objectsSelect.locator('option').count();
      console.log(`  ✓ Object selector has ${objectOptions} fixtures available`);
      if (objectOptions === 0) {
        throw new Error('Objects selector should contain fixtures for Saints Hotel 1. OG');
      }

      // Check catalog selector has options
      const catalogSelect = page.locator('select[data-catalog]');
      if (await catalogSelect.isVisible()) {
        const catalogOptions = await catalogSelect.locator('option').count();
        console.log(`  ✓ Catalog selector has ${catalogOptions} placeable catalog items`);
      }

      // Check for presence of snap toggle and action buttons
      const snapToggle = page.locator('input[data-snap]');
      await snapToggle.waitFor({ state: 'attached', timeout: 5000 });
      console.log('  ✓ Snap toggle present');

      // 8. Test Hotel Veranda target directly
      console.log('  Navigating directly to Hotel Veranda target ...');
      await page.goto('http://localhost:3000/?view=room-editor&target=valentine:hotel:veranda', { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(2000);
      const verandaCanvas = page.locator('.rdo-room-stage canvas');
      await verandaCanvas.waitFor({ state: 'visible', timeout: 10000 });
      console.log('  ✓ Hotel Veranda exterior loaded cleanly');

      if (pageErrors.length > 0) {
        throw new Error(`Browser page errors detected: ${pageErrors.join('; ')}`);
      }

      console.log('\n======================================================');
      console.log('  SUCCESS: Full Hotel- & Worldeditor verified with zero errors!');
      console.log('======================================================\n');
    } finally {
      await browser.close();
    }
  } finally {
    console.log('Stopping dev servers ...');
    stopProcess(proc);
  }
}

main().catch(err => {
  console.error('\nE2E VERIFICATION FAILED:', err);
  process.exit(1);
});
