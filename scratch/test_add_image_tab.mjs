import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  // Click the first tab: i-tripo:add-image
  const addImgBtn = await page.$('button:has(div.i-tripo\\:add-image), div.i-tripo\\:add-image');
  if (addImgBtn) {
    console.log('Clicking add-image tab...');
    await addImgBtn.click();
    await page.waitForTimeout(1000);
  }

  const fileInputs = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('input[type="file"]')).map(input => ({
      accept: input.accept,
      multiple: input.multiple,
      id: input.id,
      className: input.className
    }));
  });

  console.log('File inputs after clicking add-image tab:', fileInputs);
  await page.screenshot({ path: 'scratch/tripo_add_image_view.png' });
  console.log('Saved scratch/tripo_add_image_view.png');

  await browser.close();
}

main().catch(console.error);

