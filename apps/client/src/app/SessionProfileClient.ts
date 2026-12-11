import type {
  CreateGameSaveRequest, GameMode, GameSave, GameSaveListResponse, GameSaveResponse,
  SessionProfile, SessionProfileListResponse, SessionProfileResponse, MountWasteMarker, MountWasteResult,
} from '@rdo-rpg/shared';

async function call<T>(path: string, init?: RequestInit, request: typeof fetch = fetch): Promise<T> {
  const response = await request('/api' + path, {
    credentials: 'same-origin', cache: 'no-store', ...init,
    headers: { ...(init?.body ? { 'Content-Type': 'application/json', 'X-RDO-Request': '1' } : {}), ...init?.headers },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error((data as { error?: string }).error ?? 'session_service_unavailable'), { status: response.status });
  return data as T;
}

export class SessionProfileClient {
  constructor(private readonly request: typeof fetch = fetch) {}

  async default(mode: GameMode): Promise<SessionProfile> {
    return (await call<SessionProfileResponse>(`/session-profiles/default/${mode}`, undefined, this.request)).profile;
  }

  async listAdmin(): Promise<SessionProfileListResponse> {
    return call('/session-profiles', undefined, this.request);
  }

  async create(name: string): Promise<SessionProfile> {
    return (await call<SessionProfileResponse>('/session-profiles', { method: 'POST', body: JSON.stringify({ name }) }, this.request)).profile;
  }

  async rename(id: string, name: string): Promise<SessionProfile> {
    return (await call<SessionProfileResponse>(`/session-profiles/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ name }) }, this.request)).profile;
  }

  async assign(mode: GameMode, profileId: string): Promise<SessionProfile> {
    return (await call<SessionProfileResponse>(`/session-profiles/default/${mode}`, { method: 'PUT', body: JSON.stringify({ profileId }) }, this.request)).profile;
  }

  async saves(mode: GameMode): Promise<GameSave[]> {
    return (await call<GameSaveListResponse>(`/game-saves/${mode}`, undefined, this.request)).saves;
  }

  async getSave(mode: GameMode, id: string): Promise<GameSave> {
    return (await call<GameSaveResponse>(`/game-saves/${mode}/${encodeURIComponent(id)}`, undefined, this.request)).save;
  }

  async createSave(mode: GameMode, payload: CreateGameSaveRequest): Promise<GameSave> {
    return (await call<GameSaveResponse>(`/game-saves/${mode}`, { method: 'POST', body: JSON.stringify(payload) }, this.request)).save;
  }

  async updateSave(mode: GameMode, id: string, payload: import('@rdo-rpg/shared').UpdateGameSaveRequest): Promise<GameSave> {
    return (await call<GameSaveResponse>(`/game-saves/${mode}/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }, this.request)).save;
  }

  async deleteSave(mode: GameMode, id: string): Promise<void> {
    await call<{ deleted: boolean }>(`/game-saves/${mode}/${encodeURIComponent(id)}`, { method: 'DELETE' }, this.request);
  }

  listMountWaste(saveId: string): Promise<MountWasteResult> {
    return call(`/game-saves/singleplayer/${encodeURIComponent(saveId)}/mount-waste`, undefined, this.request);
  }

  addMountWaste(saveId: string, marker: MountWasteMarker): Promise<MountWasteResult> {
    return call(`/game-saves/singleplayer/${encodeURIComponent(saveId)}/mount-waste`, { method: 'POST', body: JSON.stringify(marker) }, this.request);
  }

  cleanMountWaste(saveId: string, id: string): Promise<MountWasteResult> {
    return call(`/game-saves/singleplayer/${encodeURIComponent(saveId)}/mount-waste/${encodeURIComponent(id)}`,
      { method: 'DELETE', headers: { 'X-RDO-Request': '1' } }, this.request);
  }
}
