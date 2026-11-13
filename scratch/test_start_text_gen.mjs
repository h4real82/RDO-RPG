import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  // Ensure pen tab is active
  const penBtn = await page.$('button:has(div.i-tripo\\:pen), div.i-tripo\\:pen');
  if (penBtn) {
    await penBtn.click();
    await page.waitForTimeout(600);
  }

  const textarea = await page.$('textarea');
  if (!textarea) throw new Error('Textarea not found');

  const testPrompt = '1851 Colt Navy black powder revolver with octagonal steel barrel, engraved cylinder with naval scene, brass trigger guard and polished dark walnut grips, realistic PBR 3D game asset';
  await textarea.fill(testPrompt);
  console.log('Filled textarea with Navy Revolver prompt.');
  await page.waitForTimeout(500);

  // Find the generate button
  const genBtn = await page.$('button.animate-button:has-text("Generieren")');
  if (!genBtn) throw new Error('Generate button not found');

  console.log('Clicking Generieren 30 button...');
  await genBtn.click();
  await page.waitForTimeout(3000);

  const status = await page.evaluate(() => {
    return {
      url: window.location.href,
      textSummary: document.body.innerText.slice(0, 300).replace(/\s+/g, ' ')
    };
  });
  console.log('Page state after click:', status);

  await page.screenshot({ path: 'scratch/after_navy_revolver_gen.png' });
  await browser.close();
}

main().catch(console.error);

