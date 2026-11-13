import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  const info = await page.evaluate(() => {
    // Find input[type="file"]
    const fileInput = document.querySelector('input[type="file"]');
    
    // Find the tab buttons above the prompt/upload area
    const buttons = Array.from(document.querySelectorAll('button, div[role="tab"]')).filter(b => {
      const rect = b.getBoundingClientRect();
      return rect.top > 100 && rect.top < 220 && rect.left < 300 && rect.width > 20 && rect.width < 70;
    }).map(b => ({
      tagName: b.tagName,
      className: b.className,
      rect: b.getBoundingClientRect(),
      innerHTML: b.innerHTML.slice(0, 150)
    }));

    return {
      hasFileInput: !!fileInput,
      fileInputAccept: fileInput ? fileInput.accept : null,
      buttons
    };
  });

  console.log(JSON.stringify(info, null, 2));
  await browser.close();
}

main().catch(console.error);

