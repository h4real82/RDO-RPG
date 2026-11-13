import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai'));

  // Inspect the bottom toolbar buttons (shading modes)
  const toolbarButtons = await page.$$('div.fixed button, div[class*="bottom-"] button');
  console.log('Toolbar buttons count:', toolbarButtons.length);
  for (let i = 0; i < toolbarButtons.length; i++) {
    const text = await toolbarButtons[i].innerText().catch(() => '');
    const title = await toolbarButtons[i].getAttribute('title').catch(() => '');
    const aria = await toolbarButtons[i].getAttribute('aria-label').catch(() => '');
    console.log(`Btn ${i}: text="${text}" title="${title}" aria="${aria}"`);
  }

  // Inspect the left sidebar menu (Bild, Modell, Segmentieren, Retopo, Smart UV, Textur, Rig)
  const sidebarItems = await page.$$('div[class*="sidebar"] button, div[class*="menu"] button, nav button');
  console.log('Sidebar items count:', sidebarItems.length);
  for (let i = 0; i < sidebarItems.length; i++) {
    const text = await sidebarItems[i].innerText().catch(() => '');
    if (text) console.log(`Sidebar ${i}: text="${text.replace(/\n/g, ' ')}"`);
  }

  // Check the export button
  const exportBtn = await page.$('button:has-text("Exportieren")');
  console.log('Export button exists:', !!exportBtn);

  await browser.close();
}

main().catch(console.error);

