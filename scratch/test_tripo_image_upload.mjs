import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  // Make sure add-image tab is active
  const addImgBtn = await page.$('button:has(div.i-tripo\\:add-image), div.i-tripo\\:add-image');
  if (addImgBtn) {
    await addImgBtn.click();
    await page.waitForTimeout(600);
  }

  const fileInput = await page.$('input[type="file"]');
  if (!fileInput) throw new Error('File input not found');

  const refImage = resolve('C:/Users/h4rea/.gemini/antigravity/brain/5f968a94-8ada-43f8-91be-98aa3b35a66d/.user_uploaded/media_1793509265219_cd2e0679.jpg');
  console.log('Uploading image to Tripo:', refImage);
  await fileInput.setInputFiles(refImage);
  await page.waitForTimeout(3000);

  await page.screenshot({ path: 'scratch/after_uploading_ref_image.png' });
  console.log('Saved scratch/after_uploading_ref_image.png');

  const state = await page.evaluate(() => {
    const text = document.body.innerText.slice(0, 400).replace(/\s+/g, ' ');
    const buttons = Array.from(document.querySelectorAll('button')).map(b => (b.innerText || '').trim()).filter(Boolean);
    const textarea = document.querySelector('textarea');
    return {
      text,
      buttons: buttons.slice(0, 15),
      hasTextarea: !!textarea,
      textareaPlaceholder: textarea ? textarea.placeholder : null
    };
  });

  console.log(JSON.stringify(state, null, 2));
  await browser.close();
}

main().catch(console.error);

