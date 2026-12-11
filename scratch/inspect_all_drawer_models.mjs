import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  // Make sure Assets tab is clicked
  const assetsBtn = await page.$('button:has-text("Assets")');
  if (assetsBtn) {
    await assetsBtn.click();
    await page.waitForTimeout(1500);
  }

  // Scroll the assets drawer to load all items
  const scrollResult = await page.evaluate(async () => {
    // Find drawer container
    const containers = Array.from(document.querySelectorAll('div')).filter(d => {
      const style = window.getComputedStyle(d);
      return (style.overflowY === 'auto' || style.overflowY === 'scroll') && d.clientHeight > 300;
    });

    for (const c of containers) {
      for (let i = 0; i < 5; i++) {
        c.scrollTop = c.scrollHeight;
        await new Promise(r => setTimeout(r, 400));
      }
    }
  });

  // Now extract all model cards / links / images
  const models = await page.evaluate(() => {
    // Find all elements that look like cards in the drawer
    const cards = Array.from(document.querySelectorAll('div.cursor-pointer, a[href*="/workspace/generate/"], div[role="button"]'));
    const items = [];
    for (const el of cards) {
      const img = el.querySelector('img');
      const text = (el.innerText || '').trim().replace(/\s+/g, ' ');
      const a = el.closest('a') || el.querySelector('a');
      const href = a ? a.href : null;
      if (text.includes('11-01') || (img && img.src.includes('20261101'))) {
        items.push({
          href,
          text: text.slice(0, 100),
          imgSrc: img ? img.src : null
        });
      }
    }
    return items;
  });

  console.log(`Found ${models.length} items for 20261101:`);
  console.log(JSON.stringify(models, null, 2));

  await browser.close();
}

main().catch(console.error);

