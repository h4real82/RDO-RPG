import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  const settings = await page.evaluate(() => {
    const switches = Array.from(document.querySelectorAll('button[role="switch"], input[type="checkbox"], [class*="switch"]')).map(s => ({
      tagName: s.tagName,
      role: s.getAttribute('role'),
      checked: s.getAttribute('aria-checked') || s.checked,
      rect: s.getBoundingClientRect(),
      parentText: s.parentElement?.innerText?.replace(/\s+/g, ' ')
    }));

    return {
      switches
    };
  });

  console.log(JSON.stringify(settings, null, 2));
  await browser.close();
}

main().catch(console.error);
