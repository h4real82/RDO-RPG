import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  const sidebarLinks = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('a, button, div')).filter(el => {
      const rect = el.getBoundingClientRect();
      return rect.left < 70 && rect.top > 80 && rect.top < 600 && rect.width > 25 && rect.height > 25;
    }).map(el => ({
      tagName: el.tagName,
      text: el.innerText.trim(),
      href: el.getAttribute('href'),
      rect: el.getBoundingClientRect()
    }));
  });

  console.log(JSON.stringify(sidebarLinks, null, 2));
  await browser.close();
}

main().catch(console.error);

