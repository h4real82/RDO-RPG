import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  console.log('Monitoring base model generation before segmentation...');

  for (let attempt = 1; attempt <= 20; attempt++) {
    const status = await page.evaluate(() => {
      const text = document.body.innerText;
      const isGenerating = text.includes('Wird generiert') || text.includes('Generating') || text.includes('Warten');
      const startBtn = Array.from(document.querySelectorAll('button')).find(b => (b.innerText || '').includes('Segmentierung starten'));
      const exportBtn = Array.from(document.querySelectorAll('button')).find(b => (b.innerText || '').trim() === 'Exportieren');

      return {
        isGenerating,
        startBtnEnabled: startBtn ? !startBtn.disabled : false,
        hasExportBtn: !!exportBtn
      };
    });

    console.log(`[Attempt ${attempt}] isGenerating: ${status.isGenerating}, startBtnEnabled: ${status.startBtnEnabled}, hasExportBtn: ${status.hasExportBtn}`);

    if (!status.isGenerating || status.startBtnEnabled) {
      console.log('Base model generation is ready!');
      break;
    }

    await page.waitForTimeout(6000);
  }

  await page.screenshot({ path: 'scratch/segmentation_ready.png' });
  console.log('Saved scratch/segmentation_ready.png');

  await browser.close();
}

main().catch(console.error);

