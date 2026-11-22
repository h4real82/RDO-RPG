import type { EditorMaterial, MaterialCategory } from '@rdo-rpg/world-contracts';
import './EditorMaterialPalette.css';

export const WESTERN_MATERIALS: EditorMaterial[] = [
  {
    id: 'val_hotel_tiletst2_ab',
    label: 'Hotel Kachelboden (Bad & Flur)',
    category: 'floor',
    textureUrl: '/runtime/valentine/verified-scene/textures/dressing/val_hotel_tiletst2_ab.png',
    previewUrl: '/runtime/valentine/verified-scene/textures/dressing/val_hotel_tiletst2_ab.png',
    defaultRepeat: [2, 2],
    defaultOffset: [0, 0],
    defaultGain: 1.0,
    description: 'Historischer Keramik-Kachelboden für Hotel-Badezimmer und Flure.',
  },
  {
    id: 'val_hotel_wallpaper01_ab',
    label: 'Hotel Wandtapete Hell',
    category: 'wall',
    textureUrl: '/runtime/valentine/verified-scene/textures/dressing/val_hotel_wallpaper01_ab.png',
    previewUrl: '/runtime/valentine/verified-scene/textures/dressing/val_hotel_wallpaper01_ab.png',
    defaultRepeat: [1, 1],
    defaultOffset: [0, 0],
    defaultGain: 1.0,
    description: 'Gestreifte helle Viktorianische Papiertapete.',
  },
  {
    id: 'val_warm_pine_floor_albedo',
    label: 'Kiefernholz Dielenboden',
    category: 'floor',
    textureUrl: '/runtime/valentine/verified-scene/interiors/warm-palette/textures/val_warm_pine_floor_albedo.jpg',
    previewUrl: '/runtime/valentine/verified-scene/interiors/warm-palette/textures/val_warm_pine_floor_albedo.jpg',
    defaultRepeat: [1, 1],
    defaultOffset: [0, 0],
    defaultGain: 1.0,
    description: 'Klassische warme Kiefernholzdielen für Zimmer und Saloons.',
  },
  {
    id: 'val_victorian_damask_wallpaper',
    label: 'Viktorianische Damasttapete Rot',
    category: 'wall',
    textureUrl: '/runtime/valentine/verified-scene/interiors/warm-palette/textures/val_victorian_damask_wallpaper.jpg',
    previewUrl: '/runtime/valentine/verified-scene/interiors/warm-palette/textures/val_victorian_damask_wallpaper.jpg',
    defaultRepeat: [1, 1],
    defaultOffset: [0, 0],
    defaultGain: 1.0,
    description: 'Elegante dunkelrote Damasttapete für Lounges und Hotelzimmer.',
  },
  {
    id: 'val_ornate_saloon_carpet',
    label: 'Saloon Orientteppich',
    category: 'decor',
    textureUrl: '/runtime/valentine/verified-scene/interiors/warm-palette/textures/val_ornate_saloon_carpet.jpg',
    previewUrl: '/runtime/valentine/verified-scene/interiors/warm-palette/textures/val_ornate_saloon_carpet.jpg',
    defaultRepeat: [1, 1],
    defaultOffset: [0, 0],
    defaultGain: 1.0,
    description: 'Verzierter roter Wollteppich für Kaminbereiche und Spieltische.',
  },
  {
    id: 'val_boardwalk_weathered',
    label: 'Verwitterte Holzplanken (Boardwalk)',
    category: 'exterior',
    textureUrl: '/runtime/valentine/verified-scene/textures/dressing/val_sal2_woodplank03_ab.png',
    previewUrl: '/runtime/valentine/verified-scene/textures/dressing/val_sal2_woodplank03_ab.png',
    defaultRepeat: [2, 2],
    defaultOffset: [0, 0],
    defaultGain: 1.0,
    description: 'Wettergegerbte Außenplanken für Holzstege und Veranden.',
  },
  {
    id: 'val_sal2_woodplank03_ab',
    label: 'Eichen-Holzdielen (Saloon)',
    category: 'floor',
    textureUrl: '/runtime/valentine/verified-scene/textures/dressing/val_sal2_woodplank03_ab.png',
    previewUrl: '/runtime/valentine/verified-scene/textures/dressing/val_sal2_woodplank03_ab.png',
    defaultRepeat: [1, 1],
    defaultOffset: [0, 0],
    defaultGain: 1.0,
    description: 'Robuste Eichenbalkendielen für stark beanspruchte Gasträume.',
  },
  {
    id: 'val_jail_woodbeam01_ab',
    label: 'Gefängnis Holzbalken & Wand',
    category: 'wall',
    textureUrl: '/runtime/valentine/verified-scene/textures/dressing/val_jail_woodbeam01_ab.png',
    previewUrl: '/runtime/valentine/verified-scene/textures/dressing/val_jail_woodbeam01_ab.png',
    defaultRepeat: [1, 1],
    defaultOffset: [0, 0],
    defaultGain: 1.0,
    description: 'Robuste behauene Holzbalken für tragende Wände und Trennwände.',
  },
];

export interface MaterialPaletteEvents {
  onSelect?: (material: EditorMaterial, repeat: [number, number]) => void;
  onRepeatChange?: (materialId: string, repeat: [number, number]) => void;
}

export class EditorMaterialPalette {
  private element: HTMLElement;
  private materials: EditorMaterial[];
  private selectedMaterial: EditorMaterial | null = null;
  private repeatX = 1;
  private repeatY = 1;
  private activeCategory: MaterialCategory | 'all' = 'all';
  private events: MaterialPaletteEvents;

