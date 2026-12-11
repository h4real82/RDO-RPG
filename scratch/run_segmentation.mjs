import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  // Check if "Detailliert 15+ Teile" is available, and click "Segmentierung starten" if not already running
  const detBtn = await page.$('button:has-text("Detailliert")');
  if (detBtn) {
    console.log('Selecting "Detailliert 15+ Teile"...');
    await detBtn.click();
    await page.waitForTimeout(500);
  }

  const startBtn = await page.$('button:has-text("Segmentierung starten")');
  if (startBtn) {
    const isEnabled = await startBtn.isEnabled();
    console.log('Segmentierung starten enabled:', isEnabled);
    if (isEnabled) {
      console.log('Clicking "Segmentierung starten 40"...');
      await startBtn.click();
      await page.waitForTimeout(3000);
    }
  }

  await page.screenshot({ path: 'scratch/segmentation_running.png' });
  console.log('Saved scratch/segmentation_running.png');

  const text = await page.evaluate(() => document.body.innerText.slice(0, 400).replace(/\s+/g, ' '));
  console.log('Page text:', text);

  await browser.close();
}

main().catch(console.error);

