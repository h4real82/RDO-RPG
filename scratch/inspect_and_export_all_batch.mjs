import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import { execSync } from 'node:child_process';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

// All UUIDs from 20261101
const candidateUuids = [
  'a53fe1c9-402d-4d0b-8345-08ddb4ba6d3c',
  'ae2721ba-0829-4d86-9c44-98bbf53af7bb',
  'c22f4dc4-c3f7-4d7e-84ad-d42a713ee84e',
  '967f4453-779a-4530-8012-99b53dcf9109',
  '4ec4eb5a-adc4-4c55-8937-cb8b1b82d018',
  'e5b90f7a-4f5f-4a6f-be05-359cfd07adc8',
  'cee19692-730e-40ed-b2fd-60da656a8eac',
  'ec95487f-e271-439a-8631-0f7314cba211',
  'c856cd9f-d919-4471-b97f-edc5b7bd3945',
  '0abf367e-7921-4bce-a9f6-cf6a2a76fcfd',
  'c07ee258-f929-4359-9037-846c8e8dd61e',
  '573771a1-019d-4689-aa02-4c2a2e127688',
  'c81dd81e-feba-46c4-97a8-b3ef133854da'
];

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  const modelInventory = [];

  for (const uuid of candidateUuids) {
    const url = `https://studio.tripo3d.ai/de/workspace/generate/${uuid}`;
    console.log(`\nNavigating to ${url}...`);
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2000);

    const data = await page.evaluate(() => {
      const pageText = document.body.innerText || '';
      const isGenerating = pageText.includes('Wird generiert');
      const hasExportBtn = Array.from(document.querySelectorAll('button')).some(b => (b.innerText || '').trim() === 'Exportieren');
      
      // Look for title in the document or url
      const titleMatches = Array.from(document.querySelectorAll('input, h1, h2, h3, p, span')).map(e => (e.value || e.innerText || '').trim()).filter(t => 
        t.length > 5 && t.length < 120 && 
        (t.includes('horse') || t.includes('horse') || t.includes('outlaw') || t.includes('scout') || t.includes('knife') || t.includes('locomotive') || t.includes('jug') || t.includes('tin') || t.includes('coyote') || t.includes('bottle') || t.includes('gun') || t.includes('leather'))
      );

      // Get page title
      const docTitle = document.title;

      return {
        url: window.location.href,
        docTitle,
        isGenerating,
        hasExportBtn,
        titleMatches: titleMatches.slice(0, 3)
      };
    });

    console.log(`[${uuid}] ExportReady: ${data.hasExportBtn}, Generating: ${data.isGenerating}`);
    console.log(`   URL: ${data.url}`);
    console.log(`   Matches: ${JSON.stringify(data.titleMatches)}`);
    modelInventory.push({ uuid, ...data });
  }

  console.log('\n===========================================================');
  console.log('SUMMARY INVENTORY:', JSON.stringify(modelInventory, null, 2));
  await browser.close();
}

main().catch(console.error);

