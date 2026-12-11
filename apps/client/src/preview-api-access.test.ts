import { describe, expect, it } from 'vitest';
import { isActivityPreviewApiPath } from './preview-api-access';

describe('Discord activity preview API allowlist', () => {
  it('allows session profile selection, management, and published content routes', () => {
    for (const path of [
      '/api/session-profiles',
      '/api/session-profiles/default/singleplayer',
      '/api/session-profiles/default/multiplayer',
      '/api/session-profiles/default/discord',
      '/api/session-profiles/8a75a53b-aaf6-4bdf-9fe7-4d78b585109e',
      '/api/session-profiles/revisions/8a75a53b-aaf6-4bdf-9fe7-4d78b585109e/manifest',
      '/api/session-profiles/revisions/8a75a53b-aaf6-4bdf-9fe7-4d78b585109e/publications/valentine%3Asmithfield',
    ]) expect(isActivityPreviewApiPath(path), path).toBe(true);
  });

  it('leaves unrelated privileged APIs outside the preview allowlist', () => {
    for (const path of ['/api/editor/drafts', '/api/admin/users', '/api/session-profiles/invalid/path']) {
      expect(isActivityPreviewApiPath(path), path).toBe(false);
    }
  });
});
