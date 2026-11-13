import { Group, Material, Mesh, SkinnedMesh, type AnimationClip, type Skeleton } from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { disposeObjectResources } from './ResourceDisposer';

/** Geometry plus the clips that came with it (characters ship an idle loop). */
export interface ModelAsset { scene: Group; animations: AnimationClip[]; }
interface Entry { source: Promise<ModelAsset>; references: number; }

const hasSkinnedMesh = (root: Group): boolean => {
  let found = false;
  root.traverse((node) => { if ((node as unknown as { isSkinnedMesh?: boolean }).isSkinnedMesh) found = true; });
  return found;
};

/** Static drawable leases: shared geometry/textures, independent occlusion materials. */
export class ModelAssetCache {
  private readonly entries = new Map<string, Entry>();

  constructor(private readonly load: (asset: string) => Promise<ModelAsset>) {}

  async acquire(asset: string): Promise<{ instance: Group; animations: AnimationClip[]; dispose(): void }> {
    let entry = this.entries.get(asset);
    if (!entry) {
      entry = { source: Promise.resolve().then(() => this.load(asset)), references: 0 };
      this.entries.set(asset, entry);
    }
    const owned = entry;
    owned.references += 1;
    let source: ModelAsset;
    try { source = await owned.source; }
    catch (error) {
      owned.references -= 1;
      if (owned.references === 0 && this.entries.get(asset) === owned) this.entries.delete(asset);
      throw error;
    }
    // SkeletonUtils keeps skinned clones bound to their own bones; plain clone
    // would leave every copy driven by the first instance's skeleton.
    const instance = (hasSkinnedMesh(source.scene) ? cloneSkinned(source.scene) : source.scene.clone(true)) as Group;
    const materials = new Set<Material>();
    const skeletons = new Set<Skeleton>();
    const clone = (material: Material): Material => {
      // Source material reuse does not imply that separate meshes/slots occlude together.
      const result = material.clone();
      result.onBeforeCompile = material.onBeforeCompile;
      result.customProgramCacheKey = material.customProgramCacheKey;
      materials.add(result);
      return result;
    };
    instance.traverse((node) => {
      if (node instanceof SkinnedMesh) skeletons.add(node.skeleton);
      if (node instanceof Mesh) node.material = Array.isArray(node.material) ? node.material.map(clone) : clone(node.material);
    });
    let released = false;
    return { instance, animations: source.animations, dispose: () => {
      if (released) return;
      released = true;
      for (const skeleton of skeletons) skeleton.dispose();
      for (const material of materials) material.dispose();
      owned.references -= 1;
      if (owned.references === 0) {
        this.entries.delete(asset);
        disposeObjectResources(source.scene);
      }
    } };
  }
}
