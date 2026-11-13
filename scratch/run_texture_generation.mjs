import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai'));

  // Ensure we are in texture workspace
  if (!page.url().includes('/workspace/texture/')) {
    await page.goto('https://studio.tripo3d.ai/de/workspace/texture/red-sports-car-with-pop-up-headlights-coupe-body-black-side-molding-cdad4d25-e61e-410c-9e08-feb7de67157b', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);
  }

  // Close any popups
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);

  // Click on Tab 2 (pen icon / text prompt)
  const tabs = await page.$$('div.bg-gray-4 button, div.rounded-25 button');
  console.log('Tabs in panel:', tabs.length);
  if (tabs.length > 2) {
    console.log('Clicking Tab 2 (pen/text mode)...');
    await tabs[2].click();
    await page.waitForTimeout(800);
  }

  // Fill prompt
  const textarea = await page.$('textarea');
  if (!textarea) throw new Error('Textarea not found');

  const detailedPrompt = 'Vintage 1990 Mazda 323F with heavily weathered sun-faded chalky matte red paint, oxidized clearcoat failure and pale chalky bleached patches on hood and roof, rust spots on wheel arches and rocker panels, matte black rubber bumpers and side trim strips. Detailed cockpit interior with dark grey dashboard, retro analog gauge cluster, steering wheel on the LEFT side, cassette radio with buttons in the center console, fabric seats. Raised pop-up headlights with glass lenses, rear red taillight band, realistic retro car game texture';

  await textarea.fill(detailedPrompt);
  console.log('Filled prompt in textarea.');
  await page.waitForTimeout(500);

  // Click "Textur generieren 20"
  const genBtn = await page.$('button.animate-button:has-text("Textur generieren")');
  if (!genBtn) throw new Error('Textur generieren button not found');

  const isEnabled = await genBtn.isEnabled();
  console.log('Textur generieren button enabled:', isEnabled);
  if (isEnabled) {
    console.log('Clicking "Textur generieren 20"...');
    await genBtn.click();
    await page.waitForTimeout(3000);
  }

  await page.screenshot({ path: 'scratch/texture_gen_submitted.png' });
  console.log('Saved scratch/texture_gen_submitted.png');

  await browser.close();
}

main().catch(console.error);

