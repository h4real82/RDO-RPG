import {afterEach,expect,it,vi} from 'vitest';
import {loadValentineManifest} from './ManifestLoader';
import {WorldChunkManager} from './WorldChunkManager';
afterEach(()=>{vi.unstubAllGlobals();});
const placement={id:'same-house',asset:'models/house.glb',layer:'buildings',lod:0,chunkId:'0:0',position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0},scale:{x:1,y:1,z:1}};
it('rejects duplicate placement identities even at different source positions',async()=>{
 vi.stubGlobal('fetch',vi.fn(async()=>({ok:true,json:async()=>({version:1,world:'valentine',placements:[placement,{...placement,position:{x:3,y:0,z:0}}]})})));
 await expect(loadValentineManifest()).rejects.toThrow(/duplicate/i);
});

it('keeps the existing Valentine landscape loaded across chunk boundaries', async () => {
  const landscape = {
    ...placement,
    id: 'authored:valentine-landscape-2026-10-19',
    asset: 'models/authored/valentine-landscape-v2.glb',
    layer: 'terrain',
    chunkId: '-2:-4',
    tags: ['authored-gameplay', 'role:terrain', 'collision:none', 'occlusion:none'],
  };
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true,
    json: async () => ({ version: 1, world: 'valentine', placements: [landscape, placement] }),
  })));
  const manifest = await loadValentineManifest();
  const instantiate = vi.fn(async () => ({ dispose() {} }));
  const world = new WorldChunkManager(manifest, instantiate);
  try {
    await world.update(-199.9033, -300);
    expect(instantiate).toHaveBeenCalledTimes(1);
    expect(instantiate).toHaveBeenCalledWith({ ...landscape, tags: [...landscape.tags, 'persistent'] });
    await world.update(-199.9033, -651.4024);
    expect(instantiate).toHaveBeenCalledTimes(1);
  } finally {
    world.dispose();
  }
});
