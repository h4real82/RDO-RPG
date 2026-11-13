import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  const items = await page.evaluate(() => {
    // Find image cards in the main section
    const cards = Array.from(document.querySelectorAll('div.relative.group\\/act, div:has(> img[src*="generate-image"])')).map(card => {
      const img = card.querySelector('img');
      const text = card.innerText.replace(/\s+/g, ' ');
      const gen3dBtn = Array.from(card.querySelectorAll('button')).find(b => (b.innerText || '').includes('3D generieren'));
      return {
        text: text.slice(0, 100),
        imgSrc: img ? img.src : null,
        has3dBtn: !!gen3dBtn,
        rect: card.getBoundingClientRect()
      };
    });
    return cards.slice(0, 6);
  });

  console.log(JSON.stringify(items, null, 2));
  await browser.close();
}

main().catch(console.error);

