import { describe, expect, it } from 'vitest';
import {
  OUTDOOR_CATALOG,
  createOutdoorFixture,
  isOutdoorKind,
} from './EditorOutdoorCatalog';
import {
  canMoveFixture,
  canCopyFixture,
  canRotateFixture,
  canResizeFixture,
  type RoomFixture,
} from './RoomDraft';
import { fixtureToObb3D, testSat3D } from './ObbMath';

describe('RoomEditor Outdoor Catalog & Collision (M2)', () => {
  it('contains outdoor props with collision and movement flags', () => {
    expect(OUTDOOR_CATALOG.length).toBeGreaterThanOrEqual(6);

    const barrel = OUTDOOR_CATALOG.find(i => i.kind === 'barrel')!;
    expect(barrel).toBeDefined();
    expect(barrel.collision).toBe(true);
    expect(barrel.blocksMovement).toBe(true);

    const bench = OUTDOOR_CATALOG.find(i => i.kind === 'bench')!;
    expect(bench).toBeDefined();
    expect(bench.defaultSize.x).toBeGreaterThan(1.0);

    const railing = OUTDOOR_CATALOG.find(i => i.kind === 'railing')!;
    expect(railing).toBeDefined();
    expect(railing.defaultSize.z).toBeLessThan(0.3); // dünne Wand

    const stair = OUTDOOR_CATALOG.find(i => i.kind === 'exterior-stair')!;
    expect(stair).toBeDefined();
    expect(stair.walkable).toBe(true);
  });

  it('allows moving, copying, rotating, and resizing of outdoor fixtures', () => {
    const outdoorItem = OUTDOOR_CATALOG.find(i => i.kind === 'barrel')!;
    const fixture = createOutdoorFixture(outdoorItem, { x: -312, y: 117.1, z: -768 }, 0);

    expect(isOutdoorKind(fixture.kind)).toBe(true);
    expect(canMoveFixture(fixture)).toBe(true);
    expect(canCopyFixture(fixture)).toBe(true);
    expect(canRotateFixture(fixture)).toBe(true);
    expect(canResizeFixture(fixture)).toBe(true);
  });

  it('computes accurate OBB collision for rotated benches and barrels', () => {
    const benchItem = OUTDOOR_CATALOG.find(i => i.kind === 'bench')!;
    const bench1: RoomFixture = createOutdoorFixture(benchItem, { x: 0, y: 0, z: 0 }, 0);
    const bench2: RoomFixture = createOutdoorFixture(benchItem, { x: 0.5, y: 0, z: 0 }, 0);

    const obb1 = fixtureToObb3D(bench1);
    const obb2 = fixtureToObb3D(bench2);

    // Überschneiden sich bei x=0 und x=0.5 (Breite 1.8)
    expect(testSat3D(obb1, obb2)).toBe(true);

    // Wenn Bank 2 weit genug weg geschoben wird
    const benchFar: RoomFixture = createOutdoorFixture(benchItem, { x: 4.0, y: 0, z: 0 }, 0);
    const obbFar = fixtureToObb3D(benchFar);
    expect(testSat3D(obb1, obbFar)).toBe(false);

    // Drehung um 90 Grad
    const benchRotated: RoomFixture = createOutdoorFixture(benchItem, { x: 1.5, y: 0, z: 0 }, Math.PI / 2);
    const obbRotated = fixtureToObb3D(benchRotated);
    expect(testSat3D(obb1, obbRotated)).toBe(false);
  });
});
