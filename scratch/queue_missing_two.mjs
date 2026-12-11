import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

const missingItems = [
  {
    id: 'ammo_pistol',
    prompt: 'Vintage 1890s tinplate ammo box for pistol cartridges with lithographed retro typography, brass bullets in stripper clip, historical ammunition prop, realistic 3D game asset'
  },
  {
    id: 'ammo_arrows',
    prompt: 'Tooled buckskin leather arrow quiver filled with wooden hunting arrows, authentic wild turkey feather fletching and steel bodkin points, realistic 3D game asset'
  }
];

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  for (const item of missingItems) {
    console.log(`Queuing Text-to-3D for: ${item.id} ...`);

    let textarea = await page.$('textarea');
    if (!textarea) {
      const penBtn = await page.$('button:has(div.i-tripo\\:pen), div.i-tripo\\:pen');
      if (penBtn) {
        await penBtn.click();
        await page.waitForTimeout(600);
        textarea = await page.$('textarea');
      }
    }

    if (!textarea) throw new Error('Textarea could not be found');

    await textarea.fill(item.prompt);
    await page.waitForTimeout(400);

    const genBtn = await page.$('button.animate-button:has-text("Generieren")');
    if (!genBtn) throw new Error('Generate button not found');

    await genBtn.click();
    await page.waitForTimeout(4000);

    console.log(` -> Queued ${item.id}: ${page.url()}`);
  }

  await browser.close();
}

main().catch(console.error);

