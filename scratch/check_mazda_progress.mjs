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
    // Look for percentage or progress or buttons
    const progressMatches = text.match(/\b\d{1,3}%\b/g);
    const downloadBtns = Array.from(document.querySelectorAll('button, div')).filter(el => {
      const t = (el.innerText || '').toLowerCase();
      return t.includes('download') || t.includes('herunterladen') || t.includes('export');
    }).map(e => e.innerText.trim());

    return {
      url: window.location.href,
      progress: progressMatches,
      downloadButtons: downloadBtns.slice(0, 5),
      bodySnippet: text.slice(0, 400).replace(/\s+/g, ' ')
    };
  });

  console.log(JSON.stringify(info, null, 2));
  await page.screenshot({ path: 'scratch/mazda_progress.png' });
  await browser.close();
}

main().catch(console.error);

