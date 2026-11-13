import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

const remainingItems = [
  {
    id: 'semi_auto_pistol',
    category: 'weapons',
    name: 'semi_auto_pistol.glb',
    prompt: '1896 Mauser C96 broomhandle semi-automatic pistol with 10-round box magazine in front of trigger guard, blued steel frame, ribbed wooden handle, historical firearm, game-ready 3D model'
  },
  {
    id: 'carcano_rifle',
    category: 'weapons',
    name: 'carcano_rifle.glb',
    prompt: '1891 Carcano bolt-action military rifle with mounted brass long-range sniper scope, slender walnut stock, steel receiver, leather sling, realistic 3D sniper rifle model'
  },
  {
    id: 'sniper_rifle',
    category: 'weapons',
    name: 'sniper_rifle.glb',
    prompt: '1880s Remington Rolling Block long range sniper rifle with brass telescopic optic sight, heavy octagonal steel barrel, polished American walnut stock, authentic 3D weapon asset'
  },
  {
    id: 'shotgun',
    category: 'weapons',
    name: 'shotgun.glb',
    prompt: '1880s side-by-side double barrel coach shotgun, blued twin barrels, exposed dual hammers, checkered walnut stock, engraved boxlock, wild west 12 gauge shotgun, 3D game model'
  },
  {
    id: 'repeater_rifle',
    category: 'weapons',
    name: 'repeater_rifle.glb',
    prompt: '1873 Winchester lever action repeating rifle, brass receiver, American walnut stock and forearm, octagonal steel barrel with full-length tubular magazine, realistic 3D rifle model'
  },
  {
    id: 'hunting_bow',
    category: 'weapons',
    name: 'hunting_bow.glb',
    prompt: 'Traditional wild west wooden Osage orange recurve hunting bow with wrapped leather handle and braided bowstring, accompanied by feather-fletched hunting arrows, realistic 3D game asset'
  },
  {
    id: 'ammo_revolver',
    category: 'ammo',
    name: 'ammo_revolver.glb',
    prompt: 'Vintage 1890s cardboard ammunition box of .45 Colt revolver cartridges with authentic antique western label, accompanied by several brass bullets standing next to it, realistic 3D game prop'
  },
  {
    id: 'ammo_pistol',
    category: 'ammo',
    name: 'ammo_pistol.glb',
    prompt: 'Vintage 1890s tinplate ammo box for pistol cartridges with lithographed retro typography, brass bullets in stripper clip, historical ammunition prop, realistic 3D game asset'
  },
  {
    id: 'ammo_repeater',
    category: 'ammo',
    name: 'ammo_repeater.glb',
    prompt: '1890s yellow cardboard ammo box of Winchester .44-40 repeater rifle cartridges, brass bullet casings with lead tips displayed outside, realistic 3D game asset'
  },
  {
    id: 'ammo_sniper',
    category: 'ammo',
    name: 'ammo_sniper.glb',
    prompt: 'Vintage wooden ammo box containing heavy brass .45-70 high-velocity sniper rifle cartridges with sharp aerodynamic lead bullets, realistic 3D prop'
  },
  {
    id: 'ammo_shotgun',
    category: 'ammo',
    name: 'ammo_shotgun.glb',
    prompt: 'Vintage 1890s wooden crate with red paper 12-gauge shotgun shells, brass heads and lead buckshot, authentic wild west ammunition, realistic 3D game prop'
  },
  {
    id: 'ammo_arrows',
    category: 'ammo',
    name: 'ammo_arrows.glb',
    prompt: 'Tooled buckskin leather arrow quiver filled with wooden hunting arrows, authentic wild turkey feather fletching and steel bodkin points, realistic 3D game asset'
  }
];

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  const queued = [
    { id: 'navy_revolver', url: 'https://studio.tripo3d.ai/de/workspace/generate/9da144b7-9170-448a-87c4-b4dbb5a4de45' },
    { id: 'cattleman_revolver', url: 'https://studio.tripo3d.ai/de/workspace/generate/9bfe88bf-9217-4da8-a9e0-004802f1adeb' }
  ];

  for (let i = 0; i < remainingItems.length; i++) {
    const item = remainingItems[i];
    console.log(`\n[${i + 1}/${remainingItems.length}] Queuing Text-to-3D for: ${item.id} ...`);

    let textarea = await page.$('textarea');
    if (!textarea) {
      const penBtn = await page.$('button:has(div.i-tripo\\:pen), div.i-tripo\\:pen');
      if (penBtn) {
        await penBtn.click();
        await page.waitForTimeout(600);
        textarea = await page.$('textarea');
      }
    }

    if (!textarea) throw new Error('Textarea could not be found');

    await textarea.fill(item.prompt);
    await page.waitForTimeout(400);

    const genBtn = await page.$('button.animate-button:has-text("Generieren")');
    if (!genBtn) throw new Error('Generate button not found');

    await genBtn.click();
    await page.waitForTimeout(3000);

    const newUrl = page.url();
    console.log(` -> Queued! New task URL: ${newUrl}`);
    queued.push({ id: item.id, url: newUrl });
  }

  console.log('\n=============================================');
  console.log('ALL WEAPONS & AMMO QUEUED FOR 3D GENERATION:');
  console.log(JSON.stringify(queued, null, 2));

  await browser.close();
}

main().catch(console.error);

