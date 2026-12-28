import { CHUNK_SIZE, getChunkId, type WorldManifest, type WorldPlacement } from '@rdo-rpg/world-contracts';

export interface ChunkResource {
  dispose(): void;
}

export type PlacementFactory = (placement: WorldPlacement) => Promise<ChunkResource>;
const PLACEMENT_LOAD_CONCURRENCY = 6;

function isVisualDressing(placement: WorldPlacement): boolean {
  return Boolean(placement.tags?.includes('role:dressing') && placement.tags.includes('collision:none'));
}

export class WorldChunkManager {
  private readonly placementsByChunk = new Map<string, WorldPlacement[]>();
  private readonly loadedChunks = new Map<string, ChunkResource[]>();
  private readonly loadedPlacementIds = new Map<string, Set<string>>();
  private readonly completeChunks = new Set<string>();
  private readonly failedChunks = new Set<string>();
  private readinessRevision = 0;
  private updateQueue: Promise<void> = Promise.resolve();
  private pendingPosition: { x: number; z: number } | undefined;
  private updating = false;
  private disposed = false;

  constructor(private readonly manifest: WorldManifest, private readonly instantiate: PlacementFactory) {
    for (const placement of manifest.placements) {
      const key = (placement.chunkId === 'global' || placement.tags?.includes('persistent')) ? 'global' : placement.chunkId;
      const placements = this.placementsByChunk.get(key) ?? [];
      placements.push(placement);
      this.placementsByChunk.set(key, placements);
    }
  }

  async update(playerX: number, playerZ: number): Promise<void> {
    if (this.disposed) return;
    this.pendingPosition = { x: playerX, z: playerZ };
    if (!this.updating) {
      this.updating = true;
      this.updateQueue = Promise.resolve().then(async () => {
        try {
          while (this.pendingPosition && !this.disposed) {
            const position = this.pendingPosition;
            this.pendingPosition = undefined;
            await this.applyUpdate(position.x, position.z);
          }
        } catch (error) {
          console.error('Could not update world chunks.', error);
        } finally {
          this.updating = false;
        }
      });
    }
    return this.updateQueue;
  }

  /** Load only the player's current chunk (plus persistent world assets) for startup. */
  async prepareSpawnRegion(playerX: number, playerZ: number, nearbyRadius?: number): Promise<void> {
    if (this.disposed) return;
    const wanted = new Set<string>();
    if (this.placementsByChunk.has('global')) wanted.add('global');
    wanted.add(getChunkId(playerX, playerZ));
    const filter = nearbyRadius === undefined ? undefined : (placement: WorldPlacement, chunkId: string) =>
      chunkId === 'global' || placement.layer === 'terrain'
      || Math.hypot(placement.position.x - playerX, placement.position.z - playerZ) <= nearbyRadius;
    await this.applyUpdate(playerX, playerZ, wanted, filter);
  }

