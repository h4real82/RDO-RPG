import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  console.log('Monitoring Tripo generation for Mazda 323...');

  for (let attempt = 1; attempt <= 20; attempt++) {
    const status = await page.evaluate(() => {
      const text = document.body.innerText;
      const progressMatch = text.match(/\b\d{1,3}%\b/);
      const isGenerating = text.includes('Wird generiert') || text.includes('Generating') || text.includes('Warten');
      const downloadBtn = Array.from(document.querySelectorAll('button, div')).find(e => {
        const t = (e.innerText || '').toLowerCase();
        return (t.includes('download') || t.includes('herunterladen') || t.includes('export')) && !t.includes('upgrade');
      });

      return {
        progress: progressMatch ? progressMatch[0] : null,
        isGenerating,
        hasDownloadBtn: !!downloadBtn,
        downloadText: downloadBtn ? downloadBtn.innerText.trim() : null
      };
    });

    console.log(`[Attempt ${attempt}] Progress: ${status.progress || 'Waiting/Generating...'}, hasDownload: ${status.hasDownloadBtn}`);

    if (status.hasDownloadBtn && !status.isGenerating) {
      console.log('Generation completed!');
      break;
    }

    await page.waitForTimeout(6000);
  }

  await page.screenshot({ path: 'scratch/mazda_monitor_current.png' });
  await browser.close();
}

main().catch(console.error);

