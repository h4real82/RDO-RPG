import { resolve, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

const prepareRuntimePath = pathToFileURL(resolve('scripts/prepare-tripo-runtime.mjs')).href;
const { processGlb } = await import(prepareRuntimePath);

async function main() {
  const queuedJsonPath = resolve('scratch/queued_drinks.json');
  const items = JSON.parse(fs.readFileSync(queuedJsonPath, 'utf8'));

  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  const summary = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    console.log(`\n======================================================`);
    console.log(`[${i + 1}/${items.length}] Exporting: ${item.name} (${item.category})`);
    console.log(`URL: ${item.url}`);

    const rawDir = resolve('data/raw/tripo', item.category);
    const runtimeDir = resolve('data/runtime/tripo', item.category);
    fs.mkdirSync(rawDir, { recursive: true });
    fs.mkdirSync(runtimeDir, { recursive: true });

    const rawPath = resolve(rawDir, item.name);
    const runtimePath = resolve(runtimeDir, item.name);

    try {
      await page.goto(item.url, { waitUntil: 'domcontentloaded' });

      // Wait for the Exportieren button to be available (up to 90s if still generating)
      console.log('Waiting for "Exportieren" button to appear...');
      const exportBtn = await page.waitForSelector('button:has-text("Exportieren")', { timeout: 90000 });
      await page.waitForTimeout(1500);

      // Save a preview thumbnail for UI from the page canvas/preview image if available
      try {
        const thumbUrl = await page.evaluate(() => {
          const img = document.querySelector('img[src*="studio_mesh"], img[src*="tripo-studio"]');
          return img ? img.src : null;
        });
        if (thumbUrl && item.uiThumb) {
          const thumbDest = resolve(item.uiThumb);
          fs.mkdirSync(dirname(thumbDest), { recursive: true });
          const res = await fetch(thumbUrl);
          if (res.ok) {
            fs.writeFileSync(thumbDest, Buffer.from(await res.arrayBuffer()));
            console.log(`Saved UI thumbnail: ${item.uiThumb}`);
          }
        }
      } catch (err) {
        console.warn('Could not save thumb:', err.message);
      }

      // Check if popover is already open
      let popover = await page.$('div:has-text("Texturauflösung"):has-text("Format")');
      if (!popover) {
        console.log('Opening export popover...');
        await exportBtn.click();
        await page.waitForTimeout(1500);
        popover = await page.waitForSelector('div:has-text("Texturauflösung"):has-text("Format")', { timeout: 10000 });
      }

      if (!popover) {
        throw new Error(`Export popover could not be opened for ${item.name}`);
      }

      const downloadPromise = page.waitForEvent('download', { timeout: 60000 });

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

      if (!clicked.success) throw new Error(`Submit failed: ${clicked.reason}`);

      const download = await downloadPromise;
      await download.saveAs(rawPath);
      const rawStat = fs.statSync(rawPath);
      console.log(`Raw download complete: ${(rawStat.size / 1024 / 1024).toFixed(2)} MB`);

      // Optimize for runtime
      console.log(`Optimizing for WebGL runtime: ${runtimePath}...`);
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
      console.error(`ERROR on ${item.name}:`, err.message);
      summary.push({
        item: item.name,
        category: item.category,
        status: 'FAILED',
        error: err.message
      });
    }
  }

  console.log('\n======================================================');
  console.log('SALOON DRINKS EXPORT & OPTIMIZATION RESULTS:');
  console.log(JSON.stringify(summary, null, 2));

  await browser.close();
}

main().catch(console.error);