  private async applyUpdate(playerX: number, playerZ: number, selectedChunks?: Set<string>, filter?: (placement: WorldPlacement, chunkId: string) => boolean): Promise<void> {
    if (this.disposed) return;
    const wanted = selectedChunks ?? this.getNeighbourhood(playerX, playerZ);
    const activeChunk = getChunkId(playerX, playerZ);
    for (const chunkId of wanted) {
      if (this.disposed) break;
      if (this.completeChunks.has(chunkId)) continue;
      const resources = this.loadedChunks.get(chunkId) ?? [];
      const loaded = this.loadedPlacementIds.get(chunkId) ?? new Set<string>();
      const allPlacements = this.placementsByChunk.get(chunkId) ?? [];
      const placements = allPlacements.filter(placement => !loaded.has(placement.id) && (!filter || filter(placement, chunkId)));
      if (!selectedChunks && chunkId === activeChunk) {
        const distance = ({ position }: WorldPlacement) => Math.hypot(position.x - playerX, position.z - playerZ);
        placements.sort((a, b) => Number(isVisualDressing(a)) - Number(isVisualDressing(b)) || distance(a) - distance(b));
      }
      const loadPlacement = async (placement: WorldPlacement): Promise<void> => {
        try { resources.push(await this.instantiate(placement)); }
        catch (error) {
          this.failedChunks.add(chunkId);
          console.error(`Could not instantiate world placement ${placement.id}.`, error);
        } finally { loaded.add(placement.id); }
      };
      if (placements.length < PLACEMENT_LOAD_CONCURRENCY) {
        for (const placement of placements) {
          if (this.disposed) break;
          await loadPlacement(placement);
        }
      } else {
      let nextPlacement = 0;
      const workerCount = PLACEMENT_LOAD_CONCURRENCY;
      await Promise.all(Array.from({ length: workerCount }, async () => {
        while (!this.disposed && nextPlacement < placements.length) {
          const placement = placements[nextPlacement++];
          await loadPlacement(placement);
        }
      }));
      }
      if (this.disposed || !wanted.has(chunkId)) this.disposeResources(resources);
      else {
        this.loadedChunks.set(chunkId, resources);
        this.loadedPlacementIds.set(chunkId, loaded);
        if (loaded.size >= allPlacements.length) {
          this.completeChunks.add(chunkId);
          this.readinessRevision++;
        }
      }
    }
    for (const [chunkId, resources] of this.loadedChunks) {
      if (wanted.has(chunkId)) continue;
      this.disposeResources(resources);
      this.loadedChunks.delete(chunkId);
      this.loadedPlacementIds.delete(chunkId);
      this.completeChunks.delete(chunkId);
      this.failedChunks.delete(chunkId);
      this.readinessRevision++;
    }
  }

  dispose(): void {
    this.disposed = true;
    this.pendingPosition = undefined;
    for (const resources of this.loadedChunks.values()) this.disposeResources(resources);
    this.loadedChunks.clear();
    this.loadedPlacementIds.clear();
    this.completeChunks.clear();
    this.failedChunks.clear();
  }

  get traversalRevision(): number {
    return this.readinessRevision;
  }

  isRegionReady(x: number, z: number): boolean {
    return !this.disposed && [...this.getNeighbourhood(x, z)].every(id => this.completeChunks.has(id) && !this.failedChunks.has(id));
  }

  isTraversalReady(x: number, z: number): boolean {
    const id = getChunkId(x, z);
    return this.isPositionReady(x, z) && this.completeChunks.has(id)
      && (!this.placementsByChunk.has('global') || this.completeChunks.has('global'));
  }

  isPositionReady(x: number, z: number): boolean {
    if (this.disposed) return false;
    const chunkId = getChunkId(x, z);
    return (!this.placementsByChunk.has('global') || (this.loadedChunks.has('global') && !this.failedChunks.has('global')))
      && this.loadedChunks.has(chunkId) && !this.failedChunks.has(chunkId);
  }

  async prepareRegion(x: number, z: number): Promise<void> {
    await this.update(x, z);
    if (!this.isRegionReady(x, z)) throw new Error('Die Straßenumgebung ist nicht vollständig geladen.');
  }

  async waitForIdle(): Promise<void> {
    await this.updateQueue;
  }

  private getNeighbourhood(playerX: number, playerZ: number): Set<string> {
    const chunks = new Set<string>();
    if (this.placementsByChunk.has('global')) chunks.add('global');
    chunks.add(getChunkId(playerX, playerZ));
    for (let x = -1; x <= 1; x += 1) {
      for (let z = -1; z <= 1; z += 1) {
        chunks.add(getChunkId(playerX + x * CHUNK_SIZE, playerZ + z * CHUNK_SIZE));
      }
    }
    return chunks;
  }

  private disposeResources(resources: ChunkResource[]): void {
    for (const resource of resources) {
      try {
        resource.dispose();
      } catch (error) {
        console.error('Could not dispose world resource.', error);
      }
    }
  }
}
