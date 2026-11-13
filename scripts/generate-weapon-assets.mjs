import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

export const WEAPON_ASSET_PROMPTS = [
  // --- WEAPONS ---
  {
    id: 'navy_revolver',
    name: 'Navy Revolver',
    category: 'weapons',
    targetFiles: [
      'apps/client/public/assets/weapons/navy_revolver.png',
      'data/raw/tripo/textures/weapons/navy_revolver.png'
    ],
    prompt: '1851 Colt Navy black powder conversion revolver, octagonal steel barrel, case-hardened cylinder with naval battle engraving, brass trigger guard and backstrap, polished walnut wood grips, authentic 1890s wild west sidearm, clean isolated studio shot on white background, game asset'
  },
  {
    id: 'cattleman_revolver',
    name: 'Cattleman Revolver',
    category: 'weapons',
    targetFiles: [
      'apps/client/public/assets/weapons/cattleman_revolver.png',
      'data/raw/tripo/textures/weapons/cattleman_revolver.png'
    ],
    prompt: '1873 Colt Single Action Army Cattleman revolver, 4.75 inch blued steel barrel, case hardened frame, rich dark walnut wood grip, hammer cocked, iconic wild west cowboy revolver, isolated studio product shot, white background'
  },
  {
    id: 'semi_auto_pistol',
    name: 'Halbautomatische Pistole (Mauser C96)',
    category: 'weapons',
    targetFiles: [
      'apps/client/public/assets/weapons/semi_auto_pistol.png',
      'data/raw/tripo/textures/weapons/semi_auto_pistol.png'
    ],
    prompt: '1896 Mauser C96 broomhandle semi-automatic pistol, 10-round integral box magazine forward of trigger, blued steel receiver, ribbed wooden walnut handle grips, authentic tangent rear sight, isolated studio shot on white background, game weapon asset'
  },
  {
    id: 'carcano_rifle',
    name: 'Carcano Scharfschützengewehr',
    category: 'weapons',
    targetFiles: [
      'apps/client/public/assets/weapons/carcano_rifle.png',
      'data/raw/tripo/textures/weapons/carcano_rifle.png'
    ],
    prompt: '1891 Carcano bolt-action sniper rifle with mounted brass long-range telescopic scope, slender oiled Italian walnut wood stock, blued bolt and barrel, exposed receiver and leather sling, historical military marksman rifle, isolated white background'
  },
  {
    id: 'sniper_rifle',
    name: 'Rolling Block Scharfschützengewehr',
    category: 'weapons',
    targetFiles: [
      'apps/client/public/assets/weapons/sniper_rifle.png',
      'data/raw/tripo/textures/weapons/sniper_rifle.png'
    ],
    prompt: '1880s Remington Rolling Block long-range precision sniper rifle, heavy octagonal barrel, brass side-mounted telescopic optics sight, dark American walnut straight-grip stock and forend, case hardened falling block receiver, isolated on white background'
  },
  {
    id: 'shotgun',
    name: 'Doppelflinte (Coach Shotgun)',
    category: 'weapons',
    targetFiles: [
      'apps/client/public/assets/weapons/shotgun.png',
      'data/raw/tripo/textures/weapons/shotgun.png'
    ],
    prompt: '1880s side-by-side double barrel coach shotgun, dual blued 12-gauge barrels, exposed double hammers and twin triggers, checkering on walnut stock, case hardened engraved boxlock receiver, classic wild west shotgun, isolated on white background'
  },
  {
    id: 'repeater_rifle',
    name: 'Winchester Repetierer 1873',
    category: 'weapons',
    targetFiles: [
      'apps/client/public/assets/weapons/repeater_rifle.png',
      'data/raw/tripo/textures/weapons/repeater_rifle.png'
    ],
    prompt: '1873 Winchester lever-action repeating rifle, polished brass receiver frame, dark American walnut wood stock and forend, blued octagonal barrel and tubular magazine, steel crescent buttplate, iconic wild west rifle, isolated studio shot, white background'
  },
  {
    id: 'hunting_bow',
    name: 'Jagd-Bogen',
    category: 'weapons',
    targetFiles: [
      'apps/client/public/assets/weapons/hunting_bow.png',
      'data/raw/tripo/textures/weapons/hunting_bow.png'
    ],
    prompt: 'Traditional wild west native Osage orange wooden recurve hunting bow, hand-carved wood grain with wrapped leather handgrip, braided bowstring, accompanied by feather-fletched hunting arrows with bone and flint tips, isolated studio shot on white background'
  },

  // --- AMMUNITION & ARROWS ---
  {
    id: 'ammo_revolver',
    name: 'Revolver-Munition (.45 Colt)',
    category: 'ammo',
    targetFiles: [
      'apps/client/public/assets/ammo/ammo_revolver.png',
      'data/raw/tripo/textures/ammo/ammo_revolver.png'
    ],
    prompt: 'Antique 1890s cardboard box of .45 Colt revolver cartridges, vintage red and green printed label reading 50 CENTRAL FIRE CARTRIDGES, several brass cartridge casings with round lead bullets standing beside the open box, isolated white background'
  },
  {
    id: 'ammo_pistol',
    name: 'Pistolen-Munition',
    category: 'ammo',
    targetFiles: [
      'apps/client/public/assets/ammo/ammo_pistol.png',
      'data/raw/tripo/textures/ammo/ammo_pistol.png'
    ],
    prompt: 'Vintage 1890s tinplate ammo box of 7.63mm pistol cartridges, lithographed green and gold label with vintage German typography, metallic copper jacketed bullets on stripper clip next to box, isolated studio white background'
  },
  {
    id: 'ammo_repeater',
    name: 'Repetierer-Munition (.44-40 Win)',
    category: 'ammo',
    targetFiles: [
      'apps/client/public/assets/ammo/ammo_repeater.png',
      'data/raw/tripo/textures/ammo/ammo_repeater.png'
    ],
    prompt: '1890s yellow and black cardboard ammo box for Winchester .44 W.C.F. repeating rifle cartridges, vintage western typography, brass cartridges with flat-nose lead bullets displayed in front, isolated on white background'
  },
  {
    id: 'ammo_sniper',
    name: 'Scharfschützen-Munition (.45-70 High Velocity)',
    category: 'ammo',
    targetFiles: [
      'apps/client/public/assets/ammo/ammo_sniper.png',
      'data/raw/tripo/textures/ammo/ammo_sniper.png'
    ],
    prompt: 'Ornate vintage wooden cartridge case containing long heavy brass .45-70 Government high-velocity rifle cartridges with sharp aerodynamic lead points, brass clasps on box, precision marksman ammunition, isolated white background'
  },
  {
    id: 'ammo_shotgun',
    name: 'Schrotflinten-Munition (12-Gauge Buckshot)',
    category: 'ammo',
    targetFiles: [
      'apps/client/public/assets/ammo/ammo_shotgun.png',
      'data/raw/tripo/textures/ammo/ammo_shotgun.png'
    ],
    prompt: 'Rustic 1890s wooden crate and cardboard box of 12-gauge paper shotgun shells, brass bases with red and blue rolled paper hulls, vintage brass-embossed lettering, shotgun buckshot shells, isolated white background'
  },
  {
    id: 'ammo_arrows',
    name: 'Jagdpfeile & Köcher',
    category: 'ammo',
    targetFiles: [
      'apps/client/public/assets/ammo/ammo_arrows.png',
      'data/raw/tripo/textures/ammo/ammo_arrows.png'
    ],
    prompt: 'Hand-tooled buckskin leather arrow quiver filled with six wooden hunting arrows, authentic wild turkey feather fletchings, forged iron bodkin tips, fringe and beadwork on leather quiver, isolated studio white background'
  }
];

