import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  const assetsBtn = await page.$('button:has-text("Assets")');
  if (assetsBtn) await assetsBtn.click();
  await page.waitForTimeout(2000);

  const cards = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('div.cursor-pointer, a[href*="/workspace/generate/"]')).map(el => {
      const text = (el.innerText || '').replace(/\s+/g, ' ');
      const a = el.closest('a') || el.querySelector('a');
      const img = el.querySelector('img');
      return {
        href: a ? a.href : null,
        text: text.slice(0, 100),
        thumb: img ? img.src : null
      };
    }).filter(x => x.text.includes('11-01') || x.text.includes('Wird generiert') || x.text.includes('%') || x.text.includes('s'));
  });

  console.log('Cards in Assets Drawer:', JSON.stringify(cards.slice(0, 20), null, 2));
  await browser.close();
}

main().catch(console.error);

