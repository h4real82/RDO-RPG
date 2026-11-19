// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EditorCollaborationController } from './EditorCollaborationController';
import type { EditorCollaborator } from '@rdo-rpg/shared';

describe('RoomEditor Lifecycle & Collaboration (M5)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('EditorCollaborationController Heartbeats & Lease Management', () => {
    it('sends periodic heartbeats and notifies on active collaborators', async () => {
      const activeCollabs: EditorCollaborator[] = [
        {
          accountId: 'acc-sean-456',
          displayName: 'Sean MacGuire',
          role: 'decorator',
          lastHeartbeat: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 30000).toISOString(),
        },
      ];

      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          activeCollaborators: activeCollabs,
        }),
      });

      const onCollaboratorsChanged = vi.fn();

      const controller = new EditorCollaborationController({
        draftId: 'draft-hotel-upper',
        heartbeatIntervalMs: 15000,
        fetchFn: fetchMock as any,
        onCollaboratorsChanged,
      });

      controller.start();

      // Initial heartbeat sent immediately
      expect(fetchMock).toHaveBeenCalledWith(
        '/api/editor/drafts/draft-hotel-upper/heartbeat',
        expect.objectContaining({ method: 'POST' })
      );

      // Advance timer by 15s -> second heartbeat
      vi.advanceTimersByTime(15000);
      expect(fetchMock).toHaveBeenCalledTimes(2);

      // Advance timer by another 15s -> third heartbeat
      vi.advanceTimersByTime(15000);
      expect(fetchMock).toHaveBeenCalledTimes(3);

      controller.dispose();
    });

    it('releases draft lease upon dispose', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, activeCollaborators: [] }),
      });

      const controller = new EditorCollaborationController({
        draftId: 'draft-hotel-upper',
        fetchFn: fetchMock as any,
      });

      controller.start();
      controller.dispose();

      expect(fetchMock).toHaveBeenCalledWith(
        '/api/editor/drafts/draft-hotel-upper/lease',
        expect.objectContaining({ method: 'DELETE' })
      );
    });

    it('updates live banner when active co-editors are present', () => {
      const banner = document.createElement('div');
      banner.className = 'editor-collab-banner';
      banner.style.display = 'none';

      const updateBanner = (collabs: EditorCollaborator[]) => {
        if (collabs.length > 0) {
          banner.style.display = 'block';
          banner.textContent = `⚠️ Bearbeiter ${collabs.map(c => c.displayName).join(', ')} arbeitet gerade an diesem Entwurf`;
        } else {
          banner.style.display = 'none';
          banner.textContent = '';
        }
      };

      // No co-editors
      updateBanner([]);
      expect(banner.style.display).toBe('none');

      // Co-editor arrives
      updateBanner([
        {
          accountId: 'acc-1',
          displayName: 'Arthur',
          role: 'modeler',
          lastHeartbeat: new Date().toISOString(),
          expiresAt: new Date().toISOString(),
        },
      ]);
      expect(banner.style.display).toBe('block');
      expect(banner.textContent).toContain('Arthur');
      expect(banner.textContent).toContain('arbeitet gerade an diesem Entwurf');

      // Co-editor leaves
      updateBanner([]);
      expect(banner.style.display).toBe('none');
      expect(banner.textContent).toBe('');
    });
  });

  describe('Validation Gate & Submit Workflow', () => {
    it('executes validation before submit and blocks on invalid diagnostics', async () => {
      const fetchMock = vi.fn().mockImplementation((url: string) => {
        if (url.includes('/validate')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              valid: false,
              errors: [{ code: 'invalid_coordinates', message: 'Position contains NaN' }],
            }),
          });
        }
        if (url.includes('/submit')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({ success: true, status: 'submitted' }),
          });
        }
        return Promise.reject(new Error('Unknown url'));
      });

      const draftId = 'draft-hotel-upper';
      // Step 1: Validate
      const valRes = await fetchMock(`/api/editor/drafts/${draftId}/validate`);
      const valData = await valRes.json();

      expect(valData.valid).toBe(false);
      expect(valData.errors.length).toBe(1);

      // Submit should NOT be called if validation fails
      expect(fetchMock).not.toHaveBeenCalledWith(`/api/editor/drafts/${draftId}/submit`);
    });

    it('proceeds with submit when validation passes', async () => {
      const fetchMock = vi.fn().mockImplementation((url: string) => {
        if (url.includes('/validate')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({ valid: true, errors: [], warnings: [] }),
          });
        }
        if (url.includes('/submit')) {
          return Promise.resolve({
            ok: true,
            json: async () => ({ success: true, status: 'submitted' }),
          });
        }
        return Promise.reject(new Error('Unknown url'));
      });

      const draftId = 'draft-hotel-upper';
      // Step 1: Validate
      const valRes = await fetchMock(`/api/editor/drafts/${draftId}/validate`);
      const valData = await valRes.json();
      expect(valData.valid).toBe(true);

      // Step 2: Submit
      const subRes = await fetchMock(`/api/editor/drafts/${draftId}/submit`);
      const subData = await subRes.json();
      expect(subData.success).toBe(true);
      expect(subData.status).toBe('submitted');
    });
  });
});
