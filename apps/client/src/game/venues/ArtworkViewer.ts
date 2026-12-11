import { VenueDialog, text } from './VenueDialog';
import { sceneAssetUrl } from '../world/SceneSource';
import { ArtworkStore, type SaloonArtworkSlotId } from './SaloonArtwork';
import './Venues.css';

export interface ArtworkSlot {
  id: string;
  title: string;
  artist?: string;
  year?: string;
  aspect: string;
  recommendedSize: string;
  defaultUrl: string;
  currentUrl?: string;
  originalAtlasQuadrant?: 'bottom-right';
}

export const DEFAULT_SALOON_ARTWORK: ArtworkSlot = {
  id: 'smithfields-saloon-wall-a',
  title: 'Wandgemälde A',
  aspect: '4:3',
  recommendedSize: '1024 × 768 px (PNG / WebP / JPG)',
  defaultUrl: sceneAssetUrl('interiors/smithfields-saloon/textures/val_cs_salpaintings08_ab.png'),
  originalAtlasQuadrant: 'bottom-right'
};

export const SALOON_ARTWORK_SLOTS: Record<SaloonArtworkSlotId, ArtworkSlot> = {
  'smithfields-saloon-wall-a': DEFAULT_SALOON_ARTWORK,
  'smithfields-saloon-wall-b': {
    ...DEFAULT_SALOON_ARTWORK,
    id: 'smithfields-saloon-wall-b',
    title: 'Wandgemälde B'
  },
  'hotel-lobby-wall': { ...DEFAULT_SALOON_ARTWORK, id: 'hotel-lobby-wall', title: 'Wandgemälde in der Hotellobby' },
  'hotel-upper-wall': { ...DEFAULT_SALOON_ARTWORK, id: 'hotel-upper-wall', title: 'Wandgemälde im Hotelzimmer' },
  'hotel-upper-lounge-wall': { ...DEFAULT_SALOON_ARTWORK, id: 'hotel-upper-lounge-wall', title: 'Wandgemälde in der Hotellounge' }
};

interface ArtworkViewerOptions {
  store?: ArtworkStore;
}

export class ArtworkViewer {
  private dialog?: VenueDialog;
  private releasePreview?: () => void;
  private readonly store: ArtworkStore;
  private readonly onTextureUpdated?: (url: string) => void;

  constructor(options: ArtworkViewerOptions | ((url: string) => void) = {}) {
    this.store = (typeof options === 'function' ? undefined : options.store) ?? new ArtworkStore();
    if (typeof options === 'function') this.onTextureUpdated = options;
  }

  get isOpen(): boolean {
    return Boolean(this.dialog?.isOpen);
  }

  open(parent: HTMLElement, slot: ArtworkSlot = DEFAULT_SALOON_ARTWORK): VenueDialog {
    this.close();

    const dialog = new VenueDialog(parent, 'Wandgemälde · Detailansicht & Anpassung', () => {
      this.close();
    });
    this.dialog = dialog;
    dialog.panel.dataset.venue = 'artwork-viewer';
    dialog.panel.dataset.artworkSlot = slot.id;

    this.render(dialog, slot);
    return dialog;
  }

  close(): void {
    try {
      const dialog = this.dialog;
      this.dialog = undefined;
      this.releasePreview?.();
      this.releasePreview = undefined;
      dialog?.close();
    } catch (err) {
      console.error('[ArtworkViewer] Error closing dialog:', err);
    }
  }

