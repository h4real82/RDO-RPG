import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  const info = await page.evaluate(() => {
    // Look at left panel (< 320px)
    const btns = Array.from(document.querySelectorAll('button')).filter(b => {
      const rect = b.getBoundingClientRect();
      return rect.left < 320 && rect.width > 50 && rect.height > 20;
    }).map(b => ({
      text: b.innerText.trim(),
      className: b.className,
      rect: b.getBoundingClientRect(),
      disabled: b.disabled
    }));

    return {
      url: window.location.href,
      leftPanelButtons: btns
    };
  });

  console.log(JSON.stringify(info, null, 2));

  // If there is an animate-button with "Generieren", let's click it!
  const genBtn = await page.$('button.animate-button:has-text("Generieren")');
  if (genBtn) {
    console.log('Found button.animate-button:has-text("Generieren")! Clicking it...');
    await genBtn.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    await genBtn.click();
    await page.waitForTimeout(3000);
    console.log('Clicked Generieren button!');
  }

  await page.screenshot({ path: 'scratch/after_actual_gen_click.png' });
  console.log('Saved scratch/after_actual_gen_click.png');

  await browser.close();
}

main().catch(console.error);

