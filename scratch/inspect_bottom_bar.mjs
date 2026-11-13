import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai'));

  // Export button container
  const exportBtn = await page.$('button:has-text("Exportieren")');
  if (exportBtn) {
    const parentHtml = await exportBtn.evaluate(el => el.parentElement?.parentElement?.outerHTML);
    console.log('Bottom toolbar container HTML:\n', parentHtml);
  }

  // Left sidebar items: let's inspect the "Textur" button on the left sidebar
  const texturBtn = await page.$('div:has-text("Textur")');
  if (texturBtn) {
    console.log('Textur outerHTML:\n', await texturBtn.evaluate(el => el.outerHTML));
  }

  await browser.close();
}

main().catch(console.error);

