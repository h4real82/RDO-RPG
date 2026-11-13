import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  console.log('Navigating directly to 3D Model generation workspace...');
  await page.goto('https://studio.tripo3d.ai/de/workspace/generate/', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);

  // Ensure "add-image" tab is clicked
  const addImgBtn = await page.$('button:has(div.i-tripo\\:add-image), div.i-tripo\\:add-image');
  if (addImgBtn) {
    console.log('Clicking add-image tab...');
    await addImgBtn.click();
    await page.waitForTimeout(800);
  }

  // Upload scratch/mazda_weathered_0.png
  const fileInput = await page.$('input[type="file"]');
  if (!fileInput) throw new Error('File input not found');

  const weatheredPath = resolve('scratch/mazda_weathered_0.png');
  console.log('Uploading image:', weatheredPath);
  await fileInput.setInputFiles(weatheredPath);
  await page.waitForTimeout(2500);

  await page.screenshot({ path: 'scratch/model_workspace_uploaded.png' });
  console.log('Saved scratch/model_workspace_uploaded.png');

  // Find the Generieren button
  const genBtn = await page.$('button.animate-button:has-text("Generieren")');
  console.log('Generieren button found:', !!genBtn);

  if (genBtn) {
    const text = await genBtn.innerText();
    const isEnabled = await genBtn.isEnabled();
    console.log({ text, isEnabled });
    if (isEnabled) {
      console.log('Clicking Generieren 30...');
      await genBtn.click();
      await page.waitForTimeout(4000);
    }
  }

  await page.screenshot({ path: 'scratch/model_gen_in_progress.png' });
  console.log('Saved scratch/model_gen_in_progress.png');

  const state = await page.evaluate(() => ({
    url: window.location.href,
    text: document.body.innerText.slice(0, 300).replace(/\s+/g, ' ')
  }));
  console.log(JSON.stringify(state, null, 2));

  await browser.close();
}

main().catch(console.error);

