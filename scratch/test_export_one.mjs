import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

const testItem = {
  category: 'characters',
  name: 'scout_trapper.glb',
  url: 'https://studio.tripo3d.ai/de/workspace/generate/rugged-frontier-man-equipped-with-shearling-jacket-brown-shirt-glove-47b2e967-0ab7-4c02-a1a2-a91e8f099462'
};

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  console.log(`Navigating to ${testItem.url}...`);
  await page.goto(testItem.url, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);

  const targetDir = resolve('data/raw/tripo', testItem.category);
  fs.mkdirSync(targetDir, { recursive: true });
  const targetPath = resolve(targetDir, testItem.name);

  let popover = await page.$('div:has-text("Texturauflösung"):has-text("Format")');
  if (!popover) {
    console.log('Opening export popover...');
    const btn = await page.$('button:has-text("Exportieren")');
    if (btn) await btn.click();
    await page.waitForTimeout(1500);
    popover = await page.$('div:has-text("Texturauflösung"):has-text("Format")');
  }

  if (!popover) {
    throw new Error('Export popover not found');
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

  if (!clicked.success) throw new Error(`Submit failed: ${clicked.reason}`);

  const download = await downloadPromise;
  await download.saveAs(targetPath);
  console.log(`Saved ${testItem.name}: ${fs.statSync(targetPath).size} bytes`);

  await browser.close();
}

main().catch(console.error);

