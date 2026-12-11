import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  const genBtn = await page.$('button.animate-button:has-text("Generieren")');
  if (genBtn) {
    await genBtn.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await genBtn.click({ force: true });
    console.log('Force clicked genBtn');
    await page.waitForTimeout(3000);
  }

  const result = await page.evaluate(() => {
    // Check if a toast or notification popped up, or error, or generating indicator
    const toasts = Array.from(document.querySelectorAll('.toast, [role="alert"], [class*="toast"], [class*="modal"]')).map(e => e.innerText);
    return {
      url: window.location.href,
      toasts,
      buttonText: document.querySelector('button.animate-button')?.innerText
    };
  });

  console.log(JSON.stringify(result, null, 2));
  await page.screenshot({ path: 'scratch/after_force_click.png' });
  await browser.close();
}

main().catch(console.error);

