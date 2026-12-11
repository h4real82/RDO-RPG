import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  console.log('Current URL:', page.url());

  // Click on "Modell" on the left navigation sidebar if needed
  const modellNav = await page.$('button:has-text("Modell"), a:has-text("Modell"), div:has-text("Modell")');
  console.log('Modell nav element found:', !!modellNav);

  // If not on /workspace/generate, navigate there
  if (!page.url().includes('/workspace/generate')) {
    console.log('Navigating to generate workspace...');
    await page.goto('https://studio.tripo3d.ai/de/workspace/generate', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);
  }

  // Look for textarea with placeholder "Beschreiben Sie, was Sie in 3D erstellen möchten"
  const textarea = await page.$('textarea[placeholder*="Beschreiben"]');
  console.log('Textarea already visible?', !!textarea);

  // If not visible, look for the 4 tab buttons in the box
  const tabs = await page.evaluate(() => {
    // Find all buttons or clickable items above the input area
    const elements = Array.from(document.querySelectorAll('div, button')).filter(el => {
      // Find the container with 4 icon buttons
      return el.children.length === 4 && Array.from(el.children).every(c => c.tagName === 'BUTTON' || c.querySelector('svg'));
    });
    
    return elements.map(el => {
      return Array.from(el.children).map((child, idx) => ({
        index: idx,
        tag: child.tagName,
        className: child.className,
        innerHTML: child.innerHTML.slice(0, 100)
      }));
    });
  });

  console.log('Candidate tab containers:', JSON.stringify(tabs, null, 2));

  await browser.close();
}

main().catch(console.error);

