import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

export const ASSET_PROMPTS = [
  {
    id: 'brawler',
    name: 'Der Brawler (Schwerer Gesetzloser)',
    category: 'characters',
    type: 'model',
    targetFile: 'data/raw/tripo/textures/characters/brawler_concept.png',
    prompt: 'Full body burly muscular western outlaw brawler in neutral standing pose, heavy broad-shouldered build, thick rugged beard, wearing a sheepskin shearling collar vest over a red flannel work shirt with rolled-up sleeves, sturdy dark work trousers with suspenders, heavy muddy leather boots, single heavy gun belt with front holster, leather gloves, bare-headed with slicked-back hair, realistic 1890s western aesthetic, game ready PBR model'
  },
  {
    id: 'scout_trapper',
    name: 'Scout & Trapper (Schlanker Jäger)',
    category: 'characters',
    type: 'model',
    targetFile: 'data/raw/tripo/textures/characters/scout_trapper_concept.png',
    prompt: 'Full body lean wild west frontier scout and trapper in neutral standing pose, athletic slender build, wearing a buckskin fringed leather jacket, fur-trimmed raccoon or coonskin cap, canvas trousers reinforced with leather chaps, lace-up trail boots, crossbody leather satchel and hunting knife sheath on hip, weathered sun-tanned skin, authentic 1899 frontier style, detailed PBR textures'
  },
  {
    id: 'gunslinger_female',
    name: 'Revolverheldin (Pionierin & Outlaw)',
    category: 'characters',
    type: 'model',
    targetFile: 'data/raw/tripo/textures/characters/gunslinger_female_concept.png',
    prompt: 'Full body 1899 wild west female gunslinger outlaw standing in neutral pose, wearing a tailored dark burgundy riding coat over a fitted leather vest and high-collar white linen shirt, dark charcoal split riding skirt trousers, polished tall lace-up leather boots with small spurs, gun belt slung low on hip with pearl-handle holster, dark gambler hat with a feather, detailed realistic face and braided hair, PBR game asset'
  },
  {
    id: 'american_standardbred',
    name: 'American Standardbred (Rappe / Schwarz)',
    category: 'horses',
    type: 'model',
    targetFile: 'data/raw/tripo/textures/horses/american_standardbred_concept.png',
    prompt: 'Full body athletic American Standardbred horse, sleek muscular jet black shiny coat with subtle white star marking on forehead, black mane and tail, standing in neutral four-legged pose, wearing a high-grade dark leather western saddle with silver conchos, leather stirrups, authentic bridle with bit and reins, rolled bedroll blanket behind saddle cantle, realistic horse anatomy, game ready 3D model'
  },
  {
    id: 'shire_horse',
    name: 'Shire Horse (Schweres Kaltblut)',
    category: 'horses',
    type: 'model',
    targetFile: 'data/raw/tripo/textures/horses/shire_horse_concept.png',
    prompt: 'Full body massive heavy Shire draft horse, powerful thick neck and muscular quarters, dappled grey coat with white feathered hair covering hooves, sturdy heavy-duty draft western saddle with wide cinch and reinforced brass fittings, large canvas and leather pack saddlebags, calm sturdy posture, highly detailed realistic horse model'
  },
  {
    id: 'coyote',
    name: 'Präriewolf / Kojote',
    category: 'animals',
    type: 'model',
    targetFile: 'data/raw/tripo/textures/animals/coyote_concept.png',
    prompt: 'Full body wild prairie coyote standing in watchful stance, lean bushy body, mixed grey, tan, and black guard fur, bushy black-tipped tail, pointed upright ears, realistic wild canine model, game asset'
  },
  {
    id: 'snake_oil',
    name: 'Schlangenöl & Elixiere (Snake Oil Bottle)',
    category: 'consumables',
    type: 'model',
    targetFile: 'data/raw/tripo/textures/consumables/snake_oil_concept.png',
    prompt: 'Vintage 1890s snake oil patent medicine bottle, translucent amber brown molded glass, embossed lettering on glass reading WONDER ELIXIR, aged paper label with snake graphic and ornate typography, real cork stopper in narrow neck, subtle dust and wear, PBR glass and paper'
  },
  {
    id: 'chewing_tobacco',
    name: 'Kautabak-Dose (Chewing Tobacco Tin)',
    category: 'consumables',
    type: 'model',
    targetFile: 'data/raw/tripo/textures/consumables/chewing_tobacco_concept.png',
    prompt: 'Antique 1899 circular pocket tin of chewing tobacco, worn tinplate metal with embossed red and gold lithograph cover featuring a bull and western lettering, visible scuffs, dented edges and metal patina, realistic vintage container'
  },
  {
    id: 'whiskey_jug',
    name: 'Western-Whiskeyflasche (Saloon Jug)',
    category: 'consumables',
    type: 'model',
    targetFile: 'data/raw/tripo/textures/consumables/whiskey_jug_concept.png',
    prompt: 'Authentic 1890s two-tone stoneware ceramic whiskey jug with small loop handle, brown glazed top and beige clay bottom, printed black stamp reading OLD VALENTINE RYE, sealed with cork and red sealing wax drip, realistic pottery texture'
  },
  {
    id: 'bowie_knife',
    name: 'Bowie Hunting Knife (Jagdmesser)',
    category: 'weapons',
    type: 'model',
    targetFile: 'data/raw/tripo/textures/weapons/bowie_knife_concept.png',
    prompt: '1890s frontier Bowie hunting knife, 9-inch clip-point forged carbon steel blade with visible grind lines and subtle notch, solid brass crossguard, stag antler bone handle with brass pins, accompanied by a tooled brown leather belt sheath with fringe, high detail PBR textures'
  },
  {
    id: 'steam_locomotive',
    name: '4-4-0 American Dampflokomotive & Tender',
    category: 'vehicles',
    type: 'model',
    targetFile: 'data/raw/tripo/textures/vehicles/steam_locomotive_concept.png',
    prompt: '1880s 4-4-0 American type steam locomotive with matching wood-filled coal tender, large funnel diamond smokestack, cowcatcher pilot on front bumper, oversized brass round kerosene headlight, brass bell mounted on boiler, dark painted steel boiler with gold pinstripes, enclosed wooden cab, highly detailed authentic historical train engine model'
  },
  {
    id: 'saloon_wall_picture_a',
    name: 'Saloon Wandbild A (Cumberland Falls Landschaft)',
    category: 'artworks',
    type: 'artwork',
    targetFile: 'apps/client/public/assets/artworks/smithfields-saloon/wall-picture-a.png',
    prompt: 'Authentic 1890s oil painting in ornate gold victorian frame, dramatic wild west landscape depicting the Cumberland falls and pine forest at sunset, rich oil impasto brushstrokes, vintage saloon art style'
  },
  {
    id: 'saloon_wall_picture_b',
    name: 'Saloon Wandbild B (Dakota River Valley)',
    category: 'artworks',
    type: 'artwork',
    targetFile: 'apps/client/public/assets/artworks/smithfields-saloon/wall-picture-b.png',
    prompt: 'Historic 1890s western oil painting in gilded frame, Dakota river valley with cattle drive and cowboys at dusk, warm golden atmospheric lighting, museum quality oil painting canvas'
  }
];

