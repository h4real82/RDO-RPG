import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  await page.goto('https://studio.tripo3d.ai/de/assets', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);

  // Find all cards
  const cards = await page.$$('div[class*="rounded"] img');
  console.log('Cards with images:', cards.length);

  // Click on the second card (the red car)
  if (cards.length >= 2) {
    console.log('Clicking red car card (index 1)...');
    await cards[1].click();
    await page.waitForTimeout(3000);
    console.log('Current URL:', page.url());
    await page.screenshot({ path: 'scratch/inspect_red_car_view.png' });
  }

  await browser.close();
}

main().catch(console.error);

