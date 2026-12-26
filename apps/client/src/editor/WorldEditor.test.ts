import { describe, expect, it } from 'vitest';
import type { AdminAssetRecord } from '@rdo-rpg/shared';
import { roomDefinitionSchema } from '@rdo-rpg/world-contracts';
import { resolveWorldEditorUrl, resolveLogicManagerUrl, adminGatewayView } from '../app/AdminViews';
import { buildLogicManagerContext } from './LogicManagerBridge';
import { filterAssetsForArea } from './WorldEditorAssetPicker';
import { renderCameraGizmoHtml, renderRightDrawerHtml } from './WorldEditorPanel';
import {
  addDoorwayOnEdge,
  applyTextureToSurface,
  constrainPointToDoorways,
  createInitialSaloonRooms,
  createNextRoom,
  getRoomDoorways,
  getSurfaceTexture,
  insertVertexOnEdge,
  moveDoorway,
  moveDoorwayToPoint,
  removeDoorway,
  removeVertex,
  renderInterior2DSvg,
  resizeDoorway,
  room1ComplementCentroid,
  roomAtPoint,
  splitEdgeAroundDoorway,
  splitEdgeAroundDoorways,
  subtractSegmentsOnEdge,
} from './WorldEditorRoomTool';

function makeAsset(overrides: Partial<AdminAssetRecord>): AdminAssetRecord {
  return {
    id: 'a1',
    slug: 'test_asset',
    name: 'Test Asset',
    assetType: 'prop',
    status: 'active',
    modelPath: '/models/test.glb',
    fileSizeBytes: 1024,
    tags: [],
    gameplayProperties: { allowOutdoor: true, allowInterior: false },
    createdAt: '2026-12-24T00:00:00.000Z',
    updatedAt: '2026-12-24T00:00:00.000Z',
    ...overrides,
  } as AdminAssetRecord;
}

