import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai'));

  const viewport = page.viewportSize();
  console.log('Viewport:', viewport);

  // Look for elements near the bottom center (y > 850 in a 1080p screen, or relative)
  const bottomElements = await page.evaluate(() => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    // Elements at x: 40% to 60%, y: 85% to 98%
    const elements = Array.from(document.querySelectorAll('*'))
      .filter(el => {
        const r = el.getBoundingClientRect();
        return r.top > h * 0.85 && r.width > 20 && r.height > 20 && r.left > w * 0.3 && r.right < w * 0.7;
      })
      .map(el => ({
        tag: el.tagName,
        className: el.className,
        rect: { x: el.getBoundingClientRect().x, y: el.getBoundingClientRect().y, w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height },
        text: el.innerText?.slice(0, 50)
      }));
    return { w, h, elements };
  });

  console.log('Bottom elements:', JSON.stringify(bottomElements, null, 2));

  await browser.close();
}

main().catch(console.error);

