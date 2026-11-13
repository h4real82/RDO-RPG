import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

export const DRINK_ITEMS = [
  // --- BOTTLES & CONTAINERS ---
  {
    id: 'bottle_jack_daniels',
    category: 'drinks',
    name: 'bottle_jack_daniels.glb',
    uiThumb: 'apps/client/public/assets/drinks/bottle_jack_daniels.png',
    prompt: 'Square dark amber glass bottle of Jack Daniels Old No. 7 Tennessee Whiskey, iconic black and white vintage ornate label with filigree border, screw cap with black seal, realistic liquid refraction, authentic wild west saloon bar prop, game ready PBR asset'
  },
  {
    id: 'bottle_jim_beam',
    category: 'drinks',
    name: 'bottle_jim_beam.glb',
    uiThumb: 'apps/client/public/assets/drinks/bottle_jim_beam.png',
    prompt: 'Round clear glass bottle of Jim Beam Kentucky Straight Bourbon Whiskey, authentic cream white vintage label with red Jim Beam rosette seal, golden amber bourbon inside, black cap, realistic saloon liquor bottle, high detail PBR textures'
  },
  {
    id: 'bottle_luebzer',
    category: 'drinks',
    name: 'bottle_luebzer.glb',
    uiThumb: 'apps/client/public/assets/drinks/bottle_luebzer.png',
    prompt: 'Vintage 1890s style brown glass beer bottle with authentic blue and gold Luebzer Pils crest label, embossed lettering on amber glass, crimped gold crown cap bottle cap, realistic condensation droplets, western saloon bar beverage'
  },
  {
    id: 'bottle_wikueler',
    category: 'drinks',
    name: 'bottle_wikueler.glb',
    uiThumb: 'apps/client/public/assets/drinks/bottle_wikueler.png',
    prompt: 'Classic European brown glass 0.5L beer bottle, vintage red and gold heraldic Wikueler Pils shield label, golden metallic crown cap sealed on neck, rich amber brown glass, realistic saloon beer prop, game ready 3D model'
  },
  {
    id: 'bottle_heineken',
    category: 'drinks',
    name: 'bottle_heineken.glb',
    uiThumb: 'apps/client/public/assets/drinks/bottle_heineken.png',
    prompt: 'Iconic emerald green glass beer bottle of Heineken Export lager, authentic green banner label with central red five-pointed star, silver and green neck foil with crown cap, realistic glass shader, game asset'
  },
  {
    id: 'bottle_paulaner',
    category: 'drinks',
    name: 'bottle_paulaner.glb',
    uiThumb: 'apps/client/public/assets/drinks/bottle_paulaner.png',
    prompt: 'Traditional Bavarian Paulaner Hefe-Weissbier 0.5L amber beer bottle, circular ornate label with blue-white Bavarian diamond pattern and monk portrait emblem, gold foil bottle neck with crown cap, realistic glassware'
  },
  {
    id: 'bottle_jaegermeister',
    category: 'drinks',
    name: 'bottle_jaegermeister.glb',
    uiThumb: 'apps/client/public/assets/drinks/bottle_jaegermeister.png',
    prompt: 'Distinctive dark green rectangular glass bottle of Jagermeister herbal liqueur, iconic orange-framed label featuring the stag head with glowing Christian cross between antlers, green screw cap, frosted glass look, detailed PBR prop'
  },
  {
    id: 'bottle_schnaps',
    category: 'drinks',
    name: 'bottle_schnaps.glb',
    uiThumb: 'apps/client/public/assets/drinks/bottle_schnaps.png',
    prompt: 'Tall slender clear glass schnapps bottle filled with crystal clear Williams pear brandy, vintage gold and white distiller label showing golden pears, wooden cork stopper with wax seal, authentic saloon liquor bottle'
  },
  {
    id: 'bottle_mezcal',
    category: 'drinks',
    name: 'bottle_mezcal.glb',
    uiThumb: 'apps/client/public/assets/drinks/bottle_mezcal.png',
    prompt: 'Authentic rustic Mexican Mezcal glass bottle with woven palm straw mesh wrapped around base, vintage aged label reading MEZCAL CON GUSANO with agave plant illustration, sealed with cork, clear smoky liquor inside, western cantina prop'
  },
  {
    id: 'bottle_absinth',
    category: 'drinks',
    name: 'bottle_absinth.glb',
    uiThumb: 'apps/client/public/assets/drinks/bottle_absinth.png',
    prompt: 'Victorian 1890s ornate emerald green glass bottle of Absinthe La Fee Verte, vintage Art Nouveau label with green fairy illustration and wormwood leaves, decorative lead foil cap over cork, mysterious herbal elixir, high detail PBR model'
  },
  {
    id: 'canister_bleach',
    category: 'drinks',
    name: 'canister_bleach.glb',
    uiThumb: 'apps/client/public/assets/drinks/canister_bleach.png',
    prompt: 'Rusty dented industrial 5-liter sheet metal jerrycan jug of hardware store bleach, faded hazard label with prominent yellow and black poison skull and crossbones symbol reading DANGER TOXIC CAUSTIC BLEACH, heavy screw spout with rubber seal, wire carrying handle, realistic gritty grunge textures'
  },

  // --- GLASSES & BAR PROPS ---
  {
    id: 'glass_whiskey_tumbler',
    category: 'drinks',
    name: 'glass_whiskey_tumbler.glb',
    uiThumb: 'apps/client/public/assets/drinks/glass_whiskey_tumbler.png',
    prompt: 'Heavy crystal glass old fashioned lowball whiskey tumbler filled with golden bourbon whiskey and square ice cubes, thick weighted glass base with cut diamond pattern, realistic fluid caustics, western saloon table prop'
  },
  {
    id: 'glass_shot_kurze',
    category: 'drinks',
    name: 'glass_shot_kurze.glb',
    uiThumb: 'apps/client/public/assets/drinks/glass_shot_kurze.png',
    prompt: 'Traditional thick-walled heavy bottom glass shot glass for schnapps, filled halfway with amber schnapps, reflections on clear crystal glass, realistic western bar drinkware prop'
  },
  {
    id: 'glass_absinth_flame',
    category: 'drinks',
    name: 'glass_absinth_flame.glb',
    uiThumb: 'apps/client/public/assets/drinks/glass_absinth_flame.png',
    prompt: 'Elegant Victorian footed glass absinthe goblet chalice filled with glowing translucent emerald green absinthe liqueur, with vibrant magical blue and green fire flame dancing on top surface, dramatic atmospheric saloon lighting, 3D game model'
  },
  {
    id: 'bartender_safety_gear',
    category: 'drinks',
    name: 'bartender_safety_gear.glb',
    uiThumb: 'apps/client/public/assets/drinks/bartender_safety_gear.png',
    prompt: 'Pair of heavy-duty industrial dark black chemical protection rubber gloves and vintage steampunk brass protective eye goggles with thick tinted round lenses and leather strap, resting together on a wooden surface, detailed saloon prop'
  }
];

