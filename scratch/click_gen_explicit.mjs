import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  // Inspect the button exactly
  const genBtn = await page.$('button.animate-button, button:has-text("Generieren")');
  if (genBtn) {
    const isVisible = await genBtn.isVisible();
    const isEnabled = await genBtn.isEnabled();
    const text = await genBtn.innerText();
    const box = await genBtn.boundingBox();
    console.log({ isVisible, isEnabled, text, box });

    // Click it by mouse coordinates
    if (box) {
      console.log(`Clicking at center: ${box.x + box.width / 2}, ${box.y + box.height / 2}`);
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await page.waitForTimeout(3000);
    }
  }

  await page.screenshot({ path: 'scratch/after_explicit_click.png' });
  console.log('Saved scratch/after_explicit_click.png');

  await browser.close();
}

main().catch(console.error);

