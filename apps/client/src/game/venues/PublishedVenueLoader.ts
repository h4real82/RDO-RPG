import type { DraftRevision } from '@rdo-rpg/shared';

export class PublishedVenueLoader {
  private static cache = new Map<string, DraftRevision | null>();

  public static async loadPublishedRevision(
    targetId: string,
    fetchFn: typeof fetch = fetch
  ): Promise<DraftRevision | null> {
    if (this.cache.has(targetId)) {
      return this.cache.get(targetId) ?? null;
    }
    try {
      const res = await fetchFn(`/api/editor/targets/${encodeURIComponent(targetId)}/published`);
      if (!res.ok) {
        this.cache.set(targetId, null);
        return null;
      }
      const data = await res.json();
      if (data && data.published && data.revision) {
        this.cache.set(targetId, data.revision);
        return data.revision;
      }
      this.cache.set(targetId, null);
      return null;
    } catch {
      return null;
    }
  }

  public static clearCache(targetId?: string): void {
    if (targetId) this.cache.delete(targetId);
    else this.cache.clear();
  }
}
