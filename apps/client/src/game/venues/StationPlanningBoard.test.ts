// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StationPlanningBoardDialog } from './StationPlanningBoardDialog';
import { LocalAccountStore } from '../economy/LocalAccountStore';
import { EditorAccessController } from '../../app/EditorAccessController';
import { FOOT_KEYS } from '../input/FootControls';

describe('StationPlanningBoardDialog (M5 Station Board & Admin Table)', () => {
  let parent: HTMLDivElement;

  beforeEach(() => {
    parent = document.createElement('div');
    document.body.append(parent);

    // Default logged in profile
    LocalAccountStore.saveProfile({
      id: 'acc-arthur-123',
      displayName: 'Arthur Morgan',
      characterId: 'char-1',
      coins: '1000',
      inventory: [],
      discord: null,
    });
  });

  afterEach(() => {
    parent.remove();
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  describe('Proximity & Key Interation (F & E)', () => {
    it('detects proximity correctly within 2.2m radius', () => {
      const boardPos = StationPlanningBoardDialog.POI_POSITION;
      // Close distance
      expect(StationPlanningBoardDialog.isWithinProximity({ x: boardPos.x + 1.0, y: boardPos.y, z: boardPos.z + 1.0 })).toBe(true);
      // Outside distance (e.g. 5m away)
      expect(StationPlanningBoardDialog.isWithinProximity({ x: boardPos.x + 5.0, y: boardPos.y, z: boardPos.z })).toBe(false);
    });

    it('handles key interaction with F (FOOT_KEYS.interact) and defensive E within radius', () => {
      const board = new StationPlanningBoardDialog();
      const boardPos = StationPlanningBoardDialog.POI_POSITION;

      // Key F within proximity -> handled
      const eventF = new KeyboardEvent('keydown', { key: FOOT_KEYS.interact });
      expect(board.handleKey(eventF, boardPos)).toBe(true);

      // Key E within proximity -> handled defensively
      const eventE = new KeyboardEvent('keydown', { key: 'e' });
      expect(board.handleKey(eventE, boardPos)).toBe(true);

      // Outside proximity -> rejected
      const farPos = { x: boardPos.x + 10, y: boardPos.y, z: boardPos.z };
      expect(board.handleKey(eventF, farPos)).toBe(false);

      // Other key -> rejected
      const eventG = new KeyboardEvent('keydown', { key: 'g' });
      expect(board.handleKey(eventG, boardPos)).toBe(false);
    });
  });

  describe('Application Form & "JOY IN WAITLIST" Button', () => {
    it('shows login notice when user is not authenticated', () => {
      // Mock unauthenticated
      LocalAccountStore.saveProfile({
        id: 'guest-unauthenticated',
        displayName: 'Guest',
        characterId: '',
        coins: '0',
        inventory: [],
        discord: null,
      });

      const board = new StationPlanningBoardDialog();
      const dialog = board.open(parent);

      expect(dialog.content.textContent).toContain('Anmeldung erforderlich');
      expect(dialog.content.querySelector('[data-action="joy-in-waitlist"]')).toBeNull();
    });

    it('renders form and the exact "JOY IN WAITLIST" button for authenticated user', () => {
      const board = new StationPlanningBoardDialog();
      const dialog = board.open(parent);

      const joyBtn = dialog.content.querySelector<HTMLButtonElement>('[data-action="joy-in-waitlist"]');
      expect(joyBtn).not.toBeNull();
      expect(joyBtn?.textContent).toContain('JOY IN WAITLIST');

      const textarea = dialog.content.querySelector<HTMLTextAreaElement>('textarea[name="motivation"]');
      expect(textarea).not.toBeNull();
    });

    it('blocks submission if motivation is shorter than 10 characters', async () => {
      const fetchMock = vi.fn();
      const board = new StationPlanningBoardDialog({ fetchFn: fetchMock as any });
      const dialog = board.open(parent);

      const textarea = dialog.content.querySelector<HTMLTextAreaElement>('textarea[name="motivation"]')!;
      textarea.value = 'Too short';

      const joyBtn = dialog.content.querySelector<HTMLButtonElement>('[data-action="joy-in-waitlist"]')!;
      joyBtn.click();

      expect(fetchMock).not.toHaveBeenCalled();
      expect(dialog.status.textContent).toContain('mindestens 10 Zeichen');
    });

    it('submits application successfully when motivation >= 10 characters', async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true, application: { id: 'app-1', status: 'pending' } }),
      });

      const board = new StationPlanningBoardDialog({ fetchFn: fetchMock as any });
      const dialog = board.open(parent);

      const textarea = dialog.content.querySelector<HTMLTextAreaElement>('textarea[name="motivation"]')!;
      textarea.value = 'Ich möchte historische Zimmer im Saints Hotel detailgetreu ausstatten.';

      const joyBtn = dialog.content.querySelector<HTMLButtonElement>('[data-action="joy-in-waitlist"]')!;
      joyBtn.click();

      // Wait a tick for async handler
      await new Promise(resolve => setTimeout(resolve, 10));

      expect(fetchMock).toHaveBeenCalledWith('/api/editor/applications', expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Content-Type': 'application/json',
          'X-RDO-Request': '1',
        }),
      }));

      expect(dialog.content.textContent).toContain('Bewerbung eingereicht!');
      expect(dialog.content.textContent).toContain('In Prüfung (pending)');
    });
  });

  describe('Admin Planning Board & CAS Conflict Handling', () => {
    it('renders admin tab and handles CAS conflict (already_decided) gracefully', async () => {
      // Set admin role
      const access = new EditorAccessController();
      access.highestRole = 'application_admin';
      access.canAccessEditor = true;
      EditorAccessController.setShared(access);

      let fetchCount = 0;
      const fetchMock = vi.fn().mockImplementation((url: string, init?: any) => {
        if (url.includes('/api/editor/applications?status=pending')) {
          fetchCount++;
          return Promise.resolve({
            ok: true,
            json: async () => ({
              applications: [
                {
                  id: 'app-999',
                  displayName: 'John Marston',
                  requestedRole: 'decorator',
                  motivation: 'I want to decorate the saloon tables with card decks.',
                  portfolioUrls: [],
                  status: 'pending',
                  createdAt: new Date().toISOString(),
                },
              ],
              total: 1,
            }),
          });
        }
        if (url.includes('/decision')) {
          // Simulate concurrent decision -> 409 already_decided
          return Promise.resolve({
            ok: false,
            status: 409,
            json: async () => ({
              error: {
                code: 'already_decided',
                message: 'Diese Bewerbung wurde soeben von einem anderen Administrator entschieden.',
              },
            }),
          });
        }
        return Promise.reject(new Error('Unknown url'));
      });

      const board = new StationPlanningBoardDialog({ fetchFn: fetchMock as any });
      const dialog = board.open(parent, 'admin');

      // Wait for table to load
      await new Promise(resolve => setTimeout(resolve, 20));

      expect(dialog.content.textContent).toContain('John Marston');
      const acceptBtn = dialog.content.querySelector<HTMLButtonElement>('.station-admin-action-btn')!;
      expect(acceptBtn).not.toBeNull();
      expect(acceptBtn.textContent).toBe('Genehmigen');

      // Click decision
      acceptBtn.click();
      await new Promise(resolve => setTimeout(resolve, 20));

      // Assert CAS error message trapped
      expect(dialog.status.textContent).toContain('von einem anderen Administrator entschieden');
      // Assert list was refreshed (fetch count increased)
      expect(fetchCount).toBeGreaterThan(1);
    });
  });
});
