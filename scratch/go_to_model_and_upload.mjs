import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  // Click the "Modell" button on the far left bar (x: 40, y: 175)
  console.log('Clicking Modell in far left sidebar...');
  await page.mouse.click(40, 175);
  await page.waitForTimeout(2000);

  console.log('Current URL after click:', page.url());

  // Click on the "add-image" tab (the first tab button around x: 118, y: 190)
  const addImgBtn = await page.$('button:has(div.i-tripo\\:add-image), div.i-tripo\\:add-image');
  if (addImgBtn) {
    console.log('Clicking add-image tab...');
    await addImgBtn.click();
    await page.waitForTimeout(800);
  } else {
    console.log('Clicking tab at x: 118, y: 190...');
    await page.mouse.click(118, 190);
    await page.waitForTimeout(800);
  }

  // Upload German LHD heavily weathered Mazda image
  const fileInput = await page.$('input[type="file"]');
  if (!fileInput) throw new Error('File input not found');

  const germanWeatheredPath = resolve('scratch/mazda_323f_german_heavily_weathered.png');
  console.log('Uploading German LHD weathered image:', germanWeatheredPath);
  await fileInput.setInputFiles(germanWeatheredPath);
  await page.waitForTimeout(3000);

  await page.screenshot({ path: 'scratch/german_lhd_uploaded_preview.png' });
  console.log('Saved scratch/german_lhd_uploaded_preview.png');

  // Check the Generieren button
  const genBtnInfo = await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button')).filter(b => {
      const rect = b.getBoundingClientRect();
      const text = (b.innerText || '').toLowerCase();
      return rect.left < 350 && text.includes('generieren');
    });
    if (btns.length === 0) return null;
    const b = btns[btns.length - 1];
    const rect = b.getBoundingClientRect();
    return {
      text: b.innerText,
      isEnabled: !b.disabled,
      x: rect.x + rect.width / 2,
      y: rect.y + rect.height / 2
    };
  });

  console.log('Generate button info:', genBtnInfo);

  if (genBtnInfo && genBtnInfo.isEnabled) {
    console.log(`Clicking "${genBtnInfo.text}" at ${genBtnInfo.x}, ${genBtnInfo.y}...`);
    await page.mouse.click(genBtnInfo.x, genBtnInfo.y);
    await page.waitForTimeout(4000);
  }

  await page.screenshot({ path: 'scratch/german_lhd_3d_started.png' });
  console.log('Saved scratch/german_lhd_3d_started.png');

  await browser.close();
}

main().catch(console.error);

