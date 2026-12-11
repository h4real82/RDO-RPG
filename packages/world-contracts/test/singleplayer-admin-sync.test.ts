import { describe, expect, it } from 'vitest';
import { checkSync, extractSingleplayerCatalog } from '../../../scripts/sync-singleplayer-admin-catalog.mjs';

describe('Singleplayer World to Admin Tool Catalog Synchronization (SSOT Gate)', () => {
  it('extracts canonical singleplayer buildings, fixtures, NPCs, and actions', async () => {
    const catalog = await extractSingleplayerCatalog();
    expect(catalog.buildings.length).toBeGreaterThanOrEqual(30);
    expect(catalog.allFixtures.length).toBeGreaterThanOrEqual(100);
    expect(catalog.allNpcSpawns.length).toBeGreaterThanOrEqual(5);
    expect(catalog.allActions.length).toBeGreaterThanOrEqual(20);
  });

  it('ensures no fixture or key NPC from singleplayer is missing in admin catalog mappings', async () => {
    const result = await checkSync();
    expect(result.issues).toEqual([]);
    expect(result.success).toBe(true);
    expect(result.stats.fixturesCount).toBeGreaterThan(150);
  });
});
