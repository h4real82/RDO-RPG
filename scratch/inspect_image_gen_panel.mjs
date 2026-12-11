import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  const info = await page.evaluate(() => {
    // Find all images uploaded or displayed in the generator panel
    const imgs = Array.from(document.querySelectorAll('img')).map(i => ({
      src: i.src.slice(0, 100),
      rect: i.getBoundingClientRect()
    })).filter(i => i.rect.left < 400 && i.rect.width > 20);

    const textarea = document.querySelector('textarea');

    // Find the generate button
    const genButtons = Array.from(document.querySelectorAll('button')).filter(b => {
      const t = (b.innerText || '').toLowerCase();
      return t.includes('generieren') || t.includes('generate');
    }).map(b => ({
      text: b.innerText,
      className: b.className,
      rect: b.getBoundingClientRect()
    }));

    return {
      imgs,
      textareaValue: textarea ? textarea.value : null,
      genButtons
    };
  });

  console.log(JSON.stringify(info, null, 2));
  await browser.close();
}

main().catch(console.error);

