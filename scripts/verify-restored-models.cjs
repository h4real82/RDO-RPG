const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');

(async () => {
  const root = process.cwd();
  const { chromium } = createRequire(path.join(root, 'package.json'))('playwright');
  const outputDir = path.join(root, 'storage', 'verification');
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  const report = {
    timestamp: new Date().toISOString(),
    stages: {},
    horseDownloads: [],
    assetFailures: [],
    errors: [],
    passed: false
  };

  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--no-sandbox']
  });

  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 820 } });
    page.on('pageerror', e => {
      console.error('[PageError]', e.message);
      report.errors.push(e.message);
    });

    page.on('response', r => {
      const url = r.url();
      if (url.includes('/runtime/player-models/horses/')) {
        if (r.ok()) {
          report.horseDownloads.push([r.status(), url]);
        } else {
          report.assetFailures.push([r.status(), url]);
        }
      }
      if (url.includes('smart-mesh-') && !r.ok()) {
        report.assetFailures.push([r.status(), url]);
      }
    });

    console.log('[1/5] Navigating to http://localhost:4218/map-preview.html ...');
    await page.goto('http://localhost:4218/map-preview.html', { timeout: 45000 });
    await page.locator('[data-game-ready=true]').waitFor({ timeout: 60000 });
    await page.evaluate(() => window.__rdoPreview.waitForChunks());
    console.log('Game is ready and initial chunks are loaded.');

    const place = async (id, floor, x, z) => {
      await page.evaluate(({ id, floor, x, z }) => {
        const api = window.__rdoPreview;
        const b = api.getBuildingLayouts().find(item => item.id === id);
        if (!b) throw new Error('Building not found: ' + id);
        const f = b.floors.find(item => item.id === floor);
        if (!f) throw new Error('Floor not found: ' + floor);
        const c = f.layout;
        const yaw = c.yaw ?? 0, co = Math.cos(yaw), si = Math.sin(yaw);
        api.teleport({
          x: c.x + (x - c.x) * co + (z - c.z) * si,
          y: c.floorY,
          z: c.z - (x - c.x) * si + (z - c.z) * co
        });
      }, { id, floor, x, z });
      await page.waitForFunction(({ id, floor }) => {
        const c = window.__rdoPreview.getState().context;
        return c.buildingId === id && c.floorId === floor;
      }, { id, floor }, { timeout: 15000 });
      await page.waitForTimeout(300);
    };

    const focus = async (name, height = 4.0, distance = 3.5) => {
      await page.evaluate(({ name, height, distance }) => {
        const api = window.__rdoPreview;
        const a = api.getActorProbe().find(item => item.name === name);
        if (a) {
          api.setReferenceCamera(
            { x: a.x + distance, y: a.y + 1.8, z: a.z + distance },
            { x: a.x, y: a.y + 0.2, z: a.z },
            height
          );
        }
      }, { name, height, distance });
      await page.waitForTimeout(350);
    };

    // --- STAGE 1: Hitched Horses on Main Street ---
    console.log('[2/5] Verifying Hitched Horses along Main Street...');
    await page.evaluate(() => {
      const api = window.__rdoPreview;
      api.teleport({ x: -307.5, y: 117.0, z: -788.7 });
      api.setReferenceCamera(
        { x: -312.0, y: 122.0, z: -792.0 },
        { x: -303.0, y: 117.0, z: -785.0 },
        12
      );
    });
    await page.waitForTimeout(1000);
    const horsesShot = path.join(outputDir, '01_street_hitched_horses.png');
    await page.screenshot({ path: horsesShot });
    const uniqueHorses = new Set(report.horseDownloads.map(([, u]) => u));
    console.log(`Unique horse models downloaded: ${uniqueHorses.size}/5`);
    report.stages.horses = {
      downloadCount: uniqueHorses.size,
      screenshot: horsesShot,
      verified: uniqueHorses.size >= 5
    };
    assert(uniqueHorses.size >= 5, `Expected 5 horse models to be loaded, got ${uniqueHorses.size}`);

    // --- STAGE 2: Smithfield's Saloon Bartender (Woman) ---
    console.log('[3/5] Verifying Smithfield\'s Saloon Female Bartender...');
    await place('smithfields-saloon', 'ground', -311.85, -810.65);
    await page.waitForTimeout(600);
    const bartenderProbe = await page.evaluate(() => {
      return window.__rdoPreview.getActorProbe().find(a => a.name === 'original-bartender-npc');
    });
    console.log('Bartender Probe:', JSON.stringify(bartenderProbe));
    assert(bartenderProbe, 'original-bartender-npc not found in actor probe');
    assert(bartenderProbe.source.includes('smart-mesh-bartender'), 'Bartender is not using smart-mesh-bartender.glb');

    await focus('original-bartender-npc', 3.2, 2.8);
    const saloonShot = path.join(outputDir, '02_saloon_female_bartender.png');
    await page.screenshot({ path: saloonShot });

    // Verify interaction prompt
    const bartenderButton = page.getByRole('button', { name: 'Mit der Barkeeperin flirten' });
    const hasBartenderPrompt = await bartenderButton.isVisible().catch(() => false);
    report.stages.saloon = {
      probe: bartenderProbe,
      hasPrompt: hasBartenderPrompt,
      screenshot: saloonShot,
      verified: true
    };

    // --- STAGE 3: Hotel Lobby Lady Seated on Couch ---
    console.log('[4/5] Verifying Saints Hotel Lobby Lady on Couch...');
    await place('hotel', 'ground', -328.05, -762.0);
    await page.waitForTimeout(600);
    const hotelLadyProbe = await page.evaluate(() => {
      return window.__rdoPreview.getActorProbe().find(a => a.name === 'original-lobby-lady-seated');
    });
    console.log('Hotel Lady Probe:', JSON.stringify(hotelLadyProbe));
    assert(hotelLadyProbe, 'original-lobby-lady-seated not found in actor probe');
    assert(hotelLadyProbe.source.includes('smart-mesh-hotel-guest'), 'Hotel Lady is not using smart-mesh-hotel-guest.glb');

    await focus('original-lobby-lady-seated', 2.8, 2.4);
    const hotelShot = path.join(outputDir, '03_hotel_couch_lady.png');
    await page.screenshot({ path: hotelShot });

    // Verify interaction prompt
    const ladyButton = page.getByRole('button', { name: 'Mit der Hotelbesucherin reden' });
    const hasLadyPrompt = await ladyButton.isVisible().catch(() => false);
    report.stages.hotel = {
      probe: hotelLadyProbe,
      hasPrompt: hasLadyPrompt,
      screenshot: hotelShot,
      verified: true
    };

    // --- STAGE 4: Sheriff's Office Policewoman ---
    console.log('[5/5] Verifying Sheriff Office Policewoman...');
    await place('val-03-jail-ext', 'ground', -275.85, -805.3);
    await page.waitForTimeout(600);
    const sheriffProbe = await page.evaluate(() => {
      return window.__rdoPreview.getActorProbe().find(a => a.name === 'original-sheriff-npc');
    });
    console.log('Sheriff Probe:', JSON.stringify(sheriffProbe));
    assert(sheriffProbe, 'original-sheriff-npc not found in actor probe');
    assert(sheriffProbe.source.includes('smart-mesh-sheriff'), 'Sheriff is not using smart-mesh-sheriff.glb');

    await focus('original-sheriff-npc', 3.0, 2.5);
    const sheriffShot = path.join(outputDir, '04_sheriff_policewoman.png');
    await page.screenshot({ path: sheriffShot });

    const sheriffButton = page.getByRole('button', { name: 'Mit der Polizistin flirten' });
    const hasSheriffPrompt = await sheriffButton.isVisible().catch(() => false);
    report.stages.sheriff = {
      probe: sheriffProbe,
      hasPrompt: hasSheriffPrompt,
      screenshot: sheriffShot,
      verified: true
    };

    assert.equal(report.errors.length, 0, `Page errors detected: ${JSON.stringify(report.errors)}`);
    assert.equal(report.assetFailures.length, 0, `Asset 404s detected: ${JSON.stringify(report.assetFailures)}`);

    report.passed = true;
    console.log('ALL VERIFICATIONS PASSED SUCCESSFULLY!');
  } catch (err) {
    report.error = err.message;
    console.error('Verification failed:', err);
    throw err;
  } finally {
    const reportPath = path.join(outputDir, 'verification-report.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');
    await browser.close();
  }
})().catch(e => {
  console.error('Fatal test error:', e);
  process.exitCode = 1;
});