async function downloadImage(url, destPaths) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status} fetching image`);
  const buffer = Buffer.from(await res.arrayBuffer());
  for (const p of destPaths) {
    fs.mkdirSync(resolve(p, '..'), { recursive: true });
    fs.writeFileSync(p, buffer);
  }
  return buffer.length;
}

async function main() {
  console.log('Connecting to Chrome CDP on port 9222...');
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  if (!page.url().includes('/workspace/generate-image')) {
    console.log('Navigating to https://studio.tripo3d.ai/de/workspace/generate-image ...');
    await page.goto('https://studio.tripo3d.ai/de/workspace/generate-image', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(3000);
  }

  console.log(`Starting Gunsmith Weapon & Ammo Texture Generation (${WEAPON_ASSET_PROMPTS.length} items)...`);

  for (let idx = 0; idx < WEAPON_ASSET_PROMPTS.length; idx++) {
    const item = WEAPON_ASSET_PROMPTS[idx];
    console.log(`\n-----------------------------------------------------------`);
    console.log(`[${idx + 1}/${WEAPON_ASSET_PROMPTS.length}] Processing: ${item.name} (${item.id})`);

    const primaryTarget = resolve(item.targetFiles[0]);
    if (fs.existsSync(primaryTarget) && fs.statSync(primaryTarget).size > 10000) {
      console.log(`>> Already generated: ${item.targetFiles[0]} (${(fs.statSync(primaryTarget).size / 1024).toFixed(1)} KB). Ensuring copies...`);
      for (const other of item.targetFiles.slice(1)) {
        fs.mkdirSync(resolve(other, '..'), { recursive: true });
        fs.copyFileSync(primaryTarget, other);
      }
      continue;
    }

    // Enter prompt into textarea
    const textarea = await page.$('textarea');
    if (!textarea) throw new Error('Textarea not found on page');
    await textarea.fill(item.prompt);
    await page.waitForTimeout(600);

    // Click "Bild generieren"
    const genBtn = await page.$('button:has-text("Bild generieren")');
    if (!genBtn) throw new Error('Bild generieren button not found');
    await genBtn.click();
    console.log(`Submitted prompt. Waiting for 4 image variants to render...`);

    let imageUrls = [];
    for (let poll = 0; poll < 20; poll++) {
      await page.waitForTimeout(3000);
      const res = await page.evaluate((promptSnippet) => {
        const snippet = promptSnippet.slice(0, 30).toLowerCase();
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

        if (!hasLight && imgs.length > 0) {
          return { ready: true, srcs: imgs.map(i => i.src) };
        }
        return { ready: false, imgCount: imgs.length, hasLight };
      }, item.prompt);

      if (res.ready && res.srcs && res.srcs.length > 0) {
        imageUrls = res.srcs;
        console.log(`Rendered in ${(poll + 1) * 3}s! Found ${imageUrls.length} image variants.`);
        break;
      }
    }

    if (imageUrls.length > 0) {
      const primaryUrl = imageUrls[0];
      const bytes = await downloadImage(primaryUrl, item.targetFiles);
      console.log(`Saved primary artwork to targets (${(bytes / 1024).toFixed(1)} KB)`);

      // Save variants
      for (let v = 1; v < imageUrls.length; v++) {
        const varTargets = item.targetFiles.map(p => p.replace(/(\.[a-z]+)$/i, `_var${v}$1`));
        await downloadImage(imageUrls[v], varTargets);
      }
    } else {
      console.warn(`[WARNING] Could not retrieve image URLs for ${item.id} within timeout.`);
    }

    await page.waitForTimeout(1000);
  }

  console.log(`\n===========================================================`);
  console.log(`Gunsmith Weapons & Ammo Generation Finished!`);
  await browser.close();
}

main().catch(console.error);

