import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  const textarea = await page.$('textarea');
  if (!textarea) throw new Error('Textarea not found');

  const promptText = 'Verranzter alter roter Mazda 323F mit geöffneten einklappbaren Klappscheinwerfern. Sehr stark ausgeblichener matter kreidiger roter Lack, stellenweise rosa oxidiert und abgewrackt, Roststellen und Rostblasen an Radkästen, zerkratzte Stoßstange, freigestellt auf neutralem Hintergrund';
  await textarea.fill(promptText);
  console.log('Filled textarea with weathering prompt.');
  await page.waitForTimeout(500);

  // Look for the submit/generate button in the left panel
  const leftPanelBtn = await page.evaluate(() => {
    const btns = Array.from(document.querySelectorAll('button')).filter(b => {
      const rect = b.getBoundingClientRect();
      const text = (b.innerText || '').toLowerCase();
      return rect.left < 350 && (text.includes('generieren') || text.includes('generate'));
    }).map(b => ({
      text: b.innerText,
      className: b.className,
      rect: b.getBoundingClientRect()
    }));
    return btns;
  });

  console.log('Left panel generate buttons:', leftPanelBtn);

  if (leftPanelBtn.length > 0) {
    const target = leftPanelBtn[0];
    console.log(`Clicking button at ${target.rect.x + target.rect.width / 2}, ${target.rect.y + target.rect.height / 2}`);
    await page.mouse.click(target.rect.x + target.rect.width / 2, target.rect.y + target.rect.height / 2);
    await page.waitForTimeout(3000);
  }

  await page.screenshot({ path: 'scratch/image_gen_submitted.png' });
  console.log('Saved scratch/image_gen_submitted.png');

  await browser.close();
}

main().catch(console.error);