  private render(dialog: VenueDialog, slot: ArtworkSlot): void {
    const container = document.createElement('div');
    container.className = 'rdo-artwork-viewer-container';
    container.style.display = 'flex';
    container.style.flexDirection = 'column';
    container.style.alignItems = 'center';
    container.style.gap = '16px';
    container.style.padding = '8px 0';

    // 1. Victorian Ornate Frame Wrapper
    const frame = document.createElement('div');
    frame.className = 'rdo-artwork-frame';
    frame.style.border = '10px solid #78522e';
    frame.style.outline = '4px solid #c8a35e';
    frame.style.borderRadius = '4px';
    frame.style.boxShadow = '0 12px 36px rgba(0,0,0,0.7), inset 0 0 20px rgba(0,0,0,0.5)';
    frame.style.background = '#150f0c';
    frame.style.padding = '8px';
    frame.style.maxWidth = '100%';
    frame.style.display = 'flex';
    frame.style.justifyContent = 'center';

    const canvas = document.createElement('div');
    canvas.style.overflow = 'hidden';
    const img = document.createElement('img');
    img.alt = slot.title;
    img.style.maxWidth = 'min(580px, 85vw)';
    img.style.maxHeight = '360px';
    img.style.objectFit = 'contain';
    img.style.display = 'block';
    canvas.append(img);
    frame.append(canvas);
    container.append(frame);

    // 2. Painting Legend & Details
    const captionBox = document.createElement('div');
    captionBox.style.textAlign = 'center';
    captionBox.style.maxWidth = '600px';

    const titleEl = text('h3', slot.title, captionBox);
    titleEl.style.margin = '4px 0';
    titleEl.style.fontSize = '20px';
    titleEl.style.color = '#382215';

    const attribution = [slot.artist, slot.year].filter(Boolean).join(', ');
    if (attribution) {
      const metaEl = text('p', attribution, captionBox);
      metaEl.style.margin = '0 0 8px 0';
      metaEl.style.fontStyle = 'italic';
      metaEl.style.color = '#6a513d';
    }

    const specNote = text(
      'p',
      `Format ${slot.aspect} · Empfohlen ${slot.recommendedSize}`,
      captionBox
    );
    specNote.style.fontSize = '13px';
    specNote.style.margin = '0 0 12px 0';
    specNote.style.color = '#7d6148';

    container.append(captionBox);

    // 3. Custom Image Upload / Replacement Action
    const actionsRow = document.createElement('div');
    actionsRow.style.display = 'flex';
    actionsRow.style.gap = '12px';
    actionsRow.style.flexWrap = 'wrap';
    actionsRow.style.justifyContent = 'center';

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = 'image/png,image/webp,image/jpeg';
    fileInput.style.display = 'none';

    actionsRow.append(fileInput);
    const uploadBtn = dialog.button('Eigenes Bild auswählen', () => fileInput.click(), actionsRow);
    uploadBtn.className = 'rdo-venue__btn';
    const resetBtn = dialog.button('Originalbild wiederherstellen', () => change(null), actionsRow);
    resetBtn.className = 'rdo-venue__btn';

    const change = async (file: File | null) => {
      uploadBtn.disabled = true;
      resetBtn.disabled = true;
      try {
        if (file) await this.store.replace(slot.id, file);
        else await this.store.restore(slot.id);
        if (!dialog.isOpen) return;
        dialog.status.textContent = file
          ? `„${file.name}“ wurde für diesen Rahmen gespeichert.`
          : 'Originalgemälde wiederhergestellt.';
        this.onTextureUpdated?.(previewUrl ?? slot.defaultUrl);
      } catch (error) {
        console.error('[ArtworkViewer] Could not update the painting:', error);
        if (dialog.isOpen) dialog.status.textContent = error instanceof Error
          ? error.message : 'Das Bild konnte nicht gespeichert werden.';
      } finally {
        uploadBtn.disabled = false;
        resetBtn.disabled = false;
      }
    };
    dialog.listen(fileInput, 'change', () => {
      const file = fileInput.files?.[0];
      fileInput.value = '';
      if (file && !uploadBtn.disabled) void change(file);
    });

    let previewUrl: string | undefined;
    const show = (blob: Blob | null) => {
      const nextUrl = blob ? URL.createObjectURL(blob) : undefined;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = nextUrl;
      resetBtn.hidden = !blob;
      const atlas = !blob && !slot.currentUrl && slot.originalAtlasQuadrant === 'bottom-right';
      canvas.style.position = atlas ? 'relative' : '';
      canvas.style.width = atlas ? 'min(480px, 65vw, 45vh)' : '';
      canvas.style.aspectRatio = atlas ? slot.aspect.replace(':', ' / ') : '';
      img.style.position = atlas ? 'absolute' : '';
      img.style.width = atlas ? '200%' : '';
      img.style.height = atlas ? '200%' : '';
      img.style.maxWidth = atlas ? 'none' : 'min(580px, 85vw)';
      img.style.maxHeight = atlas ? 'none' : '360px';
      img.style.objectFit = atlas ? 'fill' : 'contain';
      img.style.transform = atlas ? 'translate(-50%, -50%)' : '';
      img.src = previewUrl ?? slot.currentUrl ?? slot.defaultUrl;
    };
    show(null);
    let updated = false;
    const unsubscribe = this.store.subscribe(slot.id, blob => {
      updated = true;
      show(blob);
    });
    void this.store.read(slot.id).then(blob => {
      if (dialog.isOpen && !updated && blob) show(blob);
    }).catch(error => {
      console.warn('[ArtworkViewer] Could not read the saved painting:', error);
      if (dialog.isOpen && !updated) dialog.status.textContent = 'Gespeichertes Bild konnte nicht geladen werden.';
    });
    this.releasePreview = () => {
      unsubscribe();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };

    container.append(actionsRow);
    dialog.content.append(container);
  }
}
