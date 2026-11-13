import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  const details = await page.evaluate(() => {
    // Look at main canvas or center view
    const mainEl = document.querySelector('main') || document.body;
    return {
      title: document.title,
      url: window.location.href,
      h1: document.querySelector('h1')?.innerText,
      allText: mainEl.innerText.slice(0, 600).replace(/\s+/g, ' ')
    };
  });

  console.log(JSON.stringify(details, null, 2));
  await page.screenshot({ path: 'scratch/viewport_details.png', fullPage: true });
  console.log('Saved scratch/viewport_details.png');

  await browser.close();
}

main().catch(console.error);

