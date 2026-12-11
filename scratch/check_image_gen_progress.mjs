import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  const info = await page.evaluate(() => {
    const text = document.body.innerText;
    // Look for progress or generating status
    const isGenerating = text.includes('Wird generiert') || text.includes('Generating') || text.includes('Warten');

    // Get the most recent generated images in the gallery
    const imgs = Array.from(document.querySelectorAll('img[src*="generate-image"]')).map(img => ({
      src: img.src,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      rect: img.getBoundingClientRect()
    }));

    return {
      isGenerating,
      imageCount: imgs.length,
      firstImage: imgs[0] || null
    };
  });

  console.log(JSON.stringify(info, null, 2));
  await page.screenshot({ path: 'scratch/image_gen_status.png' });
  await browser.close();
}

main().catch(console.error);

