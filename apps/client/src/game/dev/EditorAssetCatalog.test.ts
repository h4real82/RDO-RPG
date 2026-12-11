import { describe, expect, it } from 'vitest';
import {
  VERIFIED_ASSET_CATALOG,
  getApprovedCatalogItems,
  getCatalogItemById,
  createFixtureFromCatalog,
  mapFixtureToCatalogId,
} from './EditorAssetCatalog';
import { assetCatalogItemSchema } from '@rdo-rpg/world-contracts';

describe('EditorAssetCatalog (Milestone M3 / Paket P3)', () => {
  it('validates all catalog items against assetCatalogItemSchema', () => {
    expect(VERIFIED_ASSET_CATALOG.length).toBeGreaterThanOrEqual(15);

    for (const item of VERIFIED_ASSET_CATALOG) {
      const parsed = assetCatalogItemSchema.safeParse(item);
      expect(parsed.success, `Schema validation failed for ${item.id}: ${parsed.error?.message}`).toBe(true);
    }
  });

  it('contains all required items from Notes 19, 20, 21, 22, 24, 26, 28', () => {
    // 19. Waschtisch
    const washstand = getCatalogItemById('catalog:furniture:washstand');
    expect(washstand).toBeDefined();
    expect(washstand?.runtimeApproved).toBe(true);
    expect(washstand?.supportedActions).toContain('hotel-bath-wash');

    // 20. Whirlpool
    const whirlpool = getCatalogItemById('catalog:furniture:whirlpool');
    expect(whirlpool).toBeDefined();
    expect(whirlpool?.runtimeApproved).toBe(true);
    expect(whirlpool?.dimensions.x).toBeGreaterThanOrEqual(1.5);

    // 21. Loungecouch
    const sofa = getCatalogItemById('catalog:furniture:sofa-lounge');
    expect(sofa).toBeDefined();
    expect(sofa?.runtimeApproved).toBe(true);
    expect(sofa?.supportedActions).toContain('hotel-upper-sofa-use');

    // 22. Deluxe Bett
    const bed = getCatalogItemById('catalog:furniture:bed-deluxe');
    expect(bed).toBeDefined();
    expect(bed?.runtimeApproved).toBe(true);
    expect(bed?.supportedActions).toContain('hotel-bed-use');

    // 24. 4 Teppichvarianten
    const runnerRed = getCatalogItemById('catalog:decor:rug-runner-red');
    const runnerBlue = getCatalogItemById('catalog:decor:rug-runner-blue');
    const ovalRug = getCatalogItemById('catalog:decor:rug-oval-patterned');
    const rectRug = getCatalogItemById('catalog:decor:rug-rectangular-crimson');
    expect(runnerRed?.runtimeApproved).toBe(true);
    expect(runnerBlue?.runtimeApproved).toBe(true);
    expect(ovalRug?.runtimeApproved).toBe(true);
    expect(rectRug?.runtimeApproved).toBe(true);

    // 26. Wand-Deko & Fensterrahmen
    const picBedroom = getCatalogItemById('catalog:decor:picture-framed-bedroom');
    const picLounge = getCatalogItemById('catalog:decor:picture-framed-lounge');
    const mirror = getCatalogItemById('catalog:decor:mirror-wall');
    const windowHall = getCatalogItemById('catalog:structure:window-frame-hall');
    const windowBath = getCatalogItemById('catalog:structure:window-frame-bath');
    expect(picBedroom?.runtimeApproved).toBe(true);
    expect(picLounge?.runtimeApproved).toBe(true);
    expect(mirror?.runtimeApproved).toBe(true);
    expect(windowHall?.category).toBe('structure');
    expect(windowBath?.category).toBe('structure');

    // 28. Trophäe & Kräuter
    const trophy = getCatalogItemById('catalog:decor:trophy-stag');
    const herbs = getCatalogItemById('catalog:prop:dried-herbs');
    expect(trophy?.runtimeApproved).toBe(true);
    expect(trophy?.supportedActions).toContain('hotel-trophy-inspect');
    expect(herbs?.runtimeApproved).toBe(true);
    expect(herbs?.supportedActions).toContain('hotel-herbs-inspect');
  });

  it('keeps unapproved candidates marked as runtimeApproved: false', () => {
    const unapproved = VERIFIED_ASSET_CATALOG.filter((i) => !i.runtimeApproved);
    expect(unapproved.length).toBeGreaterThan(0);
    expect(unapproved.some((i) => i.id === 'catalog:furniture:piano-upright')).toBe(true);

    const approvedOnly = getApprovedCatalogItems();
    expect(approvedOnly.every((i) => i.runtimeApproved)).toBe(true);
    expect(approvedOnly.some((i) => i.id === 'catalog:furniture:piano-upright')).toBe(false);
  });

  it('creates valid RoomFixtures from catalog items with stable UUID and catalogId', () => {
    const washstand = getCatalogItemById('catalog:furniture:washstand')!;
    const fixture = createFixtureFromCatalog(washstand, { x: 5, y: 118.4, z: 2 }, 1.57);

    expect(fixture.id).toMatch(/^entwurf-catalog-[a-f0-9-]{8,}$/i);
    expect(fixture.catalogId).toBe('catalog:furniture:washstand');
    expect(fixture.kind).toBe('washstand');
    expect(fixture.position.x).toBe(5);
    expect(fixture.yaw).toBe(1.57);
    expect(fixture.collision).toBe(true);
    expect(fixture.size.x).toBe(0.92);
  });

  it('maps legacy and existing fixtures correctly to catalog IDs', () => {
    expect(mapFixtureToCatalogId({ id: 'deluxe-wardrobe', kind: 'wardrobe', position: { x: 0, y: 0, z: 0 }, size: { x: 1, y: 1, z: 1 }, color: '', collision: true }))
      .toBe('catalog:furniture:wardrobe');
    expect(mapFixtureToCatalogId({ id: 'hotel-upper-sofa', kind: 'sofa', position: { x: 0, y: 0, z: 0 }, size: { x: 1, y: 1, z: 1 }, color: '', collision: true }))
      .toBe('catalog:furniture:sofa-lounge');
    expect(mapFixtureToCatalogId({ id: 'custom-trophy-1', kind: 'trophy-stag', position: { x: 0, y: 0, z: 0 }, size: { x: 1, y: 1, z: 1 }, color: '', collision: true }))
      .toBe('catalog:decor:trophy-stag');
  });
});
