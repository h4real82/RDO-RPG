import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

const prepareRuntimePath = pathToFileURL(resolve('scripts/prepare-tripo-runtime.mjs')).href;
const { processGlb } = await import(prepareRuntimePath);

const item = {
  category: 'consumables',
  name: 'chewing_tobacco.glb',
  url: 'https://studio.tripo3d.ai/de/workspace/generate/rusted-round-tobacco-tin-with-vintage-rodeo-bull-label-featuring-a-bul-8b78df3e-1bcf-44cf-b4bd-171c0fe6d17b'
};

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  console.log(`Navigating to ${item.url}...`);
  await page.goto(item.url, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(4000);

  const rawDir = resolve('data/raw/tripo', item.category);
  const runtimeDir = resolve('data/runtime/tripo', item.category);
  fs.mkdirSync(rawDir, { recursive: true });
  fs.mkdirSync(runtimeDir, { recursive: true });

  const rawPath = resolve(rawDir, item.name);
  const runtimePath = resolve(runtimeDir, item.name);

  // Check buttons
  const buttons = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('button')).map(b => (b.innerText || '').trim().replace(/\s+/g, ' '));
  });
  console.log('Available buttons on page:', buttons);

  let popover = await page.$('div:has-text("Texturauflösung"):has-text("Format")');
  if (!popover) {
    console.log('Clicking main Exportieren button...');
    const btn = await page.$('button:has-text("Exportieren")');
    if (btn) {
      await btn.click();
      await page.waitForTimeout(2000);
      popover = await page.$('div:has-text("Texturauflösung"):has-text("Format")');
    }
  }

  if (!popover) {
    console.log('Trying with selector search for export popover...');
    await page.screenshot({ path: 'scratch/chewing_tobacco_debug.png' });
    throw new Error('Popover not opened');
  }

  const downloadPromise = page.waitForEvent('download', { timeout: 45000 });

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

  if (!clicked.success) throw new Error(`Click failed: ${clicked.reason}`);

  const download = await downloadPromise;
  await download.saveAs(rawPath);
  console.log(`Saved raw GLB: ${rawPath} (${fs.statSync(rawPath).size} bytes)`);

  console.log('Optimizing runtime GLB...');
  await processGlb(rawPath, runtimePath);
  console.log(`Saved runtime GLB: ${runtimePath} (${fs.statSync(runtimePath).size} bytes)`);

  await browser.close();
}

main().catch(console.error);

