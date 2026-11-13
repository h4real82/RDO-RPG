import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  const info = await page.evaluate(() => {
    const text = document.body.innerText;
    const progressMatches = text.match(/\b\d{1,3}%\b/g);
    const btns = Array.from(document.querySelectorAll('button')).map(b => (b.innerText || '').trim()).filter(Boolean);

    return {
      url: window.location.href,
      progress: progressMatches,
      buttons: btns.slice(0, 15),
      textSnippet: text.slice(0, 350).replace(/\s+/g, ' ')
    };
  });

  console.log(JSON.stringify(info, null, 2));
  await page.screenshot({ path: 'scratch/segmentation_current_view.png' });
  console.log('Saved scratch/segmentation_current_view.png');

  await browser.close();
}

main().catch(console.error);

