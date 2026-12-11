import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  const cards = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('div.cursor-pointer, a[href*="/workspace/generate/"]')).map(el => {
      const text = (el.innerText || '').replace(/\s+/g, ' ');
      const a = el.closest('a') || el.querySelector('a');
      const img = el.querySelector('img');
      const href = a ? a.href : '';
      const isGenerating = text.includes('Wird generiert') || text.includes('Abbrechen');
      const isReady = text.includes('11-01 04:') || (img && img.src.includes('studio_mesh'));
      return {
        href,
        status: isGenerating ? 'GENERATING' : (isReady ? 'READY' : 'UNKNOWN'),
        text: text.slice(0, 80),
        hasMesh: img ? img.src.includes('studio_mesh') : false
      };
    }).filter(x => x.href.includes('/workspace/generate/') && (x.text.includes('11-01 04:') || x.text.includes('generiert')));
  });

  console.log(`Found ${cards.length} cards from 04:xx generation batch:`);
  console.log(JSON.stringify(cards, null, 2));

  await browser.close();
}

main().catch(console.error);

