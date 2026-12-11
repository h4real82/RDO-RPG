import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  // Make sure pen / text tab is active
  const penBtn = await page.$('button:has(div.i-tripo\\:pen), div.i-tripo\\:pen');
  if (penBtn) {
    await penBtn.click();
    await page.waitForTimeout(600);
  }

  const textarea = await page.$('textarea');
  if (!textarea) {
    throw new Error('Textarea not found on Tripo page');
  }

  const mazdaPrompt = 'Vintage 1980s 1990s Mazda 323 3-door hatchback compact car, beat up weathered faded oxidized matte red paint, visible rust spots, dented body panels, scratched trim, hollow detailed interior with steering wheel, retro dashboard, cassette radio, front bucket seats and 3-person rear bench seat, realistic game ready 3D model';

  await textarea.fill(mazdaPrompt);
  console.log('Filled prompt:', mazdaPrompt);
  await page.waitForTimeout(800);

  // Click the generate button
  const genBtn = await page.$('button.animate-button:has-text("Generieren")');
  if (!genBtn) {
    throw new Error('Generate button not found');
  }

  console.log('Clicking Generieren button...');
  await genBtn.click();
  await page.waitForTimeout(4000);

  await page.screenshot({ path: 'scratch/mazda_generation_started.png' });
  console.log('Screenshot saved to scratch/mazda_generation_started.png');

  const status = await page.evaluate(() => {
    return {
      url: window.location.href,
      text: document.body.innerText.slice(0, 300).replace(/\s+/g, ' ')
    };
  });
  console.log('Page state:', status);

  await browser.close();
}

main().catch(console.error);

