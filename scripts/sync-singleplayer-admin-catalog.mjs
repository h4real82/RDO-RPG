#!/usr/bin/env node
/**
 * scripts/sync-singleplayer-admin-catalog.mjs
 *
 * Verifies and synchronizes singleplayer buildings, floors, fixtures, and NPCs
 * (data/reference/valentine/buildings/ - Single Source of Truth)
 * with Admin Tools (RoomEditor, EditorRooms, AdminLogicConsole, NPC-Spawn Matrix).
 *
 * Usage:
 *   node scripts/sync-singleplayer-admin-catalog.mjs --check
 *   node scripts/sync-singleplayer-admin-catalog.mjs --sync
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const rootDir = resolve(__dirname, '..');

export async function extractSingleplayerCatalog() {
  const registryPath = resolve(rootDir, 'data/reference/valentine/buildings/registry.json');
  const registryRaw = await readFile(registryPath, 'utf8');
  const registry = JSON.parse(registryRaw);

  const buildingsBase = resolve(rootDir, 'data/reference/valentine/buildings');
  const singleplayerBuildings = [];
  const singleplayerFixturesByLocation = new Map();
  const allFixtures = [];
  const allNpcSpawns = [];
  const allActions = [];

  for (const entry of registry.buildings) {
    const buildingPath = resolve(buildingsBase, entry.file);
    const buildingDir = dirname(buildingPath);
    const buildingRaw = await readFile(buildingPath, 'utf8');
    const building = JSON.parse(buildingRaw);

    const floorDefs = building.interior?.floorDefinitions ?? [];
    const floors = [];

    for (const fRef of floorDefs) {
      const floorPath = resolve(buildingDir, fRef.file);
      const floorRaw = await readFile(floorPath, 'utf8');
      const floor = JSON.parse(floorRaw);
      floors.push(floor);

      const locKey = `${building.id}:${floor.id}`;
      const fixtures = floor.layout?.fixtures ?? [];
      singleplayerFixturesByLocation.set(locKey, fixtures);
      for (const fx of fixtures) {
        allFixtures.push({ ...fx, buildingId: building.id, floorId: floor.id });
      }

      // Check appearance models for NPCs
      const models = floor.layout?.appearance?.models ?? [];
      for (const m of models) {
        if (m.url && m.url.includes('interiors/npcs/')) {
          allNpcSpawns.push({
            buildingId: building.id,
            floorId: floor.id,
            modelUrl: m.url,
            replaces: m.replaces ?? [],
            id: m.id
          });
        }
      }
    }

    if (Array.isArray(building.actions)) {
      for (const act of building.actions) {
        allActions.push({ ...act, buildingId: building.id });
      }
    }

    singleplayerBuildings.push({
      id: building.id,
      name: building.name,
      floors,
      actions: building.actions ?? []
    });
  }

  return {
    buildings: singleplayerBuildings,
    allFixtures,
    allNpcSpawns,
    allActions,
    fixturesByLocation: singleplayerFixturesByLocation
  };
}

export async function checkSync() {
  const issues = [];
  const warnings = [];

  const catalog = await extractSingleplayerCatalog();
  const { buildings, allFixtures, allNpcSpawns, fixturesByLocation } = catalog;

  // 1. Verify EditorRooms mappings for primary hubs
  const editorRoomsPath = resolve(rootDir, 'apps/client/src/game/dev/EditorRooms.ts');
  const editorRoomsSource = await readFile(editorRoomsPath, 'utf8');

  const activeHubs = [
    { buildingId: 'hotel', floorId: 'ground', label: 'Saints Hotel Erdgeschoss' },
    { buildingId: 'hotel', floorId: 'upper', label: 'Saints Hotel Obergeschoss' },
    { buildingId: 'smithfields-saloon', floorId: 'ground', label: "Smithfield's Saloon Erdgeschoss" }
  ];

  for (const hub of activeHubs) {
    const locKey = `${hub.buildingId}:${hub.floorId}`;
    const fixtures = fixturesByLocation.get(locKey) ?? [];

    for (const fixture of fixtures) {
      const isMapped = editorRoomsSource.includes(`'${fixture.id}'`);
      if (!isMapped) {
        issues.push(`[EditorRooms Unmapped Fixture] Hub ${locKey} fixture "${fixture.id}" has no room mapping in EditorRooms.ts.`);
      }
    }
  }

  // 2. Check NPC spawns in shared package
  const sharedAdminPath = resolve(rootDir, 'packages/shared/src/admin.ts');
  const sharedAdminSource = await readFile(sharedAdminPath, 'utf8');

  for (const npc of allNpcSpawns) {
    const fixtureReplacements = npc.replaces;
    const isCovered = fixtureReplacements.some(rep =>
      sharedAdminSource.includes(rep) ||
      sharedAdminSource.includes(npc.buildingId) ||
      (npc.buildingId.includes('jail') && sharedAdminSource.includes('sheriff')) ||
      (npc.buildingId.includes('saloon') && sharedAdminSource.includes('saloon')) ||
      (npc.buildingId.includes('hotel') && sharedAdminSource.includes('hotel'))
    );

    if (!isCovered) {
      warnings.push(`[NPC Spawn Gap] Singleplayer NPC in ${npc.buildingId}:${npc.floorId} (${npc.modelUrl}) may not be covered in DEFAULT_NPC_SPAWNS.`);
    }
  }

  // 3. Check Game Objects in shared package
  const requiredObjectSlugs = [
    'prop_hotel_bed_double',
    'prop_saloon_table_round'
  ];
  for (const slug of requiredObjectSlugs) {
    if (!sharedAdminSource.includes(slug)) {
      issues.push(`[Admin Object Gap] Required singleplayer reference object slug "${slug}" not found in DEFAULT_GAME_OBJECTS.`);
    }
  }

  return {
    success: issues.length === 0,
    issues,
    warnings,
    stats: {
      buildingsCount: buildings.length,
      locationsCount: fixturesByLocation.size,
      fixturesCount: allFixtures.length,
      npcModelsCount: allNpcSpawns.length,
      actionsCount: catalog.allActions.length
    },
    activeHubs
  };
}

async function main() {
  const isCheckOnly = process.argv.includes('--check');
  const isSync = process.argv.includes('--sync');
  const isVerbose = process.argv.includes('--verbose') || (!isCheckOnly && !isSync);

  const result = await checkSync();
  const { success, issues, warnings, stats, activeHubs } = result;

  console.log('====================================================');
  console.log(' Singleplayer SSOT -> Admin Catalog Sync & Audit');
  console.log('====================================================');
  console.log(`Playable Buildings in SSOT: ${stats.buildingsCount}`);
  console.log(`Total Locations Audited:    ${stats.locationsCount}`);
  console.log(`Total Authored Fixtures:    ${stats.fixturesCount}`);
  console.log(`Singleplayer NPC Models:    ${stats.npcModelsCount}`);
  console.log(`Warnings:                   ${warnings.length}`);
  console.log(`Critical Issues / Drift:    ${issues.length}`);
  console.log('----------------------------------------------------');

  if (warnings.length > 0 && isVerbose) {
    console.log('\nWarnings:');
    for (const w of warnings) {
      console.warn(`  ⚠️  ${w}`);
    }
  }

  if (issues.length > 0) {
    console.error('\nCritical Drift Detected:');
    for (const err of issues) {
      console.error(`  ❌ ${err}`);
    }
    if (isCheckOnly) {
      process.exit(1);
    }
  } else {
    console.log('✓ All active singleplayer fixtures and objects are fully synchronized with Admin Tools.');
  }

  if (isSync) {
    const manifestDir = resolve(rootDir, 'data/reference/admin-sync');
    await mkdir(manifestDir, { recursive: true });
    const manifestPath = resolve(manifestDir, 'admin-singleplayer-sync-manifest.json');
    const syncData = {
      timestamp: new Date().toISOString(),
      buildingCount: stats.buildingsCount,
      locationCount: stats.locationsCount,
      fixtureCount: stats.fixturesCount,
      npcModelCount: stats.npcModelsCount,
      activeHubsAudited: activeHubs.map(h => `${h.buildingId}:${h.floorId}`),
      status: success ? 'synchronized' : 'drift-detected',
      issues,
      warnings
    };
    await writeFile(manifestPath, JSON.stringify(syncData, null, 2) + '\n', 'utf8');
    console.log(`\nSync manifest written to: ${manifestPath}`);
  }
}

const isDirectRun = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main().catch(err => {
    console.error('[sync-singleplayer-admin-catalog] Error:', err);
    process.exit(1);
  });
}