async function main() {
  const browser = await chromium.connectOverCDP('http://localhost:9222');
  const context = browser.contexts()[0];
  const page = context.pages().find(p => p.url().includes('tripo3d.ai')) || context.pages()[0];

  const queued = [];

  for (let i = 0; i < DRINK_ITEMS.length; i++) {
    const item = DRINK_ITEMS[i];
    console.log(`\n======================================================`);
    console.log(`[${i + 1}/${DRINK_ITEMS.length}] Queuing Direct Text-to-3D for: ${item.id}`);

    // Check if textarea is active, else click pen tab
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

    const previousUrl = page.url();
    await genBtn.click();
    
    // Wait for URL to change to the new generation task UUID
    let newUrl = page.url();
    for (let t = 0; t < 15; t++) {
      await page.waitForTimeout(600);
      newUrl = page.url();
      if (newUrl !== previousUrl && newUrl.includes('/generate/')) break;
    }

    console.log(` -> Queued! Task URL: ${newUrl}`);
    queued.push({ id: item.id, name: item.name, category: item.category, uiThumb: item.uiThumb, url: newUrl });

    // Brief delay before next submission
    await page.waitForTimeout(2000);
  }

  console.log('\n======================================================');
  console.log('ALL SALOON DRINKS & PROPS QUEUED FOR 3D GENERATION:');
  console.log(JSON.stringify(queued, null, 2));

  // Save queued items list to disk for export script
  const fs = await import('node:fs');
  fs.writeFileSync('scratch/queued_drinks.json', JSON.stringify(queued, null, 2), 'utf8');
  console.log('Saved scratch/queued_drinks.json');

  await browser.close();
}

main().catch(console.error);

