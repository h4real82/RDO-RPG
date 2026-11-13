import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  const info = await page.evaluate(() => {
    // Find the container around HD-Modell / Smart-Mesh
    const hdBtn = Array.from(document.querySelectorAll('*')).find(e => (e.innerText || '').trim() === 'HD-Modell');
    if (!hdBtn) return { error: 'HD-Modell not found' };

    // Look at siblings or elements below it
    let parent = hdBtn.parentElement;
    while (parent && parent.querySelectorAll('div').length < 10) {
      parent = parent.parentElement;
    }

    // Find all icons or tabs in this section
    const clickable = Array.from(parent.querySelectorAll('div, button, span')).filter(el => {
      const rect = el.getBoundingClientRect();
      return rect.width > 20 && rect.width < 80 && rect.height > 20 && rect.height < 80 && rect.top < 400 && rect.left < 300;
    }).map(el => ({
      tagName: el.tagName,
      className: el.className,
      rect: el.getBoundingClientRect(),
      innerHTML: el.innerHTML.slice(0, 100)
    }));

    // Check textarea
    const textarea = document.querySelector('textarea');

    return {
      clickableCount: clickable.length,
      clickable: clickable.slice(0, 12),
      hasTextarea: !!textarea,
      textareaPlaceholder: textarea ? textarea.placeholder : null
    };
  });

  console.log(JSON.stringify(info, null, 2));
  await browser.close();
}

main().catch(console.error);

