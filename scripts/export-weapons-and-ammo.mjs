import { resolve, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

const prepareRuntimePath = pathToFileURL(resolve('scripts/prepare-tripo-runtime.mjs')).href;
const { processGlb } = await import(prepareRuntimePath);

export const WEAPON_EXPORT_ITEMS = [
  // --- WEAPONS ---
  {
    id: 'navy_revolver',
    category: 'weapons',
    name: 'navy_revolver.glb',
    uiThumb: 'apps/client/public/assets/weapons/navy_revolver.png',
    url: 'https://studio.tripo3d.ai/de/workspace/generate/9da144b7-9170-448a-87c4-b4dbb5a4de45'
  },
  {
    id: 'cattleman_revolver',
    category: 'weapons',
    name: 'cattleman_revolver.glb',
    uiThumb: 'apps/client/public/assets/weapons/cattleman_revolver.png',
    url: 'https://studio.tripo3d.ai/de/workspace/generate/9bfe88bf-9217-4da8-a9e0-004802f1adeb'
  },
  {
    id: 'semi_auto_pistol',
    category: 'weapons',
    name: 'semi_auto_pistol.glb',
    uiThumb: 'apps/client/public/assets/weapons/semi_auto_pistol.png',
    url: 'https://studio.tripo3d.ai/de/workspace/generate/e156a3e4-6ab7-47d6-b178-c9016233a532'
  },
  {
    id: 'carcano_rifle',
    category: 'weapons',
    name: 'carcano_rifle.glb',
    uiThumb: 'apps/client/public/assets/weapons/carcano_rifle.png',
    url: 'https://studio.tripo3d.ai/de/workspace/generate/dabfb028-2551-46bc-b2f5-bab6753dfe2c'
  },
  {
    id: 'sniper_rifle',
    category: 'weapons',
    name: 'sniper_rifle.glb',
    uiThumb: 'apps/client/public/assets/weapons/sniper_rifle.png',
    url: 'https://studio.tripo3d.ai/de/workspace/generate/5b00ba76-ffae-4d99-943a-c7b7b599f85f'
  },
  {
    id: 'shotgun',
    category: 'weapons',
    name: 'shotgun.glb',
    uiThumb: 'apps/client/public/assets/weapons/shotgun.png',
    url: 'https://studio.tripo3d.ai/de/workspace/generate/4e4c9c90-75a6-4d15-adc4-53d244f8b4ed'
  },
  {
    id: 'repeater_rifle',
    category: 'weapons',
    name: 'repeater_rifle.glb',
    uiThumb: 'apps/client/public/assets/weapons/repeater_rifle.png',
    url: 'https://studio.tripo3d.ai/de/workspace/generate/6edbecfc-0911-4303-92b9-07bb7297a547'
  },
  {
    id: 'hunting_bow',
    category: 'weapons',
    name: 'hunting_bow.glb',
    uiThumb: 'apps/client/public/assets/weapons/hunting_bow.png',
    url: 'https://studio.tripo3d.ai/de/workspace/generate/7bf4c82a-28ca-4648-bfea-e69008bd8d65'
  },

  // --- AMMO ---
  {
    id: 'ammo_revolver',
    category: 'ammo',
    name: 'ammo_revolver.glb',
    uiThumb: 'apps/client/public/assets/ammo/ammo_revolver.png',
    url: 'https://studio.tripo3d.ai/de/workspace/generate/eb179c85-1857-4440-9445-2347b2e8ea12'
  },
  {
    id: 'ammo_repeater',
    category: 'ammo',
    name: 'ammo_repeater.glb',
    uiThumb: 'apps/client/public/assets/ammo/ammo_repeater.png',
    url: 'https://studio.tripo3d.ai/de/workspace/generate/678436fc-8b4e-4a88-8c52-0b65688d4b3c'
  },
  {
    id: 'ammo_sniper',
    category: 'ammo',
    name: 'ammo_sniper.glb',
    uiThumb: 'apps/client/public/assets/ammo/ammo_sniper.png',
    url: 'https://studio.tripo3d.ai/de/workspace/generate/948c6b3f-b58e-4400-8e7b-25e97ac1b033'
  },
  {
    id: 'ammo_shotgun',
    category: 'ammo',
    name: 'ammo_shotgun.glb',
    uiThumb: 'apps/client/public/assets/ammo/ammo_shotgun.png',
    url: 'https://studio.tripo3d.ai/de/workspace/generate/bfe4572a-8ee6-4c07-bc05-6eac20b93d35'
  },
  {
    id: 'ammo_pistol',
    category: 'ammo',
    name: 'ammo_pistol.glb',
    uiThumb: 'apps/client/public/assets/ammo/ammo_pistol.png',
    url: 'https://studio.tripo3d.ai/de/workspace/generate/f0a76c15-0c84-4fbd-9da0-a343fac42de7'
  },
  {
    id: 'ammo_arrows',
    category: 'ammo',
    name: 'ammo_arrows.glb',
    uiThumb: 'apps/client/public/assets/ammo/ammo_arrows.png',
    url: 'https://studio.tripo3d.ai/de/workspace/generate/8335e9b6-62b5-4e98-a654-0637196e1c48'
  }
];

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  const summary = [];

  for (let i = 0; i < WEAPON_EXPORT_ITEMS.length; i++) {
    const item = WEAPON_EXPORT_ITEMS[i];
    console.log(`\n======================================================`);
    console.log(`[${i + 1}/${WEAPON_EXPORT_ITEMS.length}] Exporting: ${item.name} (${item.category})`);
    console.log(`URL: ${item.url}`);

    const rawDir = resolve('data/raw/tripo', item.category);
    const runtimeDir = resolve('data/runtime/tripo', item.category);
    fs.mkdirSync(rawDir, { recursive: true });
    fs.mkdirSync(runtimeDir, { recursive: true });

    const rawPath = resolve(rawDir, item.name);
    const runtimePath = resolve(runtimeDir, item.name);

    try {
      await page.goto(item.url, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(2500);

      // Check if model is still generating
      for (let w = 0; w < 30; w++) {
        const isGenerating = await page.evaluate(() => {
          const text = document.body.innerText;
          return text.includes('Wird generiert') || text.includes('Abbrechen');
        });
        if (!isGenerating) break;
        console.log(`Model still generating, waiting 4s... (${w + 1}/30)`);
        await page.waitForTimeout(4000);
      }

      // Save a preview thumbnail for UI from the page canvas/preview image if available
      try {
        const thumbUrl = await page.evaluate(() => {
          const img = document.querySelector('img[src*="studio_mesh"], img[src*="tripo-studio"]');
          return img ? img.src : null;
        });
        if (thumbUrl && item.uiThumb) {
          const thumbDest = resolve(item.uiThumb);
          fs.mkdirSync(dirname(thumbDest), { recursive: true });
          const res = await fetch(thumbUrl);
          if (res.ok) {
            fs.writeFileSync(thumbDest, Buffer.from(await res.arrayBuffer()));
            console.log(`Saved UI thumbnail: ${item.uiThumb}`);
          }
        }
      } catch (err) {
        console.warn('Could not save thumb:', err.message);
      }

      // Open export popover
      let popover = await page.$('div:has-text("Texturauflösung"):has-text("Format")');
      if (!popover) {
        console.log('Opening export popover...');
        const btn = await page.$('button:has-text("Exportieren")');
        if (btn) await btn.click();
        await page.waitForTimeout(1500);
        popover = await page.$('div:has-text("Texturauflösung"):has-text("Format")');
      }

      if (!popover) {
        throw new Error(`Export popover could not be opened for ${item.name}`);
      }

      const downloadPromise = page.waitForEvent('download', { timeout: 45000 });

      // Click submit button in popover
      const clicked = await page.evaluate(() => {
        const container = Array.from(document.querySelectorAll('div')).find(d => 
          d.innerText && d.innerText.includes('Texturauflösung') && d.innerText.includes('Format') && d.innerText.includes('Dateiname')
        );
        if (!container) return { success: false, reason: 'container not found' };

        const btns = Array.from(container.querySelectorAll('button')).filter(b => (b.innerText || '').trim() === 'Exportieren');
        if (btns.length === 0) return { success: false, reason: 'no export btn in container' };
        btns[0].click();
        return { success: true };
      });

      if (!clicked.success) throw new Error(`Submit failed: ${clicked.reason}`);

      const download = await downloadPromise;
      await download.saveAs(rawPath);
      const rawStat = fs.statSync(rawPath);
      console.log(`Raw download complete: ${(rawStat.size / 1024 / 1024).toFixed(2)} MB`);

      // Optimize for runtime
      console.log(`Optimizing for WebGL runtime: ${runtimePath}...`);
      await processGlb(rawPath, runtimePath);
      const runtimeStat = fs.statSync(runtimePath);

      summary.push({
        item: item.name,
        category: item.category,
        status: 'SUCCESS',
        rawSizeMB: (rawStat.size / 1024 / 1024).toFixed(2),
        runtimeSizeMB: (runtimeStat.size / 1024 / 1024).toFixed(2)
      });
    } catch (err) {
      console.error(`ERROR on ${item.name}:`, err.message);
      summary.push({
        item: item.name,
        category: item.category,
        status: 'FAILED',
        error: err.message
      });
    }
  }

  console.log('\n======================================================');
  console.log('EXPORT & OPTIMIZATION RESULTS:');
  console.log(JSON.stringify(summary, null, 2));

  await browser.close();
}

main().catch(console.error);

