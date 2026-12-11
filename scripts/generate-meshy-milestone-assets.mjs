#!/usr/bin/env node
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname, basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import { optimizeMeshyModel } from './ingest-meshy-assets.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

// Read MESHY_API_KEY from .env
function getMeshyApiKey() {
  if (process.env.MESHY_API_KEY) return process.env.MESHY_API_KEY;
  const envPath = resolve(root, '.env');
  if (existsSync(envPath)) {
    const lines = readFileSync(envPath, 'utf8').split('\n');
    for (const line of lines) {
      const match = line.match(/^MESHY_API_KEY=(.*)$/);
      if (match) return match[1].trim().replace(/^["']|["']$/g, '');
    }
  }
  throw new Error('MESHY_API_KEY not found in environment or .env');
}

export const MILESTONE_ASSETS = [
  // 1. Bau-Team (3 Bauarbeiter)
  {
    slug: 'worker_carpenter',
    name: 'Jack "The Hammer" Zimmermann (Carpenter)',
    category: 'character',
    prompt: '1899 gritty American Western carpenter craftsman, rolled-up work shirt, leather apron with tool loops, leather belt, sturdy work boots, rough hands, t-pose, game ready character',
    polycount: 12000,
    poseMode: 't-pose',
    destDir: 'data/runtime/NPC',
    destFilename: 'worker_carpenter.glb'
  },
  {
    slug: 'worker_foreman',
    name: 'Arthur Vance (Construction Foreman)',
    category: 'character',
    prompt: '1899 Western construction foreman, brown wool vest over striped collared shirt, bowler derby hat, gold pocket watch chain, blueprint rolled in pocket, t-pose, game ready character',
    polycount: 12000,
    poseMode: 't-pose',
    destDir: 'data/runtime/NPC',
    destFilename: 'worker_foreman.glb'
  },
  {
    slug: 'worker_helper',
    name: 'Ned Higgins (Construction Laborer)',
    category: 'character',
    prompt: '1899 young frontier construction laborer helper, rugged denim dungarees overalls, soiled work shirt, cloth cap, heavy leather boots, t-pose, game ready character',
    polycount: 12000,
    poseMode: 't-pose',
    destDir: 'data/runtime/NPC',
    destFilename: 'worker_helper.glb'
  },

  // 2. Polizei-Streife (4 Streifenpolizisten)
  {
    slug: 'police_deputy_01',
    name: 'Deputy Malloy Sr. (Veteran Deputy)',
    category: 'character',
    prompt: '1899 Western town deputy sheriff, shiny silver six-point star badge on dark wool vest, grey handlebar mustache, white shirt, gun belt with leather holster, cattleman cowboy hat, t-pose, game ready',
    polycount: 12000,
    poseMode: 't-pose',
    destDir: 'data/runtime/NPC',
    destFilename: 'police_deputy_01.glb'
  },
  {
    slug: 'police_deputy_02',
    name: 'Deputy Young (Frontier Officer)',
    category: 'character',
    prompt: '1899 young clean-shaven frontier deputy lawman, brass deputy star badge, dark trousers with suspenders, collared work shirt, leather gun holster, slouch cowboy hat, t-pose, game ready',
    polycount: 12000,
    poseMode: 't-pose',
    destDir: 'data/runtime/NPC',
    destFilename: 'police_deputy_02.glb'
  },
  {
    slug: 'police_deputy_03',
    name: 'Deputy Patrol (Patrol Lawman)',
    category: 'character',
    prompt: '1899 rugged patrol lawman, weathered brown canvas duster coat, sheriff star badge, neck bandana, riding boots, wide brim hat, t-pose, game ready',
    polycount: 12000,
    poseMode: 't-pose',
    destDir: 'data/runtime/NPC',
    destFilename: 'police_deputy_03.glb'
  },
  {
    slug: 'police_deputy_04',
    name: 'Deputy Nightwatch (Night Patrol Lawman)',
    category: 'character',
    prompt: '1899 grizzled night watch deputy sheriff, heavy dark overcoat, brass star badge, trimmed beard, high leather boots, black hat, t-pose, game ready',
    polycount: 12000,
    poseMode: 't-pose',
    destDir: 'data/runtime/NPC',
    destFilename: 'police_deputy_04.glb'
  },

  // 3. Leichenentsorger (Undertaker)
  {
    slug: 'undertaker_silas',
    name: 'Silas Graves (Undertaker / Corpse Disposal)',
    category: 'character',
    prompt: '1899 Victorian Western undertaker mortician, formal black frock coat, black vest and dark necktie, sombre pale face, black top hat, dark trousers, t-pose, game ready character',
    polycount: 12000,
    poseMode: 't-pose',
    destDir: 'data/runtime/NPC',
    destFilename: 'undertaker_silas.glb'
  },

  // 4. Lieferwagen (Western Delivery Wagon)
  {
    slug: 'vehicle_delivery_wagon_1899',
    name: '1899 Western Delivery Freight Wagon',
    category: 'vehicle',
    prompt: 'Historical 1899 wooden freight box delivery wagon, heavy wooden spoke wheels, front elevated bench seat for driver, wooden sideboards with rear tailgate, weathered pine wood planks with cast iron hardware, game ready vehicle prop',
    polycount: 8000,
    poseMode: undefined,
    destDir: 'data/runtime/vehicles',
    destFilename: 'vehicle_delivery_wagon_1899.glb'
  },

  // 5. Ablade-Props & Shop-Frachtsets
  {
    slug: 'prop_cargo_crate_wood',
    name: 'Stackable Western Cargo Crate',
    category: 'prop',
    prompt: '1899 Western wooden cargo freight crate, weathered pine planks, iron corner brackets, stencil branding, game ready asset',
    polycount: 2500,
    poseMode: undefined,
    destDir: 'data/runtime/interiors/props',
    destFilename: 'prop_cargo_crate_wood.glb'
  },
  {
    slug: 'prop_cargo_barrel_whiskey',
    name: 'Oak Whiskey Delivery Barrel',
    category: 'prop',
    prompt: 'Historical 1899 aged oak whiskey barrel, weathered wood staves, black rusted iron hoops, distillery stamp on top lid, game ready prop',
    polycount: 2500,
    poseMode: undefined,
    destDir: 'data/runtime/interiors/props',
    destFilename: 'prop_cargo_barrel_whiskey.glb'
  },
  {
    slug: 'prop_cargo_sack_flour',
    name: 'Burlap Flour & Grain Sacks',
    category: 'prop',
    prompt: 'Stack of rustic 1899 jute burlap grain sacks, tied with hemp rope, stenciled milling brand, realistic wrinkled fabric folds, game ready prop',
    polycount: 2500,
    poseMode: undefined,
    destDir: 'data/runtime/interiors/props',
    destFilename: 'prop_cargo_sack_flour.glb'
  },
  {
    slug: 'prop_cargo_parcel_medicine',
    name: 'Doctor Apothecary Medicine Parcels',
    category: 'prop',
    prompt: 'Historical 1899 Victorian apothecary medicine supply crate with packaged glass medicine parcels, tied string, vintage pharmacy label, game ready',
    polycount: 3000,
    poseMode: undefined,
    destDir: 'data/runtime/interiors/props',
    destFilename: 'prop_cargo_parcel_medicine.glb'
  },
  {
    slug: 'prop_cargo_crate_contraband',
    name: 'Black Market Contraband Chest',
    category: 'prop',
    prompt: 'Dark suspicious 1899 smuggler contraband chest, reinforced black iron straps, heavy padlock, scratched dark stained oak wood, game ready',
    polycount: 3500,
    poseMode: undefined,
    destDir: 'data/runtime/interiors/props',
    destFilename: 'prop_cargo_crate_contraband.glb'
  }
];

async function callMeshyApi(endpoint, body, apiKey) {
  const res = await fetch(`https://api.meshy.ai${endpoint}`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Meshy API error (${res.status}): ${text}`);
  }
  return res.json();
}

async function pollMeshyTask(taskId, apiKey, intervalMs = 6000, timeoutMs = 300000) {
  const startTime = Date.now();
  console.log(`Polling task ${taskId}...`);
  while (Date.now() - startTime < timeoutMs) {
    const res = await fetch(`https://api.meshy.ai/openapi/v2/text-to-3d/${taskId}`, {
      headers: { 'Authorization': `Bearer ${apiKey}` }
    });
    if (!res.ok) {
      throw new Error(`Failed to check task status (${res.status}): ${await res.text()}`);
    }
    const data = await res.json();
    const progress = data.progress ?? 0;
    const status = data.status;
    console.log(`Task ${taskId}: [${status}] ${progress}%`);

    if (status === 'SUCCEEDED') {
      return data;
    }
    if (status === 'FAILED' || status === 'EXPIRED') {
      throw new Error(`Task ${taskId} failed with status: ${status} - ${data.task_error?.message}`);
    }
    await new Promise(r => setTimeout(r, intervalMs));
  }
  throw new Error(`Task ${taskId} timed out after ${timeoutMs / 1000}s`);
}

