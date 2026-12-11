import { expect, it, vi } from 'vitest';
import {
  draftRevisionSchema, VALENTINE_SCENE_DRAFT, VALENTINE_SCENE_TARGET, type DraftRevision,
} from '@rdo-rpg/world-contracts';
import { PublishedVenueLoader } from './PublishedVenueLoader';

function revision(): DraftRevision {
  const now = new Date().toISOString();
  return draftRevisionSchema.parse({
    id: crypto.randomUUID(), draftId: VALENTINE_SCENE_DRAFT, targetId: VALENTINE_SCENE_TARGET,
    baseRevision: 'initial', revisionNumber: 1, status: 'published',
    author: { userId: 'test', displayName: 'Owner', role: 'owner' }, createdAt: now,
    changes: { scene: {} }, validationResult: { valid: true, checkedAt: now },
  });
}

it('pins the scene revision for one session and loads a newer revision for the next', async () => {
  let active = revision();
  const fetcher = vi.fn(async (url: string) => Response.json(url.includes(encodeURIComponent(VALENTINE_SCENE_TARGET))
    ? { published: true, revision: active } : { published: false })) as unknown as typeof fetch;
  const first = await PublishedVenueLoader.forSession(undefined, fetcher);
  const firstRevision = active;
  active = revision();
  const second = await PublishedVenueLoader.forSession(undefined, fetcher);
  expect(first.get(VALENTINE_SCENE_TARGET)?.id).toBe(firstRevision.id);
  expect(second.get(VALENTINE_SCENE_TARGET)?.id).toBe(active.id);
});

it('checks again at the next start when a published revision was previously unavailable', async () => {
  const active = revision();
  let fail = true;
  const fetcher = vi.fn(async (url: string) => {
    if (fail) return new Response(null, { status: 503 });
    return Response.json(url.includes(encodeURIComponent(VALENTINE_SCENE_TARGET))
      ? { published: true, revision: active } : { published: false });
  }) as unknown as typeof fetch;
  expect((await PublishedVenueLoader.forSession(undefined, fetcher)).size).toBe(0);
  fail = false;
  expect((await PublishedVenueLoader.forSession(undefined, fetcher)).get(VALENTINE_SCENE_TARGET)?.id).toBe(active.id);
});

