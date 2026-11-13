import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  // Click on "Modell" in the left sidebar
  const modellNav = await page.$('a[href*="/workspace/generate"], button:has-text("Modell"), div:has-text("Modell")');
  if (modellNav) {
    console.log('Clicking Modell in sidebar...');
    await modellNav.click();
    await page.waitForTimeout(1500);
  }

  // Ensure "add-image" tab is clicked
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
    console.log('Uploading weathered image to Modell tab:', weatheredPath);
    await fileInput.setInputFiles(weatheredPath);
    await page.waitForTimeout(2000);
  }

  await page.screenshot({ path: 'scratch/model_tab_with_weathered_car.png' });
  console.log('Saved scratch/model_tab_with_weathered_car.png');

  // Check if "Generieren" button is active
  const genBtn = await page.$('button.animate-button:has-text("Generieren")');
  console.log('Gen button found:', !!genBtn);

  if (genBtn) {
    const isEnabled = await genBtn.isEnabled();
    const text = await genBtn.innerText();
    console.log({ isEnabled, text });
    if (isEnabled) {
      console.log('Clicking Generieren for 3D model...');
      await genBtn.click();
      await page.waitForTimeout(3000);
    }
  }

  await page.screenshot({ path: 'scratch/3d_model_generation_started.png' });
  console.log('Saved scratch/3d_model_generation_started.png');

  const state = await page.evaluate(() => ({
    url: window.location.href,
    text: document.body.innerText.slice(0, 300).replace(/\s+/g, ' ')
  }));
  console.log(JSON.stringify(state, null, 2));

  await browser.close();
}

main().catch(console.error);

