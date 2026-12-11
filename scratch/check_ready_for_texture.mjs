import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai'));

  // Close any modal
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);

  // Take screenshot
  await page.screenshot({ path: 'scratch/textur_ready_to_gen.png' });
  console.log('Saved scratch/textur_ready_to_gen.png');

  await browser.close();
}

main().catch(console.error);