  constructor(options: {
    container?: HTMLElement;
    materials?: EditorMaterial[];
    events?: MaterialPaletteEvents;
  } = {}) {
    this.materials = options.materials ?? WESTERN_MATERIALS;
    this.events = options.events ?? {};
    this.element = document.createElement('div');
    this.element.className = 'rdo-material-palette';
    this.render();

    if (options.container) {
      options.container.append(this.element);
    }
  }

  getElement(): HTMLElement {
    return this.element;
  }

  getSelectedMaterial(): EditorMaterial | null {
    return this.selectedMaterial;
  }

  getRepeat(): [number, number] {
    return [this.repeatX, this.repeatY];
  }

  setSelectedMaterial(id: string, repeat?: [number, number]): void {
    const mat = this.materials.find(m => m.id === id);
    if (mat) {
      this.selectedMaterial = mat;
      if (repeat) {
        this.repeatX = repeat[0];
        this.repeatY = repeat[1];
      } else {
        this.repeatX = mat.defaultRepeat[0];
        this.repeatY = mat.defaultRepeat[1];
      }
      this.render();
      this.events.onSelect?.(mat, [this.repeatX, this.repeatY]);
    }
  }

  private render(): void {
    this.element.innerHTML = '';

    // Header & Filter-Tabs
    const header = document.createElement('div');
    header.className = 'rdo-material-header';

    const title = document.createElement('span');
    title.className = 'rdo-material-title';
    title.textContent = 'Materialien';
    header.append(title);

    const tabs = document.createElement('div');
    tabs.className = 'rdo-material-tabs';

    const categories: Array<{ id: MaterialCategory | 'all'; label: string }> = [
      { id: 'all', label: 'Alle' },
      { id: 'floor', label: 'Böden' },
      { id: 'wall', label: 'Wände' },
      { id: 'decor', label: 'Deko' },
      { id: 'exterior', label: 'Außen' },
    ];

    for (const cat of categories) {
      const tab = document.createElement('button');
      tab.type = 'button';
      tab.className = `rdo-material-tab ${this.activeCategory === cat.id ? 'active' : ''}`;
      tab.textContent = cat.label;
      tab.addEventListener('click', () => {
        this.activeCategory = cat.id;
        this.render();
      });
      tabs.append(tab);
    }
    header.append(tabs);
    this.element.append(header);

    // Kachel-Grid (56x56 Swatches)
    const grid = document.createElement('div');
    grid.className = 'rdo-material-grid';

    const filtered = this.activeCategory === 'all'
      ? this.materials
      : this.materials.filter(m => m.category === this.activeCategory);

    for (const mat of filtered) {
      const swatch = document.createElement('button');
      swatch.type = 'button';
      swatch.className = `rdo-material-swatch ${this.selectedMaterial?.id === mat.id ? 'selected' : ''}`;
      swatch.title = `${mat.label} (${mat.category})`;
      swatch.draggable = true;

      // Vorschau-Hintergrund
      swatch.style.backgroundImage = `url(${mat.previewUrl ?? mat.textureUrl})`;

      const badge = document.createElement('span');
      badge.className = 'rdo-material-badge';
      badge.textContent = mat.label;
      swatch.append(badge);

      // Klick-Auswahl
      swatch.addEventListener('click', () => {
        this.selectedMaterial = mat;
        this.repeatX = mat.defaultRepeat[0];
        this.repeatY = mat.defaultRepeat[1];
        this.render();
        this.events.onSelect?.(mat, [this.repeatX, this.repeatY]);
      });

      // Drag-Event
      swatch.addEventListener('dragstart', event => {
        if (event.dataTransfer) {
          event.dataTransfer.setData('text/plain', mat.id);
          event.dataTransfer.setData('application/x-rdo-material', JSON.stringify({
            id: mat.id,
            repeat: [this.repeatX, this.repeatY],
          }));
          event.dataTransfer.effectAllowed = 'copy';
        }
      });

      grid.append(swatch);
    }
    this.element.append(grid);

    // Steuerung Repeat X / Y
    if (this.selectedMaterial) {
      const controls = document.createElement('div');
      controls.className = 'rdo-material-controls';

      const label = document.createElement('div');
      label.className = 'rdo-material-active-label';
      label.textContent = `Aktiv: ${this.selectedMaterial.label}`;
      controls.append(label);

      const repeatRow = document.createElement('div');
      repeatRow.className = 'rdo-material-repeat-row';

      const labelX = document.createElement('label');
      labelX.textContent = 'Repeat X:';
      const inputX = document.createElement('input');
      inputX.type = 'number';
      inputX.step = '0.1';
      inputX.min = '0.1';
      inputX.max = '20';
      inputX.value = this.repeatX.toString();
      inputX.addEventListener('change', () => {
        const val = parseFloat(inputX.value);
        if (Number.isFinite(val) && val > 0) {
          this.repeatX = val;
          if (this.selectedMaterial) {
            this.events.onRepeatChange?.(this.selectedMaterial.id, [this.repeatX, this.repeatY]);
          }
        }
      });
      labelX.append(inputX);
      repeatRow.append(labelX);

      const labelY = document.createElement('label');
      labelY.textContent = 'Repeat Y:';
      const inputY = document.createElement('input');
      inputY.type = 'number';
      inputY.step = '0.1';
      inputY.min = '0.1';
      inputY.max = '20';
      inputY.value = this.repeatY.toString();
      inputY.addEventListener('change', () => {
        const val = parseFloat(inputY.value);
        if (Number.isFinite(val) && val > 0) {
          this.repeatY = val;
          if (this.selectedMaterial) {
            this.events.onRepeatChange?.(this.selectedMaterial.id, [this.repeatX, this.repeatY]);
          }
        }
      });
      labelY.append(inputY);
      repeatRow.append(labelY);

      controls.append(repeatRow);
      this.element.append(controls);
    }
  }
}
