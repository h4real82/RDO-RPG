import { resolve, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

// Import processGlb from prepare-tripo-runtime.mjs
const prepareRuntimePath = pathToFileURL(resolve('scripts/prepare-tripo-runtime.mjs')).href;
const { processGlb } = await import(prepareRuntimePath);

const itemsToExport = [
  {
    category: 'characters',
    name: 'gunslinger_female.glb',
    url: 'https://studio.tripo3d.ai/de/workspace/generate/cowgirl-character-wearing-brown-long-coat-vest-hat-with-feather-bel-573771a1-019d-4689-aa02-4c2a2e127688'
  },
  {
    category: 'horses',
    name: 'american_standardbred.glb',
    url: 'https://studio.tripo3d.ai/de/workspace/generate/black-horse-with-leather-saddle-and-tack-c81dd81e-feba-46c4-97a8-b3ef133854da'
  },
  {
    category: 'horses',
    name: 'shire_horse.glb',
    url: 'https://studio.tripo3d.ai/de/workspace/generate/gray-horse-with-saddle-and-pack-bag-leather-tack-and-horse-gear-9a4cb586-9f7b-4d91-bc1d-0cfd71dbb88e'
  },
  {
    category: 'animals',
    name: 'coyote.glb',
    url: 'https://studio.tripo3d.ai/de/workspace/generate/wolf-with-realistic-fur-texture-gray-brown-coat-standing-posture-454d8293-c403-4192-818d-5803037ef519'
  },
  {
    category: 'consumables',
    name: 'snake_oil.glb',
    url: 'https://studio.tripo3d.ai/de/workspace/generate/amber-glass-bottle-with-cork-stopper-and-vintage-label-reading-dr-gie-6b1b8c78-6c94-4352-864b-29f6b3041760'
  },
  {
    category: 'consumables',
    name: 'chewing_tobacco.glb',
    url: 'https://studio.tripo3d.ai/de/workspace/generate/rusted-round-tobacco-tin-with-vintage-rodeo-bull-label-featuring-a-bul-8b78df3e-1bcf-44cf-b4bd-171c0fe6d17b'
  },
  {
    category: 'consumables',
    name: 'whiskey_jug.glb',
    url: 'https://studio.tripo3d.ai/de/workspace/generate/brown-ceramic-bottle-with-handle-and-cork-label-old-valentine-rye-gl-08a3cc5b-0f51-4dd0-8984-33e952ac49be'
  },
  {
    category: 'weapons',
    name: 'bowie_knife.glb',
    url: 'https://studio.tripo3d.ai/de/workspace/generate/ornate-knife-with-leather-sheath-brass-guard-and-wooden-handle-41f85be7-0b64-4639-a102-98267d1613cd'
  },
  {
    category: 'vehicles',
    name: 'steam_locomotive.glb',
    url: 'https://studio.tripo3d.ai/de/workspace/generate/steam-locomotive-model-with-brass-fittings-and-wooden-cab-145f7caf-8c43-443e-8501-428963a40e4d'
  },
  {
    category: 'artworks',
    name: 'wall_picture_a.glb',
    url: 'https://studio.tripo3d.ai/de/workspace/generate/horse-rider-near-waterfall-in-forested-canyon-with-river-and-rocks-ff1a6604-f147-4bca-8247-e2aed85c2f1a'
  },
  {
    category: 'artworks',
    name: 'wall_picture_b.glb',
    url: 'https://studio.tripo3d.ai/de/workspace/generate/desert-caravan-of-horses-at-sunset-along-a-river-with-warm-orange-and-b13bc5e9-8ee0-4613-83e0-27533b35734e'
  }
];

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  const summary = [];

  for (let i = 0; i < itemsToExport.length; i++) {
    const item = itemsToExport[i];
    console.log(`\n======================================================`);
    console.log(`[${i + 1}/${itemsToExport.length}] Starting export: ${item.name} (${item.category})`);
    console.log(`URL: ${item.url}`);

    const rawDir = resolve('data/raw/tripo', item.category);
    const runtimeDir = resolve('data/runtime/tripo', item.category);
    fs.mkdirSync(rawDir, { recursive: true });
    fs.mkdirSync(runtimeDir, { recursive: true });

    const rawPath = resolve(rawDir, item.name);
    const runtimePath = resolve(runtimeDir, item.name);

    try {
      await page.goto(item.url, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(3000);

      // Check popover state
      let popover = await page.$('div:has-text("Texturauflösung"):has-text("Format")');
      if (!popover) {
        console.log('Opening export popover...');
        const btn = await page.$('button:has-text("Exportieren")');
        if (btn) await btn.click();
        await page.waitForTimeout(1500);
        popover = await page.$('div:has-text("Texturauflösung"):has-text("Format")');
      }

      if (!popover) {
        throw new Error(`Export popover could not be opened on ${item.url}`);
      }

      // Start download listener
      const downloadPromise = page.waitForEvent('download', { timeout: 45000 });

      // Click submit button in popover
      const clicked = await page.evaluate(() => {
        const container = Array.from(document.querySelectorAll('div')).find(d => 
          d.innerText && d.innerText.includes('Texturauflösung') && d.innerText.includes('Format') && d.innerText.includes('Dateiname')
        );
        if (!container) return { success: false, reason: 'container not found' };

        const btns = Array.from(container.querySelectorAll('button')).filter(b => (b.innerText || '').trim() === 'Exportieren');
        if (btns.length === 0) return { success: false, reason: 'no export btn in container' };
        btns[0].click();
        return { success: true };
      });

      if (!clicked.success) {
        throw new Error(`Submit button click failed: ${clicked.reason}`);
      }

      const download = await downloadPromise;
      await download.saveAs(rawPath);
      const rawStat = fs.statSync(rawPath);
      console.log(`Raw download complete: ${(rawStat.size / 1024 / 1024).toFixed(2)} MB`);

      // Optimize for runtime
      console.log(`Optimizing for runtime: ${runtimePath}...`);
      await processGlb(rawPath, runtimePath);
      const runtimeStat = fs.statSync(runtimePath);

      summary.push({
        item: item.name,
        category: item.category,
        status: 'SUCCESS',
        rawSizeMB: (rawStat.size / 1024 / 1024).toFixed(2),
        runtimeSizeMB: (runtimeStat.size / 1024 / 1024).toFixed(2)
      });
    } catch (err) {
      console.error(`ERROR exporting ${item.name}:`, err.message);
      summary.push({
        item: item.name,
        category: item.category,
        status: 'FAILED',
        error: err.message
      });
    }
  }

  console.log('\n======================================================');
  console.log('BATCH EXPORT COMPLETED:');
  console.log(JSON.stringify(summary, null, 2));

  await browser.close();
}

main().catch(console.error);

