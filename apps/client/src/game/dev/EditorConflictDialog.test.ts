// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  EditorConflictDialog,
  computeConflictDiff,
  performThreeWayMerge,
} from './EditorConflictDialog';
import type { RoomDraft, Change } from './RoomDraft';
import type { DraftRevision, RevisionConflictDetails } from '@rdo-rpg/shared';

describe('EditorConflictDialog (Diff, Merge, Branch, Reset)', () => {
  let parent: HTMLDivElement;

  const mockLocalDraft: RoomDraft = {
    schemaVersion: 1,
    buildingId: 'hotel',
    floorId: 'upper',
    baseRevision: 'rev-0',
    changes: [
      {
        id: 'chair-local-1',
        source: 'chair-local-1',
        position: { x: 2, y: 0, z: 2 },
        size: { x: 1, y: 1, z: 1 },
        yaw: 0,
      },
    ],
  };

  const mockServerRevision: DraftRevision = {
    id: 'rev-server-1',
    draftId: 'draft-hotel-upper',
    targetId: 'valentine:hotel:upper',
    revisionNumber: 2,
    baseRevision: 'rev-0',
    author: {
      userId: 'user-sean',
      displayName: 'Sean MacGuire',
      role: 'decorator',
    },
    createdAt: new Date().toISOString(),
    status: 'draft',
    changes: {
      placements: {
        added: [
          {
            id: 'lamp-server-1',
            catalogId: 'lamp_wall',
            targetId: 'valentine:hotel:upper',
            position: { x: 3, y: 1.5, z: 3 },
            size: { x: 0.3, y: 0.3, z: 0.3 },
            yaw: 0,
            elevation: 0,
            materialAssignments: {},
            collisionProfile: 'solid',
            wallMounted: true,
            keepOpaque: false,
            provenance: { source: 'authored-gameplay' },
            classification: 'authored-gameplay',
          },
        ],
        updated: [],
        removed: [],
      },
    },
    validationResult: {
      valid: true,
      errors: [],
      warnings: [],
      checkedAt: new Date().toISOString(),
    },
  };

  const mockConflictDetails: RevisionConflictDetails = {
    currentRevisionId: 'rev-server-1',
    clientBaseRevision: 'rev-0',
    serverRevision: mockServerRevision,
  };

  beforeEach(() => {
    parent = document.createElement('div');
    document.body.append(parent);
  });

  afterEach(() => {
    parent.remove();
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  describe('Diff Calculation & 3-Way Merge Logic', () => {
    it('computes conflict diff accurately', () => {
      const diff = computeConflictDiff(mockLocalDraft, mockServerRevision);
      expect(diff.serverAddedFixtures).toContain('lamp-server-1');
      expect(diff.localModifiedFixtures).toContain('chair-local-1');
      expect(diff.conflictingFixtures.length).toBe(0);
    });

    it('performs 3-way merge by keeping local modifications and including server additions', () => {
      const merged = performThreeWayMerge(mockLocalDraft, mockServerRevision);

      expect(merged.baseRevision).toBe(mockServerRevision.id);
      expect(merged.changes.some((c: Change) => c.id === 'chair-local-1')).toBe(true);
      expect(merged.changes.some((c: Change) => c.id === 'lamp-server-1')).toBe(true);
      expect(merged.changes.length).toBe(2);
    });

    it('handles conflicting fixture IDs gracefully by keeping local and suffixing server copy', () => {
      const conflictingServerRev: DraftRevision = {
        ...mockServerRevision,
        changes: {
          placements: {
            added: [
              {
                id: 'chair-local-1', // Same ID as local draft!
                catalogId: 'chair_wood',
                targetId: 'valentine:hotel:upper',
                position: { x: 5, y: 0, z: 5 },
                size: { x: 1, y: 1, z: 1 },
                yaw: 1.5,
                elevation: 0,
                materialAssignments: {},
                collisionProfile: 'solid',
                wallMounted: false,
                keepOpaque: false,
                provenance: { source: 'authored-gameplay' },
                classification: 'authored-gameplay',
              },
            ],
            updated: [],
            removed: [],
          },
        },
      };

      const diff = computeConflictDiff(mockLocalDraft, conflictingServerRev);
      expect(diff.conflictingFixtures).toContain('chair-local-1');

      const merged = performThreeWayMerge(mockLocalDraft, conflictingServerRev);
      expect(merged.changes.some((c: Change) => c.id === 'chair-local-1')).toBe(true);
      expect(merged.changes.some((c: Change) => c.id === 'chair-local-1-server-merge')).toBe(true);
    });
  });

  describe('Dialog Actions UI', () => {
    it('triggers onLoadServer when "Server-Stand laden" is clicked', () => {
      const onLoadServer = vi.fn();
      const onBranch = vi.fn();
      const onMerge = vi.fn();

      new EditorConflictDialog({
        parent,
        conflictDetails: mockConflictDetails,
        localDraft: mockLocalDraft,
        onLoadServer,
        onBranch,
        onMerge,
      });

      const loadBtn = parent.querySelector<HTMLButtonElement>('.rdo-conflict-btn-load')!;
      expect(loadBtn).not.toBeNull();
      loadBtn.click();

      expect(onLoadServer).toHaveBeenCalledWith(mockServerRevision);
      expect(parent.querySelector('.rdo-conflict-overlay')).toBeNull(); // Closed
    });

    it('triggers onBranch when "Als neuen privaten Entwurf abzweigen" is clicked', async () => {
      const onLoadServer = vi.fn();
      const onBranch = vi.fn().mockResolvedValue(undefined);
      const onMerge = vi.fn();

      new EditorConflictDialog({
        parent,
        conflictDetails: mockConflictDetails,
        localDraft: mockLocalDraft,
        onLoadServer,
        onBranch,
        onMerge,
      });

      const branchBtn = parent.querySelector<HTMLButtonElement>('.rdo-conflict-btn-branch')!;
      expect(branchBtn).not.toBeNull();
      branchBtn.click();

      await new Promise(resolve => setTimeout(resolve, 10));
      expect(onBranch).toHaveBeenCalledWith(expect.stringContaining('hotel-upper-branch-'));
    });

    it('triggers onMerge when "Zusammenführen (3-Wege-Merge)" is clicked', async () => {
      const onLoadServer = vi.fn();
      const onBranch = vi.fn();
      const onMerge = vi.fn().mockResolvedValue(undefined);

      new EditorConflictDialog({
        parent,
        conflictDetails: mockConflictDetails,
        localDraft: mockLocalDraft,
        onLoadServer,
        onBranch,
        onMerge,
      });

      const mergeBtn = parent.querySelector<HTMLButtonElement>('.rdo-conflict-btn-merge')!;
      expect(mergeBtn).not.toBeNull();
      mergeBtn.click();

      await new Promise(resolve => setTimeout(resolve, 10));
      expect(onMerge).toHaveBeenCalledWith(
        expect.objectContaining({ baseRevision: mockServerRevision.id }),
        mockServerRevision.id
      );
    });
  });
});
