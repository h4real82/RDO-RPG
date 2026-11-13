import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  // Click on "Detailliert 15+ Teile"
  const detBtn = await page.$('button:has-text("Detailliert")');
  if (detBtn) {
    console.log('Selecting "Detailliert"...');
    await detBtn.click();
    await page.waitForTimeout(600);
  }

  // Click "Segmentierung starten"
  const startBtn = await page.$('button:has-text("Segmentierung starten")');
  if (startBtn) {
    console.log('Clicking "Segmentierung starten"...');
    await startBtn.click();
    await page.waitForTimeout(3000);
  }

  await page.screenshot({ path: 'scratch/segmentation_in_action.png' });
  console.log('Saved scratch/segmentation_in_action.png');

  await browser.close();
}

main().catch(console.error);

