import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

const missingItems = [
  {
    id: 'canister_bleach',
    category: 'drinks',
    name: 'canister_bleach.glb',
    uiThumb: 'apps/client/public/assets/drinks/canister_bleach.png',
    prompt: 'Rusty dented industrial 5-liter sheet metal jerrycan jug of hardware store bleach, faded hazard label with prominent yellow and black poison skull and crossbones symbol reading DANGER TOXIC CAUSTIC BLEACH, heavy screw spout with rubber seal, wire carrying handle, realistic gritty grunge textures'
  },
  {
    id: 'glass_whiskey_tumbler',
    category: 'drinks',
    name: 'glass_whiskey_tumbler.glb',
    uiThumb: 'apps/client/public/assets/drinks/glass_whiskey_tumbler.png',
    prompt: 'Heavy crystal glass old fashioned lowball whiskey tumbler filled with golden bourbon whiskey and square ice cubes, thick weighted glass base with cut diamond pattern, realistic fluid caustics, western saloon table prop'
  },
  {
    id: 'glass_shot_kurze',
    category: 'drinks',
    name: 'glass_shot_kurze.glb',
    uiThumb: 'apps/client/public/assets/drinks/glass_shot_kurze.png',
    prompt: 'Traditional thick-walled heavy bottom glass shot glass for schnapps, filled halfway with amber schnapps, reflections on clear crystal glass, realistic western bar drinkware prop'
  }
];

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  const queuedJsonPath = resolve('scratch/queued_drinks.json');
  const allQueued = JSON.parse(fs.readFileSync(queuedJsonPath, 'utf8'));

  for (let i = 0; i < missingItems.length; i++) {
    const item = missingItems[i];
    console.log(`\nQueuing distinct model for: ${item.id}...`);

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
    await page.waitForTimeout(500);

    const genBtn = await page.$('button.animate-button:has-text("Generieren")');
    if (!genBtn) throw new Error('Generate button not found');

    const previousUrl = page.url();
    await genBtn.click();

    let newUrl = page.url();
    for (let t = 0; t < 20; t++) {
      await page.waitForTimeout(600);
      newUrl = page.url();
      if (newUrl !== previousUrl && newUrl.includes('/generate/')) break;
    }

    console.log(` -> Queued! Task URL: ${newUrl}`);

    const existingIdx = allQueued.findIndex(q => q.id === item.id);
    if (existingIdx !== -1) {
      allQueued[existingIdx].url = newUrl;
    }

    await page.waitForTimeout(3000);
  }

  fs.writeFileSync(queuedJsonPath, JSON.stringify(allQueued, null, 2), 'utf8');
  console.log('Updated scratch/queued_drinks.json with all unique URLs:');
  console.log(JSON.stringify(allQueued, null, 2));

  await browser.close();
}

main().catch(console.error);

