import { Mesh, MeshStandardMaterial, SRGBColorSpace, Texture, type Object3D } from 'three';

const SALOON_FIXTURES = {
  'smithfields-saloon-wall-a': 'wall-picture-a',
  'smithfields-saloon-wall-b': 'wall-picture-b',
  'hotel-lobby-wall': 'hotel-lobby-picture',
  'hotel-upper-wall': 'hotel-upper-picture',
  'hotel-upper-lounge-wall': 'hotel-upper-lounge-picture'
} as const;

export type SaloonArtworkSlotId = keyof typeof SALOON_FIXTURES;

const STORE_NAME = 'wall-paintings';
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_IMAGE_EDGE = 4096;

interface ArtworkStorage {
  read(id: string): Promise<Blob | null>;
  write(id: string, image: Blob | null): Promise<void>;
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('Der Browserspeicher für Wandgemälde ist nicht verfügbar.'));
      return;
    }
    const request = indexedDB.open('rdo-rpg-artwork', 1);
    request.onupgradeneeded = event => {
      try {
        if (!event) return;
        request.result.createObjectStore(STORE_NAME);
      } catch (error) {
        reject(error);
        request.transaction?.abort();
      }
    };
    request.onsuccess = event => {
      try {
        if (event) resolve(request.result);
      } catch (error) {
        reject(error);
      }
    };
    request.onerror = event => {
      try {
        if (event) reject(request.error);
      } catch (error) {
        reject(error);
      }
    };
  });
}

async function transact<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const database = await openDatabase();
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, mode);
      const request = action(transaction.objectStore(STORE_NAME));
      transaction.oncomplete = event => {
        try {
          if (event) resolve(request.result);
        } catch (error) {
          reject(error);
        }
      };
      transaction.onabort = event => {
        try {
          if (event) reject(transaction.error ?? new Error('Artwork transaction was interrupted.'));
        } catch (error) {
          reject(error);
        }
      };
    });
  } finally {
    database.close();
  }
}

const browserStorage: ArtworkStorage = {
  async read(id) {
    if (typeof indexedDB === 'undefined') return null;
    const result: unknown = await transact('readonly', store => store.get(id));
    return result instanceof Blob ? result : null;
  },
  async write(id, image) {
    if (image) await transact('readwrite', store => store.put(image, id));
    else await transact('readwrite', store => store.delete(id));
  }
};

const SIGNATURES: Record<string, readonly number[]> = {
  'image/png': [137, 80, 78, 71, 13, 10, 26, 10],
  'image/jpeg': [255, 216, 255],
  'image/webp': [82, 73, 70, 70]
};

async function validateArtworkFile(image: Blob) {
  const signature = SIGNATURES[image.type];
  if (!Array.isArray(signature)) throw new Error('Bitte ein PNG-, WebP- oder JPG-Bild auswählen.');
  if (image.size > MAX_FILE_BYTES) throw new Error('Das Bild darf höchstens 10 MB groß sein.');
  const bytes = new Uint8Array(await image.slice(0, 12).arrayBuffer());
  const matchesFormat = signature.every((byte, index) => bytes[index] === byte);
  const matchesWebP = image.type !== 'image/webp' || [87, 69, 66, 80].every((byte, index) => bytes[index + 8] === byte);
  if (!matchesFormat || !matchesWebP) throw new Error('Die Datei entspricht keinem unterstützten Bildformat.');
}

async function decodeArtwork(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new Error('Das ausgewählte Bild konnte nicht gelesen werden.');
    }
    if (!image.naturalWidth || !image.naturalHeight || Math.max(image.naturalWidth, image.naturalHeight) > MAX_IMAGE_EDGE) {
      throw new Error('Breite und Höhe dürfen jeweils höchstens 4096 Pixel betragen.');
    }
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

type ArtworkListener = (blob: Blob | null, image: HTMLImageElement | null) => void;

export class ArtworkStore {
  private readonly pending = new Map<string, Promise<unknown>>();
  private readonly listeners = new Map<string, Set<ArtworkListener>>();

  constructor(
    private readonly storage: ArtworkStorage = browserStorage,
    readonly decode: (blob: Blob) => Promise<HTMLImageElement> = decodeArtwork
  ) {}

  async read(id: string) {
    await this.pending.get(id)?.catch(() => {});
    return this.storage.read(id);
  }

  replace(id: string, blob: Blob) {
    return this.enqueue(id, async () => {
      await validateArtworkFile(blob);
      const image = await this.decode(blob);
      await this.storage.write(id, blob);
      this.notify(id, blob, image);
    });
  }

  restore(id: string) {
    return this.enqueue(id, async () => {
      await this.storage.write(id, null);
      this.notify(id, null, null);
    });
  }

  subscribe(id: string, listener: ArtworkListener) {
    const listeners = this.listeners.get(id) ?? new Set<ArtworkListener>();
    this.listeners.set(id, listeners);
    listeners.add(listener);
    return () => {
      if (listeners.delete(listener) && !listeners.size) this.listeners.delete(id);
    };
  }

  private enqueue(id: string, task: () => Promise<void>) {
    const previous = this.pending.get(id) ?? Promise.resolve();
    const pending = previous.then(task, task);
    this.pending.set(id, pending);
    const clear = () => { if (this.pending.get(id) === pending) this.pending.delete(id); };
    void pending.then(clear, clear);
    return pending;
  }

  private notify(id: string, blob: Blob | null, image: HTMLImageElement | null) {
    for (const listener of this.listeners.get(id) ?? []) {
      try {
        listener(blob, image);
      } catch (error) {
        console.error('[ArtworkStore] Could not refresh artwork:', error);
      }
    }
  }
}

/** Bind after RoomAppearance has applied the original art atlas and before it is disposed. */
export function bindSaloonArtwork(interior: Object3D | undefined, store: ArtworkStore) {
  const release: (() => void)[] = [];
  for (const [id, fixtureName] of Object.entries(SALOON_FIXTURES)) {
    const fixture = interior?.getObjectByName(fixtureName);
    const canvas = fixture?.getObjectByName('picture-landscape');
    if (!(canvas instanceof Mesh) || !(canvas.material instanceof MeshStandardMaterial)) continue;
    const original = canvas.material;
    const hills = fixture?.getObjectByName('picture-hills');
    const hillsVisible = hills?.visible;
    let custom: MeshStandardMaterial | undefined;
    let revision = 0;
    const apply = (image: HTMLImageElement | null) => {
      if (custom) {
        custom.map?.dispose();
        custom.dispose();
        custom = undefined;
      }
      if (image) {
        const texture = new Texture(image);
        texture.colorSpace = SRGBColorSpace;
        texture.anisotropy = original.map?.anisotropy ?? 1;
        texture.needsUpdate = true;
        custom = original.clone();
        custom.map = texture;
        custom.color.set(0xffffff);
      }
      canvas.material = custom ?? original;
      if (hills && hillsVisible !== undefined) hills.visible = image ? false : hillsVisible;
    };

    const unsubscribe = store.subscribe(id, (_blob, image) => {
      revision++;
      apply(image);
    });
    const initialRevision = revision;
    void store.read(id).then(async blob => {
      if (!blob || revision !== initialRevision) return;
      const image = await store.decode(blob);
      if (revision === initialRevision) apply(image);
    }).catch(error => console.warn('[SaloonArtwork] Could not load a saved painting:', error));
    release.push(() => {
      revision++;
      unsubscribe();
      apply(null);
    });
  }

  return { dispose() { release.splice(0).forEach(dispose => dispose()); } };
}