describe('World-Editor Redesign (RDO-24 / RDO-42 / RDO-25)', () => {
  it('resolves standalone World-Editor and Logic-Manager URLs cleanly', () => {
    expect(resolveWorldEditorUrl({ profileId: 'Standard', assetId: 'barrel_01' }))
      .toBe('/world-editor.html?profile=Standard&assetId=barrel_01');
    expect(resolveLogicManagerUrl({ targetId: 'valentine-main', roomId: 'room-1' }))
      .toBe('/logic-manager.html?targetId=valentine-main&roomId=room-1');
  });

  it('Admin gateway opens World-Editor as standalone new window link', () => {
    const html = adminGatewayView(null, '', 'Standard', 15);
    expect(html).toContain('href="/world-editor.html?profile=Standard"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
  });

  it('validates roomDefinitionSchema with optional floorTexture (48..256)', () => {
    const ok = roomDefinitionSchema.safeParse({
      id: 'saloon-eg-room-1',
      numericId: 1,
      name: 'Gastraum',
      category: 'dining',
      floorId: 'ground',
      floorTexture: {
        assetId: 'tex-livery-siding',
        url: '/textures/livery-siding.png',
        tileSize: 128,
      },
    });
    expect(ok.success).toBe(true);

    const bad = roomDefinitionSchema.safeParse({
      id: 'r1',
      numericId: 1,
      name: 'Bad',
      category: 'generic',
      floorId: 'ground',
      floorTexture: { assetId: 't', url: '/t.png', tileSize: 512 },
    });
    expect(bad.success).toBe(false);
  });

  it('filters assets strictly by active status and outdoor/interior flags', () => {
    const assets: AdminAssetRecord[] = [
      makeAsset({ id: 'out', name: 'Saloon Lamp', status: 'active', gameplayProperties: { allowOutdoor: true, allowInterior: false } }),
      makeAsset({ id: 'in', name: 'Bar Stool', status: 'active', gameplayProperties: { allowOutdoor: false, allowInterior: true } }),
      makeAsset({ id: 'both', name: 'Wooden Crate', status: 'active', gameplayProperties: { allowOutdoor: true, allowInterior: true } }),
      makeAsset({ id: 'draft', name: 'Draft Barrel', status: 'draft', gameplayProperties: { allowOutdoor: true, allowInterior: true } }),
      makeAsset({
        id: 'tex',
        name: 'livery-siding.png',
        assetType: 'texture',
        status: 'active',
        modelPath: '',
        textureMaps: { albedo: '/textures/livery-siding.png' },
        gameplayProperties: { allowOutdoor: false, allowInterior: true, folderPath: 'Strukturen/Texturen' },
      }),
    ];

    expect(filterAssetsForArea(assets, 'outdoor').map(a => a.id)).toEqual(['out', 'both']);
    expect(filterAssetsForArea(assets, 'interior').map(a => a.id)).toEqual(['in', 'both', 'tex']);
    expect(filterAssetsForArea(assets, 'interior', '', true).map(a => a.id)).toEqual(['tex']);
    expect(filterAssetsForArea(assets, 'interior', 'livery').map(a => a.id)).toEqual(['tex']);
  });

  it('renders Z-up camera gizmo and right drawer without any back-link', () => {
    const gizmo = renderCameraGizmoHtml();
    expect(gizmo).toContain('Z</text>');
    expect(gizmo).toContain('#2563EB');

    const rooms = createInitialSaloonRooms();
    const html = renderRightDrawerHtml({
      profileName: 'Standard',
      area: 'outdoor',
      sector: 'B',
      buildingCount: 37,
      selectedBuildingId: null,
      selectedBuildingName: null,
      selectedBuildingFloorCount: 0,
      buildingName: "Smithfield’s Saloon",
      activeFloorId: 'ground',
      floorLabel: 'Erdgeschoss',
      availableFloors: [],
      viewMode: '3d',
      positionCollapsed: false,
      panelCollapsed: false,
      roomToolOpen: false,
      roomEditMode: false,
      assetPickerOpen: false,
      rooms,
      selectedRoomId: rooms[0].id,
      canUndo: false,
      canRedo: false,
      dirty: false,
      picker: {
        assets: [],
        area: 'outdoor',
        search: '',
        viewMode: 'tree',
        texturesOnly: false,
        selectedAssetId: null,
        expandedFolders: new Set(['3D Modelle']),
        textureTileSize: 128,
        loading: false,
        error: null,
      },
    });
    expect(html).toContain('World Editor');
    expect(html).toContain('Beenden');
    expect(html).not.toContain('Zurück zum Admin');
    expect(html).toContain('Logic-Manager');

    const interiorHtml = renderRightDrawerHtml({
      profileName: 'Standard',
      area: 'interior',
      sector: 'B',
      buildingCount: 37,
      selectedBuildingId: 'hotel',
      selectedBuildingName: 'Hotel',
      selectedBuildingFloorCount: 2,
      buildingName: 'Hotel',
      activeFloorId: 'ground',
      floorLabel: 'Erdgeschoss',
      availableFloors: [
        { id: 'ground', label: 'Erdgeschoss' },
        { id: 'upper', label: 'Obergeschoss' },
      ],
      viewMode: '3d',
      positionCollapsed: false,
      panelCollapsed: false,
      roomToolOpen: false,
      roomEditMode: false,
      assetPickerOpen: false,
      rooms,
      selectedRoomId: rooms[0].id,
      canUndo: false,
      canRedo: false,
      dirty: false,
      picker: {
        assets: [],
        area: 'interior',
        search: '',
        viewMode: 'tree',
        texturesOnly: false,
        selectedAssetId: null,
        expandedFolders: new Set(['3D Modelle']),
        textureTileSize: 128,
        loading: false,
        error: null,
      },
    });
    expect(interiorHtml).toContain('zur Außenansicht wechseln');
    expect(interiorHtml).toContain('Obergeschoss');

    const pickerHtml = renderRightDrawerHtml({
      profileName: 'Standard',
      area: 'interior',
      sector: 'B',
      buildingCount: 37,
      selectedBuildingId: 'hotel',
      selectedBuildingName: 'Hotel',
      selectedBuildingFloorCount: 2,
      buildingName: 'Hotel',
      activeFloorId: 'ground',
      floorLabel: 'Erdgeschoss',
      availableFloors: [{ id: 'ground', label: 'Erdgeschoss' }],
      viewMode: '2d',
      positionCollapsed: false,
      panelCollapsed: false,
      roomToolOpen: false,
      roomEditMode: false,
      assetPickerOpen: true,
      rooms,
      selectedRoomId: rooms[0].id,
      pivotRoomId: rooms[0].id,
      canUndo: false,
      canRedo: false,
      dirty: false,
      picker: {
        assets: [],
        area: 'interior',
        search: '',
        viewMode: 'tree',
        texturesOnly: false,
        selectedAssetId: null,
        expandedFolders: new Set(['3D Modelle']),
        textureTileSize: 128,
        loading: false,
        error: null,
      },
    });
    expect(pickerHtml).toContain('data-we-action="toggle-asset-picker"');
    expect(pickerHtml).toContain('data-we-position-room');
  });

  it('creates rooms with doorway and renders 2D room tool & double-line wall SVGs', () => {
    const r1 = createInitialSaloonRooms();
    const r2 = createNextRoom(r1);
    const r3 = createNextRoom([...r1, r2]);
    expect(r2.numericId).toBe(2);
    expect(r2.color).toBe('#C026D3');
    // Room 2 sits flush against the outer wall corner (0, 0)
    expect(r2.polygon[0]).toEqual([0, 0]);
    expect(r3.numericId).toBe(3);
    expect(r3.color).toBe('#0F766E');

    // Room 1 complement centroid lies outside Room 2 & Room 3
    const [cx, cy] = room1ComplementCentroid([r2, r3]);
    expect(cy).toBeGreaterThan(0.45);
    expect(cx).toBeGreaterThan(0);

    // Double-click add vertex & right-click remove vertex
    expect(insertVertexOnEdge(r2, 2, [0.22, 0.46])).toBe(true);
    expect(r2.polygon.length).toBe(5);
    expect(removeVertex(r2, 3)).toBe(true);
    expect(r2.polygon.length).toBe(4);
    expect(removeVertex(r2, 0)).toBe(true);
    expect(removeVertex(r2, 0)).toBe(false); // minimum 3 vertices enforced

    // Doorway move, resize & multiple doorways
    const r2Fresh = createNextRoom(r1);
    const doorsFresh = getRoomDoorways(r2Fresh);
    const spanBefore = doorsFresh[0].tEnd - doorsFresh[0].tStart;
    moveDoorway(r2Fresh, 0.7);
    expect(doorsFresh[0].tEnd - doorsFresh[0].tStart).toBeCloseTo(spanBefore, 5);
    resizeDoorway(r2Fresh, 'end', 0.96);
    expect(doorsFresh[0].tEnd).toBeCloseTo(0.96, 5);
    expect(addDoorwayOnEdge(r2Fresh, 2, 0.5)).toBe(true);
    expect(getRoomDoorways(r2Fresh).length).toBe(2);
    expect(removeDoorway(r2Fresh, 1)).toBe(true);
    expect(getRoomDoorways(r2Fresh).length).toBe(1);

    const rooms = [...r1, r2Fresh, r3];
    const toolSvg = renderInterior2DSvg({
      rooms,
      selectedRoomId: r2Fresh.id,
      roomToolOpen: true,
      roomEditMode: true,
      width: 1440,
      height: 900,
    });
    expect(toolSvg).toContain('we-room1-complement-mask');
    expect(toolSvg).toContain('we-hatch-2');
    expect(toolSvg).toContain('data-we-vertex-room="room-2"');
    expect(toolSvg).toContain('data-we-edge-room="room-2"');
    expect(toolSvg).toContain('data-we-door-move="room-2"');
    expect(toolSvg).toContain('data-we-door-handle="room-2"');
    expect(toolSvg).toContain('pointer-events="stroke"');

    // Wall-to-wall doorway move across edges
    const r2Cross = createNextRoom(r1);
    expect(getRoomDoorways(r2Cross)[0].edgeIndex).toBe(1); // right wall
    moveDoorwayToPoint(r2Cross, [0.22, 0.46]); // bottom wall
    expect(getRoomDoorways(r2Cross)[0].edgeIndex).toBe(2);

    // Split wall around single and multiple doorways leaves gaps visible in normal 2D view
    const segs = splitEdgeAroundDoorway([0, 0], [1, 0], { tStart: 0.3, tEnd: 0.65 });
    expect(segs.length).toBe(2);
    const multiSegs = splitEdgeAroundDoorways([0, 0], [1, 0], [
      { tStart: 0.15, tEnd: 0.3 },
      { tStart: 0.6, tEnd: 0.8 },
    ]);
    expect(multiSegs.length).toBe(3);

    // Collision: solid wall blocks focus point, doorway allows crossing!
    const r2Block = createNextRoom(r1); // right wall at x=0.42, doorway y in [0.138, 0.299]
    const blocked = constrainPointToDoorways([r1[0], r2Block], [0.25, 0.05], [0.65, 0.05]);
    expect(blocked[0]).toBeLessThan(0.42);
    const allowed = constrainPointToDoorways([r1[0], r2Block], [0.25, 0.22], [0.65, 0.22]);
    expect(allowed[0]).toBeCloseTo(0.65, 3);

    // Room indicator returns exact room under focus point
    expect(roomAtPoint([r1[0], r2Block], [0.2, 0.2])?.numericId).toBe(2);
    expect(roomAtPoint([r1[0], r2Block], [0.7, 0.7])?.numericId).toBe(1);

    rooms[0].floorTexture = { assetId: 't1', url: '/textures/livery-siding.png', name: 'livery-siding.png', tileSize: 128 };
    const wallSvg = renderInterior2DSvg({
      rooms,
      selectedRoomId: rooms[0].id,
      selectedSurface: { kind: 'floor', roomId: rooms[0].id },
      roomToolOpen: false,
      roomEditMode: false,
      width: 1440,
      height: 900,
    });
    expect(wallSvg).toContain('we-tex-1');
    expect(wallSvg).toContain('stroke-dasharray="8 5"');
    expect(wallSvg).toContain('data-we-wall-side="inside"');
    expect(wallSvg).toContain('data-we-wall-side="outside"');

    // Dual-sided interior walls hold completely independent textures
    const dualRooms = [r1[0], createNextRoom(r1)];
    applyTextureToSurface(dualRooms, { kind: 'wall', roomId: dualRooms[1].id, edgeIndex: 1, side: 'inside' }, {
      assetId: 'tex-in', url: '/textures/in.png', name: 'in.png', tileSize: 96,
    });
    applyTextureToSurface(dualRooms, { kind: 'wall', roomId: dualRooms[1].id, edgeIndex: 1, side: 'outside' }, {
      assetId: 'tex-out', url: '/textures/out.png', name: 'out.png', tileSize: 160,
    });
    applyTextureToSurface(dualRooms, { kind: 'floor', roomId: dualRooms[0].id }, {
      assetId: 'tex-r1', url: '/textures/r1.png', name: 'r1.png', tileSize: 128,
    });
    expect(getSurfaceTexture(dualRooms, { kind: 'wall', roomId: dualRooms[1].id, edgeIndex: 1, side: 'inside' })?.name).toBe('in.png');
    expect(getSurfaceTexture(dualRooms, { kind: 'wall', roomId: dualRooms[1].id, edgeIndex: 1, side: 'outside' })?.name).toBe('out.png');
    expect(getSurfaceTexture(dualRooms, { kind: 'floor', roomId: dualRooms[0].id })?.name).toBe('r1.png');
    expect(getSurfaceTexture(dualRooms, { kind: 'floor', roomId: dualRooms[1].id })).toBeUndefined();

    // Outer walls for Room 1 are split cleanly around Room 2 (x: 0..0.42, y: 0..0.46)
    const topRemaining = subtractSegmentsOnEdge([0, 0], [1, 0], [dualRooms[1]]);
    expect(topRemaining.length).toBe(1);
    expect(topRemaining[0][0][0]).toBeCloseTo(0.42, 3);
    expect(topRemaining[0][1][0]).toBeCloseTo(1, 3);
    const leftRemaining = subtractSegmentsOnEdge([0, 1], [0, 0], [dualRooms[1]]);
    expect(leftRemaining.length).toBe(1);
    expect(leftRemaining[0][0][1]).toBeCloseTo(1, 3);
    expect(leftRemaining[0][1][1]).toBeCloseTo(0.46, 3);

    // 2D normal view exposes selectable outer walls for BOTH Room 1 and Room 2,
    // and Room 1's dashed floor outline uses exact lines instead of outlining Room 2's outer polygon
    const r1SelectedSvg = renderInterior2DSvg({
      rooms: dualRooms,
      selectedRoomId: dualRooms[0].id,
      selectedSurface: { kind: 'floor', roomId: dualRooms[0].id },
      roomToolOpen: false,
      roomEditMode: false,
      width: 1440,
      height: 900,
    });
    expect(r1SelectedSvg).toContain('Außenwand · Raum 1 (Innenseite)');
    expect(r1SelectedSvg).toContain('Außenwand · Raum 1 (Außenseite)');
    expect(r1SelectedSvg).toContain('Außenwand · Raum 2 (Innenseite)');
    expect(r1SelectedSvg).toContain('Außenwand · Raum 2 (Außenseite)');
    expect(r1SelectedSvg).not.toContain('fill="none" stroke="#2563EB" stroke-width="2.5" stroke-dasharray="8 5" pointer-events="none" /><polygon');
    expect(r1SelectedSvg).not.toMatch(/<polygon[^>]*stroke-dasharray="8 5"/);
  });

  it('validates roomDefinitionSchema with doorways and dual-sided wallTextures', () => {
    const ok = roomDefinitionSchema.safeParse({
      id: 'saloon-eg-room-2',
      numericId: 2,
      name: 'Lager',
      category: 'service',
      floorId: 'ground',
      doorways: [{ edgeIndex: 1, tStart: 0.25, tEnd: 0.65 }],
      wallTextures: {
        '1:inside': { assetId: 'tex-in', url: '/textures/in.png', name: 'in.png', tileSize: 128 },
        '1:outside': { assetId: 'tex-out', url: '/textures/out.png', name: 'out.png', tileSize: 96 },
      },
    });
    expect(ok.success).toBe(true);

    const badDoor = roomDefinitionSchema.safeParse({
      id: 'saloon-eg-room-2',
      numericId: 2,
      name: 'Lager',
      category: 'service',
      floorId: 'ground',
      doorways: [{ edgeIndex: 1, tStart: 0.7, tEnd: 0.3 }],
    });
    expect(badDoor.success).toBe(false);
  });

  it('builds prepared Logic-Manager bridge payload without throwing', () => {
    const result = buildLogicManagerContext({
      targetId: 'valentine-main',
      buildingId: "Smithfield's Saloon",
      floorId: 'EG',
      roomId: 'saloon-eg-room-1',
      assetSlug: 'weapon_bowie_knife',
    });
    expect(result.implemented).toBe(false);
    expect(result.url).toContain('targetId=valentine-main');
    expect(result.message).toContain('RDO-25');
  });
});
