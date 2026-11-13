import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  console.log('Navigating to generate-image workspace...');
  await page.goto('https://studio.tripo3d.ai/de/workspace/generate-image', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(2000);

  // Upload Reference 2 (the RHD car with pop-up headlights)
  const fileInput = await page.$('input[type="file"]');
  if (fileInput) {
    const ref2Path = resolve('C:/Users/h4rea/.gemini/antigravity/brain/5f968a94-8ada-43f8-91be-98aa3b35a66d/.user_uploaded/media_1793509265219_cd2e0679.jpg');
    console.log('Uploading Reference 2 (RHD pop-up car):', ref2Path);
    await fileInput.setInputFiles(ref2Path);
    await page.waitForTimeout(2500);
  }

  const textarea = await page.$('textarea');
  if (!textarea) throw new Error('Textarea not found');

  const rhdPrompt = 'Rechtslenker (Right-Hand Drive, RHD, steering wheel strictly on the right side). 1990 Mazda 323F Astina mit geöffneten Klappscheinwerfern. Extrem stark von der Sonne ausgeblichener kreidiger roter Lack mit Klarlack-Abplatzern (clear coat failure), stellenweise fast weiß und matt-rosa oxidiert auf Motorhaube, Kotflügeln und Dach, sichtbare Roststellen an Radläufen und Schwellern, zerkratzte Stoßstange, verstaubter Scheunenfund, 3/4 Frontansicht mit offenem Cockpit und Lenkrad rechts, freigestellt auf neutralem Hintergrund';

  await textarea.fill(rhdPrompt);
  console.log('Filled prompt with strict RHD and heavy sun bleaching.');
  await page.waitForTimeout(800);

  // Click Bild generieren
  const genBtn = await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button')).filter(b => {
      const rect = b.getBoundingClientRect();
      const text = (b.innerText || '').toLowerCase();
      return rect.left < 350 && (text.includes('generieren') || text.includes('generate'));
    });
    if (btns.length === 0) return null;
    const rect = btns[0].getBoundingClientRect();
    return {
      x: rect.x + rect.width / 2,
      y: rect.y + rect.height / 2,
      text: btns[0].innerText
    };
  });

  if (genBtn) {
    console.log(`Clicking "${genBtn.text}" at ${genBtn.x}, ${genBtn.y}...`);
    await page.mouse.click(genBtn.x, genBtn.y);
    await page.waitForTimeout(4000);
  }

  await page.screenshot({ path: 'scratch/rhd_weathered_gen_submitted.png' });
  console.log('Saved scratch/rhd_weathered_gen_submitted.png');

  await browser.close();
}

main().catch(console.error);

