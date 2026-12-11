import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  // Wait 15 seconds for image generation if still rendering
  await page.waitForTimeout(15000);

  const images = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('div.relative.group\\/act, div:has(> img[src*="generate-image"])'));
    return cards.map(c => {
      const img = c.querySelector('img');
      const gen3d = Array.from(c.querySelectorAll('button')).find(b => (b.innerText || '').includes('3D generieren'));
      return {
        src: img ? img.src : null,
        has3dBtn: !!gen3d
      };
    }).filter(c => c.src).slice(0, 4);
  });

  console.log('Top generated images:', images);

  for (let i = 0; i < images.length; i++) {
    const item = images[i];
    if (item.src) {
      const res = await fetch(item.src);
      if (res.ok) {
        const dest = `scratch/rhd_mazda_${i}.png`;
        fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
        console.log(`Saved ${dest}`);
      }
    }
  }

  await browser.close();
}

main().catch(console.error);

