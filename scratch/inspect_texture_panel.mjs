import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai'));

  // Find tabs in the texturgenerator panel
  const tabs = await page.$$('div.bg-gray-4 button, div[class*="rounded-25"] button, div[class*="tabs"] button');
  console.log('Tabs in panel:');
  for (let i = 0; i < tabs.length; i++) {
    const text = await tabs[i].innerText().catch(() => '');
    const title = await tabs[i].getAttribute('title').catch(() => '');
    const html = await tabs[i].evaluate(el => el.outerHTML).catch(() => '');
    if (html.includes('pen') || html.includes('image') || html.includes('cube') || html.includes('i-tripo')) {
      console.log(`Tab ${i}: text="${text}" title="${title}" html=${html.slice(0, 100)}`);
    }
  }

  // Also check the "Textur generieren" button
  const genBtn = await page.$('button:has-text("Textur generieren")');
  if (genBtn) {
    console.log('Found "Textur generieren" button:', await genBtn.innerText(), 'enabled:', await genBtn.isEnabled());
  }

  await browser.close();
}

main().catch(console.error);

