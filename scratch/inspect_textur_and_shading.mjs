import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai'));

  // Close the preview popup by clicking the close button or pressing Escape
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);

  // Find the sidebar navigation item for "Textur"
  const texturElement = await page.$('div.flex:has(div.i-tripo\\:texture), div:has-text("Textur")');
  console.log('Textur element found:', !!texturElement);

  // Let's find all sidebar navigation items on the left strip (width ~60px, x: 0 to 60)
  const leftStripItems = await page.evaluate(() => {
    const items = Array.from(document.querySelectorAll('*'))
      .filter(el => {
        const r = el.getBoundingClientRect();
        return r.left >= 0 && r.right <= 80 && r.height >= 30 && r.height <= 80 &&
               (el.tagName === 'BUTTON' || el.tagName === 'A' || el.getAttribute('role') === 'button' || el.className.includes('cursor-pointer'));
      })
      .map(el => ({
        tag: el.tagName,
        className: el.className,
        rect: { x: el.getBoundingClientRect().x, y: el.getBoundingClientRect().y, w: el.getBoundingClientRect().width, h: el.getBoundingClientRect().height },
        text: el.innerText?.trim()
      }));
    return items;
  });

  console.log('Left strip items:', JSON.stringify(leftStripItems, null, 2));

  // Let's also check the shading buttons (the circle buttons at y ~ 1193)
  // Let's click the white circle at x: 1210, y: 1195 to see what that does
  await page.mouse.click(1210, 1195);
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'scratch/after_click_white_circle.png' });

  await browser.close();
}

main().catch(console.error);

