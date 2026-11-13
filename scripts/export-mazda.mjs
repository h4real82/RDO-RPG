import { resolve, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

const prepareRuntimePath = pathToFileURL(resolve('scripts/prepare-tripo-runtime.mjs')).href;
const { processGlb } = await import(prepareRuntimePath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  console.log(`Current page URL: ${page.url()}`);

  const rawDir = resolve('data/raw/tripo/vehicles');
  const runtimeDir = resolve('data/runtime/tripo/vehicles');
  fs.mkdirSync(rawDir, { recursive: true });
  fs.mkdirSync(runtimeDir, { recursive: true });

  const rawPath = resolve(rawDir, 'mazda_323_faded_red.glb');
  const runtimePath = resolve(runtimeDir, 'mazda_323_faded_red.glb');
  const thumbDest = resolve('apps/client/public/assets/vehicles/mazda_323_faded_red.png');
  fs.mkdirSync(dirname(thumbDest), { recursive: true });

  // Save UI thumbnail if image available
  try {
    const thumbUrl = await page.evaluate(() => {
      const img = document.querySelector('img[src*="studio_mesh"], img[src*="tripo-studio"]');
      return img ? img.src : null;
    });
    if (thumbUrl) {
      const res = await fetch(thumbUrl);
      if (res.ok) {
        fs.writeFileSync(thumbDest, Buffer.from(await res.arrayBuffer()));
        console.log(`Saved UI thumbnail: ${thumbDest}`);
      }
    }
  } catch (err) {
    console.warn('Could not save thumb:', err.message);
  }

  // Find Exportieren button
  console.log('Finding "Exportieren" button...');
  const exportBtn = await page.waitForSelector('button:has-text("Exportieren")', { timeout: 30000 });
  await page.waitForTimeout(1000);

  // Check if popover is open
  let popover = await page.$('div:has-text("Texturauflösung"):has-text("Format")');
  if (!popover) {
    console.log('Clicking "Exportieren" button to open popover...');
    await exportBtn.click();
    await page.waitForTimeout(1500);
    popover = await page.waitForSelector('div:has-text("Texturauflösung"):has-text("Format")', { timeout: 10000 });
  }

  if (!popover) {
    throw new Error('Export popover could not be opened');
  }

  console.log('Popover opened. Setting up download listener...');
  const downloadPromise = page.waitForEvent('download', { timeout: 60000 });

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
    throw new Error(`Export submit failed: ${clicked.reason}`);
  }

  console.log('Waiting for download to finish...');
  const download = await downloadPromise;
  await download.saveAs(rawPath);
  const rawStat = fs.statSync(rawPath);
  console.log(`Raw download complete: ${(rawStat.size / 1024 / 1024).toFixed(2)} MB`);

  // Optimize for runtime
  console.log(`Optimizing for WebGL runtime: ${runtimePath}...`);
  await processGlb(rawPath, runtimePath);
  const runtimeStat = fs.statSync(runtimePath);
  console.log(`Runtime optimization complete: ${(runtimeStat.size / 1024 / 1024).toFixed(2)} MB`);

  await browser.close();
  console.log('Export and processing of Mazda 323 successful!');
}

main().catch(err => {
  console.error('Export failed:', err);
  process.exit(1);
});