async function downloadImage(url, destPath) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching image`);
  const buffer = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync(resolve(destPath, '..'), { recursive: true });
  fs.writeFileSync(destPath, buffer);
  return buffer.length;
}

async function main() {
  console.log('Connecting to Chrome CDP on port 9222...');
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  if (!page.url().includes('/workspace/generate-image')) {
    console.log('Navigating to https://studio.tripo3d.ai/de/workspace/generate-image ...');
    await page.goto('https://studio.tripo3d.ai/de/workspace/generate-image', { waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);
  }

  console.log(`Starting Batch Texture Generation (${ASSET_PROMPTS.length} items)...`);

  for (let idx = 0; idx < ASSET_PROMPTS.length; idx++) {
    const item = ASSET_PROMPTS[idx];
    console.log(`\n-----------------------------------------------------------`);
    console.log(`[${idx + 1}/${ASSET_PROMPTS.length}] Processing: ${item.name} (${item.id})`);

    const dest = resolve(item.targetFile);
    if (fs.existsSync(dest) && fs.statSync(dest).size > 10000) {
      console.log(`>> Already generated on disk: ${item.targetFile} (${(fs.statSync(dest).size/1024).toFixed(1)} KB). Skipping!`);
      continue;
    }

    // Enter prompt into textarea
    const textarea = await page.$('textarea');
    if (!textarea) throw new Error('Textarea not found on page');
    await textarea.fill(item.prompt);
    await page.waitForTimeout(500);

    // Click "Bild generieren"
    const genBtn = await page.$('button:has-text("Bild generieren")');
    if (!genBtn) throw new Error('Bild generieren button not found');
    await genBtn.click();
    console.log(`Clicked "Bild generieren". Waiting for 4 variants to render...`);

    // Poll until the top card has finished rendering
    let imageUrls = [];
    for (let poll = 0; poll < 20; poll++) {
      await page.waitForTimeout(3000);
      const res = await page.evaluate((promptSnippet) => {
        const snippet = promptSnippet.slice(0, 30).toLowerCase();
        // find text containing snippet
        const els = Array.from(document.querySelectorAll('*')).filter(el => {
          return (el.innerText || '').toLowerCase().includes(snippet) && el.children.length === 0;
        });
        if (els.length === 0) return { ready: false, reason: 'prompt not in dom yet' };

        let container = els[0].parentElement;
        while (container && container.querySelectorAll('img[src*="generate-image"]').length === 0 && container.tagName !== 'BODY') {
          container = container.parentElement;
        }
        if (!container) return { ready: false, reason: 'no container' };

        const imgs = Array.from(container.querySelectorAll('img[src*="generate-image"]'));
        const hasLight = Array.from(container.querySelectorAll('img')).some(i => i.src.includes('light.webp'));
        const hasBtn = !!container.querySelector('button[data-trace-key="entry_model_button"]');

        if (!hasLight && imgs.length > 0) {
          return { ready: true, srcs: imgs.map(i => i.src) };
        }
        return { ready: false, imgCount: imgs.length, hasLight };
      }, item.prompt);

      if (res.ready && res.srcs && res.srcs.length > 0) {
        imageUrls = res.srcs;
        console.log(`Generated in ${(poll + 1) * 3}s! Found ${imageUrls.length} image variants.`);
        break;
      }
    }

    if (imageUrls.length > 0) {
      // Download image_0 as the primary concept/texture graphic
      const primaryUrl = imageUrls[0];
      const bytes = await downloadImage(primaryUrl, dest);
      console.log(`Saved texture graphic to: ${item.targetFile} (${(bytes / 1024).toFixed(1)} KB)`);

      // Also save remaining variants as _var1, _var2, _var3
      for (let v = 1; v < imageUrls.length; v++) {
        const varPath = dest.replace(/(\.[a-z]+)$/i, `_var${v}$1`);
        await downloadImage(imageUrls[v], varPath);
      }
    } else {
      console.warn(`[WARNING] Could not retrieve image URLs for ${item.id} within timeout.`);
    }

    await page.waitForTimeout(1000);
  }

  console.log(`\n===========================================================`);
  console.log(`Batch Texture Generation Finished!`);
  await browser.close();
}

main().catch(console.error);

