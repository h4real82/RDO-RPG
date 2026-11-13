import { chromium } from 'playwright';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const root = fileURLToPath(new URL('../', import.meta.url));

// Prompts aus docs/specifications/tripo-asset-generation-catalog.md
export const CATALOG_PROMPTS = [
  {
    category: 'weapons',
    name: 'cattleman_revolver',
    prompt: '1873 Colt Single Action Army Cattleman revolver, 4.75 inch barrel, blued steel cylinder and frame with subtle case-hardened rainbow patina, polished walnut wood grip with brass screw, cocked hammer and detailed trigger mechanism, authentic historical markings, realistic metallic roughness PBR textures, clean low-poly game asset'
  },
  {
    category: 'weapons',
    name: 'winchester_rifle',
    prompt: '1873 Winchester lever-action repeating rifle, polished brass receiver frame, dark oiled American walnut stock and forend, octagonal steel barrel with tubular magazine underneath, curved lever loop and metal crescent buttplate, authentic wild west rifle, game ready 3D asset'
  },
  {
    category: 'horses',
    name: 'mustang_horse',
    prompt: 'Full body sturdy wild American Mustang horse, golden buckskin coat with black mane, tail, and black lower legs, prominent dark dorsal stripe down spine, standing in neutral pose, equipped with a rugged hand-tooled brown leather work saddle, horn saddle, leather saddlebags draped over hips, simple rawhide bridle, authentic wild frontier horse, realistic PBR materials'
  },
  {
    category: 'animals',
    name: 'grizzly_bear',
    prompt: 'Full body massive North American grizzly bear, heavy hump over shoulders, dense dark brown fur with silver-tipped highlights, sturdy paws with curved claws, standing on all fours, powerful wild predator, realistic animal PBR model'
  },
  {
    category: 'vehicles',
    name: 'stagecoach',
    prompt: '1890s Concord passenger stagecoach, classic dark red wooden passenger cabin with black leather curtains, yellow wooden spoke wheels with iron rims, driver and shotgun messenger high bench seat, rear leather boot compartment, rooftop luggage railing, thoroughbrace leather suspension, detailed authentic wild west stagecoach model'
  }
];

async function run() {
  console.log('=== Tripo Web Studio Automation via Chrome DevTools Protocol ===');
  console.log('Verbinde mit Chrome auf http://localhost:9222...');

  let browser;
  try {
    browser = await chromium.connectOverCDP('http://localhost:9222');
  } catch (err) {
    console.error('\nFEHLER beim Verbinden mit Chrome:');
    console.error(err.message);
    console.error('\nBitte sicherstellen, dass Chrome gestartet wurde mit:');
    console.error('chrome.exe --remote-debugging-port=9222');
    process.exit(1);
  }

  const contexts = browser.contexts();
  if (contexts.length === 0) {
    console.error('Keine Browser-Kontexte in Chrome gefunden.');
    process.exit(1);
  }

  const context = contexts[0];
  const pages = context.pages();
  console.log(`Gefundene offene Tabs in Chrome: ${pages.length}`);

  let tripoPage = pages.find(p => p.url().includes('tripo3d.ai'));
  if (tripoPage) {
    console.log(`Tripo3D Tab gefunden: ${tripoPage.url()}`);
    await tripoPage.bringToFront();
  } else {
    console.log('Kein offener Tripo3D Tab gefunden. Öffne https://studio.tripo3d.ai/...');
    tripoPage = await context.newPage();
    await tripoPage.goto('https://studio.tripo3d.ai/app/home', { waitUntil: 'domcontentloaded' });
  }

  await tripoPage.waitForTimeout(3000);

  // Titel und Status prüfen
  const title = await tripoPage.title();
  console.log(`Aktiver Tab: "${title}" (${tripoPage.url()})`);

  // Suche nach Eingabefeld für Prompts
  const inputSelectors = [
    'textarea',
    'input[type="text"]',
    '[contenteditable="true"]',
    '[placeholder*="describe" i]',
    '[placeholder*="prompt" i]',
    '[placeholder*="generate" i]',
    '[placeholder*="create" i]'
  ];

  let promptInput = null;
  for (const sel of inputSelectors) {
    const el = await tripoPage.$(sel);
    if (el && await el.isVisible()) {
      promptInput = el;
      console.log(`Eingabefeld gefunden über Selektor: "${sel}"`);
      break;
    }
  }

  if (!promptInput) {
    console.log('\nHinweis: Das direkte Texteingabefeld wurde auf dieser Seite nicht sofort erkannt.');
    console.log('Mögliche Ursache: Studio befindet sich im Dashboard oder in einem Dialog.');
    console.log('Versuche Navigations-Button "Text to 3D" zu klicken...');
    
    const textTo3dBtn = await tripoPage.$('text=/Text to 3D/i') || await tripoPage.$('text=/Create/i') || await tripoPage.$('button:has-text("Generate")');
    if (textTo3dBtn && await textTo3dBtn.isVisible()) {
      await textTo3dBtn.click();
      await tripoPage.waitForTimeout(2000);
      for (const sel of inputSelectors) {
        const el = await tripoPage.$(sel);
        if (el && await el.isVisible()) {
          promptInput = el;
          console.log(`Eingabefeld nach Klick gefunden: "${sel}"`);
          break;
        }
      }
    }
  }

  // Erstes Modell aus der Liste vorbereiten
  const targetItem = CATALOG_PROMPTS[0];
  console.log(`\nZiel-Modell: ${targetItem.name} (${targetItem.category})`);
  console.log(`Prompt: "${targetItem.prompt.slice(0, 80)}..."`);

  if (promptInput) {
    console.log('Fülle Prompt in Tripo Studio ein...');
    await promptInput.fill(targetItem.prompt);
    await tripoPage.waitForTimeout(1000);

    // Finde den Generate-Button
    const generateBtn = await tripoPage.$('button:has-text("Generate")') || 
                        await tripoPage.$('button:has-text("Create")') ||
                        await tripoPage.$('button[type="submit"]');

    if (generateBtn && await generateBtn.isVisible()) {
      console.log('Klicke auf "Generate" Button...');
      await generateBtn.click();
      console.log('Generierung in Tripo Studio gestartet!');
      console.log('Warte auf Erstellung des 3D-Modells...');
    } else {
      console.log('Sende Enter-Taste im Eingabefeld...');
      await promptInput.press('Enter');
    }
  } else {
    console.log('Konnte Eingabefeld nicht automatisch fokussieren. Bitte Seite im Chrome-Tab prüfen.');
  }

  console.log('\nVerbindung zu Chrome bleibt bestehen.');
}

run().catch(console.error);

