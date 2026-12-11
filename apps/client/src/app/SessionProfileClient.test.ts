import { describe, expect, it, vi } from 'vitest';
import { SessionProfileClient } from './SessionProfileClient';

describe('SessionProfileClient', () => {
  it('loads mode defaults and account saves without browser storage', async () => {
    const request=vi.fn(async (input: RequestInfo | URL, _init?:RequestInit) => String(input).endsWith('/default/singleplayer')
      ? Response.json({profile:{id:'profile-1',name:'Session_Profil_Random',revision:{id:'revision-1'}}})
      : Response.json({saves:[]}));
    const client=new SessionProfileClient(request as typeof fetch);
    await expect(client.default('singleplayer')).resolves.toMatchObject({id:'profile-1'});
    await expect(client.saves('singleplayer')).resolves.toEqual([]);
    expect(request.mock.calls.map(([url])=>String(url))).toEqual([
      '/api/session-profiles/default/singleplayer','/api/game-saves/singleplayer',
    ]);
    expect(request.mock.calls[0]?.[1]).toMatchObject({credentials:'same-origin',cache:'no-store'});
  });

  it('sends new profile and assignment writes with the guarded JSON contract', async () => {
    const request=vi.fn(async (_input:RequestInfo|URL,_init?:RequestInit) => Response.json({profile:{id:'profile-2',name:'Welt 2'}}));
    const client=new SessionProfileClient(request as typeof fetch);
    await client.create('Welt 2');
    await client.assign('multiplayer','profile-2');
    const create=request.mock.calls[0]?.[1];
    const assign=request.mock.calls[1]?.[1];
    expect(create).toMatchObject({method:'POST',headers:{'Content-Type':'application/json','X-RDO-Request':'1'},body:'{"name":"Welt 2"}'});
    expect(assign).toMatchObject({method:'PUT',headers:{'Content-Type':'application/json','X-RDO-Request':'1'},body:'{"profileId":"profile-2"}'});
  });

  it('does not turn an unavailable server profile into a local fallback', async () => {
    const request=vi.fn(async (_input:RequestInfo|URL,_init?:RequestInit) => new Response(JSON.stringify({error:'manifest_unavailable'}),{status:503}));
    const client=new SessionProfileClient(request as typeof fetch);
    await expect(client.default('singleplayer')).rejects.toMatchObject({message:'manifest_unavailable',status:503});
  });
});
