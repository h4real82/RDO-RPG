import type { AssetCatalogItem, AssetCategory } from '@rdo-rpg/world-contracts';
import { VERIFIED_ASSET_CATALOG, getCatalogItemById } from './EditorAssetCatalog';
import './EditorAssetCatalogView.css';

export interface EditorAssetCatalogViewEvents {
  onSelect?: (item: AssetCatalogItem) => void;
  onPlace?: (item: AssetCatalogItem) => void;
}

export interface EditorAssetCatalogViewOptions {
  container?: HTMLElement;
  events?: EditorAssetCatalogViewEvents;
}

export class EditorAssetCatalogView {
  private element: HTMLElement;
  private items: AssetCatalogItem[];
  private activeCategory: AssetCategory | 'all' = 'all';
  private searchQuery = '';
  private selectedItem: AssetCatalogItem | null = null;
  private events: EditorAssetCatalogViewEvents;

  constructor(options: EditorAssetCatalogViewOptions = {}) {
    this.items = [...VERIFIED_ASSET_CATALOG];
    this.events = options.events ?? {};

    this.element = document.createElement('div');
    this.element.className = 'rdo-asset-catalog';

    // Select first approved item as initial selection
    const firstApproved = this.items.find((i) => i.runtimeApproved);
    if (firstApproved) {
      this.selectedItem = firstApproved;
    }

    this.render();

    if (options.container) {
      options.container.append(this.element);
    }
  }

  getElement(): HTMLElement {
    return this.element;
  }

  getSelectedItem(): AssetCatalogItem | null {
    return this.selectedItem;
  }

  selectItem(id: string): void {
    const item = getCatalogItemById(id);
    if (item) {
      this.selectedItem = item;
      this.render();
      try {
        this.events.onSelect?.(item);
      } catch (err) {
        console.error('Error in onSelect callback:', err);
      }
    }
  }

  private render(): void {
    this.element.innerHTML = '';

    // Header & Title
    const header = document.createElement('div');
    header.className = 'rdo-asset-header';

    const titleRow = document.createElement('div');
    titleRow.className = 'rdo-asset-title-row';

    const title = document.createElement('span');
    title.className = 'rdo-asset-title';
    title.textContent = 'Asset-Katalog';
    titleRow.append(title);
    header.append(titleRow);

    // Search bar
    const searchInput = document.createElement('input');
    searchInput.type = 'text';
    searchInput.className = 'rdo-asset-search';
    searchInput.placeholder = 'Asset suchen...';
    searchInput.value = this.searchQuery;
    searchInput.addEventListener('input', () => {
      try {
        this.searchQuery = searchInput.value.toLowerCase().trim();
        this.renderGrid();
      } catch (err) {
        console.error('Error in search input handler:', err);
      }
    });
    header.append(searchInput);

    // Category Tabs
    const tabs = document.createElement('div');
    tabs.className = 'rdo-asset-tabs';

    const categories: Array<{ id: AssetCategory | 'all'; label: string }> = [
      { id: 'all', label: 'Alle' },
      { id: 'furniture', label: 'Möbel' },
      { id: 'decor', label: 'Deko' },
      { id: 'structure', label: 'Struktur' },
      { id: 'lighting', label: 'Licht' },
      { id: 'prop', label: 'Props' },
    ];

    for (const cat of categories) {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = `rdo-asset-tab ${this.activeCategory === cat.id ? 'active' : ''}`;
      tab.textContent = cat.label;
      tab.addEventListener('click', () => {
        try {
          this.activeCategory = cat.id;
          this.render();
        } catch (err) {
          console.error('Error in category tab click handler:', err);
        }
      });
      tabs.append(tab);
    }
    header.append(tabs);
    this.element.append(header);

    // Grid container
    const gridContainer = document.createElement('div');
    gridContainer.className = 'rdo-asset-grid';
    gridContainer.id = 'rdo-asset-grid';
    this.element.append(gridContainer);
    this.renderGridItems(gridContainer);

    // Details & Placement section
    const details = document.createElement('div');
    details.className = 'rdo-asset-details';
    this.renderDetails(details);
    this.element.append(details);
  }

