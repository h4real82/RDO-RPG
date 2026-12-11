import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  console.log('Navigating to workspace...');
  await page.goto('https://studio.tripo3d.ai/de/workspace/generate/c3bcafb0-396c-4854-91b3-4c9a4e4c8b8c', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);

  // Click on the first tab: i-tripo:add-image
  const addImgBtn = await page.$('button:has(div.i-tripo\\:add-image), div.i-tripo\\:add-image');
  if (addImgBtn) {
    console.log('Clicking add-image tab...');
    await addImgBtn.click();
    await page.waitForTimeout(800);
  }

  // Upload scratch/mazda_weathered_0.png
  const fileInput = await page.$('input[type="file"]');
  if (fileInput) {
    const weatheredPath = resolve('scratch/mazda_weathered_0.png');
    console.log('Uploading image to Model workspace:', weatheredPath);
    await fileInput.setInputFiles(weatheredPath);
    await page.waitForTimeout(3000);
  }

  await page.screenshot({ path: 'scratch/model_workspace_after_upload.png' });
  console.log('Saved scratch/model_workspace_after_upload.png');

  // Check the Generieren button
  const genBtn = await page.$('button.animate-button:has-text("Generieren")');
  console.log('Generieren button found:', !!genBtn);

  if (genBtn) {
    const text = await genBtn.innerText();
    const isEnabled = await genBtn.isEnabled();
    console.log({ text, isEnabled });
    if (isEnabled) {
      console.log('CLICKING GENERIEREN 30 FOR 3D MODEL!');
      await genBtn.click();
      await page.waitForTimeout(4000);
    }
  }

  await page.screenshot({ path: 'scratch/3d_generation_submitted.png' });
  console.log('Saved scratch/3d_generation_submitted.png');

  const status = await page.evaluate(() => ({
    url: window.location.href,
    text: document.body.innerText.slice(0, 300).replace(/\s+/g, ' ')
  }));
  console.log(JSON.stringify(status, null, 2));

  await browser.close();
}

main().catch(console.error);

