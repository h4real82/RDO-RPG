import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai'));

  // Close the popup if still open
  const closeBtn = await page.$('button[class*="close"], div:has-text("jpeg/ 1024*1024") ~ button, div.i-tripo\\:close');
  if (closeBtn) {
    console.log('Clicking close on preview popup...');
    await closeBtn.click();
    await page.waitForTimeout(500);
  } else {
    await page.keyboard.press('Escape');
  }

  // Find all elements on the left toolbar that contain "Textur"
  const elements = await page.evaluate(() => {
    const all = Array.from(document.querySelectorAll('*'));
    return all.filter(el => el.innerText?.trim() === 'Textur' || el.getAttribute('aria-label') === 'Textur')
      .map(el => ({
        tag: el.tagName,
        className: el.className,
        rect: el.getBoundingClientRect(),
        parentTag: el.parentElement?.tagName,
        parentClass: el.parentElement?.className,
        parentRect: el.parentElement?.getBoundingClientRect()
      }));
  });

  console.log('Textur elements found:', JSON.stringify(elements, null, 2));

  // If found, click the textur button
  if (elements.length > 0) {
    const target = elements[0];
    const clickX = target.rect.x + target.rect.w / 2;
    const clickY = target.rect.y + target.rect.h / 2;
    console.log(`Clicking Textur at (${clickX}, ${clickY})...`);
    await page.mouse.click(clickX, clickY);
    await page.waitForTimeout(2000);
    await page.screenshot({ path: 'scratch/after_clicking_textur_tool.png' });
    console.log('Saved scratch/after_clicking_textur_tool.png');
  }

  await browser.close();
}

main().catch(console.error);

