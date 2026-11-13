import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai'));

  const exportBtn = await page.$('button:has-text("Exportieren")');
  if (exportBtn) {
    console.log('Clicking Exportieren...');
    await exportBtn.click();
    await page.waitForTimeout(1500);
    await page.screenshot({ path: 'scratch/export_dialog_view.png' });
    console.log('Saved scratch/export_dialog_view.png');
  }

  await browser.close();
}

main().catch(console.error);

