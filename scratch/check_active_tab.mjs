import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const pages = context.pages();
  console.log('Pages count:', pages.length);
  for (let i = 0; i < pages.length; i++) {
    const title = await pages[i].title().catch(() => '');
    console.log('Page ' + i + ':', pages[i].url(), title);
  }

  // Find the page user is on
  const tripoPage = pages.find(p => p.url().includes('tripo3d.ai'));
  if (tripoPage) {
    await tripoPage.screenshot({ path: 'scratch/current_user_active_page.png' });
    console.log('Saved scratch/current_user_active_page.png');
  }

  await browser.close();
}

main().catch(console.error);

