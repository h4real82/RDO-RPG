import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai'));

  console.log('Waiting for texture generation to complete...');

  // Poll every 10 seconds for up to 180 seconds
  const maxAttempts = 18;
  for (let i = 0; i < maxAttempts; i++) {
    await page.waitForTimeout(10000);

    const isGenerating = await page.evaluate(() => {
      const text = document.body.innerText;
      return text.includes('Textur wird generiert') || text.includes('generiert...');
    });

    console.log(`Check ${i + 1}/${maxAttempts}: isGenerating = ${isGenerating}`);

    if (!isGenerating) {
      console.log('Texture generation finished!');
      break;
    }
  }

  await page.waitForTimeout(3000);
  await page.screenshot({ path: 'scratch/textured_mazda_completed.png' });
  console.log('Saved scratch/textured_mazda_completed.png');

  // Export the newly textured model
  const exportBtn = await page.$('button:has-text("Exportieren")');
  if (exportBtn) {
    console.log('Opening export dialog...');
    await exportBtn.click();
    await page.waitForTimeout(1500);

    const popupButtons = await page.$$('button:has-text("Exportieren")');
    const confirmBtn = popupButtons[popupButtons.length - 1];

    console.log('Triggering download for textured GLB...');
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 30000 }),
      confirmBtn.click()
    ]);

    const targetPath = resolve('data/runtime/tripo/vehicles/mazda_323_faded_red.glb');
    console.log('Saving textured GLB to:', targetPath);
    await download.saveAs(targetPath);
    console.log('Saved textured GLB successfully!');
  }

  await browser.close();
}

main().catch(console.error);

