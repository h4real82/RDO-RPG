// @vitest-environment happy-dom
import { Group, Mesh, MeshStandardMaterial, Texture } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { ArtworkStore, bindSaloonArtwork } from './SaloonArtwork';

const first = 'smithfields-saloon-wall-a';
const second = 'smithfields-saloon-wall-b';

function picture(root: Group, id: string, material: MeshStandardMaterial) {
  const fixture = new Group();
  fixture.name = id;
  const mesh = new Mesh(undefined, material);
  mesh.name = 'picture-landscape';
  fixture.add(mesh);
  root.add(fixture);
  return mesh;
}

function png(lastByte: number) {
  return new File([Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10, lastByte)], 'upload.png', { type: 'image/png' });
}

function fixture() {
  const stored = new Map<string, Blob>();
  const storage = {
    async read(id: string) { return stored.get(id) ?? null; },
    async write(id: string, blob: Blob | null) {
      if (blob) stored.set(id, blob);
      else stored.delete(id);
    }
  };
  const decode = vi.fn(async () => document.createElement('img'));
  const root = new Group();
  const original = new MeshStandardMaterial({ map: new Texture() });
  original.map?.repeat.set(0.5, 0.5);
  const a = picture(root, 'wall-picture-a', original);
  const b = picture(root, 'wall-picture-b', original);
  return { storage, decode, root, original, a, b };
}

describe('Saloon artwork', () => {
  it('loads independent uploads in a new scene and restores the original atlas per painting', async () => {
    const { storage, decode, root, original, a, b } = fixture();
    const previousStore = new ArtworkStore(storage, decode);
    await previousStore.replace(first, png(1));
    await previousStore.replace(second, png(2));

    const store = new ArtworkStore(storage, decode);
    const binding = bindSaloonArtwork(root, store);
    await vi.waitFor(() => {
      expect(a.material).not.toBe(original);
      expect(b.material).not.toBe(original);
    });
    expect(a.material.map).not.toBe(b.material.map);
    expect(a.material.map?.repeat.toArray()).toEqual([1, 1]);
    expect(original.map?.repeat.toArray()).toEqual([0.5, 0.5]);
    const dispose = vi.spyOn(a.material.map!, 'dispose');
    const otherMaterial = b.material;

    await store.restore(first);
    expect(a.material).toBe(original);
    expect(dispose).toHaveBeenCalledOnce();
    expect(b.material).toBe(otherMaterial);
    expect(await store.read(first)).toBeNull();
    expect(await store.read(second)).toBeInstanceOf(Blob);

    binding.dispose();
    expect(b.material).toBe(original);
  });

  it('rejects invalid files and leaves the last stored image intact', async () => {
    const { storage, decode } = fixture();
    const store = new ArtworkStore(storage, decode);
    const valid = png(1);
    await store.replace(first, valid);
    await expect(store.replace(first, new File(['bad'], 'bad.png', { type: 'image/png' }))).rejects.toThrow();
    decode.mockRejectedValueOnce(new Error('Decoding failed'));
    await expect(store.replace(first, png(2))).rejects.toThrow('Decoding failed');
    expect(await store.read(first)).toBe(valid);
  });

  it('keeps a restore request ahead of an older scene decode', async () => {
    const { storage, decode, root, original, a } = fixture();
    let resolveImage!: (image: HTMLImageElement) => void;
    decode.mockImplementationOnce(() => new Promise(resolve => { resolveImage = resolve; }));
    await storage.write(first, png(1));
    const store = new ArtworkStore(storage, decode);
    const binding = bindSaloonArtwork(root, store);
    await vi.waitFor(() => expect(decode).toHaveBeenCalledOnce());
    await store.restore(first);
    resolveImage(document.createElement('img'));
    await Promise.resolve();
    expect(a.material).toBe(original);
    binding.dispose();
  });
});
