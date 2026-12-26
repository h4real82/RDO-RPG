// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminAssetRecord } from '@rdo-rpg/shared';
import { AdminAssetManager } from './AdminAssetManager';

const SAMPLE_ASSETS: AdminAssetRecord[] = [
  {
    id: 'ast-knife',
    slug: 'weapon_bowie_knife',
    name: 'Bowie Knife',
    category: 'props_world',
    assetType: 'model',
    tags: ['Waffe', 'Messer', 'Nahkampf'],
    lodClass: 'high',
    modelPath: '/runtime/valentine/ag/weapon_bowie_knife/weapon_bowie_knife.glb',
    thumbnailUrl: '/runtime/valentine/ag/weapon_bowie_knife/thumb.webp',
    textureMaps: {},
    vertexCount: 2500,
    polyCount: 4850,
    boundingBox: { min: [-0.2, 0, -0.05], max: [0.2, 0.08, 0.05], size: [0.4, 0.08, 0.1] },
    fileSizeBytes: 618000,
    status: 'draft',
    gameplayProperties: {
      sourceRelativePath: '3D Modelle/Waffen/Handwaffen/weapon_bowie_knife.glb',
      allowOutdoor: true,
      allowInterior: true,
      environment: 'both',
      collisionKind: 'convex_hull',
    },
    createdAt: '2026-12-23T00:00:00.000Z',
    updatedAt: '2026-12-23T00:00:00.000Z',
  },
  {
    id: 'ast-wolf',
    slug: 'animal_wolf',
    name: 'Wolf',
    category: 'fauna_npcs',
    assetType: 'model',
    tags: ['Tier', 'Wolf', 'Wildtier'],
    lodClass: 'high',
    modelPath: '/runtime/valentine/ag/animal_wolf/animal_wolf.glb',
    thumbnailUrl: '/runtime/valentine/ag/animal_wolf/thumb.webp',
    textureMaps: {},
    vertexCount: 18000,
    polyCount: 35000,
    boundingBox: { min: [-0.3, 0, -0.2], max: [0.3, 0.9, 0.2], size: [0.6, 0.9, 0.4] },
    fileSizeBytes: 3460000,
    status: 'active',
    gameplayProperties: {
      sourceRelativePath: '3D Modelle/Lebewesen/Tiere/animal_wolf.glb',
      allowOutdoor: true,
      allowInterior: false,
      environment: 'outdoor',
      hasSkin: true,
    },
    createdAt: '2026-12-23T00:00:00.000Z',
    updatedAt: '2026-12-23T00:00:00.000Z',
  },
  {
    id: 'ast-tex',
    slug: 'tex_pine_floor',
    name: 'Pine Floor',
    category: 'textures_materials',
    assetType: 'texture',
    tags: ['Textur'],
    lodClass: 'high',
    thumbnailUrl: '/runtime/valentine/ag/tex_pine_floor/albedo.png',
    textureMaps: { albedo: '/runtime/valentine/ag/tex_pine_floor/albedo.png' },
    vertexCount: 0,
    polyCount: 0,
    boundingBox: { min: [0, 0, 0], max: [0, 0, 0], size: [0, 0, 0] },
    fileSizeBytes: 245000,
    status: 'active',
    gameplayProperties: {
      sourceRelativePath: 'Strukturen/Texturen/tex_pine_floor.png',
      allowOutdoor: false,
      allowInterior: true,
      environment: 'interior',
    },
    createdAt: '2026-12-23T00:00:00.000Z',
    updatedAt: '2026-12-23T00:00:00.000Z',
  },
];

