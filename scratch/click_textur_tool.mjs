import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai'));

  // Close preview popup if open
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);

  // Click on the Textur navigation link (parent <A> of the Textur span)
  const texturLink = await page.$('a:has(span:has-text("Textur"))');
  if (texturLink) {
    console.log('Found texturLink, href:', await texturLink.getAttribute('href'));
    await texturLink.click();
    await page.waitForTimeout(2500);
  } else {
    // fallback click at (43, 481)
    await page.mouse.click(43, 481);
    await page.waitForTimeout(2500);
  }

  console.log('Current URL after clicking Textur:', page.url());
  await page.screenshot({ path: 'scratch/textur_workspace_view.png' });
  console.log('Saved scratch/textur_workspace_view.png');

  await browser.close();
}

main().catch(console.error);

