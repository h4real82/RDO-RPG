import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai'));

  if (!page) {
    console.error('No Tripo page found');
    return;
  }

  console.log('Found page:', page.url(), await page.title());
  
  // Take a screenshot of Tripo studio
  await page.screenshot({ path: 'scratch/tripo_current_state.png' });
  console.log('Saved scratch/tripo_current_state.png');

  // Check what's in the textarea or input
  const textarea = await page.$('textarea');
  console.log('Textarea exists:', !!textarea);
  if (textarea) {
    const val = await textarea.inputValue();
    console.log('Current textarea value:', val);
  }
}

main().catch(console.error);

