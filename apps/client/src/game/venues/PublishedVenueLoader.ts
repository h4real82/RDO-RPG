import { draftRevisionSchema, VALENTINE_TARGETS, type DraftRevision } from '@rdo-rpg/world-contracts';

export class PublishedVenueLoader {
  private static cache = new Map<string, DraftRevision>();

  private static async fetchRevision(
    targetId: string,
    fetchFn: typeof fetch,
    signal?: AbortSignal,
    validate = false,
  ): Promise<DraftRevision | null> {
    try {
      const response = await fetchFn(`/api/editor/targets/${encodeURIComponent(targetId)}/published`, {
        cache: 'no-store', signal,
      });
      if (!response.ok) return null;
      const data = await response.json();
      if (!data?.published || data.revision?.targetId !== targetId) return null;
      if (!validate) return data.revision;
      const parsed = draftRevisionSchema.safeParse(data.revision);
      return parsed.success ? parsed.data : null;
    } catch {
      return null;
    }
  }

  static async loadPublishedRevision(targetId: string, fetchFn: typeof fetch = fetch): Promise<DraftRevision | null> {
    const cached = this.cache.get(targetId);
    if (cached) return cached;
    const revision = await this.fetchRevision(targetId, fetchFn);
    if (revision) this.cache.set(targetId, revision);
    return revision;
  }

  static async forSession(signal?: AbortSignal, fetchFn: typeof fetch = fetch): Promise<ReadonlyMap<string, DraftRevision>> {
    const results = await Promise.all(VALENTINE_TARGETS.map(async ({ id }) =>
      [id, await this.fetchRevision(id, fetchFn, signal, true)] as const));
    signal?.throwIfAborted();
    const pinned = new Map<string, DraftRevision>();
    for (const [id, revision] of results) if (revision) pinned.set(id, revision);
    return pinned;
  }

  static clearCache(targetId?: string): void {
    if (targetId) this.cache.delete(targetId);
    else this.cache.clear();
  }
}
