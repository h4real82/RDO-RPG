import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  // Click on Assets
  const assetsBtn = await page.$('a:has-text("Assets"), button:has-text("Assets"), div:has-text("Assets")');
  console.log('Assets button found:', !!assetsBtn);

  // Take screenshot of whole viewport
  await page.screenshot({ path: 'scratch/tripo_full_view.png' });
  console.log('Saved scratch/tripo_full_view.png');

  // Check current URL and any generating tasks
  const tasks = await page.evaluate(() => {
    const allDivs = Array.from(document.querySelectorAll('*'));
    const generating = allDivs.filter(d => (d.innerText || '').includes('Generieren') || (d.innerText || '').includes('Warten') || (d.innerText || '').includes('%')).map(d => (d.innerText || '').trim().slice(0, 100));
    return {
      url: window.location.href,
      generating: Array.from(new Set(generating)).slice(0, 10)
    };
  });
  console.log(JSON.stringify(tasks, null, 2));

  await browser.close();
}

main().catch(console.error);

