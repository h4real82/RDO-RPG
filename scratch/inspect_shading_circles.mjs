import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai'));

  // Find all elements inside the bottom floating bar
  // Look for the circles
  const circles = await page.$$('div.bottom-4 div.flex button, div[class*="bottom"] div[class*="rounded-full"] button, div[class*="rounded-full"]');
  console.log('Found potential circle containers:', circles.length);

  // Let's find buttons with images inside or round buttons
  const allButtons = await page.$$('button');
  for (let i = 0; i < allButtons.length; i++) {
    const html = await allButtons[i].evaluate(el => el.outerHTML);
    if (html.includes('rounded-full') || html.includes('style=') || html.includes('matcap') || html.includes('texture')) {
      console.log(`Button ${i}: ${html.slice(0, 150)}`);
    }
  }

  // Let's also check the left sidebar navigation items: "Textur"
  const texturNav = await page.$('div:has-text("Textur")');
  console.log('Textur nav exists:', !!texturNav);

  await browser.close();
}

main().catch(console.error);

