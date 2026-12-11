// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { BUILDINGS } from '../buildings/BuildingRegistry';
import {
  VERIFIED_ASSET_CATALOG,
  getCatalogItemById,
  createFixtureFromCatalog,
  mapFixtureToCatalogId,
} from './EditorAssetCatalog';
import { EditorAssetCatalogView } from './EditorAssetCatalogView';
import {
  computeApproachAnchor,
  validateInteraction,
  createDefaultInteraction,
} from './EditorInteractionHelper';
import { createSittableFunction, createStorageFunction } from './EditorFunctionRegistry';
import { draftFor, applyRoomDraft, type RoomDraft, type Change } from './RoomDraft';

describe('RoomEditor Roundtrip M3 – Asset & Interaction Catalog', () => {
  const hotel = BUILDINGS.byId.get('hotel')!;

  beforeEach(() => {
    localStorage.clear();
  });

  it('renders EditorAssetCatalogView, switches tabs, filters and places assets', () => {
    let placedItem: any = null;
    const view = new EditorAssetCatalogView({
      events: {
        onPlace: (item) => {
          placedItem = item;
        },
      },
    });

    const el = view.getElement();
    expect(el).toBeDefined();

    // Swatches exist
    const swatches = el.querySelectorAll('.rdo-asset-swatch');
    expect(swatches.length).toBeGreaterThanOrEqual(15);

    // Switch to decor category
    const tabs = el.querySelectorAll('.rdo-asset-tab');
    const decorTab = Array.from(tabs).find((t) => t.textContent?.includes('Deko'));
    expect(decorTab).toBeDefined();
    decorTab?.dispatchEvent(new MouseEvent('click'));

    // Select trophy
    view.selectItem('catalog:decor:trophy-stag');
    expect(view.getSelectedItem()?.id).toBe('catalog:decor:trophy-stag');

    // Click place button
    const placeBtn = el.querySelector<HTMLButtonElement>('.rdo-asset-place-btn');
    expect(placeBtn).toBeDefined();
    expect(placeBtn?.disabled).toBe(false);
    placeBtn?.click();

    expect(placedItem).toBeDefined();
    expect(placedItem.id).toBe('catalog:decor:trophy-stag');
  });

  it('applies newly placed catalog assets to RoomDraft and preserves catalogId', () => {
    const base = draftFor(hotel, 'upper');
    const floor = hotel.floors.find((f) => f.id === 'upper')!;

    const washstandItem = getCatalogItemById('catalog:furniture:washstand')!;
    const whirlpoolItem = getCatalogItemById('catalog:furniture:whirlpool')!;
    const sofaItem = getCatalogItemById('catalog:furniture:sofa-lounge')!;
    const bedItem = getCatalogItemById('catalog:furniture:bed-deluxe')!;

    const washstandFixture = createFixtureFromCatalog(washstandItem, { x: -325.0, y: floor.layout.floorY, z: -765.0 }, 0);
    const whirlpoolFixture = createFixtureFromCatalog(whirlpoolItem, { x: -326.5, y: floor.layout.floorY, z: -768.0 }, 1.57);
    const sofaFixture = createFixtureFromCatalog(sofaItem, { x: -322.0, y: floor.layout.floorY, z: -770.0 }, 3.14);
    const bedFixture = createFixtureFromCatalog(bedItem, { x: -328.0, y: floor.layout.floorY, z: -762.0 }, 0);

    const changes: Change[] = [
      {
        id: washstandFixture.id,
        source: washstandFixture.id,
        position: washstandFixture.position,
        yaw: washstandFixture.yaw ?? 0,
        size: washstandFixture.size,
        catalogId: washstandItem.id,
        roomId: 'hotel-upper-bath',
      },
      {
        id: whirlpoolFixture.id,
        source: whirlpoolFixture.id,
        position: whirlpoolFixture.position,
        yaw: whirlpoolFixture.yaw ?? 0,
        size: whirlpoolFixture.size,
        catalogId: whirlpoolItem.id,
        roomId: 'hotel-upper-bath',
      },
      {
        id: sofaFixture.id,
        source: sofaFixture.id,
        position: sofaFixture.position,
        yaw: sofaFixture.yaw ?? 0,
        size: sofaFixture.size,
        catalogId: sofaItem.id,
        roomId: 'hotel-upper-lounge',
      },
      {
        id: bedFixture.id,
        source: bedFixture.id,
        position: bedFixture.position,
        yaw: bedFixture.yaw ?? 0,
        size: bedFixture.size,
        catalogId: bedItem.id,
        roomId: 'hotel-upper-bedroom',
      },
    ];

    const draftWithAssets: RoomDraft = {
      ...base,
      changes,
      functions: [
        createSittableFunction(sofaFixture.id, { seatCount: 3 }),
        createStorageFunction(washstandFixture.id, { capacity: 10 }),
      ],
      interactions: [
        createDefaultInteraction(
          whirlpoolFixture.id,
          'hotel-whirlpool-use',
          'Whirlpool entspannen',
          whirlpoolFixture.position,
          whirlpoolFixture.size,
          whirlpoolFixture.yaw ?? 0,
          floor.layout.floorY,
          'whirlpool_relax',
        ),
      ],
    };

    // Apply to building definition
    const updatedBuilding = applyRoomDraft(hotel, draftWithAssets);
    const updatedFloor = updatedBuilding.floors.find((f) => f.id === 'upper')!;

    // Verify all 4 assets exist in updated fixtures
    const placedWashstand = updatedFloor.layout.fixtures?.find((f) => f.id === washstandFixture.id);
    const placedWhirlpool = updatedFloor.layout.fixtures?.find((f) => f.id === whirlpoolFixture.id);
    const placedSofa = updatedFloor.layout.fixtures?.find((f) => f.id === sofaFixture.id);
    const placedBed = updatedFloor.layout.fixtures?.find((f) => f.id === bedFixture.id);

    expect(placedWashstand).toBeDefined();
    expect(placedWashstand?.catalogId).toBe('catalog:furniture:washstand');
    expect(placedWashstand?.roomId).toBe('hotel-upper-bath');

    expect(placedWhirlpool).toBeDefined();
    expect(placedWhirlpool?.catalogId).toBe('catalog:furniture:whirlpool');

    expect(placedSofa).toBeDefined();
    expect(placedSofa?.catalogId).toBe('catalog:furniture:sofa-lounge');

    expect(placedBed).toBeDefined();
    expect(placedBed?.catalogId).toBe('catalog:furniture:bed-deluxe');
  });

  it('computes and validates approachAnchors for all interactive catalog assets', () => {
    const floorY = 118.4;
    const assets = [
      { id: 'catalog:furniture:washstand', action: 'hotel-bath-wash' as const },
      { id: 'catalog:furniture:whirlpool', action: 'hotel-whirlpool-use' as const },
      { id: 'catalog:furniture:sofa-lounge', action: 'hotel-upper-sofa-use' as const },
      { id: 'catalog:furniture:bed-deluxe', action: 'hotel-bed-use' as const },
      { id: 'catalog:decor:trophy-stag', action: 'hotel-trophy-inspect' as const },
      { id: 'catalog:prop:dried-herbs', action: 'hotel-herbs-inspect' as const },
    ];

    for (const entry of assets) {
      const item = getCatalogItemById(entry.id)!;
      const position = { x: -320, y: floorY, z: -760 };
      const size = { ...item.dimensions };
      const yaw = 0.785; // 45 degrees

      const anchor = computeApproachAnchor({
        position,
        size,
        yaw,
        floorY,
      });

      // Height must match floorY
      expect(anchor.position.y).toBe(floorY);

      // Must be separated from position
      const distance = Math.hypot(anchor.position.x - position.x, anchor.position.z - position.z);
      expect(distance).toBeGreaterThan(0.5);

      // Interaction validation must succeed
      const interaction = createDefaultInteraction(
        'test-target',
        entry.action,
        item.name,
        position,
        size,
        yaw,
        floorY,
      );

      const validation = validateInteraction(interaction);
      expect(validation.valid, `Validation failed for ${entry.id}: ${validation.errors.join(', ')}`).toBe(true);
    }
  });

  it('guarantees full serialization and deserialization roundtrip of RoomDraft with M3 assets', () => {
    const base = draftFor(hotel, 'upper');
    const washstandItem = getCatalogItemById('catalog:furniture:washstand')!;
    const fixture = createFixtureFromCatalog(washstandItem, { x: -325.0, y: 118.4, z: -765.0 });

    const draft: RoomDraft = {
      ...base,
      changes: [
        {
          id: fixture.id,
          source: fixture.id,
          position: fixture.position,
          yaw: 0,
          size: fixture.size,
          catalogId: washstandItem.id,
          roomId: 'hotel-upper-bath',
        },
      ],
      functions: [
        createStorageFunction(fixture.id, { capacity: 15 }),
      ],
      interactions: [
        createDefaultInteraction(
          fixture.id,
          'hotel-bath-wash',
          'Waschbecken nutzen',
          fixture.position,
          fixture.size,
          0,
          118.4,
          'wash_basin',
        ),
      ],
    };

    // Serialize to JSON
    const json = JSON.stringify(draft, null, 2);
    expect(json).toContain('catalog:furniture:washstand');
    expect(json).toContain('hotel-bath-wash');

    // Deserialize back
    const restored: RoomDraft = JSON.parse(json);
    expect(restored.changes).toHaveLength(1);
    const firstChange = restored.changes[0];
    if ('catalogId' in firstChange) {
      expect(firstChange.catalogId).toBe('catalog:furniture:washstand');
    } else {
      expect.fail('Expected catalogId on restored change');
    }
    expect(restored.functions).toHaveLength(1);
    expect(restored.functions?.[0].type).toBe('storage');
    expect(restored.interactions).toHaveLength(1);
    expect(restored.interactions?.[0].actionId).toBe('hotel-bath-wash');

    // Apply restored draft
    const applied = applyRoomDraft(hotel, restored);
    expect(applied).toBeDefined();
    const placed = applied.floors.find((f) => f.id === 'upper')?.layout.fixtures?.find((f) => f.id === fixture.id);
    expect(placed?.catalogId).toBe('catalog:furniture:washstand');
  });
});
