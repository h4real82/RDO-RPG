import { describe, expect, it, vi } from 'vitest';
import type { WorldManifest, WorldPlacement } from '@rdo-rpg/world-contracts';

import { WorldChunkManager } from './WorldChunkManager';
import { disposeObjectResources } from './ResourceDisposer';
import { RoadRecovery } from '../player/RoadRecovery';

const manifest: WorldManifest = {
  version: 1,
  world: 'valentine',
  placements: [
    {
      id: 'saloon', asset: 'models/valentine/saloon.glb', position: { x: 1, y: 0.005, z: 1 },
      rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 }, layer: 'buildings', chunkId: '0:0', lod: 0,
    },
    {
      id: 'station', asset: 'models/valentine/station.glb', position: { x: 251, y: 0.005, z: 1 },
      rotation: { x: 0, y: 0, z: 0 }, scale: { x: 1, y: 1, z: 1 }, layer: 'buildings', chunkId: '1:0', lod: 0,
    },
  ],
};

describe('WorldChunkManager', () => {
  it('prepares only the spawn chunk before streaming the surrounding region', async () => {
    const instantiate = vi.fn<[WorldPlacement], Promise<{ dispose(): void }>>(async () => ({ dispose() {} }));
    const manager = new WorldChunkManager(manifest, instantiate);

    expect(manager.traversalRevision).toBe(0);
    await manager.prepareSpawnRegion(1, 1);

    expect(instantiate.mock.calls.map(([placement]) => placement.id)).toEqual(['saloon']);
    expect(manager.isPositionReady(1, 1)).toBe(true);
    expect(manager.isRegionReady(1, 1)).toBe(false);
    const afterSpawn = manager.traversalRevision;
    expect(afterSpawn).toBeGreaterThan(0);
    await manager.update(1, 1);
    expect(manager.isRegionReady(1, 1)).toBe(true);
    expect(manager.traversalRevision).toBeGreaterThan(afterSpawn);
    manager.dispose();
  });

  it('preloads nearby placements and all terrain, then streams the rest of the same chunk', async () => {
    const near = { ...manifest.placements[0], id: 'near', position: { x: 1, y: 0, z: 1 } };
    const far = { ...manifest.placements[0], id: 'far', position: { x: 120, y: 0, z: 1 } };
    const terrain = { ...manifest.placements[0], id: 'terrain', layer: 'terrain' as const, position: { x: 220, y: 0, z: 1 } };
    const placements = [near, far, terrain];
    const instantiate = vi.fn<[WorldPlacement], Promise<{ dispose(): void }>>(async () => ({ dispose() {} }));
    const manager = new WorldChunkManager({ ...manifest, placements }, instantiate);

    await manager.prepareSpawnRegion(1, 1, 10);

    expect(instantiate.mock.calls.map(([placement]) => placement.id)).toEqual(['near', 'terrain']);
    expect(manager.isPositionReady(1, 1)).toBe(true);
    expect(manager.isRegionReady(1, 1)).toBe(false);

    await manager.update(1, 1);

    expect(instantiate.mock.calls.map(([placement]) => placement.id)).toEqual(['near', 'terrain', 'far']);
    expect(manager.isRegionReady(1, 1)).toBe(true);
    manager.dispose();
  });

  it('instantiates a chunk with bounded parallelism instead of serial placement loading', async () => {
    let active = 0;
    let maximumActive = 0;
    const placements = Array.from({ length: 10 }, (_, index) => ({
      ...manifest.placements[0], id: `parallel-${index}`, chunkId: '0:0',
    }));
    const manager = new WorldChunkManager({ ...manifest, placements }, async () => {
      active += 1;
      maximumActive = Math.max(maximumActive, active);
      await new Promise(resolve => setTimeout(resolve, 0));
      active -= 1;
      return { dispose() {} };
    });

    await manager.update(1, 1);

    expect(maximumActive).toBeGreaterThan(1);
    expect(maximumActive).toBeLessThanOrEqual(6);
    expect(manager.isRegionReady(1, 1)).toBe(true);
    manager.dispose();
  });

  it('finishes loading the spawn chunk before loading adjacent chunks', async () => {
    const near = { ...manifest.placements[0], id: 'near' };
    const far = { ...manifest.placements[0], id: 'far', position: { x: 80, y: 0, z: 1 } };
    const town = { ...manifest.placements[0], id: 'town', position: { x: 20, y: 0, z: 1 } };
    const dressing = { ...near, id: 'dressing', position: { x: 15, y: 0, z: 1 }, tags: ['role:dressing', 'collision:none'] };
    const adjacent = { ...manifest.placements[0], id: 'adjacent', chunkId: '-1:0', position: { x: -80, y: 0, z: 1 } };
    const instantiate = vi.fn(async (_placement: WorldPlacement) => ({ dispose() {} }));
    const manager = new WorldChunkManager({ ...manifest, placements: [near, far, dressing, town, adjacent] }, instantiate);
    await manager.prepareSpawnRegion(1, 1, 10);
    await manager.update(1, 1);
    expect(instantiate.mock.calls.map(([placement]) => placement.id)).toEqual(['near', 'town', 'far', 'dressing', 'adjacent']);
    expect(manager.isRegionReady(1, 1)).toBe(true);
    manager.dispose();
  });

  it('requires a completely loaded neighbourhood and rejects partial terrain/obstacle loads for recovery', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const floor = { ...manifest.placements[0], id: 'floor', layer: 'terrain' as const };
      const wall = { ...manifest.placements[0], id: 'wall' };
      const instantiate = vi.fn(async (placement: WorldPlacement) => {
        if (placement.id === 'wall') throw new Error('missing obstacle');
        return { dispose() {} };
      });
      const manager = new WorldChunkManager({ ...manifest, placements: [floor, wall] }, instantiate);
      expect(manager.isRegionReady(1, 1)).toBe(false);
      await manager.update(1, 1);
      expect(manager.isRegionReady(1, 1)).toBe(false);
      await expect(manager.prepareRegion(1, 1)).rejects.toThrow('nicht vollständig geladen');
      const apply = vi.fn();
      const recovery = new RoadRecovery([], { id: 'road#0', position: { x: 1, z: 1 },
        source: { path: 'source.json', traceId: 'road', pointIndex: 0 } }, {
        prepare: target => manager.prepareRegion(target.position.x, target.position.z),
        validate: target => ({ ...target.position, y: 0 }), isActive: () => true, apply,
      });
      expect((await recovery.reset()).status).toBe('error');
      expect(apply).not.toHaveBeenCalled(); // Support alone never proves obstacle clearance.
      await manager.update(1, 1);
      expect(instantiate).toHaveBeenCalledTimes(2); // No per-frame retry storm.
      expect(manager.isRegionReady(1, 1)).toBe(false);
      await manager.update(2001, 1);
      expect(manager.isRegionReady(1, 1)).toBe(false);
      expect(manager.isRegionReady(2001, 1)).toBe(true); // Empty source chunks are complete.
      manager.dispose();
      expect(manager.isRegionReady(2001, 1)).toBe(false);
      const complete = new WorldChunkManager(manifest, async () => ({ dispose() {} }));
      await complete.update(1, 1);
      expect(complete.isRegionReady(1, 1)).toBe(true);
      complete.dispose();
    } finally { log.mockRestore(); }
  });
  it('skips an obsolete queued neighbourhood while a model is loading', async () => {
    let finish: (() => void) | undefined;
    const loaded: string[] = [];
    const placements = [0, 4, 8].map((chunk, index) => ({ ...manifest.placements[0], id: `model-${index}`, chunkId: `${chunk}:0` }));
    const manager = new WorldChunkManager({ ...manifest, placements }, async (placement) => {
      loaded.push(placement.id);
      if (placement.id === 'model-0') await new Promise<void>((resolve) => { finish = resolve; });
      return { dispose() {} };
    });
    const first = manager.update(1, 1);
    await Promise.resolve();
    const obsolete = manager.update(1001, 1);
    const latest = manager.update(2001, 1);
    finish?.();
    await Promise.all([first, obsolete, latest]);
    expect(loaded).toEqual(['model-0', 'model-2']);
    manager.dispose();
  });
  it('loads the player chunk and available neighbours only once', async () => {
    const instantiate = vi.fn<[WorldPlacement], Promise<{ dispose(): void }>>(async () => ({ dispose: vi.fn() }));
    const manager = new WorldChunkManager(manifest, instantiate);

    await manager.update(1, 1);
    await manager.update(1, 1);

    expect(instantiate).toHaveBeenCalledTimes(2);
    expect(instantiate.mock.calls.map(([placement]) => placement.id)).toEqual(['saloon', 'station']);
  });

  it('coalesces concurrent updates and disposes late resources after shutdown', async () => {
    let completeLoad: ((resource: { dispose(): void }) => void) | undefined;
    const resource = { dispose: vi.fn() };
    const instantiate = vi.fn<[WorldPlacement], Promise<{ dispose(): void }>>(() => new Promise((resolve) => { completeLoad = resolve; }));
    const manager = new WorldChunkManager({ ...manifest, placements: [manifest.placements[0]] }, instantiate);

    const first = manager.update(1, 1);
    const second = manager.update(1, 1);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(instantiate).toHaveBeenCalledTimes(1);
    manager.dispose();
    completeLoad?.(resource);
    await Promise.all([first, second]);

    expect(resource.dispose).toHaveBeenCalledTimes(1);
  });

  it('does not start additional placement loads after cancellation', async () => {
    let finish!: (resource: {dispose():void})=>void;
    const resource={dispose:vi.fn()};
    const instantiate=vi.fn(()=>new Promise<{dispose():void}>(resolve=>{finish=resolve;}));
    const placement=manifest.placements[0];
    const manager=new WorldChunkManager({...manifest,placements:[placement,{...placement,id:'second'}]},instantiate);
    const pending=manager.update(1,1);
    await new Promise(resolve=>setTimeout(resolve,0));
    manager.dispose();finish(resource);
    await pending;
    expect(instantiate).toHaveBeenCalledTimes(1);expect(resource.dispose).toHaveBeenCalledTimes(1);
  });

  it('disposes chunk resources once after the player leaves their neighbourhood', async () => {
    const saloon = { dispose: vi.fn() };
    const station = { dispose: vi.fn() };
    const instantiate = vi.fn<[WorldPlacement], Promise<{ dispose(): void }>>(async (placement) => placement.id === 'saloon' ? saloon : station);
    const manager = new WorldChunkManager(manifest, instantiate);

    await manager.update(1, 1);
    await manager.update(1001, 1);
    manager.dispose();

    expect(saloon.dispose).toHaveBeenCalledTimes(1);
    expect(station.dispose).toHaveBeenCalledTimes(1);
  });

  it('disposes geometry and material resources exactly once', () => {
    const geometry = { dispose: vi.fn() };
    const material = { dispose: vi.fn() };
    const texture = { dispose: vi.fn() };
    const object = {
      traverse: (visit: (node: { geometry: typeof geometry; material: typeof material & { map: typeof texture } }) => void) => visit({ geometry, material: { ...material, map: texture } }),
    };

    disposeObjectResources(object);

    expect(geometry.dispose).toHaveBeenCalledTimes(1);
    expect(material.dispose).toHaveBeenCalledTimes(1);
    expect(texture.dispose).toHaveBeenCalledTimes(1);
  });
});
