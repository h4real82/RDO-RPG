import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import { execSync } from 'node:child_process';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

export async function generate3DModel(browser, item) {
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  const rawPath = resolve(item.rawFile);
  const runtimePath = resolve(item.runtimeFile);

  if (fs.existsSync(runtimePath) && fs.statSync(runtimePath).size > 50000) {
    console.log(`>> Model ${item.id} already exists in runtime (${(fs.statSync(runtimePath).size/1024/1024).toFixed(2)} MB). Skipping!`);
    return true;
  }

  console.log(`\n===========================================================`);
  console.log(`Starting 3D Generation: ${item.name} (${item.id})`);
  console.log(`Raw target: ${item.rawFile}`);
  console.log(`Runtime target: ${item.runtimeFile}`);

  // Step 1: Go to generate-image if not already there
  if (!page.url().includes('/workspace/generate-image')) {
    console.log('Navigating to generate-image workspace...');
    await page.goto('https://studio.tripo3d.ai/de/workspace/generate-image', { waitUntil: 'networkidle' });
    await page.waitForTimeout(2500);
  }

  // Step 2: Find card matching promptSnippet and click "3D generieren"
  console.log(`Finding card matching snippet: "${item.snippet}"...`);
  let cardFound = { found: false };
  for (let s = 0; s < 12; s++) {
    cardFound = await page.evaluate((snippet) => {
      const textEls = Array.from(document.querySelectorAll('*')).filter(el => {
        const t = (el.innerText || '').toLowerCase();
        return t.includes(snippet.toLowerCase()) && el.children.length === 0;
      });
      if (textEls.length === 0) return { found: false, reason: 'snippet text not found' };

      let container = textEls[0].parentElement;
      while (container && container.querySelectorAll('img[src*="generate-image"]').length === 0 && container.tagName !== 'BODY') {
        container = container.parentElement;
      }
      if (!container) return { found: false, reason: 'container not found' };

      // Check if there is a "Multi-View zu 3D" button above/inside container
      const mvTo3dBtn = Array.from(document.querySelectorAll('button')).find(b => 
        b.innerText && b.innerText.includes('Multi-View zu 3D') && b.closest('div')?.innerText?.toLowerCase()?.includes(snippet.toLowerCase())
      );
      if (mvTo3dBtn) {
        mvTo3dBtn.click();
        return { found: true, clicked: 'Multi-View zu 3D' };
      }

      // Otherwise click the first "3D generieren" button
      const btn3d = container.querySelector('button[data-trace-key="entry_model_button"]');
      if (btn3d) {
        btn3d.click();
        return { found: true, clicked: '3D generieren' };
      }

      return { found: false, reason: 'no 3D button found in card' };
    }, item.snippet);

    if (cardFound.found) {
      console.log(`Card found at scroll step ${s}!`);
      break;
    }

    // Scroll main window or scrollable container
    await page.evaluate(() => {
      window.scrollBy(0, 1000);
      const scrollables = Array.from(document.querySelectorAll('div')).filter(d => d.scrollHeight > d.clientHeight && d.clientHeight > 300);
      scrollables.forEach(s => s.scrollBy(0, 1000));
    });
    await page.waitForTimeout(1200);
  }

  console.log('Card action result:', cardFound);
  if (!cardFound.found) {
    throw new Error(`Could not find or click 3D button for ${item.id}: ${cardFound.reason}`);
  }

  // Step 3: Wait for navigation to workspace/generate
  console.log('Waiting for workspace/generate to load...');
  await page.waitForTimeout(5000);
  console.log('Current URL:', page.url());

  // Step 4: If on workspace/generate, check if Multi-Views generieren is needed
  const needsMultiview = await page.evaluate(() => {
    const mvBtn = Array.from(document.querySelectorAll('button')).find(b => 
      (b.innerText || '').includes('Multi-Views generieren') || (b.innerText || '').includes('Multi-Views')
    );
    if (mvBtn && !mvBtn.disabled) {
      mvBtn.click();
      return true;
    }
    return false;
  });

  if (needsMultiview) {
    console.log('Clicked "Multi-Views generieren"! Waiting for views to render...');
    for (let i = 0; i < 20; i++) {
      await page.waitForTimeout(3000);
      const ready = await page.evaluate(() => {
        const genBtn = Array.from(document.querySelectorAll('button')).find(b => (b.innerText || '').replace(/\s+/g, ' ').includes('Generieren 30') || (b.innerText || '').trim() === 'Generieren');
        return genBtn && !genBtn.disabled && !document.body.innerText.includes('Wird generiert');
      });
      if (ready) {
        console.log(`Multiviews finished rendering in ${(i+1)*3}s!`);
        break;
      }
    }
  }

  // Step 5: Click "Generieren 30" (or "Generieren")
  console.log('Finding and clicking 3D generation button...');
  const genStarted = await page.evaluate(() => {
    const genBtn = Array.from(document.querySelectorAll('button')).find(b => (b.innerText || '').replace(/\s+/g, ' ').includes('Generieren 30') || (b.innerText || '').trim() === 'Generieren');
    if (genBtn && !genBtn.disabled) {
      genBtn.click();
      return true;
    }
    return false;
  });

  console.log('Generation started:', genStarted);
  await page.waitForTimeout(4000);
  console.log('Project URL:', page.url());

  // Step 6: Wait for 3D model generation to complete
  console.log('Polling until 3D model generation completes...');
  let finished = false;
  for (let poll = 0; poll < 45; poll++) {
    await page.waitForTimeout(5000);
    const status = await page.evaluate(() => {
      const allText = document.body.innerText || '';
      const isGenerating = allText.includes('Wird generiert');
      const timeRemaining = (allText.match(/(\d+s)/) || [])[0] || '';
      const percent = (allText.match(/(\d+%)/) || [])[0] || '';
      const exportBtns = Array.from(document.querySelectorAll('button')).filter(b => (b.innerText || '').trim() === 'Exportieren');
      return {
        isGenerating,
        timeRemaining,
        percent,
        hasExportBtn: exportBtns.length > 0
      };
    });

    console.log(`[T+${(poll+1)*5}s] Generating: ${status.isGenerating}, Remaining: ${status.timeRemaining || status.percent || 'N/A'}, HasExportBtn: ${status.hasExportBtn}`);

    if (!status.isGenerating && status.hasExportBtn) {
      finished = true;
      break;
    }
  }

  if (!finished) {
    throw new Error(`Timed out waiting for 3D generation of ${item.id}`);
  }

  console.log(`>>> 3D MODEL FOR ${item.id.toUpperCase()} COMPLETED! <<<`);

  // Step 7: Export modal and download GLB
  // Ensure target folder exists
  fs.mkdirSync(resolve(rawPath, '..'), { recursive: true });

  // Check if popover is open
  let popover = await page.$('div:has-text("Texturauflösung"):has-text("Format")');
  if (!popover) {
    console.log('Opening export popover...');
    const topExportBtn = await page.$('button:has-text("Exportieren")');
    if (topExportBtn) await topExportBtn.click();
    await page.waitForTimeout(1200);
  }

  // Ensure GLB format
  const isGlb = await page.evaluate(() => {
    return Array.from(document.querySelectorAll('*')).some(el => (el.innerText || '').trim() === 'GLB');
  });
  if (!isGlb) {
    console.log('Selecting GLB format in dropdown...');
    const formatBtn = await page.$('p:has-text("Format") + button');
    if (formatBtn) {
      await formatBtn.click();
      await page.waitForTimeout(600);
      const glbOpt = await page.$('span:has-text("GLB"), div:has-text("GLB")');
      if (glbOpt) await glbOpt.click();
      await page.waitForTimeout(600);
    }
  }

  console.log('Setting up download listener and submitting export...');
  const downloadPromise = page.waitForEvent('download', { timeout: 45000 });

  const submitClicked = await page.evaluate(() => {
    const container = Array.from(document.querySelectorAll('div')).find(d => 
      d.innerText && d.innerText.includes('Texturauflösung') && d.innerText.includes('Format')
    );
    if (!container) return false;
    const btn = Array.from(container.querySelectorAll('button')).find(b => (b.innerText || '').trim() === 'Exportieren');
    if (btn) {
      btn.click();
      return true;
    }
    return false;
  });

  if (!submitClicked) throw new Error('Could not click export submit button in popover');

  const download = await downloadPromise;
  console.log('Download received:', download.suggestedFilename());
  await download.saveAs(rawPath);
  console.log(`Saved raw GLB: ${rawPath} (${(fs.statSync(rawPath).size/1024/1024).toFixed(2)} MB)`);

  // Step 8: Run prepare-tripo-runtime.mjs
  console.log(`Optimizing with prepare-tripo-runtime.mjs...`);
  execSync(`node scripts/prepare-tripo-runtime.mjs "${item.rawFile}"`, { stdio: 'inherit' });

  if (fs.existsSync(runtimePath)) {
    console.log(`Runtime optimization successful: ${item.runtimeFile} (${(fs.statSync(runtimePath).size/1024/1024).toFixed(2)} MB)`);
  }

  return true;
}

