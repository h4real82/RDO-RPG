import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai'));

  // Ensure export modal is open
  let exportModalBtn = await page.$('div:has-text("Exportieren") button.bg-yellow-1, button:has-text("Exportieren"):has(div)');
  const yellowExportBtn = await page.$('div[role="dialog"] button:has-text("Exportieren"), div.bg-gray-4 button:has-text("Exportieren"), button.btn-bg-purple-1, button.bg-yellow-1');

  // Find the yellow button with text "Exportieren" inside the popup
  const popupButtons = await page.$$('button:has-text("Exportieren")');
  console.log('Export buttons count:', popupButtons.length);

  // The last one is the popup confirm button
  const confirmBtn = popupButtons[popupButtons.length - 1];

  console.log('Waiting for download and clicking export...');
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 30000 }),
    confirmBtn.click()
  ]);

  const targetPath = resolve('scratch/mazda_323f_base_interior.glb');
  console.log('Saving download to:', targetPath);
  await download.saveAs(targetPath);
  console.log('Successfully saved base GLB with interior to:', targetPath);

  await browser.close();
}

main().catch(console.error);

