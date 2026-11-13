import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  const btns = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('button, div[role="button"]')).map(b => ({
      text: b.innerText.trim(),
      className: b.className,
      rect: b.getBoundingClientRect()
    })).filter(b => b.text && b.rect.width > 20);
  });

  console.log(JSON.stringify(btns.slice(0, 15), null, 2));
  await browser.close();
}

main().catch(console.error);

