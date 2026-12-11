import {
  type AdminAssetRecord,
  DEFAULT_ADMIN_ASSETS,
  ASSET_CATEGORIES,
  type AssetCategoryKey
} from '@rdo-rpg/shared';
import {
  Scene,
  PerspectiveCamera,
  WebGLRenderer,
  AmbientLight,
  DirectionalLight,
  BoxGeometry,
  SphereGeometry,
  CylinderGeometry,
  Mesh,
  MeshStandardMaterial,
  MeshBasicMaterial,
  MeshNormalMaterial,
  TextureLoader,
  RepeatWrapping,
  Color,
  Box3,
  Vector3,
  Group
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { disposeObjectResources } from '../game/world/ResourceDisposer';
import { mountCharacterVariantMatrix } from './CharacterVariantMatrix';

export function escapeHtml(str: unknown): string {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export type PreviewChannel =
  | 'pbr'
  | 'wireframe'
  | 'albedo'
  | 'normal'
  | 'roughness'
  | 'metallic'
  | 'ao';

export interface AdminAssetManagerOptions {
  initialAssetId?: string | null;
  onNavigate?: (screen: string, params?: Record<string, string>) => void;
  apiBaseUrl?: string;
  initialAssets?: AdminAssetRecord[];
}

export class AdminAssetManager {
  private container: HTMLElement;
  private assets: AdminAssetRecord[] = [];
  private selectedAssetId: string | null = null;
  private comparisonIds: Set<string> = new Set();
  private viewMode: 'table' | 'cards' | 'comparison' = 'table';
  private selectedCategory: string = 'all';
  private statusFilter: string = 'all';
  private lodFilter: string = 'all';
  private searchQuery: string = '';
  private activeChannel: PreviewChannel = 'pbr';
  private isCreateModalOpen: boolean = false;
  private editingAsset: AdminAssetRecord | null = null;
  private errorMessage: string | null = null;
  private feedbackMessage: string | null = null;
  private disposed: boolean = false;
  private cleanupFns: (() => void)[] = [];
  private onNavigate?: (screen: string, params?: Record<string, string>) => void;
  private apiBaseUrl: string;
  private disposeVariantMatrix?: () => void;

  private threeRenderer?: WebGLRenderer;
  private threeScene?: Scene;
  private threeCamera?: PerspectiveCamera;
  private threeObject?: Group;
  private threeAnimFrameId?: number;
  private isPointerDown: boolean = false;
  private pointerPrevX: number = 0;
  private pointerPrevY: number = 0;

  constructor(container: HTMLElement, options: AdminAssetManagerOptions = {}) {
    this.container = container;
    this.onNavigate = options.onNavigate;
    this.apiBaseUrl = options.apiBaseUrl ?? '/api/admin/assets';

    if (options.initialAssets && options.initialAssets.length > 0) {
      this.assets = [...options.initialAssets];
    } else {
      this.assets = [...DEFAULT_ADMIN_ASSETS];
    }

    if (options.initialAssetId) {
      this.selectAsset(options.initialAssetId);
    } else if (this.assets.length > 0) {
      this.selectedAssetId = this.assets[0].id;
    }

    this.render();
    this.attachEventListeners();
    void this.loadAssets(options.initialAssetId);
  }

  public async loadAssets(preserveSelectionId?: string | null): Promise<void> {
    try {
      const res = await fetch(this.apiBaseUrl, {
        credentials: 'same-origin',
        headers: { 'Accept': 'application/json' }
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data && Array.isArray(data.assets) && data.assets.length > 0) {
          this.assets = data.assets;
        }
      }
    } catch {
      // Fallback already populated via DEFAULT_ADMIN_ASSETS
    }

    const selectTarget = preserveSelectionId ?? this.selectedAssetId;
    if (selectTarget) {
      this.selectAsset(selectTarget);
    } else if (this.assets.length > 0 && !this.selectedAssetId) {
      this.selectedAssetId = this.assets[0].id;
    }

    if (!this.disposed) {
      this.render();
    }
  }

  // ==========================================
  // Public State Queries & Setters (Test API)
  // ==========================================
  public getAssets(): AdminAssetRecord[] {
    return [...this.assets];
  }

  public getPbrChannel(): PreviewChannel {
    return this.activeChannel;
  }

  public getFilteredAssets(): AdminAssetRecord[] {
    return this.assets.filter(asset => {
      // Category filter
      if (this.selectedCategory !== 'all') {
        const cat = asset.category.toLowerCase();
        const sel = this.selectedCategory.toLowerCase();
        const matchesCategory =
          cat === sel ||
          (sel === 'furniture_rooms' && (cat === 'furniture' || cat === 'fixture' || cat.includes('room'))) ||
          (sel === 'props_world' && (cat === 'prop' || cat === 'world' || cat === 'decor' || cat === 'lighting')) ||
          (sel === 'vehicles_mounts' && (cat === 'vehicle' || cat === 'mount' || cat.includes('coach'))) ||
          (sel === 'fauna_npcs' && (cat === 'npc' || cat === 'character' || cat === 'animal' || cat === 'fauna')) ||
          (sel === 'textures_materials' && (cat === 'texture' || cat === 'material'));
        if (!matchesCategory) return false;
      }

      // Status filter
      if (this.statusFilter !== 'all' && asset.status !== this.statusFilter) {
        return false;
      }

      // LOD filter
      if (this.lodFilter !== 'all' && asset.lodClass !== this.lodFilter) {
        return false;
      }

      // Search query
      if (this.searchQuery.trim()) {
        const q = this.searchQuery.toLowerCase().trim();
        const inSlug = asset.slug.toLowerCase().includes(q);
        const inName = asset.name.toLowerCase().includes(q);
        const inTags = asset.tags.some(t => t.toLowerCase().includes(q));
        const inCategory = asset.category.toLowerCase().includes(q);
        if (!inSlug && !inName && !inTags && !inCategory) return false;
      }

      return true;
    });
  }

  public getSelectedAsset(): AdminAssetRecord | null {
    if (!this.selectedAssetId) return null;
    return this.assets.find(a => a.id === this.selectedAssetId || a.slug === this.selectedAssetId) ?? null;
  }

  public getComparisonAssets(): AdminAssetRecord[] {
    return this.assets.filter(a => this.comparisonIds.has(a.id));
  }

  public selectAsset(idOrSlug: string | null): void {
    if (!idOrSlug) {
      this.selectedAssetId = null;
    } else {
      const match = this.assets.find(a => a.id === idOrSlug || a.slug === idOrSlug);
      this.selectedAssetId = match ? match.id : idOrSlug;
    }
    this.render();
  }

  public toggleComparison(id: string, force?: boolean): void {
    const shouldAdd = force !== undefined ? force : !this.comparisonIds.has(id);
    if (shouldAdd) {
      this.comparisonIds.add(id);
    } else {
      this.comparisonIds.delete(id);
    }
    this.render();
  }

  public clearComparison(): void {
    this.comparisonIds.clear();
    if (this.viewMode === 'comparison') {
      this.viewMode = 'table';
    }
    this.render();
  }

  public setViewMode(mode: 'table' | 'cards' | 'comparison'): void {
    this.viewMode = mode;
    this.render();
  }

  public setCategory(category: string): void {
    this.selectedCategory = category;
    this.render();
  }

  public setStatusFilter(status: string): void {
    this.statusFilter = status;
    this.render();
  }

  public setLodFilter(lod: string): void {
    this.lodFilter = lod;
    this.render();
  }

  public setSearchQuery(query: string): void {
    this.searchQuery = query;
    this.render();
  }

  public setActiveChannel(channel: PreviewChannel): void {
    this.activeChannel = channel;
    this.render();
  }

  // ==========================================
  // CRUD & Operations
  // ==========================================
  public async createAsset(payload: Partial<AdminAssetRecord> & { slug: string; name: string; category: string }): Promise<AdminAssetRecord> {
    const cleanSlug = payload.slug.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
    if (!cleanSlug) throw new Error('Ungültiger Asset-Slug');
    if (!payload.name?.trim()) throw new Error('Asset-Name ist erforderlich');
    if (!payload.category?.trim()) throw new Error('Asset-Kategorie ist erforderlich');

    const newRecord: AdminAssetRecord = {
      id: 'ast-' + Date.now().toString(36),
      slug: cleanSlug,
      name: payload.name.trim(),
      category: payload.category,
      tags: Array.isArray(payload.tags) ? payload.tags : [],
      lodClass: payload.lodClass ?? 'high',
      modelPath: payload.modelPath?.trim() || undefined,
      thumbnailUrl: payload.thumbnailUrl?.trim() || undefined,
      sha256: payload.sha256?.trim() || undefined,
      textureMaps: payload.textureMaps ?? {},
      vertexCount: Number(payload.vertexCount ?? 0),
      polyCount: Number(payload.polyCount ?? 0),
      boundingBox: payload.boundingBox ?? { min: [0, 0, 0], max: [1, 1, 1], size: [1, 1, 1] },
      fileSizeBytes: Number(payload.fileSizeBytes ?? 0),
      status: payload.status ?? 'draft',
      gameplayProperties: payload.gameplayProperties ?? {},
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    try {
      const res = await fetch(this.apiBaseUrl, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-RDO-Request': '1' },
        body: JSON.stringify(newRecord)
      });
      if (res.ok) {
        const body = await res.json().catch(() => null);
        if (body?.asset) {
          this.assets.unshift(body.asset);
          this.selectedAssetId = body.asset.id;
          this.feedbackMessage = `Asset "${body.asset.name}" erfolgreich angelegt.`;
          this.isCreateModalOpen = false;
          this.render();
          return body.asset;
        }
      }
    } catch {
      // Local/offline mode fallback
    }

    this.assets.unshift(newRecord);
    this.selectedAssetId = newRecord.id;
    this.feedbackMessage = `Asset "${newRecord.name}" lokal registriert (Offline-Modus).`;
    this.isCreateModalOpen = false;
    this.render();
    return newRecord;
  }

  public async updateAsset(id: string, updates: Partial<AdminAssetRecord>): Promise<AdminAssetRecord> {
    const idx = this.assets.findIndex(a => a.id === id || a.slug === id);
    if (idx === -1) throw new Error('Asset nicht gefunden: ' + id);

    const target = this.assets[idx];
    const updated: AdminAssetRecord = {
      ...target,
      ...updates,
      tags: updates.tags !== undefined ? updates.tags : target.tags,
      textureMaps: updates.textureMaps !== undefined ? { ...target.textureMaps, ...updates.textureMaps } : target.textureMaps,
      boundingBox: updates.boundingBox !== undefined ? updates.boundingBox : target.boundingBox,
      gameplayProperties: updates.gameplayProperties !== undefined ? { ...target.gameplayProperties, ...updates.gameplayProperties } : target.gameplayProperties,
      updatedAt: new Date().toISOString()
    };

    try {
      const res = await fetch(`${this.apiBaseUrl}/${encodeURIComponent(target.id)}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-RDO-Request': '1' },
        body: JSON.stringify(updates)
      });
      if (res.ok) {
        const body = await res.json().catch(() => null);
        if (body?.asset) {
          this.assets[idx] = body.asset;
          this.feedbackMessage = `Asset "${body.asset.name}" aktualisiert.`;
          this.editingAsset = null;
          this.render();
          return body.asset;
        }
      }
    } catch {
      // Offline fallback
    }

    this.assets[idx] = updated;
    this.feedbackMessage = `Asset "${updated.name}" aktualisiert (Offline).`;
    this.editingAsset = null;
    this.render();
    return updated;
  }

  public async addTag(id: string, tag: string): Promise<void> {
    const cleanTag = tag.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    if (!cleanTag) return;
    const asset = this.assets.find(a => a.id === id || a.slug === id);
    if (!asset) return;
    if (asset.tags.includes(cleanTag)) return;
    const newTags = [...asset.tags, cleanTag];
    await this.updateAsset(asset.id, { tags: newTags });
  }

  public async removeTag(id: string, tag: string): Promise<void> {
    const asset = this.assets.find(a => a.id === id || a.slug === id);
    if (!asset) return;
    const newTags = asset.tags.filter(t => t !== tag);
    await this.updateAsset(asset.id, { tags: newTags });
  }

  public async deprecateAsset(id: string): Promise<void> {
    await this.updateAsset(id, { status: 'deprecated' });
    this.feedbackMessage = 'Asset als deprecated markiert.';
    this.render();
  }

  public async deleteAsset(id: string): Promise<void> {
    const asset = this.assets.find(a => a.id === id || a.slug === id);
    if (!asset) return;

    try {
      await fetch(`${this.apiBaseUrl}/${encodeURIComponent(asset.id)}?hard=true`, {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { 'X-RDO-Request': '1' }
      });
    } catch {
      // Offline fallback
    }

    this.assets = this.assets.filter(a => a.id !== asset.id);
    this.comparisonIds.delete(asset.id);
    if (this.selectedAssetId === asset.id) {
      this.selectedAssetId = this.assets[0]?.id ?? null;
    }
    this.feedbackMessage = `Asset "${asset.name}" gelöscht.`;
    this.render();
  }

  // ==========================================
  // Cross-Tool Deep Links
  // ==========================================
  public getWorldeditorUrl(asset: AdminAssetRecord): string {
    const target = 'valentine:hotel:upper';
    return `/?view=room-editor&target=${encodeURIComponent(target)}&assetId=${encodeURIComponent(asset.slug)}`;
  }

  public getLogicConsoleUrl(asset: AdminAssetRecord): string {
    return `/?view=app-concept&screen=admin-logic&assetId=${encodeURIComponent(asset.slug)}`;
  }

  // ==========================================
  // Three.js Interactive 3D WebGL Viewport
  // ==========================================
  private initOrUpdateThreePreview(): void {
    if (this.disposed || !this.container) return;
    const canvas = this.container.querySelector<HTMLCanvasElement>('#rdo-three-preview-canvas');
    if (!canvas) {
      this.disposeThreePreview();
      return;
    }

    const selectedAsset = this.getSelectedAsset();
    if (!selectedAsset) return;

    try {
      // Guard against headless/unsupported WebGL environments (e.g. happy-dom in vitest)
      if (typeof canvas.getContext !== 'function') return;
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (!gl) return;

      if (!this.threeRenderer) {
        this.threeRenderer = new WebGLRenderer({
          canvas,
          alpha: true,
          antialias: true,
        });
        this.threeRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.threeRenderer.setSize(canvas.clientWidth || 600, canvas.clientHeight || 240, false);
      } else if (this.threeRenderer.domElement !== canvas) {
        this.disposeThreePreview();
        this.threeRenderer = new WebGLRenderer({
          canvas,
          alpha: true,
          antialias: true,
        });
        this.threeRenderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.threeRenderer.setSize(canvas.clientWidth || 600, canvas.clientHeight || 240, false);
      }

      if (!this.threeScene) {
        this.threeScene = new Scene();
        const ambient = new AmbientLight(0xffeedd, 2.0);
        const dirLight = new DirectionalLight(0xffffff, 2.5);
        dirLight.position.set(4, 6, 5);
        this.threeScene.add(ambient);
        this.threeScene.add(dirLight);
      }

      if (!this.threeCamera) {
        this.threeCamera = new PerspectiveCamera(40, (canvas.clientWidth || 600) / (canvas.clientHeight || 240), 0.1, 100);
        this.threeCamera.position.set(0, 1.2, 3.5);
      }

      if (this.threeObject) {
        this.threeScene.remove(this.threeObject);
        disposeObjectResources(this.threeObject);
        this.threeObject = undefined;
      }

      this.buildPreviewMesh(selectedAsset);
      this.startThreeLoop();
    } catch {
      // Safe fallback when WebGL is unavailable (e.g. happy-dom)
    }
  }

  private buildPreviewMesh(asset: AdminAssetRecord): void {
    if (!this.threeScene) return;

    const group = new Group();
    const pbr = asset.textureMaps || {};
    const size = asset.boundingBox?.size ?? [1, 1, 1];
    const isTexture = asset.assetType === 'texture' || asset.category === 'textures_materials';

    let material: any;
    try {
      const resolveTexturePath = (path?: string) => {
        if (!path) return undefined;
        if (path.includes('wood_plank') || path.includes('wood_pine')) {
          return '/runtime/valentine/verified-scene/textures/dressing/val_sal2_woodplank03_ab.png';
        }
        if (path.includes('wallpaper') || path.includes('damask')) {
          return '/runtime/valentine/frontier-ui/saloon-backdrop.jpg';
        }
        if (path.includes('tiles') || path.includes('metal') || path.includes('wood_veranda') || path.includes('barrel')) {
          return '/runtime/valentine/verified-scene/textures/dressing/p_barrela_1_ab.png';
        }
        return path;
      };

      const loader = new TextureLoader();
      const albPath = resolveTexturePath(pbr.albedo);
      const normPath = resolveTexturePath(pbr.normal);
      const roughPath = resolveTexturePath(pbr.roughness);
      const metPath = resolveTexturePath(pbr.metallic);
      const aoPath = resolveTexturePath(pbr.ao);

      const albedoTex = albPath ? loader.load(albPath) : undefined;
      if (albedoTex) {
        albedoTex.wrapS = RepeatWrapping;
        albedoTex.wrapT = RepeatWrapping;
      }
      const normalTex = normPath ? loader.load(normPath) : undefined;
      const roughnessTex = roughPath ? loader.load(roughPath) : undefined;
      const metallicTex = metPath ? loader.load(metPath) : undefined;
      const aoTex = aoPath ? loader.load(aoPath) : undefined;

      switch (this.activeChannel) {
        case 'wireframe':
          material = new MeshBasicMaterial({ wireframe: true, color: 0x00ffcc });
          break;
        case 'albedo':
          material = new MeshBasicMaterial({ map: albedoTex, color: albedoTex ? 0xffffff : 0x8b5a2b });
          break;
        case 'normal':
          material = new MeshNormalMaterial();
          break;
        case 'roughness':
          material = new MeshBasicMaterial({ map: roughnessTex, color: roughnessTex ? 0xffffff : 0x888888 });
          break;
        case 'metallic':
          material = new MeshBasicMaterial({ map: metallicTex, color: metallicTex ? 0xffffff : 0x444444 });
          break;
        case 'ao':
          material = new MeshBasicMaterial({ map: aoTex, color: aoTex ? 0xffffff : 0xdddddd });
          break;
        case 'pbr':
        default:
          material = new MeshStandardMaterial({
            map: albedoTex,
            normalMap: normalTex,
            roughnessMap: roughnessTex,
            metalnessMap: metallicTex,
            aoMap: aoTex,
            color: albedoTex ? 0xffffff : 0x8b5a2b,
            roughness: 0.6,
            metalness: 0.1
          });
          break;
      }
    } catch {
      material = new MeshBasicMaterial({ color: 0x8b5a2b });
    }

    if (isTexture) {
      const geom = new SphereGeometry(1, 32, 32);
      const mesh = new Mesh(geom, material);
      group.add(mesh);
    } else {
      const collision = String(asset.gameplayProperties?.collisionKind ?? 'box');
      let geom;
      if (collision === 'cylinder') {
        const radius = Math.max(0.1, (size[0] + size[2]) / 4);
        geom = new CylinderGeometry(radius, radius, Math.max(0.2, size[1]), 24);
      } else {
        geom = new BoxGeometry(Math.max(0.1, size[0]), Math.max(0.1, size[1]), Math.max(0.1, size[2]));
      }
      const mesh = new Mesh(geom, material);
      group.add(mesh);

      if (asset.modelPath && asset.modelPath.endsWith('.glb')) {
        try {
          const gltfLoader = new GLTFLoader();
          gltfLoader.load(
            asset.modelPath,
            (gltf) => {
              if (this.disposed || !this.threeScene || group !== this.threeObject) return;
              group.clear();
              const model = gltf.scene;
              if (this.activeChannel !== 'pbr') {
                model.traverse((child: any) => {
                  if (child.isMesh) {
                    child.material = material;
                  }
                });
              }
              const box = new Box3().setFromObject(model);
              const center = box.getCenter(new Vector3());
              model.position.sub(center);
              group.add(model);
            },
            undefined,
            () => {}
          );
        } catch {}
      }
    }

    try {
      const box = new Box3().setFromObject(group);
      const center = box.getCenter(new Vector3());
      const boxSize = box.getSize(new Vector3());
      group.position.sub(center);

      const maxDim = Math.max(boxSize.x, boxSize.y, boxSize.z, 1.0);
      if (this.threeCamera) {
        this.threeCamera.position.set(0, maxDim * 0.5, maxDim * 2.2);
        this.threeCamera.lookAt(0, 0, 0);
      }
    } catch {}

    this.threeScene.add(group);
    this.threeObject = group;
  }

  private startThreeLoop(): void {
    if (this.threeAnimFrameId) {
      cancelAnimationFrame(this.threeAnimFrameId);
      this.threeAnimFrameId = undefined;
    }
    const animate = () => {
      if (this.disposed) return;
      try {
        if (this.threeRenderer && this.threeScene && this.threeCamera) {
          if (this.threeObject && !this.isPointerDown) {
            this.threeObject.rotation.y += 0.005;
          }
          this.threeRenderer.render(this.threeScene, this.threeCamera);
        }
      } catch {}
      this.threeAnimFrameId = requestAnimationFrame(animate);
    };
    this.threeAnimFrameId = requestAnimationFrame(animate);
  }

  private disposeThreePreview(): void {
    if (this.threeAnimFrameId) {
      cancelAnimationFrame(this.threeAnimFrameId);
      this.threeAnimFrameId = undefined;
    }
    if (this.threeObject) {
      if (this.threeScene) {
        this.threeScene.remove(this.threeObject);
      }
      disposeObjectResources(this.threeObject);
      this.threeObject = undefined;
    }
    if (this.threeRenderer) {
      try {
        this.threeRenderer.dispose();
        this.threeRenderer.forceContextLoss();
      } catch {}
      this.threeRenderer = undefined;
    }
    this.threeScene = undefined;
    this.threeCamera = undefined;
  }

  // ==========================================
  // Rendering
  // ==========================================
  public render(): void {
    if (this.disposed || !this.container) return;
    const variantsOpen = this.container.querySelector<HTMLDetailsElement>('[data-character-variants]')?.open;
    this.disposeVariantMatrix?.();

    const filtered = this.getFilteredAssets();
    const selected = this.getSelectedAsset();
    const compared = this.getComparisonAssets();

    const activeCount = this.assets.filter(a => a.status === 'active').length;
    const categoriesCount = new Set(this.assets.map(a => a.category)).size;

    this.container.innerHTML = `
      <div class="rdo-asset-manager">
        <!-- Subview Header -->
        <header class="app-admin-subview-nav">
          <button type="button" data-action="admin">← Zurück zur Administration</button>
          <span class="app-admin-badge">TOOL-AST-01</span>
          <span class="app-admin-status-chip implemented">H4R-247 · Centralized PBR Repository</span>
        </header>

        <div class="rdo-asset-header">
          <div>
            <h1 class="rdo-asset-title">Asset-Manager (3D-Objekte &amp; PBR-Katalog)</h1>
            <p class="app-lead">
              Zentraler grafischer Hub für alle 3D-Modelle, PBR-Materialien, Bounding-Boxen und Qualitäts-Guards.
              Nahtloser Handoff in den <strong>Welteditor (H4R-246)</strong> und die <strong>Logic-Management Console (H4R-248)</strong>.
            </p>
          </div>
          <div class="rdo-asset-header-actions">
            <button type="button" class="primary" data-action="open-create-modal">+ Neues Asset registrieren</button>
          </div>
        </div>

        <details class="rdo-character-variants" data-character-variants ${variantsOpen ? 'open' : ''}>
          <summary>Charakter- und NPC-Varianten</summary>
          <div data-variant-matrix></div>
        </details>

        <!-- Metrics Row -->
        <div class="app-admin-metrics-row">
          <div class="app-admin-metric-card">
            <div class="app-admin-metric-label">Gesamte Assets</div>
            <div class="app-admin-metric-value">${this.assets.length}</div>
          </div>
          <div class="app-admin-metric-card">
            <div class="app-admin-metric-label">Aktive Assets</div>
            <div class="app-admin-metric-value" style="color: #4ade80;">${activeCount}</div>
          </div>
          <div class="app-admin-metric-card">
            <div class="app-admin-metric-label">Kategorien</div>
            <div class="app-admin-metric-value">${categoriesCount}</div>
          </div>
          <div class="app-admin-metric-card">
            <div class="app-admin-metric-label">Im Vergleich</div>
            <div class="app-admin-metric-value" style="color: #ffd700;">${this.comparisonIds.size}</div>
          </div>
        </div>

        ${this.feedbackMessage ? `
          <div class="rdo-asset-feedback" role="status">
            <span>${escapeHtml(this.feedbackMessage)}</span>
            <button type="button" class="rdo-feedback-close" data-action="clear-feedback">×</button>
          </div>
        ` : ''}

        ${this.errorMessage ? `
          <div class="rdo-asset-error" role="alert">
            <span>${escapeHtml(this.errorMessage)}</span>
            <button type="button" class="rdo-feedback-close" data-action="clear-error">×</button>
          </div>
        ` : ''}

        <!-- Filter & Control Bar -->
        <div class="rdo-asset-controls">
          <div class="rdo-asset-search-wrap">
            <input
              type="search"
              class="rdo-asset-search"
              placeholder="Suche nach Slug, Name oder Tags..."
              value="${escapeHtml(this.searchQuery)}"
              data-filter="search"
            />
          </div>

          <div class="rdo-asset-filter-group">
            <label for="rdo-filter-status">Status:</label>
            <select id="rdo-filter-status" data-filter="status">
              <option value="all"${this.statusFilter === 'all' ? ' selected' : ''}>Alle Status</option>
              <option value="active"${this.statusFilter === 'active' ? ' selected' : ''}>Active</option>
              <option value="in_review"${this.statusFilter === 'in_review' ? ' selected' : ''}>In Review</option>
              <option value="draft"${this.statusFilter === 'draft' ? ' selected' : ''}>Draft</option>
              <option value="deprecated"${this.statusFilter === 'deprecated' ? ' selected' : ''}>Deprecated</option>
            </select>
          </div>

          <div class="rdo-asset-filter-group">
            <label for="rdo-filter-lod">LOD:</label>
            <select id="rdo-filter-lod" data-filter="lod">
              <option value="all"${this.lodFilter === 'all' ? ' selected' : ''}>Alle LODs</option>
              <option value="high"${this.lodFilter === 'high' ? ' selected' : ''}>High LOD</option>
              <option value="med"${this.lodFilter === 'med' ? ' selected' : ''}>Med LOD</option>
              <option value="low"${this.lodFilter === 'low' ? ' selected' : ''}>Low LOD</option>
              <option value="slod"${this.lodFilter === 'slod' ? ' selected' : ''}>SLOD</option>
            </select>
          </div>

          <div class="rdo-asset-viewmode-group">
            <button type="button" class="rdo-mode-btn${this.viewMode === 'table' ? ' active' : ''}" data-action="set-view-table" title="Tabellenansicht">Tabelle</button>
            <button type="button" class="rdo-mode-btn${this.viewMode === 'cards' ? ' active' : ''}" data-action="set-view-cards" title="Kartenansicht">Karten</button>
            <button type="button" class="rdo-mode-btn${this.viewMode === 'comparison' ? ' active' : ''}" data-action="set-view-comparison" title="Gruppenvergleich">
              Vergleich (${this.comparisonIds.size})
            </button>
          </div>
        </div>

        <!-- Category Filter Tabs -->
        <nav class="rdo-asset-category-tabs" aria-label="Asset-Kategorien">
          <button type="button" class="rdo-cat-pill${this.selectedCategory === 'all' ? ' active' : ''}" data-category="all">
            Alle (${this.assets.length})
          </button>
          ${ASSET_CATEGORIES.map(cat => {
            const count = this.assets.filter(a => {
              const c = a.category.toLowerCase();
              return c === cat.id ||
                (cat.id === 'furniture_rooms' && (c === 'furniture' || c === 'fixture')) ||
                (cat.id === 'props_world' && (c === 'prop' || c === 'world' || c === 'decor')) ||
                (cat.id === 'vehicles_mounts' && (c === 'vehicle' || c === 'mount')) ||
                (cat.id === 'fauna_npcs' && (c === 'npc' || c === 'character')) ||
                (cat.id === 'textures_materials' && (c === 'texture' || c === 'material'));
            }).length;
            return `
              <button type="button" class="rdo-cat-pill${this.selectedCategory === cat.id ? ' active' : ''}" data-category="${escapeHtml(cat.id)}">
                ${escapeHtml(cat.label)} (${count})
              </button>
            `;
          }).join('')}
        </nav>

        <!-- Main Workspace (Comparison View OR Table/Grid + Inspector) -->
        ${this.viewMode === 'comparison'
          ? this.renderComparisonView(compared)
          : this.renderMainWorkspace(filtered, selected)
        }

        <!-- Modals -->
        ${this.isCreateModalOpen ? this.renderCreateModal() : ''}
        ${this.editingAsset ? this.renderEditModal(this.editingAsset) : ''}
      </div>
    `;
    this.initOrUpdateThreePreview();
  }

  private renderMainWorkspace(filtered: AdminAssetRecord[], selected: AdminAssetRecord | null): string {
    return `
      <div class="rdo-asset-workspace">
        <!-- Asset List Container -->
        <section class="rdo-asset-list-pane" aria-label="Asset-Liste">
          <div class="rdo-asset-pane-header">
            <h3>Objektkatalog (${filtered.length} Einträge)</h3>
            ${this.comparisonIds.size > 0 ? `
              <div class="rdo-compare-quick-actions">
                <span>${this.comparisonIds.size} markiert</span>
                <button type="button" class="small" data-action="set-view-comparison">Jetzt vergleichen</button>
                <button type="button" class="small text-btn" data-action="clear-comparison">Auswahl aufheben</button>
              </div>
            ` : ''}
          </div>

          ${filtered.length === 0 ? `
            <div class="rdo-asset-empty">Keine Assets für die aktuellen Filterkriterien gefunden.</div>
          ` : this.viewMode === 'table' ? this.renderTableView(filtered) : this.renderCardsView(filtered)}
        </section>

        <!-- Single-Item Detail Inspector Panel -->
        <aside class="rdo-asset-inspector-pane" aria-label="Detail-Inspektor">
          ${selected ? this.renderDetailInspector(selected) : `
            <div class="rdo-asset-empty">Wähle ein Asset aus der Liste, um PBR-Kanäle, Geometrie und Gameplay-Eigenschaften zu inspizieren.</div>
          `}
        </aside>
      </div>
    `;
    const variants = this.container.querySelector<HTMLDetailsElement>('[data-character-variants]');
    this.disposeVariantMatrix = mountCharacterVariantMatrix(variants, this.apiBaseUrl);
  }

  private renderTableView(assets: AdminAssetRecord[]): string {
    return `
      <table class="app-admin-table rdo-asset-table">
        <thead>
          <tr>
            <th style="width: 36px;">
              <input type="checkbox" title="Alle sichtbaren auswählen" data-action="select-all-filtered" ${assets.length > 0 && assets.every(a => this.comparisonIds.has(a.id)) ? 'checked' : ''} />
            </th>
            <th>Vorschau</th>
            <th>Asset Slug &amp; Name</th>
            <th>Kategorie</th>
            <th>LOD</th>
            <th>Polycount</th>
            <th>PBR Slots</th>
            <th>Abmessungen</th>
            <th>Status</th>
            <th>Aktionen</th>
          </tr>
        </thead>
        <tbody>
          ${assets.map(asset => {
            const isSelected = this.selectedAssetId === asset.id || this.selectedAssetId === asset.slug;
            const isChecked = this.comparisonIds.has(asset.id);
            const pbrKeys = Object.keys(asset.textureMaps || {});
            const hasAlbedo = Boolean(asset.textureMaps?.albedo);
            const hasNormal = Boolean(asset.textureMaps?.normal);
            const hasRoughness = Boolean(asset.textureMaps?.roughness);
            const hasMetallic = Boolean(asset.textureMaps?.metallic);
            const hasAo = Boolean(asset.textureMaps?.ao);

            return `
              <tr class="rdo-asset-row${isSelected ? ' selected' : ''}" data-asset-id="${escapeHtml(asset.id)}">
                <td onclick="event.stopPropagation()">
                  <input type="checkbox" class="rdo-asset-checkbox" data-asset-id="${escapeHtml(asset.id)}" ${isChecked ? 'checked' : ''} />
                </td>
                <td class="rdo-cell-thumb" data-action="select-asset" data-asset-id="${escapeHtml(asset.id)}">
                  <div class="rdo-table-thumb-box">
                    ${asset.thumbnailUrl ? `
                      <img src="${escapeHtml(asset.thumbnailUrl)}" alt="" class="rdo-table-thumb-img" onerror="this.style.display='none'" />
                    ` : `
                      <span class="rdo-thumb-fallback">${escapeHtml(asset.slug.slice(0, 3).toUpperCase())}</span>
                    `}
                  </div>
                </td>
                <td data-action="select-asset" data-asset-id="${escapeHtml(asset.id)}">
                  <strong>${escapeHtml(asset.name)}</strong><br/>
                  <code class="rdo-slug-text">${escapeHtml(asset.slug)}</code>
                </td>
                <td><span class="rdo-category-chip">${escapeHtml(asset.category)}</span></td>
                <td><span class="rdo-lod-badge ${escapeHtml(asset.lodClass)}">${escapeHtml(asset.lodClass)}</span></td>
                <td>${asset.polyCount > 0 ? asset.polyCount.toLocaleString('de-DE') : '—'}</td>
                <td>
                  <div class="rdo-pbr-indicators" title="${pbrKeys.join(', ')}">
                    <span class="pbr-dot ${hasAlbedo ? 'active' : ''}" title="Albedo">A</span>
                    <span class="pbr-dot ${hasNormal ? 'active' : ''}" title="Normal">N</span>
                    <span class="pbr-dot ${hasRoughness ? 'active' : ''}" title="Roughness">R</span>
                    <span class="pbr-dot ${hasMetallic ? 'active' : ''}" title="Metallic">M</span>
                    <span class="pbr-dot ${hasAo ? 'active' : ''}" title="AO">AO</span>
                  </div>
                </td>
                <td>
                  ${asset.boundingBox?.size ? `
                    <span class="rdo-dim-text">${asset.boundingBox.size[0].toFixed(1)}×${asset.boundingBox.size[1].toFixed(1)}×${asset.boundingBox.size[2].toFixed(1)}m</span>
                  ` : '—'}
                </td>
                <td>
                  <span class="app-admin-status-chip ${asset.status === 'active' ? 'implemented' : 'planned'}">
                    ${escapeHtml(asset.status)}
                  </span>
                </td>
                <td class="rdo-cell-actions" onclick="event.stopPropagation()">
                  <button type="button" class="small primary" data-action="select-asset" data-asset-id="${escapeHtml(asset.id)}" title="Inspektor öffnen">Detail</button>
                  <button type="button" class="small" data-action="handoff-worldeditor" data-asset-id="${escapeHtml(asset.id)}" title="Im Welteditor platzieren">Editor</button>
                  <button type="button" class="small" data-action="handoff-logic" data-asset-id="${escapeHtml(asset.id)}" title="In Logic-Console öffnen">Logik</button>
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;
  }

  private renderCardsView(assets: AdminAssetRecord[]): string {
    return `
      <div class="rdo-asset-card-grid">
        ${assets.map(asset => {
          const isSelected = this.selectedAssetId === asset.id || this.selectedAssetId === asset.slug;
          const isChecked = this.comparisonIds.has(asset.id);
          return `
            <article class="rdo-asset-card${isSelected ? ' selected' : ''}" data-asset-id="${escapeHtml(asset.id)}">
              <div class="rdo-card-top">
                <input type="checkbox" class="rdo-asset-checkbox" data-asset-id="${escapeHtml(asset.id)}" ${isChecked ? 'checked' : ''} onclick="event.stopPropagation()" />
                <span class="rdo-lod-badge ${escapeHtml(asset.lodClass)}">${escapeHtml(asset.lodClass)}</span>
                <span class="app-admin-status-chip ${asset.status === 'active' ? 'implemented' : 'planned'}">${escapeHtml(asset.status)}</span>
              </div>

              <div class="rdo-card-media" data-action="select-asset" data-asset-id="${escapeHtml(asset.id)}">
                ${asset.thumbnailUrl ? `
                  <img src="${escapeHtml(asset.thumbnailUrl)}" alt="" class="rdo-card-img" onerror="this.style.display='none'" />
                ` : `
                  <div class="rdo-card-media-fallback">3D GLB</div>
                `}
              </div>

              <div class="rdo-card-info" data-action="select-asset" data-asset-id="${escapeHtml(asset.id)}">
                <h4>${escapeHtml(asset.name)}</h4>
                <code>${escapeHtml(asset.slug)}</code>
                <div class="rdo-card-meta">
                  <span>${escapeHtml(asset.category)}</span>
                  <span>${asset.assetType === 'texture' || asset.polyCount === 0 ? 'Material-Set' : asset.polyCount.toLocaleString('de-DE') + ' Polys'}</span>
                </div>
              </div>

              <div class="rdo-card-actions">
                <button type="button" class="small" data-action="select-asset" data-asset-id="${escapeHtml(asset.id)}">Inspektor</button>
                <button type="button" class="small primary" data-action="handoff-worldeditor" data-asset-id="${escapeHtml(asset.id)}">Welteditor</button>
                <button type="button" class="small" data-action="handoff-logic" data-asset-id="${escapeHtml(asset.id)}">Logik</button>
              </div>
            </article>
          `;
        }).join('')}
      </div>
    `;
  }

  // ==========================================
  // Single-Item Detail Inspector Panel
  // ==========================================
  private renderDetailInspector(asset: AdminAssetRecord): string {
    const isChecked = this.comparisonIds.has(asset.id);
    const size = asset.boundingBox?.size ?? [0, 0, 0];
    const volume = (size[0] * size[1] * size[2]).toFixed(2);
    const pbr = asset.textureMaps ?? {};

    const activeMapPath =
      this.activeChannel === 'albedo' ? pbr.albedo :
      this.activeChannel === 'normal' ? pbr.normal :
      this.activeChannel === 'roughness' ? pbr.roughness :
      this.activeChannel === 'metallic' ? pbr.metallic :
      this.activeChannel === 'ao' ? pbr.ao :
      asset.modelPath;

    return `
      <div class="rdo-inspector-card">
        <!-- Inspector Top Toolbar -->
        <div class="rdo-inspector-header">
          <div>
            <span class="app-admin-badge">DETAIL INSPEKTOR</span>
            <h2>${escapeHtml(asset.name)}</h2>
            <code class="rdo-inspector-slug">${escapeHtml(asset.slug)}</code>
          </div>
          <div class="rdo-inspector-header-buttons">
            <button type="button" class="small" data-action="toggle-compare-single" data-asset-id="${escapeHtml(asset.id)}">
              ${isChecked ? '✓ Im Vergleich' : '+ Zu Vergleich'}
            </button>
            <button type="button" class="small" data-action="open-edit-modal" data-asset-id="${escapeHtml(asset.id)}">Bearbeiten</button>
          </div>
        </div>

        <!-- 3D / PBR Channel Preview Simulator -->
        <div class="rdo-preview-viewport">
          <div class="rdo-viewport-stage channel-${this.activeChannel}">
            <canvas class="rdo-viewport-canvas" id="rdo-three-preview-canvas" width="600" height="240"></canvas>
            ${asset.thumbnailUrl ? `
              <img src="${escapeHtml(asset.thumbnailUrl)}" alt="" class="rdo-viewport-img" onerror="this.style.display='none'" />
            ` : ''}
            <div class="rdo-viewport-overlay">
              <span class="rdo-channel-badge">${this.activeChannel.toUpperCase()}</span>
              ${this.activeChannel === 'wireframe' ? '<div class="rdo-wireframe-grid"></div>' : ''}
            </div>
            <div class="rdo-viewport-controls-hint">
              <small>🖱️ Mit Maus drehen · Rad zoomt</small>
            </div>
          </div>

          <div class="rdo-preview-channel-bar">
            <button type="button" class="rdo-ch-btn${this.activeChannel === 'pbr' ? ' active' : ''}" data-channel="pbr">PBR Final</button>
            <button type="button" class="rdo-ch-btn${this.activeChannel === 'wireframe' ? ' active' : ''}" data-channel="wireframe">Wireframe</button>
            <button type="button" class="rdo-ch-btn${this.activeChannel === 'albedo' ? ' active' : ''}" data-channel="albedo" ${!pbr.albedo ? 'disabled' : ''}>Albedo</button>
            <button type="button" class="rdo-ch-btn${this.activeChannel === 'normal' ? ' active' : ''}" data-channel="normal" ${!pbr.normal ? 'disabled' : ''}>Normal</button>
            <button type="button" class="rdo-ch-btn${this.activeChannel === 'roughness' ? ' active' : ''}" data-channel="roughness" ${!pbr.roughness ? 'disabled' : ''}>Roughness</button>
            <button type="button" class="rdo-ch-btn${this.activeChannel === 'metallic' ? ' active' : ''}" data-channel="metallic" ${!pbr.metallic ? 'disabled' : ''}>Metallic</button>
            <button type="button" class="rdo-ch-btn${this.activeChannel === 'ao' ? ' active' : ''}" data-channel="ao" ${!pbr.ao ? 'disabled' : ''}>AO</button>
          </div>

          <div class="rdo-active-channel-info">
            <small>Aktiver Kanalpfad: <code>${escapeHtml(activeMapPath || 'Integriertes Three.js PBR Shader Material')}</code></small>
          </div>
        </div>

        <!-- Cross-Tool Handoff Actions -->
        <div class="rdo-inspector-handoffs">
          <button type="button" class="primary rdo-handoff-btn" data-action="handoff-worldeditor" data-asset-id="${escapeHtml(asset.id)}">
            Im Welteditor platzieren &rarr;
          </button>
          <button type="button" class="rdo-handoff-btn" data-action="handoff-logic" data-asset-id="${escapeHtml(asset.id)}">
            In Logic-Console öffnen &rarr;
          </button>
        </div>

        <!-- Technical Attributes & Geometry Matrix -->
        <div class="rdo-inspector-section">
          <h3>Geometrie- &amp; Performance-Matrix</h3>
          <div class="rdo-spec-grid">
            <div class="rdo-spec-item">
              <span class="rdo-spec-label">Polygon Count</span>
              <strong class="rdo-spec-val">${asset.assetType === 'texture' || asset.polyCount === 0 ? 'N/A (Material)' : asset.polyCount.toLocaleString('de-DE') + ' Polys'}</strong>
            </div>
            <div class="rdo-spec-item">
              <span class="rdo-spec-label">Vertex Count</span>
              <strong class="rdo-spec-val">${asset.assetType === 'texture' || asset.vertexCount === 0 ? 'N/A (Material)' : asset.vertexCount.toLocaleString('de-DE') + ' Verts'}</strong>
            </div>
            <div class="rdo-spec-item">
              <span class="rdo-spec-label">Dateigröße (Bytes)</span>
              <strong class="rdo-spec-val">${this.formatBytes(asset.fileSizeBytes)}</strong>
            </div>
            <div class="rdo-spec-item">
              <span class="rdo-spec-label">LOD-Klasse</span>
              <strong class="rdo-spec-val"><span class="rdo-lod-badge ${escapeHtml(asset.lodClass)}">${escapeHtml(asset.lodClass)}</span></strong>
            </div>
          </div>
        </div>

        <!-- Bounding Box & Dimensions -->
        <div class="rdo-inspector-section">
          <h3>Bounding Box &amp; Raum-Dimensionen</h3>
          <div class="rdo-spec-grid">
            <div class="rdo-spec-item">
              <span class="rdo-spec-label">Abmessungen (B &times; H &times; T)</span>
              <strong class="rdo-spec-val">${size[0].toFixed(2)}m &times; ${size[1].toFixed(2)}m &times; ${size[2].toFixed(2)}m</strong>
            </div>
            <div class="rdo-spec-item">
              <span class="rdo-spec-label">Berechnetes Volumen</span>
              <strong class="rdo-spec-val">${volume} m&sup3;</strong>
            </div>
            <div class="rdo-spec-item" style="grid-column: span 2;">
              <span class="rdo-spec-label">Min/Max Extents (Lokal)</span>
              <span class="rdo-spec-val" style="font-family: monospace; font-size: 0.8rem;">
                Min: [${asset.boundingBox?.min?.join(', ') ?? '0,0,0'}] &bull; Max: [${asset.boundingBox?.max?.join(', ') ?? '0,0,0'}]
              </span>
            </div>
          </div>
        </div>

        <!-- PBR Material Texture Slots -->
        <div class="rdo-inspector-section">
          <h3>PBR-Karten &amp; Texturkanäle</h3>
          <table class="app-admin-table rdo-pbr-table">
            <thead>
              <tr>
                <th>Kanal</th>
                <th>Status</th>
                <th>Pfad / Ressource</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong>Albedo / Base</strong></td>
                <td>${pbr.albedo ? '<span class="chip-ok">Aktiv</span>' : '<span class="chip-no">—</span>'}</td>
                <td><code>${escapeHtml(pbr.albedo ?? 'Nicht hinterlegt')}</code></td>
              </tr>
              <tr>
                <td><strong>Normal Map</strong></td>
                <td>${pbr.normal ? '<span class="chip-ok">Aktiv</span>' : '<span class="chip-no">—</span>'}</td>
                <td><code>${escapeHtml(pbr.normal ?? 'Nicht hinterlegt')}</code></td>
              </tr>
              <tr>
                <td><strong>Roughness</strong></td>
                <td>${pbr.roughness ? '<span class="chip-ok">Aktiv</span>' : '<span class="chip-no">—</span>'}</td>
                <td><code>${escapeHtml(pbr.roughness ?? 'Nicht hinterlegt')}</code></td>
              </tr>
              <tr>
                <td><strong>Metallic</strong></td>
                <td>${pbr.metallic ? '<span class="chip-ok">Aktiv</span>' : '<span class="chip-no">—</span>'}</td>
                <td><code>${escapeHtml(pbr.metallic ?? 'Nicht hinterlegt')}</code></td>
              </tr>
              <tr>
                <td><strong>Ambient Occlusion</strong></td>
                <td>${pbr.ao ? '<span class="chip-ok">Aktiv</span>' : '<span class="chip-no">—</span>'}</td>
                <td><code>${escapeHtml(pbr.ao ?? 'Nicht hinterlegt')}</code></td>
              </tr>
              <tr>
                <td><strong>Emissive / Label</strong></td>
                <td>${pbr.emissive ? '<span class="chip-ok">Aktiv</span>' : '<span class="chip-no">—</span>'}</td>
                <td><code>${escapeHtml(pbr.emissive ?? 'Nicht hinterlegt')}</code></td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Gameplay Properties & Logic Summary -->
        <div class="rdo-inspector-section">
          <h3>Gameplay- &amp; Verhaltensmuster</h3>
          <div class="rdo-gameplay-props">
            ${Object.entries(asset.gameplayProperties || {}).length === 0 ? `
              <p class="app-note">Keine spezifischen Verhaltensregeln hinterlegt.</p>
            ` : Object.entries(asset.gameplayProperties).map(([key, val]) => `
              <div class="rdo-prop-row">
                <span class="rdo-prop-key">${escapeHtml(key)}:</span>
                <span class="rdo-prop-val">${escapeHtml(typeof val === 'object' ? JSON.stringify(val) : String(val))}</span>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Tagging & Marking -->
        <div class="rdo-inspector-section">
          <h3>Schlagworte (Tags)</h3>
          <div class="rdo-tags-wrap">
            ${asset.tags.map(tag => `
              <span class="rdo-tag-chip">
                ${escapeHtml(tag)}
                <button type="button" class="rdo-tag-remove" data-action="remove-tag" data-asset-id="${escapeHtml(asset.id)}" data-tag="${escapeHtml(tag)}" title="Tag entfernen">&times;</button>
              </span>
            `).join('')}
          </div>
          <form class="rdo-tag-add-form" data-action="add-tag-form" data-asset-id="${escapeHtml(asset.id)}">
            <input type="text" placeholder="+ Neuer Tag..." name="tagInput" class="rdo-tag-input" />
            <button type="submit" class="small">Hinzufügen</button>
          </form>
        </div>

        <!-- Status & Deprecation Controls -->
        <div class="rdo-inspector-footer">
          <div class="rdo-status-control">
            <label for="inspector-status-change">Status:</label>
            <select id="inspector-status-change" data-action="change-asset-status" data-asset-id="${escapeHtml(asset.id)}">
              <option value="draft"${asset.status === 'draft' ? ' selected' : ''}>Draft</option>
              <option value="in_review"${asset.status === 'in_review' ? ' selected' : ''}>In Review</option>
              <option value="active"${asset.status === 'active' ? ' selected' : ''}>Active</option>
              <option value="deprecated"${asset.status === 'deprecated' ? ' selected' : ''}>Deprecated</option>
            </select>
          </div>
          <div class="rdo-footer-danger-actions">
            ${asset.status !== 'deprecated' ? `
              <button type="button" class="small" data-action="deprecate-asset" data-asset-id="${escapeHtml(asset.id)}">Deprecaten</button>
            ` : ''}
            <button type="button" class="small rdo-danger-btn" data-action="delete-asset" data-asset-id="${escapeHtml(asset.id)}">Löschen</button>
          </div>
        </div>
      </div>
    `;
  }

  // ==========================================
  // Group Comparison View (Multi-Select Matrix)
  // ==========================================
  private renderComparisonView(compared: AdminAssetRecord[]): string {
    if (compared.length === 0) {
      return `
        <div class="rdo-comparison-empty">
          <h2>Keine Assets für den Vergleich ausgewählt</h2>
          <p class="app-lead">Wähle mindestens 2 Assets in der Liste über die Checkboxen aus, um deren technische Spezifikationen nebeneinander zu vergleichen.</p>
          <button type="button" class="primary" data-action="set-view-table">&larr; Zurück zur Tabelle</button>
        </div>
      `;
    }

    return `
      <section class="rdo-comparison-section" aria-label="Gruppenvergleich">
        <div class="rdo-comparison-nav">
          <div>
            <h2>Gruppenvergleich (${compared.length} Assets)</h2>
            <p class="app-lead">Direkter side-by-side Vergleich von Geometrie, PBR-Karten, LODs und Gameplay-Attributen.</p>
          </div>
          <div class="rdo-comparison-nav-actions">
            <button type="button" data-action="set-view-table">&larr; Tabellenansicht</button>
            <button type="button" class="text-btn" data-action="clear-comparison">Auswahl leeren</button>
          </div>
        </div>

        <div class="rdo-comparison-table-wrapper">
          <table class="app-admin-table rdo-comparison-table">
            <thead>
              <tr>
                <th class="rdo-compare-metric-col">Attribut</th>
                ${compared.map(asset => `
                  <th class="rdo-compare-item-header">
                    <div class="rdo-compare-header-box">
                      <div class="rdo-compare-thumb">
                        ${asset.thumbnailUrl ? `
                          <img src="${escapeHtml(asset.thumbnailUrl)}" alt="" onerror="this.style.display='none'" />
                        ` : '<span class="rdo-thumb-fallback">3D</span>'}
                      </div>
                      <strong>${escapeHtml(asset.name)}</strong>
                      <code>${escapeHtml(asset.slug)}</code>
                      <button type="button" class="small text-btn rdo-compare-remove-btn" data-action="toggle-compare-single" data-asset-id="${escapeHtml(asset.id)}" title="Aus Vergleich entfernen">
                        Entfernen &times;
                      </button>
                    </div>
                  </th>
                `).join('')}
              </tr>
            </thead>
            <tbody>
              <!-- Category & Status -->
              <tr>
                <td class="rdo-compare-metric-col">Kategorie &amp; Status</td>
                ${compared.map(a => `
                  <td>
                    <span class="rdo-category-chip">${escapeHtml(a.category)}</span><br/>
                    <span class="app-admin-status-chip ${a.status === 'active' ? 'implemented' : 'planned'}">${escapeHtml(a.status)}</span>
                  </td>
                `).join('')}
              </tr>

              <!-- LOD Class -->
              <tr>
                <td class="rdo-compare-metric-col">LOD-Klasse</td>
                ${compared.map(a => `
                  <td><span class="rdo-lod-badge ${escapeHtml(a.lodClass)}">${escapeHtml(a.lodClass)}</span></td>
                `).join('')}
              </tr>

              <!-- Dimensions & Volume -->
              <tr>
                <td class="rdo-compare-metric-col">Abmessungen &amp; Volumen</td>
                ${compared.map(a => {
                  const s = a.boundingBox?.size ?? [0, 0, 0];
                  const vol = (s[0] * s[1] * s[2]).toFixed(2);
                  return `
                    <td>
                      <strong>${s[0].toFixed(2)} &times; ${s[1].toFixed(2)} &times; ${s[2].toFixed(2)} m</strong><br/>
                      <small class="text-muted">Volumen: ${vol} m&sup3;</small>
                    </td>
                  `;
                }).join('')}
              </tr>

              <!-- Mesh Complexity -->
              <tr>
                <td class="rdo-compare-metric-col">Polygon- &amp; Vertex-Count</td>
                ${compared.map(a => `
                  <td>
                    <strong>${a.polyCount.toLocaleString('de-DE')} Polys</strong><br/>
                    <small class="text-muted">${a.vertexCount.toLocaleString('de-DE')} Vertices</small>
                  </td>
                `).join('')}
              </tr>

              <!-- File Size -->
              <tr>
                <td class="rdo-compare-metric-col">Dateigröße (Bytes)</td>
                ${compared.map(a => `
                  <td>
                    <strong>${this.formatBytes(a.fileSizeBytes)}</strong><br/>
                    <small class="text-muted">${a.fileSizeBytes.toLocaleString('de-DE')} Bytes</small>
                  </td>
                `).join('')}
              </tr>

              <!-- PBR Channel Matrix -->
              <tr>
                <td class="rdo-compare-metric-col">PBR-Karten (Albedo/Normal/Rough/Metal/AO)</td>
                ${compared.map(a => {
                  const m = a.textureMaps ?? {};
                  return `
                    <td>
                      <div class="rdo-compare-pbr-list">
                        <span class="${m.albedo ? 'txt-ok' : 'txt-no'}">&bull; Albedo: ${m.albedo ? 'Ja' : 'Nein'}</span><br/>
                        <span class="${m.normal ? 'txt-ok' : 'txt-no'}">&bull; Normal: ${m.normal ? 'Ja' : 'Nein'}</span><br/>
                        <span class="${m.roughness ? 'txt-ok' : 'txt-no'}">&bull; Roughness: ${m.roughness ? 'Ja' : 'Nein'}</span><br/>
                        <span class="${m.metallic ? 'txt-ok' : 'txt-no'}">&bull; Metallic: ${m.metallic ? 'Ja' : 'Nein'}</span><br/>
                        <span class="${m.ao ? 'txt-ok' : 'txt-no'}">&bull; AO: ${m.ao ? 'Ja' : 'Nein'}</span>
                      </div>
                    </td>
                  `;
                }).join('')}
              </tr>

              <!-- Gameplay Traits -->
              <tr>
                <td class="rdo-compare-metric-col">Gameplay &amp; Physik</td>
                ${compared.map(a => {
                  const g = a.gameplayProperties || {};
                  return `
                    <td>
                      <div>Kollision: <code>${escapeHtml(String(g.collisionKind || 'box'))}</code></div>
                      <div>Material: <code>${escapeHtml(String(g.soundMaterial || 'wood'))}</code></div>
                      ${g.interactable ? '<span class="chip-ok">Interaktiv</span>' : ''}
                      ${g.destructible ? '<span class="chip-ok">Zerstörbar</span>' : ''}
                      ${g.flammable ? '<span class="chip-warn">Brennbar</span>' : ''}
                    </td>
                  `;
                }).join('')}
              </tr>

              <!-- Tags -->
              <tr>
                <td class="rdo-compare-metric-col">Tags / Kennzeichnungen</td>
                ${compared.map(a => `
                  <td>
                    <div class="rdo-compare-tags">
                      ${a.tags.map(t => `<span class="rdo-tag-chip small">${escapeHtml(t)}</span>`).join('')}
                    </div>
                  </td>
                `).join('')}
              </tr>

              <!-- Quick Actions -->
              <tr>
                <td class="rdo-compare-metric-col">Cross-Tool Aktionen</td>
                ${compared.map(a => `
                  <td>
                    <div class="rdo-compare-actions">
                      <button type="button" class="small primary" data-action="handoff-worldeditor" data-asset-id="${escapeHtml(a.id)}">Im Welteditor</button>
                      <button type="button" class="small" data-action="handoff-logic" data-asset-id="${escapeHtml(a.id)}">In Logik</button>
                      <button type="button" class="small" data-action="select-asset" data-asset-id="${escapeHtml(a.id)}">Inspektor</button>
                    </div>
                  </td>
                `).join('')}
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  // ==========================================
  // Modal Dialogs (Create & Edit)
  // ==========================================
  private renderCreateModal(): string {
    return `
      <div class="app-admin-modal-backdrop" data-action="close-modal-backdrop">
        <div class="app-admin-modal" onclick="event.stopPropagation()">
          <div class="app-admin-modal-header">
            <h3>Neues Spiel-Asset registrieren</h3>
            <button type="button" class="rdo-modal-close" data-action="close-modals">&times;</button>
          </div>
          <form class="rdo-asset-form" data-action="submit-create-asset">
            <div class="rdo-form-row">
              <div class="rdo-form-field">
                <label for="form-slug">Asset Slug (eindeutiger Schlüssel) *</label>
                <input type="text" id="form-slug" name="slug" required placeholder="prop_saloon_whiskey_glass" />
              </div>
              <div class="rdo-form-field">
                <label for="form-name">Anzeigename *</label>
                <input type="text" id="form-name" name="name" required placeholder="Saloon Whiskeyglas mit Gravur" />
              </div>
            </div>

            <div class="rdo-form-row">
              <div class="rdo-form-field">
                <label for="form-category">Kategorie *</label>
                <select id="form-category" name="category" required>
                  <option value="furniture_rooms">Furniture / Rooms</option>
                  <option value="props_world">Props / World</option>
                  <option value="vehicles_mounts">Vehicles / Mounts</option>
                  <option value="fauna_npcs">Fauna / NPCs</option>
                  <option value="textures_materials">Textures / Materials</option>
                </select>
              </div>
              <div class="rdo-form-field">
                <label for="form-lod">LOD-Klasse</label>
                <select id="form-lod" name="lodClass">
                  <option value="high">High LOD</option>
                  <option value="med">Med LOD</option>
                  <option value="low">Low LOD</option>
                  <option value="slod">SLOD</option>
                </select>
              </div>
              <div class="rdo-form-field">
                <label for="form-status">Status</label>
                <select id="form-status" name="status">
                  <option value="draft">Draft</option>
                  <option value="in_review">In Review</option>
                  <option value="active">Active</option>
                </select>
              </div>
            </div>

            <div class="rdo-form-row">
              <div class="rdo-form-field">
                <label for="form-model-path">Modellpfad (.glb)</label>
                <input type="text" id="form-model-path" name="modelPath" placeholder="/runtime/valentine/models/prop_glass.glb" />
              </div>
              <div class="rdo-form-field">
                <label for="form-thumb-url">Thumbnail / Vorschaubild</label>
                <input type="text" id="form-thumb-url" name="thumbnailUrl" placeholder="/textures/interiors/glass_thumb.png" />
              </div>
            </div>

            <div class="rdo-form-row">
              <div class="rdo-form-field">
                <label for="form-dim-x">Breite X (m)</label>
                <input type="number" step="0.01" id="form-dim-x" name="dimX" value="0.5" />
              </div>
              <div class="rdo-form-field">
                <label for="form-dim-y">Höhe Y (m)</label>
                <input type="number" step="0.01" id="form-dim-y" name="dimY" value="0.8" />
              </div>
              <div class="rdo-form-field">
                <label for="form-dim-z">Tiefe Z (m)</label>
                <input type="number" step="0.01" id="form-dim-z" name="dimZ" value="0.5" />
              </div>
            </div>

            <div class="rdo-form-row">
              <div class="rdo-form-field">
                <label for="form-polycount">Polygon Count</label>
                <input type="number" id="form-polycount" name="polyCount" value="650" />
              </div>
              <div class="rdo-form-field">
                <label for="form-vertcount">Vertex Count</label>
                <input type="number" id="form-vertcount" name="vertexCount" value="380" />
              </div>
              <div class="rdo-form-field">
                <label for="form-filesize">Dateigröße (Bytes)</label>
                <input type="number" id="form-filesize" name="fileSizeBytes" value="280000" />
              </div>
            </div>

            <div class="rdo-form-field">
              <label for="form-tags">Schlagworte (Kommagetrennt)</label>
              <input type="text" id="form-tags" name="tags" placeholder="saloon, prop, glass, tableware" />
            </div>

            <div class="rdo-form-row">
              <div class="rdo-form-field">
                <label for="form-sound">Akustisches Tritt-/Schlagmaterial</label>
                <select id="form-sound" name="soundMaterial">
                  <option value="wood">Holz (Wood)</option>
                  <option value="glass">Glas (Glass)</option>
                  <option value="metal">Metall / Gusseisen (Metal)</option>
                  <option value="stone">Stein / Mauerwerk (Stone)</option>
                  <option value="dirt">Erde / Schlamm (Dirt)</option>
                </select>
              </div>
              <div class="rdo-form-field" style="display: flex; align-items: center; gap: 16px; margin-top: 24px;">
                <label class="app-check"><input type="checkbox" name="interactable" checked /> Interaktiv</label>
                <label class="app-check"><input type="checkbox" name="destructible" /> Zerstörbar</label>
                <label class="app-check"><input type="checkbox" name="flammable" /> Brennbar</label>
              </div>
            </div>

            <div class="rdo-modal-actions">
              <button type="button" data-action="close-modals">Abbrechen</button>
              <button type="submit" class="primary">Asset anlegen</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  private renderEditModal(asset: AdminAssetRecord): string {
    const size = asset.boundingBox?.size ?? [1, 1, 1];
    const props = asset.gameplayProperties || {};

    return `
      <div class="app-admin-modal-backdrop" data-action="close-modal-backdrop">
        <div class="app-admin-modal" onclick="event.stopPropagation()">
          <div class="app-admin-modal-header">
            <h3>Asset bearbeiten: <code>${escapeHtml(asset.slug)}</code></h3>
            <button type="button" class="rdo-modal-close" data-action="close-modals">&times;</button>
          </div>
          <form class="rdo-asset-form" data-action="submit-edit-asset" data-asset-id="${escapeHtml(asset.id)}">
            <div class="rdo-form-row">
              <div class="rdo-form-field">
                <label>Asset Slug (Geschützt)</label>
                <input type="text" disabled value="${escapeHtml(asset.slug)}" style="opacity: 0.7;" />
              </div>
              <div class="rdo-form-field">
                <label for="edit-name">Anzeigename *</label>
                <input type="text" id="edit-name" name="name" required value="${escapeHtml(asset.name)}" />
              </div>
            </div>

            <div class="rdo-form-row">
              <div class="rdo-form-field">
                <label for="edit-category">Kategorie *</label>
                <select id="edit-category" name="category" required>
                  <option value="furniture_rooms"${asset.category === 'furniture_rooms' ? ' selected' : ''}>Furniture / Rooms</option>
                  <option value="props_world"${asset.category === 'props_world' ? ' selected' : ''}>Props / World</option>
                  <option value="vehicles_mounts"${asset.category === 'vehicles_mounts' ? ' selected' : ''}>Vehicles / Mounts</option>
                  <option value="fauna_npcs"${asset.category === 'fauna_npcs' ? ' selected' : ''}>Fauna / NPCs</option>
                  <option value="textures_materials"${asset.category === 'textures_materials' ? ' selected' : ''}>Textures / Materials</option>
                </select>
              </div>
              <div class="rdo-form-field">
                <label for="edit-lod">LOD-Klasse</label>
                <select id="edit-lod" name="lodClass">
                  <option value="high"${asset.lodClass === 'high' ? ' selected' : ''}>High LOD</option>
                  <option value="med"${asset.lodClass === 'med' ? ' selected' : ''}>Med LOD</option>
                  <option value="low"${asset.lodClass === 'low' ? ' selected' : ''}>Low LOD</option>
                  <option value="slod"${asset.lodClass === 'slod' ? ' selected' : ''}>SLOD</option>
                </select>
              </div>
              <div class="rdo-form-field">
                <label for="edit-status">Status</label>
                <select id="edit-status" name="status">
                  <option value="draft"${asset.status === 'draft' ? ' selected' : ''}>Draft</option>
                  <option value="in_review"${asset.status === 'in_review' ? ' selected' : ''}>In Review</option>
                  <option value="active"${asset.status === 'active' ? ' selected' : ''}>Active</option>
                  <option value="deprecated"${asset.status === 'deprecated' ? ' selected' : ''}>Deprecated</option>
                </select>
              </div>
            </div>

            <div class="rdo-form-row">
              <div class="rdo-form-field">
                <label for="edit-model-path">Modellpfad (.glb)</label>
                <input type="text" id="edit-model-path" name="modelPath" value="${escapeHtml(asset.modelPath ?? '')}" />
              </div>
              <div class="rdo-form-field">
                <label for="edit-thumb-url">Thumbnail / Vorschaubild</label>
                <input type="text" id="edit-thumb-url" name="thumbnailUrl" value="${escapeHtml(asset.thumbnailUrl ?? '')}" />
              </div>
            </div>

            <div class="rdo-form-row">
              <div class="rdo-form-field">
                <label for="edit-dim-x">Breite X (m)</label>
                <input type="number" step="0.01" id="edit-dim-x" name="dimX" value="${size[0]}" />
              </div>
              <div class="rdo-form-field">
                <label for="edit-dim-y">Höhe Y (m)</label>
                <input type="number" step="0.01" id="edit-dim-y" name="dimY" value="${size[1]}" />
              </div>
              <div class="rdo-form-field">
                <label for="edit-dim-z">Tiefe Z (m)</label>
                <input type="number" step="0.01" id="edit-dim-z" name="dimZ" value="${size[2]}" />
              </div>
            </div>

            <div class="rdo-form-row">
              <div class="rdo-form-field">
                <label for="edit-polycount">Polygon Count</label>
                <input type="number" id="edit-polycount" name="polyCount" value="${asset.polyCount}" />
              </div>
              <div class="rdo-form-field">
                <label for="edit-vertcount">Vertex Count</label>
                <input type="number" id="edit-vertcount" name="vertexCount" value="${asset.vertexCount}" />
              </div>
              <div class="rdo-form-field">
                <label for="edit-filesize">Dateigröße (Bytes)</label>
                <input type="number" id="edit-filesize" name="fileSizeBytes" value="${asset.fileSizeBytes}" />
              </div>
            </div>

            <div class="rdo-form-field">
              <label for="edit-tags">Schlagworte (Kommagetrennt)</label>
              <input type="text" id="edit-tags" name="tags" value="${escapeHtml(asset.tags.join(', '))}" />
            </div>

            <div class="rdo-form-row">
              <div class="rdo-form-field">
                <label for="edit-sound">Akustisches Material</label>
                <select id="edit-sound" name="soundMaterial">
                  <option value="wood"${props.soundMaterial === 'wood' ? ' selected' : ''}>Holz (Wood)</option>
                  <option value="glass"${props.soundMaterial === 'glass' ? ' selected' : ''}>Glas (Glass)</option>
                  <option value="metal"${props.soundMaterial === 'metal' ? ' selected' : ''}>Metall / Gusseisen (Metal)</option>
                  <option value="stone"${props.soundMaterial === 'stone' ? ' selected' : ''}>Stein / Mauerwerk (Stone)</option>
                  <option value="dirt"${props.soundMaterial === 'dirt' ? ' selected' : ''}>Erde / Schlamm (Dirt)</option>
                </select>
              </div>
              <div class="rdo-form-field" style="display: flex; align-items: center; gap: 16px; margin-top: 24px;">
                <label class="app-check"><input type="checkbox" name="interactable"${props.interactable ? ' checked' : ''} /> Interaktiv</label>
                <label class="app-check"><input type="checkbox" name="destructible"${props.destructible ? ' checked' : ''} /> Zerstörbar</label>
                <label class="app-check"><input type="checkbox" name="flammable"${props.flammable ? ' checked' : ''} /> Brennbar</label>
              </div>
            </div>

            <div class="rdo-modal-actions">
              <button type="button" data-action="close-modals">Abbrechen</button>
              <button type="submit" class="primary">Änderungen speichern</button>
            </div>
          </form>
        </div>
      </div>
    `;
  }

  // ==========================================
  // Event Listeners & Interaction Dispatch
  // ==========================================
  private attachEventListeners(): void {
    const listen = (node: EventTarget | null, type: string, handler: (e: Event) => void) => {
      if (!node) return;
      const guarded = (e: Event) => {
        try {
          if (!e || this.disposed || !this.container.isConnected) return;
          handler(e);
        } catch (err) {
          console.error(`[AdminAssetManager] Error handling ${type}:`, err);
        }
      };
      node.addEventListener(type, guarded);
      this.cleanupFns.push(() => node.removeEventListener(type, guarded));
    };

    // Click handler
    listen(this.container, 'click', (e) => {
      const target = (e.target as HTMLElement).closest<HTMLElement>('[data-action], [data-category], [data-channel]');
      if (!target) return;

      const action = target.dataset.action;
      const category = target.dataset.category;
      const channel = target.dataset.channel as PreviewChannel | undefined;
      const assetId = target.dataset.assetId;

      if (category) {
        this.setCategory(category);
        return;
      }

      if (channel) {
        this.setActiveChannel(channel);
        return;
      }

      if (!action) return;

      switch (action) {
        case 'select-asset':
          if (assetId) this.selectAsset(assetId);
          break;
        case 'set-view-table':
          this.setViewMode('table');
          break;
        case 'set-view-cards':
          this.setViewMode('cards');
          break;
        case 'set-view-comparison':
          this.setViewMode('comparison');
          break;
        case 'clear-comparison':
          this.clearComparison();
          break;
        case 'select-all-filtered': {
          const filtered = this.getFilteredAssets();
          const allSelected = filtered.every(a => this.comparisonIds.has(a.id));
          for (const a of filtered) {
            this.toggleComparison(a.id, !allSelected);
          }
          break;
        }
        case 'toggle-compare-single':
          if (assetId) this.toggleComparison(assetId);
          break;
        case 'open-create-modal':
          this.isCreateModalOpen = true;
          this.render();
          break;
        case 'open-edit-modal':
          if (assetId) {
            const asset = this.assets.find(a => a.id === assetId || a.slug === assetId);
            if (asset) {
              this.editingAsset = asset;
              this.render();
            }
          }
          break;
        case 'close-modals':
        case 'close-modal-backdrop':
          this.isCreateModalOpen = false;
          this.editingAsset = null;
          this.render();
          break;
        case 'clear-feedback':
          this.feedbackMessage = null;
          this.render();
          break;
        case 'clear-error':
          this.errorMessage = null;
          this.render();
          break;
        case 'deprecate-asset':
          if (assetId) void this.deprecateAsset(assetId);
          break;
        case 'delete-asset':
          if (assetId && confirm('Möchtest du dieses Asset wirklich dauerhaft löschen?')) {
            void this.deleteAsset(assetId);
          }
          break;
        case 'remove-tag': {
          const tag = target.dataset.tag;
          if (assetId && tag) void this.removeTag(assetId, tag);
          break;
        }
        case 'handoff-worldeditor':
          if (assetId) {
            const asset = this.assets.find(a => a.id === assetId || a.slug === assetId);
            if (asset) {
              const url = this.getWorldeditorUrl(asset);
              window.location.assign(url);
            }
          }
          break;
        case 'handoff-logic':
          if (assetId) {
            const asset = this.assets.find(a => a.id === assetId || a.slug === assetId);
            if (asset) {
              if (this.onNavigate) {
                this.onNavigate('admin-logic', { assetId: asset.slug });
              } else {
                window.location.assign(this.getLogicConsoleUrl(asset));
              }
            }
          }
          break;
      }
    });

    // Checkbox change handler (multi-select)
    listen(this.container, 'change', (e) => {
      const target = e.target as HTMLElement;
      if (target.matches('.rdo-asset-checkbox')) {
        const checkbox = target as HTMLInputElement;
        const id = checkbox.dataset.assetId;
        if (id) {
          this.toggleComparison(id, checkbox.checked);
        }
        return;
      }

      if (target.matches('#inspector-status-change')) {
        const select = target as HTMLSelectElement;
        const assetId = select.dataset.assetId;
        if (assetId) {
          void this.updateAsset(assetId, { status: select.value as any });
        }
        return;
      }

      if (target.matches('#rdo-filter-status')) {
        this.setStatusFilter((target as HTMLSelectElement).value);
        return;
      }

      if (target.matches('#rdo-filter-lod')) {
        this.setLodFilter((target as HTMLSelectElement).value);
        return;
      }
    });

    // Search input handler
    listen(this.container, 'input', (e) => {
      const target = e.target as HTMLElement;
      if (target.matches('[data-filter="search"]')) {
        this.setSearchQuery((target as HTMLInputElement).value);
      }
    });

    // Form submit handler
    listen(this.container, 'submit', (e) => {
      const form = e.target as HTMLFormElement;
      if (!form) return;
      e.preventDefault();

      const action = form.dataset.action;
      const assetId = form.dataset.assetId;

      if (action === 'add-tag-form' && assetId) {
        const input = form.querySelector<HTMLInputElement>('input[name="tagInput"]');
        if (input && input.value.trim()) {
          void this.addTag(assetId, input.value.trim());
          input.value = '';
        }
        return;
      }

      if (action === 'submit-create-asset') {
        const fd = new FormData(form);
        const slug = String(fd.get('slug') ?? '').trim();
        const name = String(fd.get('name') ?? '').trim();
        const category = String(fd.get('category') ?? 'furniture_rooms');
        const lodClass = String(fd.get('lodClass') ?? 'high') as any;
        const status = String(fd.get('status') ?? 'draft') as any;
        const modelPath = String(fd.get('modelPath') ?? '').trim();
        const thumbnailUrl = String(fd.get('thumbnailUrl') ?? '').trim();
        const dimX = parseFloat(String(fd.get('dimX') ?? '1')) || 1;
        const dimY = parseFloat(String(fd.get('dimY') ?? '1')) || 1;
        const dimZ = parseFloat(String(fd.get('dimZ') ?? '1')) || 1;
        const polyCount = parseInt(String(fd.get('polyCount') ?? '0'), 10) || 0;
        const vertexCount = parseInt(String(fd.get('vertexCount') ?? '0'), 10) || 0;
        const fileSizeBytes = parseInt(String(fd.get('fileSizeBytes') ?? '0'), 10) || 0;
        const tagsRaw = String(fd.get('tags') ?? '');
        const tags = tagsRaw.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
        const soundMaterial = String(fd.get('soundMaterial') ?? 'wood');
        const interactable = fd.get('interactable') === 'on';
        const destructible = fd.get('destructible') === 'on';
        const flammable = fd.get('flammable') === 'on';

        void this.createAsset({
          slug,
          name,
          category,
          lodClass,
          status,
          modelPath: modelPath || undefined,
          thumbnailUrl: thumbnailUrl || undefined,
          polyCount,
          vertexCount,
          fileSizeBytes,
          tags,
          boundingBox: {
            min: [-dimX / 2, 0, -dimZ / 2],
            max: [dimX / 2, dimY, dimZ / 2],
            size: [dimX, dimY, dimZ]
          },
          gameplayProperties: {
            soundMaterial,
            interactable,
            destructible,
            flammable
          }
        });
        return;
      }

      if (action === 'submit-edit-asset' && assetId) {
        const fd = new FormData(form);
        const name = String(fd.get('name') ?? '').trim();
        const category = String(fd.get('category') ?? '');
        const lodClass = String(fd.get('lodClass') ?? 'high') as any;
        const status = String(fd.get('status') ?? 'draft') as any;
        const modelPath = String(fd.get('modelPath') ?? '').trim();
        const thumbnailUrl = String(fd.get('thumbnailUrl') ?? '').trim();
        const dimX = parseFloat(String(fd.get('dimX') ?? '1')) || 1;
        const dimY = parseFloat(String(fd.get('dimY') ?? '1')) || 1;
        const dimZ = parseFloat(String(fd.get('dimZ') ?? '1')) || 1;
        const polyCount = parseInt(String(fd.get('polyCount') ?? '0'), 10) || 0;
        const vertexCount = parseInt(String(fd.get('vertexCount') ?? '0'), 10) || 0;
        const fileSizeBytes = parseInt(String(fd.get('fileSizeBytes') ?? '0'), 10) || 0;
        const tagsRaw = String(fd.get('tags') ?? '');
        const tags = tagsRaw.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
        const soundMaterial = String(fd.get('soundMaterial') ?? 'wood');
        const interactable = fd.get('interactable') === 'on';
        const destructible = fd.get('destructible') === 'on';
        const flammable = fd.get('flammable') === 'on';

        void this.updateAsset(assetId, {
          name,
          category,
          lodClass,
          status,
          modelPath: modelPath || undefined,
          thumbnailUrl: thumbnailUrl || undefined,
          polyCount,
          vertexCount,
          fileSizeBytes,
          tags,
          boundingBox: {
            min: [-dimX / 2, 0, -dimZ / 2],
            max: [dimX / 2, dimY, dimZ / 2],
            size: [dimX, dimY, dimZ]
          },
          gameplayProperties: {
            soundMaterial,
            interactable,
            destructible,
            flammable
          }
        });
        return;
      }
    });

    // 3D Viewport orbit / zoom listeners
    listen(this.container, 'pointerdown', (e) => {
      const pe = e as PointerEvent;
      const stage = (pe.target as HTMLElement)?.closest?.('.rdo-viewport-stage');
      if (stage) {
        this.isPointerDown = true;
        this.pointerPrevX = pe.clientX;
        this.pointerPrevY = pe.clientY;
      }
    });

    listen(this.container, 'wheel', (e) => {
      const we = e as WheelEvent;
      const stage = (we.target as HTMLElement)?.closest?.('.rdo-viewport-stage');
      if (stage && this.threeCamera) {
        we.preventDefault();
        this.threeCamera.position.z = Math.max(0.8, Math.min(25, this.threeCamera.position.z + we.deltaY * 0.005));
      }
    });

    const onPointerMove = (e: MouseEvent) => {
      if (!this.isPointerDown || !this.threeObject) return;
      const dx = e.clientX - this.pointerPrevX;
      const dy = e.clientY - this.pointerPrevY;
      this.threeObject.rotation.y += dx * 0.01;
      this.threeObject.rotation.x += dy * 0.01;
      this.pointerPrevX = e.clientX;
      this.pointerPrevY = e.clientY;
    };
    const onPointerUp = () => {
      this.isPointerDown = false;
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);
      this.cleanupFns.push(() => {
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
      });
    }
  }

  private formatBytes(bytes: number): string {
    if (bytes <= 0) return '0 Bytes';
    if (bytes < 1024) return bytes + ' Bytes';
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1048576).toFixed(2) + ' MB';
  }

  public dispose(): void {
    this.disposed = true;
    this.disposeVariantMatrix?.();
    this.disposeThreePreview();
    for (const fn of this.cleanupFns) {
      try {
        fn();
      } catch {}
    }
    this.cleanupFns = [];
    this.container.innerHTML = '';
  }
}

export function mountAssetManager(container: HTMLElement, options: AdminAssetManagerOptions = {}): AdminAssetManager {
  return new AdminAssetManager(container, options);
}
