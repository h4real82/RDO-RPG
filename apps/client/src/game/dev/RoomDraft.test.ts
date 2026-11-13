import { describe, expect, it } from 'vitest';
import { BUILDINGS } from '../buildings/BuildingRegistry';
import { applyRoomDraft, draftFor, roomDraftProblems } from './RoomDraft';

const hotel = BUILDINGS.byId.get('hotel')!;
const base = draftFor(hotel, 'upper');
const upper = (building = hotel) => building.floors.find(floor => floor.id === 'upper')!.layout;
const fixture = (id: string, building = hotel) => upper(building).fixtures!.find(item => item.id === id)!;

describe('hotel room drafts', () => {
  it('moves a fixture and its approach together without changing the live layout', () => {
    const wardrobe = fixture('deluxe-wardrobe');
    const draft = { ...base, changes: [{ id: wardrobe.id, source: wardrobe.id,
      position: { ...wardrobe.position, z: -763.2 }, size: wardrobe.size, yaw: wardrobe.yaw! }] };
    const preview = applyRoomDraft(hotel, draft);
    expect(fixture(wardrobe.id, preview).position.z).toBe(-763.2);
    expect(preview.actions.find(action => action.id === 'hotel-wardrobe-open')?.interactionPosition?.z).toBeCloseTo(-763.2);
    expect(fixture(wardrobe.id).position.z).toBe(-763.43);
    expect(fixture('deluxe-bed', preview)).toEqual(fixture('deluxe-bed'));
    expect(roomDraftProblems(hotel, preview, draft)).toEqual([]);
  });

  it('rejects stale, wrong-floor, and protected-object edits before applying them', () => {
    expect(() => applyRoomDraft(hotel, { ...base, floorId: 'ground' })).toThrow();
    expect(() => applyRoomDraft(hotel, { ...base, baseRevision: 'wrong' })).toThrow();
    expect(() => applyRoomDraft(hotel, { ...base, changes: [{ id: 'deluxe-bed', remove: true }] })).toThrow();
  });

  it('detects a blocked top landing for an otherwise valid chair', () => {
    const chair = fixture('upper-bedroom-chair-west');
    const draft = { ...base, changes: [{ id: chair.id, source: chair.id,
      position: { ...chair.position, x: -317, z: -763.05 }, size: chair.size, yaw: chair.yaw! }] };
    expect(roomDraftProblems(hotel, applyRoomDraft(hotel, draft), draft)).toContain('Der Treppenaustritt ist blockiert.');
  });
});