// CLI execution if run directly
if (process.argv[1]?.endsWith('generate-single-model.mjs')) {
  const modelId = process.argv[2] || 'brawler';
  const models = [
    {
      id: 'brawler',
      name: 'Der Brawler (Schwerer Gesetzloser)',
      snippet: 'brawler in neutral standing pose',
      rawFile: 'data/raw/tripo/characters/brawler.glb',
      runtimeFile: 'data/runtime/tripo/characters/brawler.glb'
    },
    {
      id: 'scout_trapper',
      name: 'Scout & Trapper (Schlanker Jäger)',
      snippet: 'frontier scout and trapper',
      rawFile: 'data/raw/tripo/characters/scout_trapper.glb',
      runtimeFile: 'data/runtime/tripo/characters/scout_trapper.glb'
    },
    {
      id: 'gunslinger_female',
      name: 'Revolverheldin (Pionierin & Outlaw)',
      snippet: 'female gunslinger outlaw',
      rawFile: 'data/raw/tripo/characters/gunslinger_female.glb',
      runtimeFile: 'data/runtime/tripo/characters/gunslinger_female.glb'
    },
    {
      id: 'american_standardbred',
      name: 'American Standardbred (Rappe)',
      snippet: 'American Standardbred horse',
      rawFile: 'data/raw/tripo/horses/american_standardbred.glb',
      runtimeFile: 'data/runtime/tripo/horses/american_standardbred.glb'
    },
    {
      id: 'shire_horse',
      name: 'Shire Horse (Schweres Kaltblut)',
      snippet: 'Shire draft horse',
      rawFile: 'data/raw/tripo/horses/shire_horse.glb',
      runtimeFile: 'data/runtime/tripo/horses/shire_horse.glb'
    },
    {
      id: 'coyote',
      name: 'Präriewolf / Kojote',
      snippet: 'prairie coyote',
      rawFile: 'data/raw/tripo/animals/coyote.glb',
      runtimeFile: 'data/runtime/tripo/animals/coyote.glb'
    },
    {
      id: 'snake_oil',
      name: 'Schlangenöl & Elixiere',
      snippet: 'snake oil patent medicine bottle',
      rawFile: 'data/raw/tripo/consumables/snake_oil.glb',
      runtimeFile: 'data/runtime/tripo/consumables/snake_oil.glb'
    },
    {
      id: 'whiskey_jug',
      name: 'Western-Whiskeyflasche (Saloon Jug)',
      snippet: 'stoneware ceramic whiskey jug',
      rawFile: 'data/raw/tripo/consumables/whiskey_jug.glb',
      runtimeFile: 'data/runtime/tripo/consumables/whiskey_jug.glb'
    },
    {
      id: 'chewing_tobacco',
      name: 'Kautabak-Dose',
      snippet: 'pocket tin of chewing tobacco',
      rawFile: 'data/raw/tripo/consumables/chewing_tobacco.glb',
      runtimeFile: 'data/runtime/tripo/consumables/chewing_tobacco.glb'
    },
    {
      id: 'bowie_knife',
      name: 'Bowie Hunting Knife',
      snippet: 'Bowie hunting knife',
      rawFile: 'data/raw/tripo/weapons/bowie_knife.glb',
      runtimeFile: 'data/runtime/tripo/weapons/bowie_knife.glb'
    },
    {
      id: 'steam_locomotive',
      name: '4-4-0 Dampflokomotive',
      snippet: '4-4-0 American type steam locomotive',
      rawFile: 'data/raw/tripo/vehicles/steam_locomotive.glb',
      runtimeFile: 'data/runtime/tripo/vehicles/steam_locomotive.glb'
    }
  ];

  const item = models.find(m => m.id === modelId) || models[0];
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  try {
    await generate3DModel(browser, item);
  } finally {
    await browser.close();
  }
}
