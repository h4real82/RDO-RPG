import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  console.log('Current URL before Cattleman:', page.url());

  // Check if textarea is present
  let textarea = await page.$('textarea');
  if (!textarea) {
    console.log('Textarea not found, clicking pen tab...');
    const penBtn = await page.$('button:has(div.i-tripo\\:pen), div.i-tripo\\:pen');
    if (penBtn) {
      await penBtn.click();
      await page.waitForTimeout(600);
      textarea = await page.$('textarea');
    }
  }

  const prompt = '1873 Colt Single Action Army Cattleman revolver, 4.75 inch barrel, blued steel, case-hardened receiver, smooth walnut grip, authentic wild west revolver, realistic game-ready 3D model';
  await textarea.fill(prompt);
  console.log('Filled textarea with Cattleman prompt.');
  await page.waitForTimeout(500);

  const genBtn = await page.$('button.animate-button:has-text("Generieren")');
  if (!genBtn) throw new Error('Generate button not found');

  console.log('Clicking Generieren 30...');
  await genBtn.click();
  await page.waitForTimeout(3000);

  console.log('New URL after Cattleman:', page.url());
  await browser.close();
}

main().catch(console.error);

