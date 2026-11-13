import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  console.log('Navigating to 3D model generator workspace...');
  await page.goto('https://studio.tripo3d.ai/de/workspace/generate', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);

  // Click on the first tab: i-tripo:add-image (Image to 3D)
  const addImgBtn = await page.$('button:has(div.i-tripo\\:add-image), div.i-tripo\\:add-image');
  if (addImgBtn) {
    console.log('Clicking add-image tab...');
    await addImgBtn.click();
    await page.waitForTimeout(800);
  }

  // Upload scratch/mazda_323f_rhd_heavily_weathered.png
  const fileInput = await page.$('input[type="file"]');
  if (!fileInput) throw new Error('File input not found');

  const weatheredPath = resolve('scratch/mazda_323f_rhd_heavily_weathered.png');
  console.log('Uploading heavily weathered RHD Mazda image to Tripo 3D:', weatheredPath);
  await fileInput.setInputFiles(weatheredPath);
  await page.waitForTimeout(3000);

  await page.screenshot({ path: 'scratch/rhd_uploaded_to_model_workspace.png' });
  console.log('Saved scratch/rhd_uploaded_to_model_workspace.png');

  // Check the Generieren button
  const genBtn = await page.$('button.animate-button:has-text("Generieren")');
  console.log('Generieren button found:', !!genBtn);

  if (genBtn) {
    const text = await genBtn.innerText();
    const isEnabled = await genBtn.isEnabled();
    console.log({ text, isEnabled });
    if (isEnabled) {
      console.log('CLICKING GENERIEREN 30 FOR RHD WEATHERED MAZDA 323F!');
      await genBtn.click();
      await page.waitForTimeout(4000);
    }
  }

  await page.screenshot({ path: 'scratch/rhd_3d_generation_started.png' });
  console.log('Saved scratch/rhd_3d_generation_started.png');

  const status = await page.evaluate(() => ({
    url: window.location.href,
    text: document.body.innerText.slice(0, 300).replace(/\s+/g, ' ')
  }));
  console.log(JSON.stringify(status, null, 2));

  await browser.close();
}

main().catch(console.error);

