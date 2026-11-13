import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import { execSync } from 'node:child_process';
import { generate3DModel } from './generate-single-model.mjs';

const playwrightPath = pathToFileURL(resolve('node_modules/playwright/index.mjs')).href;
const { chromium } = await import(playwrightPath);

const MODELS = [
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

async function main() {
  console.log(`Starting Batch 3D Modeling Queue (${MODELS.length} items)...`);
  const browser = await chromium.connectOverCDP('http://localhost:9222');

  for (let i = 0; i < MODELS.length; i++) {
    const item = MODELS[i];
    console.log(`\n================================================================`);
    console.log(`[QUEUE ${i + 1}/${MODELS.length}] ${item.name} (${item.id})`);

    try {
      await generate3DModel(browser, item);
      console.log(`[SUCCESS] Completed 3D Model: ${item.name}`);
    } catch (err) {
      console.error(`[ERROR] Failed to generate 3D model for ${item.id}:`, err.message);
    }
  }

  await browser.close();
  console.log(`\nAll models processed. Running monorepo build gate...`);
  execSync('npx pnpm -r build', { stdio: 'inherit' });
  console.log('Build gate passed successfully!');
}

main().catch(console.error);
