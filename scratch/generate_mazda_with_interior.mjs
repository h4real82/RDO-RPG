import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  // Make sure we are on the 3D model generator workspace
  if (!page.url().includes('/workspace/generate/')) {
    await page.goto('https://studio.tripo3d.ai/de/workspace/generate/c3bcafb0-396c-4854-91b3-4c9a4e4c8b8c', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);
  }

  // Click on the pen icon (Text to 3D tab: 4th tab button)
  const penBtn = await page.$('button:has(div.i-tripo\\:pen), div.i-tripo\\:pen');
  if (penBtn) {
    console.log('Clicking pen tab (Text to 3D)...');
    await penBtn.click();
    await page.waitForTimeout(800);
  }

  // Enable "In Teilen generieren" if available
  const switches = await page.$$('button[role="switch"]');
  if (switches.length > 0) {
    const isChecked = await switches[0].getAttribute('aria-checked');
    console.log('In Teilen generieren switch checked:', isChecked);
    if (isChecked === 'false') {
      console.log('Toggling "In Teilen generieren" ON...');
      await switches[0].click();
      await page.waitForTimeout(500);
    }
  }

  const textarea = await page.$('textarea');
  if (!textarea) throw new Error('Textarea not found');

  const detailedPrompt = '1990 Mazda 323F BG 5-door hatchback with pop-up headlights open and raised, German Left-Hand Drive version (Linkslenker with steering wheel on the LEFT side). Fully modeled hollow interior cabin with dashboard, retro analog gauges, cassette radio, front bucket seats and rear bench seat, see-through transparent windows. Heavily weathered sun-faded chalky matte red paint with clearcoat peeling, pale oxidized patches on hood and roof, rust spots on wheel arches, realistic 3D game asset';

  await textarea.fill(detailedPrompt);
  console.log('Filled prompt for German LHD Mazda 323F with hollow interior & pop-up lights.');
  await page.waitForTimeout(600);

  // Click the Generieren button
  const genBtn = await page.$('button.animate-button:has-text("Generieren")');
  if (genBtn) {
    const isEnabled = await genBtn.isEnabled();
    console.log('Generieren button enabled:', isEnabled);
    if (isEnabled) {
      console.log('Clicking Generieren 30...');
      await genBtn.click();
      await page.waitForTimeout(3000);
    }
  }

  await page.screenshot({ path: 'scratch/mazda_interior_generation_started.png' });
  console.log('Saved scratch/mazda_interior_generation_started.png');

  console.log('Current URL:', page.url());
  await browser.close();
}

main().catch(console.error);

