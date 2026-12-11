import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai'));

  // Find the 3 tabs at top left of texturgenerator
  const tabs = await page.$$('div.bg-gray-4 button, div.rounded-25 button');
  console.log('Clicking Tab 2 (pen/text mode)...');
  if (tabs.length > 2) {
    await tabs[2].click();
    await page.waitForTimeout(1000);
  }

  await page.screenshot({ path: 'scratch/textur_tab2_view.png' });
  console.log('Saved scratch/textur_tab2_view.png');

  // Let's check if textarea appears
  const textarea = await page.$('textarea');
  console.log('Textarea exists in Tab 2:', !!textarea);
  if (textarea) {
    console.log('Textarea placeholder:', await textarea.getAttribute('placeholder'));
  }

  await browser.close();
}

main().catch(console.error);

