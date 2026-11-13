import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  // Find the "3D generieren" button on the first card
  const btn = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('div.relative.group\\/act, div:has(> img[src*="generate-image"])'));
    for (const card of cards) {
      const img = card.querySelector('img');
      if (img && img.src.includes('224ad9d6-f0da-4759-83ab-7299d1ddcdfc')) {
        const gen3d = Array.from(card.querySelectorAll('button')).find(b => (b.innerText || '').includes('3D generieren'));
        if (gen3d) {
          const rect = gen3d.getBoundingClientRect();
          return {
            x: rect.x + rect.width / 2,
            y: rect.y + rect.height / 2,
            text: gen3d.innerText
          };
        }
      }
    }
    return null;
  });

  console.log('Found 3D generieren button for RHD image:', btn);

  if (btn) {
    console.log(`Clicking 3D generieren at ${btn.x}, ${btn.y}`);
    await page.mouse.click(btn.x, btn.y);
    await page.waitForTimeout(4000);
  }

  await page.screenshot({ path: 'scratch/after_rhd_3d_click.png' });
  console.log('Saved scratch/after_rhd_3d_click.png');

  console.log('Current URL:', page.url());
  await browser.close();
}

main().catch(console.error);

