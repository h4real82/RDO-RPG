import { describe, expect, it, vi } from 'vitest';
import type { SessionProfileRevision } from '@rdo-rpg/shared';
import { loadProfileWorld } from './ProfileWorld';
import { sceneManifestUrl } from './SceneSource';

const manifest=JSON.stringify({version:1,world:'valentine',placements:[]});
async function sha256(value:string):Promise<string>{
  const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)));
  return Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('');
}
function revision(hash:string):SessionProfileRevision{return {
  id:'revision-pinned',profileId:'profile-1',number:2,baseRevision:`sha256:${hash}`,configRevision:'sha256:config',
  content:{kind:'base-only',manifestUrl:sceneManifestUrl(),manifestSha256:hash,publishedRevisions:{}},createdAt:'2026-11-26T00:00:00.000Z',
};}

describe('pinned profile runtime loader',()=>{
  it('loads the immutable revision endpoint without asking for latest published venues',async()=>{
    const hash=await sha256(manifest);
    const request=vi.fn(async (input:RequestInfo|URL)=>String(input).endsWith('/manifest')
      ?new Response(manifest,{status:200}):new Response(null,{status:404}));
    const loaded=await loadProfileWorld(revision(hash),undefined,request as typeof fetch);
    expect(loaded.manifest).toMatchObject({version:1,world:'valentine',placements:[]});
    expect(loaded.revisions.size).toBe(0);
    expect(request).toHaveBeenCalledOnce();
    expect(request.mock.calls[0]?.[0]).toBe('/api/session-profiles/revisions/revision-pinned/manifest');
  });

  it('rejects archived manifest bytes that do not match the revision hash',async()=>{
    const request=vi.fn(async()=>new Response(manifest,{status:200}));
    await expect(loadProfileWorld(revision('0'.repeat(64)),undefined,request as typeof fetch))
      .rejects.toThrow('Prüfsumme');
  });

  it('reports a missing archived manifest rather than falling back to the live map',async()=>{
    const request=vi.fn(async()=>new Response(null,{status:503}));
    await expect(loadProfileWorld(revision('a'.repeat(64)),undefined,request as typeof fetch))
      .rejects.toThrow('archivierte Profilversion');
    expect(request).toHaveBeenCalledOnce();
  });
});
