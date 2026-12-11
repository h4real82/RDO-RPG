import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  console.log('Navigating directly to: https://studio.tripo3d.ai/de/workspace/generate/c3bcafb0-396c-4854-91b3-4c9a4e4c8b8c');
  await page.goto('https://studio.tripo3d.ai/de/workspace/generate/c3bcafb0-396c-4854-91b3-4c9a4e4c8b8c', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2500);

  // Check the title and url
  console.log('Current URL:', page.url());

  // Click on the add-image tab (first button)
  const tabs = await page.$$('button:has(div[class*="i-tripo"])');
  console.log('Found tripo icon buttons:', tabs.length);
  if (tabs.length > 0) {
    await tabs[0].click();
    await page.waitForTimeout(1000);
  }

  // Upload the German LHD heavily weathered image
  const fileInput = await page.$('input[type="file"]');
  if (fileInput) {
    const filePath = resolve('scratch/mazda_323f_german_heavily_weathered.png');
    console.log('Setting input files:', filePath);
    await fileInput.setInputFiles(filePath);
    await page.waitForTimeout(3000);
  }

  // Find the button with text "Generieren" and number "30"
  const genBtn = await page.$('button.animate-button:has-text("Generieren")');
  if (genBtn) {
    console.log('Found Generieren button in 3D Model workspace!');
    const isEnabled = await genBtn.isEnabled();
    const text = await genBtn.innerText();
    console.log({ text, isEnabled });
    if (isEnabled) {
      await genBtn.click();
      console.log('Clicked Generieren 30!');
      await page.waitForTimeout(3000);
    }
  }

  await page.screenshot({ path: 'scratch/german_lhd_model_generating.png' });
  console.log('Saved scratch/german_lhd_model_generating.png');

  await browser.close();
}

main().catch(console.error);

