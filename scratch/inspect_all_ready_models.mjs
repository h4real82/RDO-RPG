import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  console.log('Active tab URL:', page.url());

  // Click Assets tab if needed
  const assetsBtn = await page.$('button:has-text("Assets")');
  if (assetsBtn) {
    await assetsBtn.click();
    await page.waitForTimeout(2000);
  }

  // Get all drafts in sidebar
  const assets = await page.evaluate(() => {
    // In Tripo studio, the sidebar cards have thumbnail images or links
    const imgs = Array.from(document.querySelectorAll('img')).filter(i => i.src.includes('tripo-studio') || i.src.includes('data.tripo3d'));
    const cards = [];
    const seenUuids = new Set();

    for (const img of imgs) {
      const match = img.src.match(/tripo-studio\/\d+\/([a-f0-9-]+)\//) || img.src.match(/generate-image\/\d+\/([a-f0-9-]+)\//);
      if (match) {
        const uuid = match[1];
        if (!seenUuids.has(uuid)) {
          seenUuids.add(uuid);
          const cardEl = img.closest('div.cursor-pointer, div.group, li, div.relative');
          cards.push({
            uuid,
            imgSrc: img.src,
            text: cardEl ? cardEl.innerText.replace(/\s+/g, ' ').slice(0, 100) : ''
          });
        }
      }
    }
    return cards;
  });

  console.log(`Found ${assets.length} distinct asset cards:`);
  console.log(JSON.stringify(assets, null, 2));

  await browser.close();
}

main().catch(console.error);

