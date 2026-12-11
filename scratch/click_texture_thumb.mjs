import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai'));

  console.log('Clicking the texture thumbnail at 1145, 1205...');
  await page.mouse.click(1145, 1205);
  await page.waitForTimeout(1500);

  await page.screenshot({ path: 'scratch/after_click_thumb.png' });
  console.log('Saved scratch/after_click_thumb.png');

  await browser.close();
}

main().catch(console.error);