  private renderGrid(): void {
    const gridContainer = this.element.querySelector('#rdo-asset-grid');
    if (gridContainer instanceof HTMLElement) {
      this.renderGridItems(gridContainer);
    }
  }

  private renderGridItems(container: HTMLElement): void {
    container.innerHTML = '';

    const filtered = this.items.filter((item) => {
      const matchesCat = this.activeCategory === 'all' || item.category === this.activeCategory;
      const matchesQuery = !this.searchQuery
        || item.name.toLowerCase().includes(this.searchQuery)
        || item.tags.some((t) => t.toLowerCase().includes(this.searchQuery))
        || item.id.toLowerCase().includes(this.searchQuery);
      return matchesCat && matchesQuery;
    });

    for (const item of filtered) {
      const swatch = document.createElement('button');
      swatch.type = 'button';
      swatch.className = `rdo-asset-swatch ${item.runtimeApproved ? '' : 'unapproved'} ${this.selectedItem?.id === item.id ? 'selected' : ''}`;
      swatch.title = `${item.name} (${item.runtimeApproved ? 'Verifiziert' : 'Ungeprüft'})`;

      if (item.preview.thumbnailUrl) {
        const img = document.createElement('img');
        img.className = 'rdo-asset-thumb';
        img.src = item.preview.thumbnailUrl;
        img.alt = item.name;
        img.onerror = () => {
          img.style.display = 'none';
          const fallback = document.createElement('div');
          fallback.className = 'rdo-asset-icon-fallback';
          fallback.textContent = item.preview.iconUrl || item.category;
          swatch.append(fallback);
        };
        swatch.append(img);
      } else {
        const fallback = document.createElement('div');
        fallback.className = 'rdo-asset-icon-fallback';
        fallback.textContent = item.preview.iconUrl || item.category;
        swatch.append(fallback);
      }

      // Status badge
      const badge = document.createElement('span');
      badge.className = `rdo-asset-status-badge ${item.runtimeApproved ? 'approved' : 'candidate'}`;
      badge.textContent = item.runtimeApproved ? '✓' : '?';
      swatch.append(badge);

      swatch.addEventListener('click', () => {
        try {
          this.selectedItem = item;
          this.render();
          this.events.onSelect?.(item);
        } catch (err) {
          console.error('Error in asset swatch click handler:', err);
        }
      });

      container.append(swatch);
    }
  }

  private renderDetails(container: HTMLElement): void {
    container.innerHTML = '';

    if (!this.selectedItem) {
      const hint = document.createElement('span');
      hint.className = 'rdo-asset-meta';
      hint.textContent = 'Wähle ein Objekt aus dem Katalog.';
      container.append(hint);
      return;
    }

    const item = this.selectedItem;

    const name = document.createElement('div');
    name.className = 'rdo-asset-name';
    name.textContent = item.name;
    container.append(name);

    const dims = `${item.dimensions.x.toFixed(2)}m × ${item.dimensions.y.toFixed(2)}m × ${item.dimensions.z.toFixed(2)}m`;
    const meta = document.createElement('div');
    meta.className = 'rdo-asset-meta';
    meta.textContent = `Kategorie: ${item.category} · Maße: ${dims} · Lizenz: ${item.license}`;
    container.append(meta);

    if (item.supportedActions.length > 0) {
      const actions = document.createElement('div');
      actions.className = 'rdo-asset-meta';
      actions.textContent = `Aktionen: ${item.supportedActions.join(', ')}`;
      container.append(actions);
    }

    const actionRow = document.createElement('div');
    actionRow.className = 'rdo-asset-actions';

    const placeBtn = document.createElement('button');
    placeBtn.type = 'button';
    placeBtn.className = 'rdo-asset-place-btn';
    placeBtn.textContent = item.runtimeApproved ? 'Im Raum platzieren' : 'Nicht freigegeben (Kandidat)';
    placeBtn.disabled = !item.runtimeApproved;

    placeBtn.addEventListener('click', () => {
      try {
        if (item.runtimeApproved && this.events.onPlace) {
          this.events.onPlace(item);
        }
      } catch (err) {
        console.error('Error in place button click handler:', err);
      }
    });

    actionRow.append(placeBtn);
    container.append(actionRow);
  }
}
