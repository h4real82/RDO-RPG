// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  AdminAssetManager,
  mountAssetManager
} from './AdminAssetManager';
import { DEFAULT_ADMIN_ASSETS, type AdminAssetRecord } from '@rdo-rpg/shared';

describe('AdminAssetManager (H4R-247 Graphical Object & PBR Hub)', () => {
  const vehicle: AdminAssetRecord = { ...DEFAULT_ADMIN_ASSETS[0], id: 'test-vehicle', slug: 'test-vehicle', category: 'vehicles_mounts' };
  const fixtures = [...DEFAULT_ADMIN_ASSETS.filter(asset => !asset.id.startsWith('V_GEN_')), vehicle];
  let container: HTMLElement;
  let manager: AdminAssetManager;

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 404 })));
    container = document.createElement('div');
    document.body.appendChild(container);
  });

  afterEach(() => {
    manager?.dispose();
    container.remove();
    vi.unstubAllGlobals();
  });

  describe('Initialization & Deep-Link Preselection', () => {
    it('initializes with default assets and selects the first asset if none specified', () => {
      manager = mountAssetManager(container);
      const assets = manager.getAssets();
      expect(assets.length).toBeGreaterThanOrEqual(DEFAULT_ADMIN_ASSETS.length);

      const selected = manager.getSelectedAsset();
      expect(selected).not.toBeNull();
      expect(selected?.id).toBe(assets[0].id);

      // DOM contains title and badge
      expect(container.innerHTML).toContain('TOOL-AST-01');
      expect(container.innerHTML).toContain('Asset-Manager');
    });

    it('preselects and highlights referenced assetId from deep-link', () => {
      manager = mountAssetManager(container, {
        initialAssets: fixtures, initialAssetId: 'prop_hotel_bed_double'
      });

      const selected = manager.getSelectedAsset();
      expect(selected).not.toBeNull();
      expect(selected?.slug).toBe('prop_hotel_bed_double');

      // Inspector displays selected asset details
      expect(container.innerHTML).toContain('Deluxe Doppelbett Saints Hotel');
      expect(container.innerHTML).toContain('prop_hotel_bed_double');
      expect(container.innerHTML).toContain('DETAIL INSPEKTOR');

      // Row in table is marked as selected
      const row = container.querySelector('.rdo-asset-row.selected');
      expect(row).not.toBeNull();
      expect(row?.getAttribute('data-asset-id')).toBe(selected?.id);
    });

    it('supports selecting another asset by slug or id dynamically', () => {
      manager = mountAssetManager(container, { initialAssets: fixtures });
      manager.selectAsset('npc_sheriff_malloy');

      const selected = manager.getSelectedAsset();
      expect(selected?.slug).toBe('npc_sheriff_malloy');
      expect(selected?.name).toBe('Sheriff Curtis Malloy');
      expect(container.innerHTML).toContain('Sheriff Curtis Malloy');
    });
  });

  describe('Categories & Filtering', () => {
    beforeEach(() => {
      manager = mountAssetManager(container, { initialAssets: fixtures });
    });

    it('filters assets by category "furniture_rooms"', () => {
      manager.setCategory('furniture_rooms');
      const filtered = manager.getFilteredAssets();

      expect(filtered.length).toBeGreaterThan(0);
      for (const item of filtered) {
        expect(['furniture_rooms', 'furniture', 'fixture']).toContain(item.category);
      }
      expect(filtered.some(a => a.slug === 'prop_hotel_bed_double')).toBe(true);
      expect(filtered.some(a => a.id === vehicle?.id)).toBe(false);
    });

    it('filters assets by category "vehicles_mounts"', () => {
      manager.setCategory('vehicles_mounts');
      const filtered = manager.getFilteredAssets();

      expect(filtered.length).toBeGreaterThan(0);
      expect(filtered.every(a => a.category === 'vehicles_mounts' || a.category === 'vehicle')).toBe(true);
      expect(filtered.some(a => a.id === vehicle?.id)).toBe(true);
      expect(filtered.some(a => a.slug === 'prop_hotel_bed_double')).toBe(false);
    });

    it('filters assets by category "fauna_npcs"', () => {
      manager.setCategory('fauna_npcs');
      const filtered = manager.getFilteredAssets();

      expect(filtered.length).toBeGreaterThan(0);
      expect(filtered.some(a => a.slug === 'npc_sheriff_malloy')).toBe(true);
    });

    it('filters assets by category "textures_materials"', () => {
      manager.setCategory('textures_materials');
      const filtered = manager.getFilteredAssets();

      expect(filtered.length).toBeGreaterThan(0);
      expect(filtered.some(a => a.slug === 'tex_hotel_wood_parquet')).toBe(true);
      expect(filtered.some(a => a.slug === 'tex_saloon_wallpaper_vintage')).toBe(true);
    });

    it('performs case-insensitive full-text search across slug, name, and tags', () => {
      manager.setSearchQuery('whiskey');
      const filtered = manager.getFilteredAssets();

      expect(filtered.length).toBeGreaterThan(0);
      expect(filtered.every(a =>
        a.slug.includes('whiskey') ||
        a.name.toLowerCase().includes('whiskey') ||
        a.tags.some(t => t.includes('whiskey'))
      )).toBe(true);
    });

    it('filters assets by status (active, in_review, draft, deprecated)', () => {
      manager.setStatusFilter('in_review');
      const filtered = manager.getFilteredAssets();

      expect(filtered.length).toBeGreaterThan(0);
      expect(filtered.every(a => a.status === 'in_review')).toBe(true);
      expect(filtered.some(a => a.slug === 'prop_whirlpool_square')).toBe(true);
    });

    it('filters assets by LOD class (high, med, low, slod)', () => {
      manager.setLodFilter('med');
      const filtered = manager.getFilteredAssets();

      expect(filtered.length).toBeGreaterThan(0);
      expect(filtered.every(a => a.lodClass === 'med')).toBe(true);
    });
  });

  describe('Detail View & PBR Channel Inspection', () => {
    beforeEach(() => {
      manager = mountAssetManager(container, {
        initialAssets: fixtures, initialAssetId: 'prop_hotel_bed_double'
      });
    });

    it('renders comprehensive geometry metrics and bounding box in detail view', () => {
      const selected = manager.getSelectedAsset()!;
      expect(selected).not.toBeNull();

      expect(container.innerHTML).toContain('4.280 Polys');
      expect(container.innerHTML).toContain('2.140 Verts');
      expect(container.innerHTML).toContain('2.00m × 1.20m × 2.20m');
      expect(container.innerHTML).toContain('5.28 m³');
    });

    it('displays PBR channel map slots and paths', () => {
      expect(container.innerHTML).toContain('Albedo / Base');
      expect(container.innerHTML).toContain('/textures/interiors/wood_planks.png');
      expect(container.innerHTML).toContain('Normal Map');
      expect(container.innerHTML).toContain('Roughness');
    });

    it('displays gameplay and behavior properties', () => {
      expect(container.innerHTML).toContain('Gameplay- &amp; Verhaltensmuster');
      expect(container.innerHTML).toContain('interactable:');
      expect(container.innerHTML).toContain('soundMaterial:');
      expect(container.innerHTML).toContain('wood');
    });

    it('switches preview channel and updates channel badge', () => {
      manager.setActiveChannel('wireframe');
      expect(container.querySelector('.rdo-channel-badge')?.textContent).toBe('WIREFRAME');
      expect(container.querySelector('.channel-wireframe')).not.toBeNull();

      manager.setActiveChannel('normal');
      expect(container.querySelector('.rdo-channel-badge')?.textContent).toBe('NORMAL');
    });
  });

  describe('Multi-Select & Group Comparison View', () => {
    beforeEach(() => {
      manager = mountAssetManager(container, { initialAssets: fixtures });
    });

    it('allows toggling items for comparison and updates counter', () => {
      const assets = manager.getAssets();
      expect(manager.getComparisonAssets().length).toBe(0);

      manager.toggleComparison(assets[0].id, true);
      manager.toggleComparison(assets[1].id, true);

      expect(manager.getComparisonAssets().length).toBe(2);
      expect(container.innerHTML).toContain('Vergleich (2)');
    });

    it('renders side-by-side comparison view comparing key attributes', () => {
      const assets = manager.getAssets();
      manager.toggleComparison(assets[0].id, true); // Bed
      manager.toggleComparison(assets[1].id, true); // Table
      manager.setViewMode('comparison');

      expect(container.innerHTML).toContain('Gruppenvergleich (2 Assets)');
      expect(container.innerHTML).toContain('rdo-comparison-table');

      // Table compares names and slugs
      expect(container.innerHTML).toContain(assets[0].name);
      expect(container.innerHTML).toContain(assets[1].name);

      // Compares dimensions & volume
      expect(container.innerHTML).toContain('Abmessungen &amp; Volumen');

      // Compares polycount & vertex count
      expect(container.innerHTML).toContain('Polygon- &amp; Vertex-Count');

      // Compares PBR map slots
      expect(container.innerHTML).toContain('PBR-Karten (Albedo/Normal/Rough/Metal/AO)');

      // Compares gameplay traits
      expect(container.innerHTML).toContain('Gameplay &amp; Physik');
    });

    it('removes item from comparison and allows clearing comparison', () => {
      const assets = manager.getAssets();
      manager.toggleComparison(assets[0].id, true);
      manager.toggleComparison(assets[1].id, true);
      expect(manager.getComparisonAssets().length).toBe(2);

      manager.toggleComparison(assets[0].id, false);
      expect(manager.getComparisonAssets().length).toBe(1);

      manager.clearComparison();
      expect(manager.getComparisonAssets().length).toBe(0);
    });
  });

  describe('CRUD Operations & Tagging', () => {
    beforeEach(() => {
      manager = mountAssetManager(container, { initialAssets: fixtures });
    });

    it('creates a new asset and adds it to the catalog', async () => {
      const initialCount = manager.getAssets().length;
      const created = await manager.createAsset({
        slug: 'prop_custom_saloon_lamp',
        name: 'Messing-Öllampe Saloon',
        category: 'props_world',
        lodClass: 'high',
        polyCount: 450,
        vertexCount: 220,
        fileSizeBytes: 180000,
        tags: ['saloon', 'lighting', 'brass']
      });

      expect(created.slug).toBe('prop_custom_saloon_lamp');
      expect(created.name).toBe('Messing-Öllampe Saloon');
      expect(manager.getAssets().length).toBe(initialCount + 1);

      const selected = manager.getSelectedAsset();
      expect(selected?.slug).toBe('prop_custom_saloon_lamp');
      expect(container.innerHTML).toContain('Messing-Öllampe Saloon');
    });

    it('updates an existing asset', async () => {
      const asset = manager.getAssets()[0];
      const updated = await manager.updateAsset(asset.id, {
        name: 'Renamed Test Furniture',
        status: 'in_review'
      });

      expect(updated.name).toBe('Renamed Test Furniture');
      expect(updated.status).toBe('in_review');
      expect(container.innerHTML).toContain('Renamed Test Furniture');
    });

    it('adds and removes tags on an asset', async () => {
      const asset = manager.getAssets()[0];
      const initialTagsCount = asset.tags.length;

      await manager.addTag(asset.id, 'brand_new_tag');
      const afterAdd = manager.getSelectedAsset()!;
      expect(afterAdd.tags).toContain('brand_new_tag');
      expect(afterAdd.tags.length).toBe(initialTagsCount + 1);

      await manager.removeTag(asset.id, 'brand_new_tag');
      const afterRemove = manager.getSelectedAsset()!;
      expect(afterRemove.tags).not.toContain('brand_new_tag');
      expect(afterRemove.tags.length).toBe(initialTagsCount);
    });

    it('deprecates an asset', async () => {
      const asset = manager.getAssets()[0];
      await manager.deprecateAsset(asset.id);

      const afterDeprecate = manager.getSelectedAsset()!;
      expect(afterDeprecate.status).toBe('deprecated');
    });

    it('deletes an asset from the catalog', async () => {
      const assetsBefore = manager.getAssets();
      const targetId = assetsBefore[0].id;
      await manager.deleteAsset(targetId);

      const assetsAfter = manager.getAssets();
      expect(assetsAfter.length).toBe(assetsBefore.length - 1);
      expect(assetsAfter.some(a => a.id === targetId)).toBe(false);
    });
  });

  describe('Cross-Tool Deep-Links', () => {
    beforeEach(() => {
      manager = mountAssetManager(container, { initialAssets: fixtures });
    });

    it('generates correct Worldeditor handoff URL with referenced assetId', () => {
      const asset = manager.getAssets().find(a => a.slug === 'prop_hotel_bed_double')!;
      const url = manager.getWorldeditorUrl(asset);

      expect(url).toContain('/?view=room-editor');
      expect(url).toContain('target=valentine%3Ahotel%3Aupper');
      expect(url).toContain('assetId=prop_hotel_bed_double');
    });

    it('generates correct Logic-Management Console handoff URL with referenced assetId', () => {
      const asset = manager.getAssets().find(a => a.slug === 'prop_hotel_bed_double')!;
      const url = manager.getLogicConsoleUrl(asset);

      expect(url).toContain('/?view=app-concept');
      expect(url).toContain('screen=admin-logic');
      expect(url).toContain('assetId=prop_hotel_bed_double');
    });
  });

  describe('DOM User Interactions', () => {
    beforeEach(() => {
      manager = mountAssetManager(container, { initialAssets: fixtures });
    });

    it('filters when category pills are clicked in the DOM', () => {
      const pill = container.querySelector<HTMLButtonElement>('[data-category="props_world"]');
      expect(pill).not.toBeNull();
      pill?.click();

      const filtered = manager.getFilteredAssets();
      expect(filtered.some(a => a.category === 'props_world')).toBe(true);
    });

    it('selects an asset when clicking on table row', () => {
      const row = container.querySelector<HTMLElement>('.rdo-asset-row[data-asset-id]');
      const targetId = row?.dataset.assetId;
      expect(targetId).toBeDefined();

      const actionBtn = row?.querySelector<HTMLButtonElement>('[data-action="select-asset"]');
      actionBtn?.click();

      expect(manager.getSelectedAsset()?.id).toBe(targetId);
    });

    it('toggles checkbox and switches to comparison view when clicking comparison button', () => {
      let checkboxes = container.querySelectorAll<HTMLInputElement>('.rdo-asset-checkbox');
      expect(checkboxes.length).toBeGreaterThanOrEqual(2);

      checkboxes[0].click();
      checkboxes = container.querySelectorAll<HTMLInputElement>('.rdo-asset-checkbox');
      checkboxes[1].click();

      expect(manager.getComparisonAssets().length).toBe(2);

      const compBtn = container.querySelector<HTMLButtonElement>('[data-action="set-view-comparison"]');
      compBtn?.click();

      expect(container.querySelector('.rdo-comparison-table')).not.toBeNull();
    });

    it('renders 3D interactive viewport canvas container and controls hint', () => {
      const canvas = container.querySelector('.rdo-viewport-canvas');
      expect(canvas).not.toBeNull();

      const hint = container.querySelector('.rdo-viewport-controls-hint');
      expect(hint).not.toBeNull();
      expect(hint?.textContent).toContain('Mit Maus drehen');
      expect(hint?.textContent).toContain('Rad zoomt');
    });

    it('displays PBR channel buttons and switches inspection channel', () => {
      const channelBtns = container.querySelectorAll<HTMLButtonElement>('[data-channel]');
      expect(channelBtns.length).toBeGreaterThanOrEqual(7);

      const normalBtn = container.querySelector<HTMLButtonElement>('[data-channel="normal"]');
      expect(normalBtn).not.toBeNull();
      normalBtn?.click();

      expect(manager.getPbrChannel()).toBe('normal');
      expect(container.querySelector('[data-channel="normal"]')?.classList.contains('active')).toBe(true);

      const wireframeBtn = container.querySelector<HTMLButtonElement>('[data-channel="wireframe"]');
      wireframeBtn?.click();
      expect(manager.getPbrChannel()).toBe('wireframe');
      expect(container.querySelector('[data-channel="wireframe"]')?.classList.contains('active')).toBe(true);
    });

    it('displays N/A (Material) for texture assets instead of misleading 0 Polys', () => {
      manager.selectAsset('tex_hotel_wood_parquet');
      const selected = manager.getSelectedAsset();
      expect(selected?.assetType).toBe('texture');

      expect(container.innerHTML).toContain('N/A (Material)');
      expect(container.innerHTML).not.toContain('>0 Polys<');
    });
  });
});
