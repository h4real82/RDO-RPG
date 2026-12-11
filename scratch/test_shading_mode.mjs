import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai'));

  // Look for the shading mode buttons
  // In the screenshot, under the car there is a container with circular buttons
  const roundButtons = await page.$$('div.bottom-12 button, div.bottom-14 button, div.bottom-16 button, div[class*="bottom-"] div.rounded-full button');
  console.log('Round buttons found:', roundButtons.length);

  // Let's locate by position or class
  // Let's evaluate in browser to find elements that switch display modes
  const modeElements = await page.evaluate(() => {
    const all = Array.from(document.querySelectorAll('*'));
    // Find the pill container with circles
    const pill = all.find(el => {
      const style = window.getComputedStyle(el);
      return (style.borderRadius === '9999px' || el.className.includes('rounded-full') || el.className.includes('rounded-25')) &&
             el.querySelectorAll('button, div[role="button"], span').length >= 5 &&
             el.getBoundingClientRect().top > 500 &&
             el.getBoundingClientRect().top < 1000;
    });
    if (!pill) return { found: false };
    const children = Array.from(pill.children).map(c => ({
      tag: c.tagName,
      className: c.className,
      rect: c.getBoundingClientRect(),
      innerHTML: c.innerHTML.slice(0, 100)
    }));
    return { found: true, pillClass: pill.className, rect: pill.getBoundingClientRect(), children };
  });

  console.log('Mode elements:', JSON.stringify(modeElements, null, 2));

  // If found, click the first child (first circle)
  if (modeElements.found && modeElements.children.length > 0) {
    const firstCircle = modeElements.children[0];
    console.log('Clicking first circle at:', firstCircle.rect.x + 10, firstCircle.rect.y + 10);
    await page.mouse.click(firstCircle.rect.x + 10, firstCircle.rect.y + 10);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: 'scratch/after_clicking_first_shading_circle.png' });
    console.log('Saved scratch/after_clicking_first_shading_circle.png');
  }

  await browser.close();
}

main().catch(console.error);