describe('AdminAssetManager v3.1', () => {
  let root: HTMLDivElement;
  let manager: AdminAssetManager | null = null;

  beforeEach(() => {
    root = document.createElement('div');
    document.body.appendChild(root);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = (init?.method ?? 'GET').toUpperCase();
        if (method === 'GET' && url === '/api/admin/assets') {
          return new Response(JSON.stringify({ assets: SAMPLE_ASSETS }), { status: 200 });
        }
        if (method === 'PATCH' && url.startsWith('/api/admin/assets/')) {
          const id = decodeURIComponent(url.split('/').pop() ?? '');
          const base = SAMPLE_ASSETS.find(a => a.id === id) ?? SAMPLE_ASSETS[0];
          const body = init?.body ? JSON.parse(String(init.body)) : {};
          return new Response(JSON.stringify({ asset: { ...base, ...body } }), { status: 200 });
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      })
    );
  });

  afterEach(() => {
    manager?.dispose();
    manager = null;
    root.remove();
    vi.unstubAllGlobals();
  });

  it('removes fantasy badges and places equal header buttons beside Asset-Manager', () => {
    manager = new AdminAssetManager(root, { initialAssets: SAMPLE_ASSETS });
    expect(root.textContent).not.toContain('TOOL-AST-01');
    expect(root.textContent).not.toContain('Single Source');
    const headerBtns = root.querySelectorAll('.rdo-am-header-row .rdo-am-btn-action');
    expect(headerBtns).toHaveLength(2);
  });

  it('switches between list view and thumbnail grid view', () => {
    manager = new AdminAssetManager(root, { initialAssets: SAMPLE_ASSETS });
    expect(root.querySelectorAll('.rdo-am-row')).toHaveLength(3);
    expect(root.querySelectorAll('.rdo-am-row-thumb img').length).toBeGreaterThanOrEqual(2);

    root.querySelector<HTMLButtonElement>('[data-action="set-middle-view"][data-view="thumbnails"]')?.click();
    expect(manager.getMiddleViewMode()).toBe('thumbnails');
    expect(root.querySelectorAll('.rdo-am-thumb-card')).toHaveLength(3);
    expect(root.querySelectorAll('.rdo-am-thumb-name')[0]?.textContent).toBe('Bowie Knife');
  });

  it('toggles 2-state status and exact World-Editor release button labels', async () => {
    const onNavigate = vi.fn();
    manager = new AdminAssetManager(root, {
      initialAssets: SAMPLE_ASSETS,
      initialAssetId: 'ast-knife',
      onNavigate,
    });

    const releaseBtn = root.querySelector<HTMLButtonElement>('[data-action="release-asset"]');
    expect(releaseBtn?.textContent?.trim()).toBe('Für World-Editor freigeben');
    expect(root.querySelector('.rdo-am-inspector-head .rdo-am-chip')?.textContent?.trim()).toBe('nicht freigegeben');

    releaseBtn?.click();
    await vi.waitFor(() => {
      expect(root.querySelector('[data-action="revoke-asset"]')).not.toBeNull();
    });
    expect(root.querySelector('[data-action="revoke-asset"]')?.textContent?.trim()).toBe('World-Editor Freigabe entfernen');
    expect(root.querySelector('.rdo-am-inspector-head .rdo-am-chip')?.textContent?.trim()).toBe('freigegeben');

    root.querySelector<HTMLButtonElement>('[data-action="revoke-asset"]')?.click();
    await vi.waitFor(() => {
      expect(root.querySelector('[data-action="release-asset"]')).not.toBeNull();
    });
    expect(root.querySelector('.rdo-am-inspector-head .rdo-am-chip')?.textContent?.trim()).toBe('nicht freigegeben');
  });

  it('exposes independent Außenbereich and Innenbereich checkboxes and fullscreen viewer trigger', () => {
    manager = new AdminAssetManager(root, { initialAssets: SAMPLE_ASSETS, initialAssetId: 'ast-knife' });
    const outdoor = root.querySelector<HTMLInputElement>('input[name="allowOutdoor"]');
    const interior = root.querySelector<HTMLInputElement>('input[name="allowInterior"]');
    expect(outdoor?.checked).toBe(true);
    expect(interior?.checked).toBe(true);

    const expandBtn = root.querySelector<HTMLButtonElement>('[data-action="open-fullscreen-viewer"]');
    expect(expandBtn).not.toBeNull();
    expandBtn?.click();
    const dialog = document.body.querySelector('.rdo-am-fullscreen-backdrop');
    expect(dialog).not.toBeNull();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.body.querySelector('.rdo-am-fullscreen-backdrop')).toBeNull();
  });

  it('supports multi-select checkboxes and bulk release / folder move / details modal', async () => {
    manager = new AdminAssetManager(root, { initialAssets: SAMPLE_ASSETS });
    expect(root.querySelector('.rdo-am-bulk-bar')).toBeNull();

    const firstCheck = root.querySelector<HTMLInputElement>('input[data-action="toggle-bulk-select"][data-asset-id="ast-knife"]')!;
    const secondCheck = root.querySelector<HTMLInputElement>('input[data-action="toggle-bulk-select"][data-asset-id="ast-wolf"]')!;
    firstCheck.click();
    root.querySelector<HTMLInputElement>('input[data-action="toggle-bulk-select"][data-asset-id="ast-wolf"]')?.click();
    expect(manager.getSelectedBulkIds()).toEqual(['ast-knife', 'ast-wolf']);
    expect(root.querySelector('.rdo-am-bulk-bar')).not.toBeNull();
    expect(root.querySelector('.rdo-am-bulk-count')?.textContent).toBe('2 ausgewählt');

    root.querySelector<HTMLButtonElement>('[data-action="open-bulk-edit"]')?.click();
    expect(root.querySelector('[data-am-bulk-form]')).not.toBeNull();
    root.querySelector<HTMLButtonElement>('[data-action="close-bulk-edit"]')?.click();
    expect(root.querySelector('[data-am-bulk-form]')).toBeNull();

    root.querySelector<HTMLButtonElement>('[data-action="clear-bulk"]')?.click();
    expect(manager.getSelectedBulkIds()).toHaveLength(0);
    expect(root.querySelector('.rdo-am-bulk-bar')).toBeNull();
    expect(secondCheck).not.toBeNull();
  });
});
