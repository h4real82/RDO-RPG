import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  const info = await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button')).map(b => (b.innerText || '').trim()).filter(Boolean);
    return {
      url: window.location.href,
      buttons: btns.slice(0, 20),
      text: document.body.innerText.slice(0, 400).replace(/\s+/g, ' ')
    };
  });

  console.log(JSON.stringify(info, null, 2));
  await page.screenshot({ path: 'scratch/current_tripo_state_check.png' });
  await browser.close();
}

main().catch(console.error);