async function downloadBinary(url, destPath) {
  await mkdir(dirname(destPath), { recursive: true });
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed (${res.status}): ${url}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(destPath, buf);
  return buf;
}

export async function processAsset(assetDef, options = {}) {
  const { dryRun = false, force = false } = options;
  const apiKey = getMeshyApiKey();
  const rawDir = resolve(root, 'data/raw/meshy/milestone-new-game', assetDef.slug);
  const rawGlbPath = resolve(rawDir, `${assetDef.slug}_raw.glb`);
  const finalDestPath = resolve(root, assetDef.destDir, assetDef.destFilename);
  const provenancePath = resolve(dirname(finalDestPath), `${assetDef.slug}.provenance.json`);

  console.log(`\n======================================================`);
  console.log(`Processing: ${assetDef.name} (${assetDef.slug})`);
  console.log(`Destination: ${finalDestPath}`);

  if (existsSync(finalDestPath) && !force) {
    console.log(`✓ Asset already exists in runtime: ${finalDestPath}. Skipping.`);
    return { status: 'skipped', path: finalDestPath };
  }

  if (dryRun) {
    console.log(`[DRY-RUN] Would generate via Meshy API with prompt: "${assetDef.prompt}"`);
    return { status: 'dry-run' };
  }

  let glbUrl = null;
  let taskId = null;

  // 1. Submit Generation
  const requestPayload = {
    mode: 'preview',
    prompt: assetDef.prompt,
    ai_model: 'meshy-t2.5',
    model_type: 'smart-topology',
    target_polycount: assetDef.polycount,
    target_formats: ['glb']
  };
  if (assetDef.poseMode) {
    requestPayload.pose_mode = assetDef.poseMode;
  }

  console.log(`Submitting text-to-3d task...`);
  const taskRes = await callMeshyApi('/openapi/v2/text-to-3d', requestPayload, apiKey);
  taskId = taskRes.result;
  console.log(`Created Task ID: ${taskId}`);

  // 2. Poll for completion
  const taskData = await pollMeshyTask(taskId, apiKey);
  glbUrl = taskData.model_urls?.glb;
  if (!glbUrl) {
    throw new Error(`Task completed but no GLB url found: ${JSON.stringify(taskData)}`);
  }

  // 3. Download to raw storage (Lifecycle Separation)
  console.log(`Downloading raw asset to ${rawGlbPath}...`);
  const rawBytes = await downloadBinary(glbUrl, rawGlbPath);
  const sha256 = crypto.createHash('sha256').update(rawBytes).digest('hex');

  // 4. Optimize model for runtime
  console.log(`Optimizing model with meshoptimizer & sharp...`);
  await optimizeMeshyModel(rawGlbPath, finalDestPath, { maxTexSize: 2048 });

  // 5. Generate provenance.json adhering to Monorepo Governance
  const provenance = {
    title: assetDef.name,
    author: 'Meshy.ai AI 3D Generation Pipeline (Smart Topology meshy-t2.5)',
    source: `https://app.meshy.ai/workspace/task/${taskId}`,
    taskId,
    license: 'Proprietary Commercial Game Asset (RDO-RPG)',
    createdAt: new Date().toISOString(),
    rawPath: rawGlbPath.replace(root, '').replace(/\\/g, '/'),
    runtimePath: finalDestPath.replace(root, '').replace(/\\/g, '/'),
    sha256,
    polycount: assetDef.polycount,
    category: assetDef.category,
    qualityStatus: 'optimized-production'
  };
  await writeFile(provenancePath, JSON.stringify(provenance, null, 2));
  console.log(`✓ Wrote provenance manifest: ${provenancePath}`);

  return { status: 'success', path: finalDestPath, taskId };
}

// CLI runner
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const isDryRun = args.includes('--dry-run');
  const isForce = args.includes('--force');
  const singleSlug = args.find(a => a.startsWith('--asset='))?.split('=')[1];

  async function main() {
    console.log(`Starting Meshy Milestone Asset Generator (New Game SSOT)...`);
    const targets = singleSlug
      ? MILESTONE_ASSETS.filter(a => a.slug === singleSlug)
      : MILESTONE_ASSETS;

    if (targets.length === 0) {
      console.error(`No assets found matching slug: ${singleSlug}`);
      process.exit(1);
    }

    console.log(`Found ${targets.length} assets to process.`);
    for (const asset of targets) {
      try {
        await processAsset(asset, { dryRun: isDryRun, force: isForce });
      } catch (err) {
        console.error(`Failed to process ${asset.slug}:`, err);
      }
    }
    console.log(`\nAll asset processing finished!`);
  }

  main().catch(err => {
    console.error('Fatal generator error:', err);
    process.exit(1);
  });
}
