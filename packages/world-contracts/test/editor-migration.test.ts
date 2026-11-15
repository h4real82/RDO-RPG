import { describe, expect, it } from 'vitest';
import {
  convertLegacyRoomDraftToRevision,
  exportDraftRevisionToLegacyRoomDraft,
  isLegacyRoomDraft,
  LegacyRoomDraftV1,
  loadDraftWithLegacyFallback,
  resolveLegacyTargetId,
} from '../dist/editor/migration.js';

describe('Editor Legacy Draft Migration Contract (RoomDraft v1 -> DraftRevision)', () => {
  const sampleLegacyHotelDraft: LegacyRoomDraftV1 = {
    schemaVersion: 1,
    buildingId: 'hotel',
    floorId: 'upper',
    baseRevision: '4f29a8c1',
    changes: [
      {
        id: 'deluxe-bed',
        source: 'deluxe-bed',
        position: { x: 3.2, y: 118.4, z: 2.1 },
        yaw: 1.57,
        size: { x: 2.2, y: 1.1, z: 2.4 },
      },
      {
        id: 'deluxe-wardrobe',
        source: 'deluxe-wardrobe',
        position: { x: 5.5, y: 118.4, z: 4.8 },
        yaw: 0.0,
        size: { x: 1.8, y: 2.4, z: 0.8 },
      },
      {
        id: 'entwurf-6b583f70-d8ab-4952-b118-47c34612e4d0',
        source: 'hotel-upper-sofa',
        position: { x: -2.1, y: 118.4, z: 6.0 },
        yaw: 3.14,
        size: { x: 2.4, y: 0.9, z: 1.1 },
      },
      {
        id: 'room-dresser',
        remove: true,
      },
    ],
  };

  it('correctly identifies legacy RoomDraft v1 format', () => {
    expect(isLegacyRoomDraft(sampleLegacyHotelDraft)).toBe(true);
    expect(isLegacyRoomDraft({ invalid: 'object' })).toBe(false);
  });

  it('resolves legacy target ID to standard WorldTarget format', () => {
    expect(resolveLegacyTargetId('hotel', 'upper')).toBe('valentine:hotel:upper');
    expect(resolveLegacyTargetId('saloon', 'ground')).toBe('valentine:saloon:ground');
  });

  it('converts legacy RoomDraft v1 into DraftRevision without data loss', () => {
    const revision = convertLegacyRoomDraftToRevision({
      legacy: sampleLegacyHotelDraft,
      userId: 'test-user',
      displayName: 'Test Designer',
    });

    expect(revision.targetId).toBe('valentine:hotel:upper');
    expect(revision.baseRevision).toBe('4f29a8c1');
    expect(revision.status).toBe('draft');

    // Placements check:
    // deluxe-bed and deluxe-wardrobe should be in updated
    expect(revision.changes.placements?.updated).toHaveLength(2);
    // entwurf-... should be in added
    expect(revision.changes.placements?.added).toHaveLength(1);
    expect(revision.changes.placements?.added[0].id).toBe('entwurf-6b583f70-d8ab-4952-b118-47c34612e4d0');
    // room-dresser should be in removed
    expect(revision.changes.placements?.removed).toContain('room-dresser');

    // Check interaction and approachAnchor generation for deluxe-wardrobe:
    const interactions = revision.changes.interactions?.added ?? [];
    expect(interactions.length).toBeGreaterThanOrEqual(1);

    const wardrobeInteraction = interactions.find((i) => i.actionId === 'hotel-wardrobe-open');
    expect(wardrobeInteraction).toBeDefined();
    expect(wardrobeInteraction?.approachAnchor).toBeDefined();
    expect(wardrobeInteraction?.approachAnchor.position.x).toBe(5.5);
    // Approach anchor is separated from center (z: 4.8 + 0.8/2 + 0.5 = 5.7) on floor height
    expect(wardrobeInteraction?.approachAnchor.position.z).toBeCloseTo(5.7);
    expect(wardrobeInteraction?.approachAnchor.position.y).toBe(118.4);
    expect(wardrobeInteraction?.approachAnchor.tolerance).toBe(0.35);
  });

  it('guarantees roundtrip export back to legacy RoomDraft v1', () => {
    const revision = convertLegacyRoomDraftToRevision({
      legacy: sampleLegacyHotelDraft,
    });

    const exportedLegacy = exportDraftRevisionToLegacyRoomDraft(revision);

    expect(exportedLegacy.schemaVersion).toBe(1);
    expect(exportedLegacy.buildingId).toBe('hotel');
    expect(exportedLegacy.floorId).toBe('upper');
    expect(exportedLegacy.baseRevision).toBe('4f29a8c1');

    // Check that all 4 fixtures/changes are preserved
    expect(exportedLegacy.changes).toHaveLength(4);

    const bedChange = exportedLegacy.changes.find((c) => c.id === 'deluxe-bed');
    expect(bedChange).toBeDefined();
    if (bedChange && !('remove' in bedChange)) {
      expect(bedChange.position.x).toBe(3.2);
      expect(bedChange.position.z).toBe(2.1);
      expect(bedChange.yaw).toBe(1.57);
    }

    const removedDresser = exportedLegacy.changes.find((c) => c.id === 'room-dresser');
    expect(removedDresser).toBeDefined();
    if (removedDresser && 'remove' in removedDresser) {
      expect(removedDresser.remove).toBe(true);
    }
  });

  it('loads legacy draft from browser storage, creates a backup, and migrates to modern DraftRevision', () => {
    const storage = new Map<string, string>();
    storage.set('rdo-room-editor-hotel-upper-v4', JSON.stringify(sampleLegacyHotelDraft));

    const result = loadDraftWithLegacyFallback(
      (key) => storage.get(key) ?? null,
      (key, val) => storage.set(key, val),
    );

    expect(result).not.toBeNull();
    expect(result?.isLegacy).toBe(true);
    expect(result?.sourceKey).toBe('rdo-room-editor-hotel-upper-v4');
    expect(result?.backupCreated).toBe(true);

    // Verify backup key was created
    expect(storage.has('rdo-room-editor-hotel-upper-v4-backup-v1')).toBe(true);
    expect(storage.get('rdo-room-editor-hotel-upper-v4-backup-v1')).toBe(
      JSON.stringify(sampleLegacyHotelDraft),
    );

    // Verify modern key was updated with new DraftRevision format
    expect(storage.has('rdo-world-editor-draft-hotel-upper')).toBe(true);
    const modernParsed = JSON.parse(storage.get('rdo-world-editor-draft-hotel-upper')!);
    expect(modernParsed.targetId).toBe('valentine:hotel:upper');
  });
});
