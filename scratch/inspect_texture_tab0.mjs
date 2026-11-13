import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai'));

  // Find the tabs in texturgenerator
  const tabs = await page.$$('div.bg-gray-4 button, div.rounded-25 button');
  console.log('Clicking Tab 0 (image upload mode)...');
  if (tabs.length > 0) {
    await tabs[0].click();
    await page.waitForTimeout(1000);
  }

  await page.screenshot({ path: 'scratch/textur_tab0_view.png' });
  console.log('Saved scratch/textur_tab0_view.png');

  await browser.close();
}

main().catch(console.error);

