import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  // Look for the "Bild" tab in the left sidebar
  const bildBtn = await page.$('button:has-text("Bild"), div:has-text("Bild"), [class*="nav"]:has-text("Bild")');
  console.log('Bild tab found:', !!bildBtn);

  // Check upload input elements
  const fileInputs = await page.$$('input[type="file"]');
  console.log('File inputs count:', fileInputs.length);

  await browser.close();
}

main().catch(console.error);

