import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  console.log('Navigating to exact https://studio.tripo3d.ai/de/workspace/generate ...');
  await page.goto('https://studio.tripo3d.ai/de/workspace/generate', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);

  // Look for the tabs
  const result = await page.evaluate(() => {
    // Find all elements that look like tab buttons inside the main input area
    const svgs = Array.from(document.querySelectorAll('svg')).map(s => {
      const btn = s.closest('button, [role="tab"], div.cursor-pointer');
      return btn ? {
        tag: btn.tagName,
        className: btn.className,
        outerHTML: btn.outerHTML.slice(0, 150)
      } : null;
    }).filter(Boolean);

    // Look for textarea or inputs
    const textareas = Array.from(document.querySelectorAll('textarea, input')).map(t => ({
      tag: t.tagName,
      placeholder: t.getAttribute('placeholder'),
      value: t.value
    }));

    return { svgs: svgs.slice(0, 20), textareas };
  });

  console.log('Inspection result on /generate:');
  console.log(JSON.stringify(result, null, 2));

  await browser.close();
}

main().catch(console.error);

