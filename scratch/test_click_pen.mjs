import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  console.log('Finding and clicking pen button (i-tripo:pen)...');
  const penBtn = await page.$('button:has(div.i-tripo\\:pen), div.i-tripo\\:pen');
  if (penBtn) {
    await penBtn.click();
    console.log('Clicked pen button!');
    await page.waitForTimeout(1000);
  } else {
    console.error('Pen button not found!');
  }

  // Check if textarea appeared
  const textarea = await page.$('textarea');
  console.log('Textarea visible after click?', !!textarea);
  if (textarea) {
    const placeholder = await textarea.getAttribute('placeholder');
    console.log('Textarea placeholder:', placeholder);
  }

  // Check the generate button
  const genBtn = await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button')).filter(b => (b.innerText || '').replace(/\s+/g, ' ').includes('Generieren 30'));
    return btns.map(b => ({
      text: b.innerText.replace(/\s+/g, ' '),
      disabled: b.disabled,
      className: b.className
    }));
  });
  console.log('Generate button:', genBtn);

  await page.screenshot({ path: 'scratch/text_mode_open.png' });
  await browser.close();
}

main().catch(console.error);

