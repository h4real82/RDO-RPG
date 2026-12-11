import type { SessionProfileRevision, SessionPublication } from '@rdo-rpg/shared';
import { draftChangeSetSchema, VALENTINE_TARGETS } from '@rdo-rpg/world-contracts';
import { parseWorldManifest } from './ManifestLoader';
import { sceneManifestUrl } from './SceneSource';

export async function loadProfileWorld(revision: SessionProfileRevision, signal?: AbortSignal, request = fetch) {
  const { content } = revision;
  if (content.manifestUrl !== sceneManifestUrl() || !content.manifestSha256
    || revision.baseRevision !== 'sha256:' + content.manifestSha256)
    throw new Error('Die Weltquelle dieser Profilversion ist ungültig.');
  const path = '/api/session-profiles/revisions/' + encodeURIComponent(revision.id);
  const get = async (suffix: string) => {
    const response = await request(path + suffix, { signal, cache: 'no-store' });
    if (!response.ok) throw new Error('Die archivierte Profilversion ist nicht verfügbar (' + response.status + ').');
    return response;
  };
  const bytes = await (await get('/manifest')).arrayBuffer();
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  const hash = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
  if (hash !== content.manifestSha256) throw new Error('Die Prüfsumme der archivierten Welt stimmt nicht.');
  const manifest = parseWorldManifest(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)));
  const revisions = new Map<string, SessionPublication>();
  if (content.kind === 'configured-valentine') await Promise.all(Object.entries(content.publishedRevisions).map(async ([targetId, id]) => {
    if (!VALENTINE_TARGETS.some(target => target.id === targetId)) throw new Error('Unbekanntes Profilziel ' + targetId);
    const { publication } = await (await get('/publications/' + encodeURIComponent(targetId))).json();
    const changes = draftChangeSetSchema.safeParse(publication?.changes);
    if (publication?.id !== id || publication.targetId !== targetId || !changes.success)
      throw new Error('Ungültige archivierte Änderungen für ' + targetId);
    revisions.set(targetId, { id, targetId, changes: changes.data });
  }));
  signal?.throwIfAborted();
  return { manifest, revisions };
}
