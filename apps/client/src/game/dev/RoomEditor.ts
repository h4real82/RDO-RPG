import {
  ACESFilmicToneMapping,
  AmbientLight,
  Color,
  DirectionalLight,
  OrthographicCamera,
  Plane,
  Raycaster,
  Scene,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { FloorClassification } from '@rdo-rpg/world-contracts';
import { bootstrapGame, type GameSession } from '../bootstrap';
import { BUILDINGS, createBuildingRegistry } from '../buildings/BuildingRegistry';
import type { BuildingDefinition, Position } from '../buildings/BuildingTypes';
import { isDetachedTarget } from '../input/InputTarget';
import { toRoom, toWorld } from '../buildings/RoomTransform';
import { installRoomAppearance } from '../interiors/RoomAppearance';
import { updateInteriorWalls } from '../interiors/InteriorWalls';
import { createAuthoredRoom } from '../world/AuthoredBank';
import { ModelAssetCache } from '../world/ModelAssetCache';
import { sceneAssetUrl } from '../world/SceneSource';
import {
  applyRoomDraft,
  canCopyFixture,
  canMoveFixture,
  canRemoveFixture,
  canResizeFixture,
  canRotateFixture,
  draftFor,
  fixturePlacementExtents,
  roomDraftProblems,
  type Change,
  type RoomDraft,
  type RoomFixture,
} from './RoomDraft';
import { EditorObbHelper } from './EditorObbHelper';
import { TransformGizmo, type GizmoDragState } from './TransformGizmo';
import { EditorCameraController } from './EditorCameraController';
import { EditorInputStack } from './EditorInputStack';
import { EditorContextMenu, type ContextMenuItem } from './EditorContextMenu';
import { EditorHelpOverlay } from './EditorHelpOverlay';
import { validatePlacement } from './EditorCollisionGate';
import { snapElevation } from './EditorElevationSnap';
import { EditorNavigation } from './EditorNavigation';
import {
  getRoomsForLocation,
  getRoomColor,
  getDefaultFloorClassification,
} from './EditorRooms';
import { EditorMaterialPalette } from './EditorMaterialPalette';
import { OUTDOOR_CATALOG, createOutdoorFixture } from './EditorOutdoorCatalog';
import { EditorAssetCatalogView } from './EditorAssetCatalogView';
import { EditorApproachGizmo } from './EditorApproachGizmo';
import { EditorInteractionZoneGizmo, type ZoneDragState } from './EditorInteractionZoneGizmo';
import { EditorWallGizmo, type WallGizmoDragState } from './EditorWallGizmo';
import type { WallSegmentData } from './EditorPolygonHelper';
import {
  createFixtureFromCatalog,
  getCatalogItemById,
  mapFixtureToCatalogId,
} from './EditorAssetCatalog';
import { computeApproachAnchor } from './EditorInteractionHelper';
import type { AssetCatalogItem } from '@rdo-rpg/world-contracts';
import { EditorCollaborationController } from './EditorCollaborationController';
import { EditorConflictDialog } from './EditorConflictDialog';
import { EditorAccessController } from '../../app/EditorAccessController';
import { PublishedVenueLoader } from '../venues/PublishedVenueLoader';
import type { ObjectPlacement, RevisionConflictDetails } from '@rdo-rpg/shared';
import type { RoomLayout } from '../buildings/BuildingTypes';
import './RoomEditor.css';

function defaultWallSegmentsForLayout(layout: RoomLayout): WallSegmentData[] {
  if (layout.wallSegments && layout.wallSegments.length > 0) {
    return layout.wallSegments;
  }
  const hw = layout.width / 2;
  const hd = layout.depth / 2;
  const x = layout.x;
  const z = layout.z;
  const height = layout.wallHeight ?? 2.65;
  const corners: [number, number][] = [
    [x - hw, z - hd],
    [x + hw, z - hd],
    [x + hw, z + hd],
    [x - hw, z + hd],
  ];
  return corners.map((c, i) => {
    const next = corners[(i + 1) % corners.length];
    return {
      id: `wall-seg-${i}`,
      start: [c[0], c[1]],
      end: [next[0], next[1]],
      height,
      thickness: 0.15,
    };
  });
}

const captions: Record<string, string> = {
  'deluxe-wardrobe': 'Schrank',
  'deluxe-bed': 'Bett',
  'deluxe-nightstand': 'Nachttisch',
  'deluxe-room-carpet': 'Schlafzimmerteppich',
  'upper-hall-rug': 'Flurläufer',
  'room-dresser': 'TV-Kommode',
  'room-armchair': 'Fernsehsessel',
  'hotel-upper-sofa': 'Loungecouch',
  'hotel-upper-picture': 'Bild im Schlafzimmer',
  'hotel-upper-lounge-picture': 'Bild in der Lounge',
  'upper-bedroom-table': 'Zweiertisch',
  'upper-bedroom-chair-west': 'Stuhl links',
  'upper-bedroom-chair-east': 'Stuhl rechts',
  'room-mirror': 'Spiegel',
  'room-washstand': 'Waschtisch',
  'hotel-toilet': 'Toilette',
  'hotel-whirlpool': 'Whirlpool',
  'upper-room-divide-north': 'Zimmertür Nord',
  'upper-room-divide-south': 'Zimmertür Süd',
  'upper-hall-north': 'Flurfenster Nord',
  'upper-hall-center': 'Flurfenster Mitte',
  'upper-hall-lamp': 'Flurlampe',
  'deluxe-bedside-lamp': 'Nachttischlampe',
  'upper-bedroom-glassfront': 'Glasfront Schlafzimmer',
  'upper-bath-window': 'Badfenster',
  'hotel-lounge-tv': 'Fernseher',
  'upper-lounge-window': 'Loungefenster',
  // Saloon
  'bar-counter': 'Theke',
  'bar-back-shelf': 'Rückbuffet',
  'beer-pumps': 'Zapfhähne',
  'table-rear': 'Spieltisch Hinten',
  'table-center': 'Spieltisch Mitte',
  'table-uno': 'Uno-Tisch',
  'table-maexchen': 'Mäxchen-Tisch',
  'saloon-piano': 'Klavier',
  'piano-rug': 'Klavierteppich',
  'darts-cabinet': 'Dartscheibe',
};

export function startRoomEditor(root: HTMLElement, options?: { targetId?: string; permissions?: any; initialAssetId?: string }): () => void {
  let initialBuilding = 'hotel';
  let initialFloor = 'upper';
  if (options?.targetId) {
    const parts = options.targetId.split(':');
    if (parts.length >= 3) {
      initialBuilding = parts[1];
      initialFloor = parts[2];
    } else if (parts.length === 2) {
      initialBuilding = parts[0];
      initialFloor = parts[1];
    }
  }
  const navigation = new EditorNavigation({ buildingId: initialBuilding, floorId: initialFloor });
  let currentBuilding = BUILDINGS.byId.get(initialBuilding) ?? BUILDINGS.byId.get('hotel')!;
  let currentFloorId = initialFloor;
  let floor = currentBuilding.floors.find(f => f.id === currentFloorId) ?? currentBuilding.floors[0];
  let layout = floor.layout;
  let base = draftFor(currentBuilding, floor.id);

  const editor = document.createElement('div');
  editor.className = 'rdo-room-editor';
  editor.innerHTML =
    '<section class="rdo-room-stage" aria-label="Raumansicht"></section>' +
    '<section class="rdo-room-tools" aria-label="World-Editor">' +
    '<div class="rdo-editor-header">' +
    '<div class="rdo-title-row">' +
    '<h1>World-Editor</h1>' +
    '<span class="rdo-dirty-badge clean">✓ Gespeichert</span>' +
    '</div>' +
    '<button type="button" class="rdo-exit-btn" data-exit-btn>Verlassen</button>' +
    '</div>' +
    '<div class="editor-collab-banner" style="display:none; padding:8px 12px; background:rgba(212,175,55,0.2); border:1px solid #d4af37; border-radius:4px; font-size:12px; color:#ebdcb9; margin-bottom:10px;"></div>' +
    '<label>Gebäude<select data-building aria-label="Gebäude"></select></label>' +
    '<label>Stockwerk<select data-floor aria-label="Stockwerk"></select></label>' +
    '<label>Stockwerks-Kategorie<select data-floor-category aria-label="Stockwerks-Kategorie"></select></label>' +
    '<div class="rdo-room-row" data-view></div>' +
    '<nav class="rdo-inspector-tabs" aria-label="Editor-Bereiche">' +
    '<button type="button" class="rdo-tab-btn active" data-tab="objects">Objekte</button>' +
    '<button type="button" class="rdo-tab-btn" data-tab="walls">Wände</button>' +
    '<button type="button" class="rdo-tab-btn" data-tab="materials">Material</button>' +
    '<button type="button" class="rdo-tab-btn" data-tab="world">Welt / Datei</button>' +
    '</nav>' +
    '<div class="rdo-tab-pane active" data-pane="objects">' +
    '<label>Objekt<select data-objects aria-label="Objekt"></select></label>' +
    '<label>Raumzuweisung<select data-fixture-room aria-label="Raumzuweisung"></select></label>' +
    '<div class="rdo-room-fields"></div>' +
    '<div style="display:flex; gap:8px; margin-bottom:8px;">' +
    '<button type="button" class="rdo-gizmo-mode-btn" data-gizmo-mode style="flex:1; padding:6px 10px; background:#243038; color:#d4af37; border:1px solid #4a5c68; border-radius:4px; font-size:12px; cursor:pointer;">Modus: Verschieben (Doppelklick / R)</button>' +
    '</div>' +
    '<label class="rdo-room-toggle"><input data-snap type="checkbox" checked>Am Raster und an der Wand einrasten</label>' +
    '<div class="rdo-card" data-zone-card>' +
    '<div class="rdo-card-header">' +
    '<strong>Interaktions-Zone</strong>' +
    '<label style="font-size:11px; margin:0; display:flex; align-items:center; gap:4px; cursor:pointer;">' +
    '<input type="checkbox" data-zone-enabled checked> Aktiv' +
    '</label>' +
    '</div>' +
    '<div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; margin-top:6px;">' +
    '<label style="font-size:11px; margin:0;">Typ' +
    '<select data-zone-type style="width:100%; margin-top:2px;">' +
    '<option value="use">Benutzen (Use)</option>' +
    '<option value="sit">Sitzen (Sit)</option>' +
    '<option value="sleep">Schlafen (Sleep)</option>' +
    '<option value="drink">Trinken (Drink)</option>' +
    '<option value="talk">Sprechen (Talk)</option>' +
    '<option value="inspect">Untersuchen (Inspect)</option>' +
    '<option value="storage">Lager (Storage)</option>' +
    '</select>' +
    '</label>' +
    '<label style="font-size:11px; margin:0;">Radius (m)' +
    '<input type="number" data-zone-radius step="0.1" min="0.4" max="4.0" value="1.2" style="width:100%; margin-top:2px;">' +
    '</label>' +
    '</div>' +
    '<label style="font-size:11px; margin-top:6px; display:block;">Blickwinkel (°)' +
    '<input type="number" data-zone-yaw step="15" min="0" max="360" value="0" style="width:100%; margin-top:2px;">' +
    '</label>' +
    '</div>' +
    '<div class="rdo-card">' +
    '<div class="rdo-card-header">' +
    '<strong>Externe Verknüpfungen</strong>' +
    '</div>' +
    '<div style="display:flex; flex-direction:column; gap:6px; margin-top:6px;">' +
    '<button type="button" class="rdo-deep-link" data-jump-assets>Im Asset-Manager öffnen ↗</button>' +
    '<button type="button" class="rdo-deep-link logic" data-jump-logic>Logik-Konsole öffnen ↗</button>' +
    '</div>' +
    '</div>' +
    '<div class="rdo-room-row" data-object-actions></div>' +
    '<label>Möbel hinzufügen<select data-catalog aria-label="Möbel hinzufügen"></select></label>' +
    '<div class="rdo-room-row" data-add></div>' +
    '<div data-catalog-view-host style="margin-top:10px;"></div>' +
    '</div>' +
    '<div class="rdo-tab-pane" data-pane="walls">' +
    '<div class="rdo-card">' +
    '<div class="rdo-card-header">' +
    '<strong>Wand-Topologie</strong>' +
    '</div>' +
    '<p style="font-size:12px; color:#9cb1bc; margin:6px 0 10px 0; line-height:1.4;">' +
    '• <strong>Punkt ziehen:</strong> Verschiebt verbundene Wände wasserdicht.<br>' +
    '• <strong>Doppelklick auf Wand:</strong> Fügt neuen Zwischenpunkt ein.<br>' +
    '• <strong>Rechtsklick auf Punkt:</strong> Entfernt den Wandpunkt.<br>' +
    '• <strong>Einrasten:</strong> Respektiert 25cm-Raster bei aktiviertem Snap.' +
    '</p>' +
    '<button type="button" class="rdo-reset-walls-btn" data-reset-walls style="width:100%; padding:6px; background:#243038; border:1px solid #4a5c68; border-radius:4px; color:#cbd5e1; cursor:pointer;">Standard-Wände wiederherstellen</button>' +
    '</div>' +
    '</div>' +
    '<div class="rdo-tab-pane" data-pane="materials">' +
    '<div data-material-palette-host></div>' +
    '</div>' +
    '<div class="rdo-tab-pane" data-pane="world">' +
    '<div class="rdo-room-row" data-history></div>' +
    '<div class="rdo-room-row" data-file></div>' +
    '<button data-test type="button">Entwurf begehen</button>' +
    '</div>' +
    '<output aria-live="polite"></output>' +
    '<input type="file" data-import hidden accept="application/json,.json"></section>';
  root.append(editor);

  const stage = editor.querySelector<HTMLElement>('.rdo-room-stage')!;
  const tools = editor.querySelector<HTMLElement>('.rdo-room-tools')!;
  const status = tools.querySelector<HTMLOutputElement>('output')!;
  const dirtyBadge = tools.querySelector<HTMLElement>('.rdo-dirty-badge')!;
  const exitBtn = tools.querySelector<HTMLButtonElement>('[data-exit-btn]')!;
  const buildingSelect = tools.querySelector<HTMLSelectElement>('[data-building]')!;
  const floorSelect = tools.querySelector<HTMLSelectElement>('[data-floor]')!;
  const categorySelect = tools.querySelector<HTMLSelectElement>('[data-floor-category]')!;
  const roomSelect = tools.querySelector<HTMLSelectElement>('[data-fixture-room]')!;
  const objects = tools.querySelector<HTMLSelectElement>('[data-objects]')!;
  const catalog = tools.querySelector<HTMLSelectElement>('[data-catalog]')!;
  const file = tools.querySelector<HTMLInputElement>('[data-import]')!;
  const snap = tools.querySelector<HTMLInputElement>('[data-snap]')!;
  const test = tools.querySelector<HTMLButtonElement>('[data-test]')!;
  const fields = tools.querySelector<HTMLElement>('.rdo-room-fields')!;
  const gizmoModeBtn = tools.querySelector<HTMLButtonElement>('[data-gizmo-mode]')!;
  const zoneEnabledInput = tools.querySelector<HTMLInputElement>('[data-zone-enabled]')!;
  const zoneTypeSelect = tools.querySelector<HTMLSelectElement>('[data-zone-type]')!;
  const zoneRadiusInput = tools.querySelector<HTMLInputElement>('[data-zone-radius]')!;
  const zoneYawInput = tools.querySelector<HTMLInputElement>('[data-zone-yaw]')!;
  const jumpAssetsBtn = tools.querySelector<HTMLButtonElement>('[data-jump-assets]')!;
  const jumpLogicBtn = tools.querySelector<HTMLButtonElement>('[data-jump-logic]')!;
  const resetWallsBtn = tools.querySelector<HTMLButtonElement>('[data-reset-walls]')!;

  // Tab Umschaltung
  const tabBtns = tools.querySelectorAll<HTMLButtonElement>('.rdo-tab-btn');
  const tabPanes = tools.querySelectorAll<HTMLElement>('.rdo-tab-pane');
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.tab;
      tabBtns.forEach(b => b.classList.toggle('active', b === btn));
      tabPanes.forEach(p => p.classList.toggle('active', p.dataset.pane === target));
      wallGizmo.visible = (target === 'walls');
    });
  });

  // Material-Palette an Tools anhängen
  const palette = new EditorMaterialPalette({
    container: tools.querySelector<HTMLElement>('[data-material-palette-host]')!,
    events: {
      onSelect: mat => {
        report(`Material gewählt: ${mat.label}`);
      },
      onRepeatChange: (matId, repeat) => {
        applyMaterialToSelection(matId, repeat);
      },
    },
  });

  const renderer = new WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  const canvas = renderer.domElement;
  canvas.setAttribute('tabindex', '0');
  canvas.setAttribute(
    'aria-label',
    'Raumansicht. Objekt anklicken und ziehen. Rechte Maustaste für Kontextmenü oder Orbit.'
  );
  stage.append(canvas);

  const scene = new Scene();
  scene.background = new Color('#8b9ba1');
  const lamp = new DirectionalLight('#fff2d7', 2.2);
  lamp.position.set(8, 14, 7);
  scene.add(new AmbientLight('#fff1dd', 2.1), lamp);

  const camera = new OrthographicCamera(-10, 10, 10, -10, 0.1, 160);
  const cameraController = new EditorCameraController(camera, {
    floorY: layout.floorY,
    initialTarget: new Vector3(layout.x, layout.floorY, layout.z),
    overhead: false,
  });

  const loader = new GLTFLoader();
  const textures = new TextureLoader();
  const assets = new ModelAssetCache(async asset => {
    const gltf = await loader.loadAsync(sceneAssetUrl(asset));
    return { scene: gltf.scene, animations: gltf.animations };
  });

  const obbHelper = new EditorObbHelper();
  scene.add(obbHelper);

  const gizmo = new TransformGizmo();
  scene.add(gizmo);

  const interactionZoneGizmo = new EditorInteractionZoneGizmo();
  scene.add(interactionZoneGizmo);

  const wallGizmo = new EditorWallGizmo();
  scene.add(wallGizmo);

  const approachGizmo = new EditorApproachGizmo();
  scene.add(approachGizmo);

  const contextMenu = new EditorContextMenu();
  const helpOverlay = new EditorHelpOverlay();

  const ray = new Raycaster();
  const cursor = new Vector2();
  const intersection = new Vector3();
  let floorPlane = new Plane(new Vector3(0, 1, 0), -layout.floorY);
  const events = new AbortController();

  let draft = base;
  let current: BuildingDefinition = currentBuilding;
  let selected = 'room-armchair';
  let history = [draft];
  let historyIndex = 0;
  let overhead = false;
  let disposed = false;
  let revision = 0;
  let room: ReturnType<typeof createAuthoredRoom> | undefined;
  let releaseAppearance: (() => void) | undefined;
  let problems: string[] = [];
  let session: GameSession | undefined;
  let playRoot: HTMLElement | undefined;
  let animation = 0;

  let drag:
    | {
      id: string;
      start: Vector3;
      position: Position;
      yaw: number;
      size: Position;
      moved: boolean;
    }
    | undefined;

  let gizmoDrag: GizmoDragState | null = null;
  let zoneDrag: ZoneDragState | null = null;
  let wallDrag: WallGizmoDragState | null = null;

  const getLayout = () => current.floors.find(item => item.id === floor.id)!.layout;
  const getFixture = () => getLayout().fixtures?.find(fixture => fixture.id === selected);
  const report = (text: string) => {
    status.textContent = text;
  };

  const listen = (target: EventTarget, name: string, run: (event: Event) => unknown) => {
    target.addEventListener(
      name,
      event => {
        try {
          if (!event || disposed || !root.isConnected || event.defaultPrevented || isDetachedTarget(event)) return;
          void Promise.resolve(run(event)).catch(error => {
            if (!disposed) report(error instanceof Error ? error.message : 'Aktion fehlgeschlagen.');
          });
        } catch (error) {
          report(error instanceof Error ? error.message : 'Aktion fehlgeschlagen.');
        }
      },
      { signal: events.signal }
    );
  };

  const button = (where: string, label: string, run: () => unknown) => {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = label;
    tools.querySelector(where)!.append(element);
    listen(element, 'click', run);
    return element;
  };

  const option = (where: HTMLSelectElement, id: string, text: string) => {
    const item = document.createElement('option');
    item.value = id;
    item.textContent = text;
    where.append(item);
  };

  const getObject = (id: string) =>
    room?.interior.getObjectByName('original-' + id) ?? room?.interior.getObjectByName(id);

  const showSelection = () => {
    const fixture = getFixture();
    if (fixture) {
      const validation = validatePlacement(getLayout(), getLayout().fixtures ?? [], fixture, {
        enableSnap: snap.checked,
      });
      obbHelper.setFromFixture(fixture, !validation.valid);
      obbHelper.visible = true;
      gizmo.attachFixture(fixture);

      // Interaktions-Zone Gizmo & UI aktualisieren
      const zone = fixture.interactionZone;
      const defaultRadius = Math.max(0.7, Math.hypot(fixture.size.x, fixture.size.z) / 2 + 0.4);
      const isZoneActive = zone ? zone.enabled !== false : true;
      const zoneType = zone?.type ?? 'use';
      const zoneRadius = zone?.radius ?? Math.round(defaultRadius * 10) / 10;
      const zoneYaw = zone?.yaw ?? (fixture.yaw ?? 0);

      zoneEnabledInput.checked = isZoneActive;
      zoneTypeSelect.value = zoneType;
      zoneRadiusInput.value = zoneRadius.toFixed(1);
      zoneYawInput.value = Math.round(((zoneYaw * 180) / Math.PI) % 360).toString();

      if (isZoneActive) {
        interactionZoneGizmo.attachFixture(fixture, getLayout().floorY, {
          radius: zoneRadius,
          yaw: zoneYaw,
          actionType: zoneType,
        });
      } else {
        interactionZoneGizmo.detach();
      }

      // Approach anchor anzeigen bei Interaktionsobjekten
      const catalogId = mapFixtureToCatalogId(fixture);
      const catalogItem = getCatalogItemById(catalogId);
      const hasAction = (catalogItem && catalogItem.supportedActions.length > 0)
        || current.actions.some(a => a.id.includes(fixture.id));

      if (hasAction) {
        const anchor = computeApproachAnchor({
          position: fixture.position,
          size: fixture.size,
          yaw: fixture.yaw ?? 0,
          floorY: getLayout().floorY,
        });
        approachGizmo.setFromAnchor(anchor, fixture.position);
      } else {
        approachGizmo.hide();
      }
    } else {
      obbHelper.visible = false;
      gizmo.detachFixture();
      interactionZoneGizmo.detach();
      approachGizmo.hide();
    }
  };

  function resize() {
    const width = Math.max(1, stage.clientWidth);
    const height = Math.max(1, stage.clientHeight);
    cameraController.resize(width, height);
    renderer.setSize(width, height, false);
    if (room) updateInteriorWalls(room.interior, camera.position, 1);
  }

  function redrawRoom() {
    releaseAppearance?.();
    releaseAppearance = undefined;
    if (room) {
      room.support.removeFromParent();
      room.interior.removeFromParent();
      room.dispose();
    }
    const updated = getLayout();
    floorPlane = new Plane(new Vector3(0, 1, 0), -updated.floorY);
    cameraController.floorY = updated.floorY;
    const generation = ++revision;
    const next = createAuthoredRoom(updated);
    next.interior.visible = true;
    room = next;
    scene.add(next.support, next.interior);
    updateInteriorWalls(next.interior, camera.position, 1);

    // Wall Gizmo synchronisieren
    wallGizmo.setSegments(draft.wallSegments ?? defaultWallSegmentsForLayout(updated), updated.floorY);

    showSelection();

    if (updated.appearance) {
      void installRoomAppearance(
        { ...next, floorY: updated.floorY, x: updated.x, z: updated.z },
        updated.appearance,
        asset => assets.acquire(asset),
        asset => textures.loadAsync(sceneAssetUrl(asset))
      )
        .then(appearance => {
          if (disposed || generation !== revision) {
            appearance.dispose();
          } else {
            releaseAppearance = () => appearance.dispose();
            showSelection();
          }
        })
        .catch(error => {
          if (!disposed && generation === revision) {
            console.warn('Raumtexturen konnten nicht geladen werden.', error);
          }
        });
    }
  }

  const fixtureSource = (id: string) => {
    const change = draft.changes.find(item => item.id === id);
    return change && 'source' in change ? change.source : id;
  };

  const snapshot = (fixture: RoomFixture, id = fixture.id) => ({
    id,
    source: fixtureSource(fixture.id),
    position: { ...fixture.position },
    size: { ...fixture.size },
    yaw: fixture.yaw ?? 0,
    roomId: fixture.roomId,
    interactionZone: fixture.interactionZone ? { ...fixture.interactionZone } : undefined,
  });

  const isDraftDirty = () =>
    draft.changes.length > 0 ||
    Boolean(draft.wallSegments?.length) ||
    Boolean(draft.materialAssignments && Object.keys(draft.materialAssignments).length > 0);

  const updateDirtyBadge = () => {
    const dirty = isDraftDirty();
    dirtyBadge.textContent = dirty ? '● Nicht gespeichert' : '✓ Gespeichert';
    dirtyBadge.className = `rdo-dirty-badge ${dirty ? 'dirty' : 'clean'}`;
  };

  const requestExit = (onConfirmLeave: () => void) => {
    if (!isDraftDirty()) {
      onConfirmLeave();
      return;
    }
    const overlay = document.createElement('div');
    overlay.className = 'rdo-modal-overlay';
    overlay.innerHTML =
      '<div class="rdo-modal" role="dialog" aria-modal="true" aria-labelledby="rdo-exit-title">' +
      '<h2 id="rdo-exit-title">Ungespeicherte Änderungen</h2>' +
      '<p>Möchtest du deine Änderungen am Entwurf speichern, bevor du den Editor verlässt?</p>' +
      '<div class="rdo-modal-actions">' +
      '<button type="button" class="rdo-modal-btn primary" data-modal-save>Speichern & Verlassen</button>' +
      '<button type="button" class="rdo-modal-btn danger" data-modal-discard>Verwerfen</button>' +
      '<button type="button" class="rdo-modal-btn secondary" data-modal-cancel>Abbrechen</button>' +
      '</div></div>';
    editor.append(overlay);
    overlay.querySelector('[data-modal-save]')?.addEventListener('click', async () => {
      overlay.remove();
      await saveToServer();
      onConfirmLeave();
    });
    overlay.querySelector('[data-modal-discard]')?.addEventListener('click', () => {
      overlay.remove();
      onConfirmLeave();
    });
    overlay.querySelector('[data-modal-cancel]')?.addEventListener('click', () => {
      overlay.remove();
    });
  };

  listen(exitBtn, 'click', () => {
    requestExit(() => {
      window.location.href = '/?view=app-concept&screen=admin';
    });
  });

  const updateGizmoModeButton = () => {
    gizmoModeBtn.textContent =
      gizmo.getMode() === 'rotate'
        ? 'Modus: Drehen (Doppelklick / R)'
        : 'Modus: Verschieben (Doppelklick / R)';
    gizmoModeBtn.style.borderColor = gizmo.getMode() === 'rotate' ? '#eab308' : '#4a5c68';
  };

  listen(gizmoModeBtn, 'click', () => {
    gizmo.toggleMode();
    updateGizmoModeButton();
    report(`Gizmo-Modus: ${gizmo.getMode() === 'rotate' ? 'Drehen' : 'Verschieben'}`);
  });

  listen(jumpAssetsBtn, 'click', () => {
    requestExit(() => {
      const fixture = getFixture();
      if (!fixture) return;
      const catId = mapFixtureToCatalogId(fixture);
      window.location.href = `/?view=app-concept&screen=admin-assets&assetId=${encodeURIComponent(catId)}`;
    });
  });

  listen(jumpLogicBtn, 'click', () => {
    requestExit(() => {
      const fixture = getFixture();
      if (!fixture) return;
      window.location.href = `/?view=app-concept&screen=admin-logic&nodeId=${encodeURIComponent(fixture.id)}`;
    });
  });

  listen(resetWallsBtn, 'click', () => {
    const defaultSegs = defaultWallSegmentsForLayout(layout);
    wallGizmo.setSegments(defaultSegs, layout.floorY);
    setDraft({ ...draft, wallSegments: defaultSegs }, true);
    report('Standard-Wände wiederhergestellt.');
  });

  const commitZoneChange = () => {
    const fixture = getFixture();
    if (!fixture) return;
    const isEnabled = zoneEnabledInput.checked;
    const type = zoneTypeSelect.value;
    const radius = Math.max(0.4, Math.min(4.0, parseFloat(zoneRadiusInput.value) || 1.2));
    const yawDeg = parseFloat(zoneYawInput.value) || 0;
    const yaw = (yawDeg * Math.PI) / 180;

    const interactionZone = {
      enabled: isEnabled,
      type,
      radius,
      yaw,
    };

    fixture.interactionZone = interactionZone;
    if (isEnabled) {
      interactionZoneGizmo.attachFixture(fixture, getLayout().floorY, {
        radius,
        yaw,
        actionType: type,
      });
    } else {
      interactionZoneGizmo.detach();
    }

    const change = {
      ...snapshot(fixture),
      interactionZone,
    };
    setDraft({ ...draft, changes: [...draft.changes.filter(item => item.id !== selected), change] }, true);
  };

  listen(zoneEnabledInput, 'change', commitZoneChange);
  listen(zoneTypeSelect, 'change', commitZoneChange);
  listen(zoneRadiusInput, 'change', commitZoneChange);
  listen(zoneYawInput, 'change', commitZoneChange);

  function setDraft(next: RoomDraft, remember: boolean) {
    const result = applyRoomDraft(currentBuilding, next);
    problems = roomDraftProblems(currentBuilding, result, next);
    draft = next;
    current = result;
    if (remember) {
      history = [...history.slice(Math.max(0, historyIndex - 48), historyIndex + 1), next];
      historyIndex = history.length - 1;
    }
    if (!getFixture()) {
      selected = getLayout().fixtures?.find(canMoveFixture)?.id ?? '';
    }
    report(problems.join(' ') || (draft.changes.length ? 'Entwurf kann begangen werden.' : 'Raum geladen.'));
    updateDirtyBadge();
    redrawRoom();
    controls();
  }

  function assignRoom(fixture: RoomFixture, roomId: string | undefined) {
    const existingChange = draft.changes.find(c => c.id === fixture.id);
    let changes: Change[];
    if (existingChange && 'source' in existingChange) {
      changes = draft.changes.map(c => (c.id === fixture.id ? { ...c, roomId } : c));
    } else {
      changes = [...draft.changes.filter(c => c.id !== fixture.id), { id: fixture.id, roomId }];
    }
    fixture.roomId = roomId;
    setDraft({ ...draft, changes }, true);
    report(
      roomId
        ? `Objekt ${fixture.id} Raum [${roomId}] zugeordnet.`
        : `Raumzuordnung für ${fixture.id} entfernt.`
    );
  }

  function applyMaterialToSelection(materialId: string, repeat: [number, number]) {
    const assignments = { ...(draft.materialAssignments ?? {}) };
    const targetKey = selected || `floor-${currentFloorId}`;
    assignments[targetKey] = {
      materialId,
      repeat,
    };
    setDraft(
      {
        ...draft,
        materialAssignments: assignments,
      },
      true
    );
    report(`Material ${materialId} mit Repeat [${repeat.join(', ')}] zugewiesen.`);
  }

  function positionFor(fixture: RoomFixture, position: Position): Position {
    if (!snap.checked) return position;
    const e = fixturePlacementExtents(fixture);
    const snapAxis = (value: number, center: number, half: number, extent: number) => {
      const min = center - half + extent + 0.015;
      const max = center + half - extent - 0.015;
      if (Math.abs(value - min) < 0.4) return min;
      if (Math.abs(value - max) < 0.4) return max;
      return Math.round(value * 4) / 4;
    };
    const snapped = {
      x: snapAxis(position.x, layout.x, layout.width / 2, e.x),
      y: position.y,
      z: snapAxis(position.z, layout.z, layout.depth / 2, e.z),
    };
    // Elevation Snapping
    const elev = snapElevation(layout, layout.fixtures ?? [], fixture, snapped.y);
    if (elev.snapped) snapped.y = elev.elevation;
    return snapped;
  }

  function move(fixture: RoomFixture, point: Position, yaw = fixture.yaw ?? 0, size = fixture.size) {
    const change = {
      ...snapshot(fixture),
      position: positionFor(fixture, point),
      yaw,
      size: { ...size },
    };
    setDraft({ ...draft, changes: [...draft.changes.filter(item => item.id !== change.id), change] }, true);
  }

  // --- Buttons & Controls ---
  const plan = button('[data-view]', 'Grundriss', () => {
    overhead = true;
    cameraController.setOverhead(true);
    controls();
  });
  const view = button('[data-view]', '3D-Ansicht', () => {
    overhead = false;
    cameraController.setOverhead(false);
    controls();
  });
  button('[data-view]', 'Hilfe (?)', () => {
    helpOverlay.toggle(editor);
  });

  const copy = button('[data-object-actions]', 'Duplizieren', () => {
    const fixture = getFixture();
    if (fixture && canCopyFixture(fixture)) add(fixture);
  });

  const remove = button('[data-object-actions]', 'Entfernen', () => {
    const fixture = getFixture();
    if (!fixture || !canRemoveFixture(fixture)) return;
    const changes = draft.changes.filter(item => item.id !== selected);
    if (layout.fixtures?.some(item => item.id === selected)) {
      changes.push({ id: selected, remove: true });
    }
    setDraft({ ...draft, changes }, true);
  });

  const add = (fixture: RoomFixture) => {
    const id = 'entwurf-' + crypto.randomUUID();
    const change = snapshot(fixture, id);
    const changes: Change[] = [
      ...draft.changes,
      {
        ...change,
        position: {
          ...change.position,
          x: change.position.x + 0.65,
          z: change.position.z + 0.65,
        },
      },
    ];
    selected = id;
    setDraft({ ...draft, changes }, true);
  };

  const populateCatalog = () => {
    catalog.replaceChildren();
    // Vorhandene Fixtures
    for (const fixture of layout.fixtures?.filter(canCopyFixture) ?? []) {
      option(catalog, fixture.id, captions[fixture.id] ?? fixture.id);
    }
    // Außenobjekte aus Outdoor-Katalog
    for (const item of OUTDOOR_CATALOG) {
      option(catalog, item.id, `Außen: ${item.name}`);
    }
  };
  populateCatalog();

  button('[data-add]', 'Hinzufügen', () => {
    const catalogValue = catalog.value;
    const outdoorItem = OUTDOOR_CATALOG.find(i => i.id === catalogValue);
    if (outdoorItem) {
      const newFixture = createOutdoorFixture(outdoorItem, {
        x: layout.x + 0.5,
        y: layout.floorY,
        z: layout.z + 0.5,
      });
      if (!layout.fixtures) layout.fixtures = [];
      layout.fixtures.push(newFixture);
      const change: Change = {
        id: newFixture.id,
        source: newFixture.id,
        position: newFixture.position,
        yaw: 0,
        size: newFixture.size,
      };
      selected = newFixture.id;
      setDraft({ ...draft, changes: [...draft.changes, change] }, true);
      return;
    }

    const fixture = layout.fixtures?.find(item => item.id === catalogValue);
    if (fixture) add(fixture);
  });

  const undo = button('[data-history]', 'Rückgängig', () => {
    if (historyIndex > 0) setDraft(history[--historyIndex], false);
  });
  const redo = button('[data-history]', 'Wiederholen', () => {
    if (historyIndex + 1 < history.length) setDraft(history[++historyIndex], false);
  });

  const placeAssetFromCatalog = (item: AssetCatalogItem) => {
    try {
      const position = {
        x: layout.x + 0.5,
        y: layout.floorY,
        z: layout.z + 0.5,
      };
      const newFixture = createFixtureFromCatalog(item, position, 0);
      if (!layout.fixtures) layout.fixtures = [];
      layout.fixtures.push(newFixture);
      const change: Change = {
        id: newFixture.id,
        source: newFixture.id,
        position: newFixture.position,
        yaw: 0,
        size: newFixture.size,
        catalogId: item.id,
      };
      selected = newFixture.id;
      setDraft({ ...draft, changes: [...draft.changes, change] }, true);
      report(`Asset platziert: ${item.name}`);
    } catch (err) {
      report(`Fehler beim Platzieren: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const assetCatalogView = new EditorAssetCatalogView({
    container: tools.querySelector<HTMLElement>('[data-catalog-view-host]') ?? tools,
    events: {
      onSelect: (item) => {
        report(`Asset gewählt: ${item.name}`);
      },
      onPlace: (item) => {
        placeAssetFromCatalog(item);
      },
    },
  });

  if (options?.initialAssetId) {
    assetCatalogView.selectItem(options.initialAssetId);
  }

  const collabBanner = tools.querySelector<HTMLElement>('.editor-collab-banner');
  const getDraftId = () => `draft-${currentBuilding.id}-${currentFloorId}`;

  let collabController: EditorCollaborationController | undefined;
  const initCollab = () => {
    collabController?.dispose();
    collabController = new EditorCollaborationController({
      draftId: getDraftId(),
      onCollaboratorsChanged: (collabs) => {
        if (!collabBanner) return;
        if (collabs.length > 0) {
          collabBanner.style.display = 'block';
          const names = collabs.map(c => c.displayName).join(', ');
          collabBanner.textContent = `⚠️ Bearbeiter ${names} arbeitet gerade an diesem Entwurf`;
        } else {
          collabBanner.style.display = 'none';
          collabBanner.textContent = '';
        }
      },
    });
    collabController.start();
  };
  initCollab();

  const toContractChanges = (draftData: RoomDraft) => {
    const targetId = `valentine:${draftData.buildingId}:${draftData.floorId}`;
    const added: ObjectPlacement[] = [];
    const updated: ObjectPlacement[] = [];
    const removed: string[] = [];

    for (const c of draftData.changes) {
      if ('remove' in c && c.remove) {
        removed.push(c.id);
        continue;
      }
      if ('position' in c && c.position) {
        const placement: ObjectPlacement = {
          id: c.id,
          catalogId: ('catalogId' in c && c.catalogId) ? c.catalogId : 'generic_prop',
          targetId,
          position: { x: c.position.x, y: c.position.y, z: c.position.z },
          size: c.size ? { x: c.size.x, y: c.size.y, z: c.size.z } : { x: 1, y: 1, z: 1 },
          yaw: c.yaw ?? 0,
          elevation: 0,
          roomId: 'roomId' in c ? c.roomId : undefined,
          materialAssignments: {},
          collisionProfile: 'solid',
          wallMounted: false,
          keepOpaque: false,
          provenance: { source: 'authored-gameplay' },
          classification: 'authored-gameplay',
        };
        if (c.id.startsWith('entwurf-')) {
          added.push(placement);
        } else {
          updated.push(placement);
        }
      }
    }

    return {
      placements: { added, updated, removed },
      materialAssignments: draftData.materialAssignments as any,
    };
  };

  const saveToServer = async (): Promise<boolean> => {
    navigation.saveDraft(draft);
    const draftId = getDraftId();
    try {
      const changes = toContractChanges(draft);
      const res = await fetch(`/api/editor/drafts/${encodeURIComponent(draftId)}`, {
        method: 'PUT',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-RDO-Request': '1',
          Origin: window.location.origin,
        },
        body: JSON.stringify({
          baseRevision: draft.baseRevision || 'initial',
          changes,
        }),
      });

      if (res.ok) {
        const data = (await res.json()) as any;
        draft.baseRevision = data.draft.id;
        navigation.saveDraft(draft);
        report(`Entwurf auf Server gespeichert (Revision #${data.draft.revisionNumber}).`);
        return true;
      }

      if (res.status === 409) {
        const conflictData = (await res.json()) as any;
        if (conflictData.error?.code === 'revision_conflict' && conflictData.error?.details) {
          const details: RevisionConflictDetails = conflictData.error.details;
          new EditorConflictDialog({
            parent: root,
            conflictDetails: details,
            localDraft: draft,
            onLoadServer: (serverRev) => {
              const serverChanges: Change[] = (serverRev.changes.placements?.added ?? [])
                .concat(serverRev.changes.placements?.updated ?? [])
                .map((p: any) => ({
                  id: p.id,
                  source: p.id,
                  position: p.position,
                  size: p.size,
                  yaw: p.yaw,
                  catalogId: p.catalogId,
                  roomId: p.roomId,
                }));
              const nextDraft: RoomDraft = {
                ...draft,
                baseRevision: serverRev.id,
                changes: serverChanges,
                materialAssignments: serverRev.changes.materialAssignments as any,
              };
              setDraft(nextDraft, true);
              report(`Server-Revision #${serverRev.revisionNumber} geladen.`);
            },
            onBranch: async (newDraftId) => {
              const branchRes = await fetch(`/api/editor/drafts/${encodeURIComponent(draftId)}/branch`, {
                method: 'POST',
                credentials: 'same-origin',
                headers: {
                  'Content-Type': 'application/json',
                  'X-RDO-Request': '1',
                  Origin: window.location.origin,
                },
                body: JSON.stringify({
                  newDraftId,
                  baseRevision: draft.baseRevision || 'initial',
                  changes,
                  branchComment: 'Abgezweigt wegen Revisionskonflikt',
                }),
              });
              if (branchRes.ok) {
                const bData = (await branchRes.json()) as any;
                draft.baseRevision = bData.newDraft.id;
                navigation.saveDraft(draft);
                report(`Als neuer privater Entwurf abgezweigt (${newDraftId}).`);
              } else {
                report('Branching fehlgeschlagen.');
              }
            },
            onMerge: async (mergedDraft) => {
              setDraft(mergedDraft, true);
              await saveToServer();
            },
          });
          return false;
        }
      }

      const err = await res.json().catch(() => ({}));
      report(`Server-Speicherfehler: ${err?.error?.message ?? res.statusText}`);
      return false;
    } catch {
      report('Entwurf lokal im Browser gespeichert.');
      return true;
    }
  };

  button('[data-file]', 'Speichern', async () => {
    await saveToServer();
  });

  button('[data-file]', 'Zur Prüfung einreichen', async () => {
    const draftId = getDraftId();
    report('Validiere Entwurf vor Einreichung...');
    try {
      const valRes = await fetch(`/api/editor/drafts/${encodeURIComponent(draftId)}/validate`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-RDO-Request': '1',
          Origin: window.location.origin,
        },
        body: JSON.stringify({
          draftOverride: {
            changes: toContractChanges(draft),
          },
        }),
      });

      if (!valRes.ok) {
        const err = await valRes.json().catch(() => ({}));
        report(`Validierung fehlgeschlagen: ${err?.error?.message ?? valRes.statusText}`);
        return;
      }

      const valData = (await valRes.json()) as any;
      if (!valData.valid) {
        const msg = valData.errors?.map((e: any) => e.message).join(', ') ?? 'Validierungsfehler';
        report(`Entwurf kann nicht eingereicht werden: ${msg}`);
        return;
      }

      const subRes = await fetch(`/api/editor/drafts/${encodeURIComponent(draftId)}/submit`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-RDO-Request': '1',
          Origin: window.location.origin,
        },
        body: JSON.stringify({ comment: 'Eingereicht über World-Editor' }),
      });

      if (subRes.ok) {
        report('Entwurf erfolgreich zur Prüfung eingereicht! (Status: submitted)');
      } else {
        const err = await subRes.json().catch(() => ({}));
        report(`Einreichen fehlgeschlagen: ${err?.error?.message ?? subRes.statusText}`);
      }
    } catch {
      report('Verbindungsfehler beim Einreichen.');
    }
  });

  const getTargetId = () => {
    if (currentBuilding.id === 'hotel' && currentFloorId === 'veranda') return 'valentine:hotel:veranda';
    if (currentBuilding.id === 'hotel' && currentFloorId === 'upper') return 'valentine:hotel:upper';
    if (currentBuilding.id === 'saloon' || currentBuilding.id === 'smithfields-saloon') return 'valentine:saloon:ground';
    if (currentBuilding.id === 'bank') return 'valentine:bank:ground';
    return `valentine:${currentBuilding.id}:${currentFloorId}`;
  };

  const editorAccess = EditorAccessController.getShared();

  button('[data-file]', 'Genehmigen', async () => {
    const targetId = getTargetId();
    if (!editorAccess.hasPermission('approve', targetId)) {
      report('Keine Berechtigung zum Genehmigen dieses Bereichs.');
      return;
    }
    const draftId = getDraftId();
    try {
      const res = await fetch(`/api/editor/drafts/${encodeURIComponent(draftId)}/approve`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-RDO-Request': '1',
          Origin: window.location.origin,
        },
        body: JSON.stringify({ comment: 'Genehmigt über World-Editor' }),
      });
      if (res.ok) {
        report('Entwurf erfolgreich genehmigt! (Status: approved)');
      } else {
        const err = await res.json().catch(() => ({}));
        report(`Genehmigung fehlgeschlagen: ${err?.error?.message ?? res.statusText}`);
      }
    } catch {
      report('Verbindungsfehler beim Genehmigen.');
    }
  });

  button('[data-file]', 'Veröffentlichen', async () => {
    const targetId = getTargetId();
    if (!editorAccess.hasPermission('publish', targetId)) {
      report('Keine Berechtigung zum Veröffentlichen dieses Bereichs.');
      return;
    }
    const draftId = getDraftId();
    try {
      const res = await fetch(`/api/editor/drafts/${encodeURIComponent(draftId)}/publish`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-RDO-Request': '1',
          Origin: window.location.origin,
        },
        body: JSON.stringify({ comment: 'Veröffentlicht über World-Editor' }),
      });
      if (res.ok) {
        PublishedVenueLoader.clearCache(targetId);
        report('Entwurf erfolgreich in Live-Welt veröffentlicht!');
      } else {
        const err = await res.json().catch(() => ({}));
        report(`Veröffentlichung fehlgeschlagen: ${err?.error?.message ?? res.statusText}`);
      }
    } catch {
      report('Verbindungsfehler beim Veröffentlichen.');
    }
  });

  button('[data-file]', 'Veröffentlichung zurücknehmen', async () => {
    const targetId = getTargetId();
    if (!editorAccess.hasPermission('revert', targetId)) {
      report('Keine Berechtigung zum Zurücknehmen der Veröffentlichung.');
      return;
    }
    const draftId = getDraftId();
    try {
      const res = await fetch(`/api/editor/drafts/${encodeURIComponent(draftId)}/revert`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-RDO-Request': '1',
          Origin: window.location.origin,
        },
        body: JSON.stringify({ reason: 'Vom Spielleiter zurückgesetzt' }),
      });
      if (res.ok) {
        PublishedVenueLoader.clearCache(targetId);
        report('Veröffentlichung erfolgreich zurückgenommen (Werkseinstellung).');
      } else {
        const err = await res.json().catch(() => ({}));
        report(`Zurücknehmen fehlgeschlagen: ${err?.error?.message ?? res.statusText}`);
      }
    } catch {
      report('Verbindungsfehler beim Zurücknehmen.');
    }
  });

  button('[data-file]', 'Exportieren', () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `entwurf-${currentFloorId}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  button('[data-file]', 'Importieren', () => file.click());
  listen(file, 'change', async () => {
    const candidate = file.files?.[0];
    file.value = '';
    if (!candidate || candidate.size > 50_000) throw new Error('Wähle eine gültige Entwurfsdatei bis 50 KB.');
    const next: RoomDraft = JSON.parse(await candidate.text());
    if (!disposed) setDraft(next, true);
  });

  // Gebäude- und Stockwerk-Auswahl
  const populateBuildingSelect = () => {
    buildingSelect.replaceChildren();
    for (const b of navigation.getAvailableBuildings()) {
      option(buildingSelect, b.id, b.label);
    }
    buildingSelect.value = currentBuilding.id;
  };

  const populateFloorSelect = () => {
    floorSelect.replaceChildren();
    for (const f of navigation.getAvailableFloors(currentBuilding.id)) {
      option(floorSelect, f.id, f.label);
    }
    floorSelect.value = currentFloorId;
  };

  const populateCategorySelect = () => {
    categorySelect.replaceChildren();
    const categories: Array<{ id: FloorClassification; label: string }> = [
      { id: 'hotel-guest-rooms', label: 'Hotel Gästezimmer (OG)' },
      { id: 'hotel-lobby', label: 'Hotel Lobby & Rezeption (EG)' },
      { id: 'saloon-public', label: 'Saloon Gastraum (Öffentlich)' },
      { id: 'saloon-private', label: 'Saloon Hinterzimmer / Galerie' },
      { id: 'outdoor-veranda', label: 'Außenbereich: Veranda & Freitreppe' },
      { id: 'exterior-street', label: 'Außenbereich: Straße & Steg' },
      { id: 'commercial', label: 'Gewerblich' },
      { id: 'residential', label: 'Wohnbereich' },
      { id: 'generic', label: 'Allgemein' },
    ];
    for (const cat of categories) {
      option(categorySelect, cat.id, cat.label);
    }
    categorySelect.value = draft.floorClassification ?? getDefaultFloorClassification(currentBuilding.id, currentFloorId);
  };

  const switchLocation = (nextBuildingId: string, nextFloorId: string) => {
    try {
      navigation.saveDraft(draft);
      const switched = navigation.switchLocation(nextBuildingId, nextFloorId, () => {
        releaseAppearance?.();
        releaseAppearance = undefined;
        if (room) {
          room.support.removeFromParent();
          room.interior.removeFromParent();
          room.dispose();
          room = undefined;
        }
      });
      currentBuilding = switched.building;
      currentFloorId = nextFloorId;
      floor = switched.floor;
      layout = floor.layout;
      base = draftFor(currentBuilding, floor.id);
      cameraController.setTarget(new Vector3(layout.x, layout.floorY, layout.z));
      cameraController.floorY = layout.floorY;
      setDraft(switched.draft, false);
      history = [draft];
      historyIndex = 0;
      populateFloorSelect();
      populateCategorySelect();
      populateCatalog();
      initCollab();
      resize();
    } catch (err) {
      report(err instanceof Error ? err.message : 'Fehler beim Wechsel.');
    }
  };

  populateBuildingSelect();
  populateFloorSelect();
  populateCategorySelect();

  listen(buildingSelect, 'change', () => {
    const nextBuildingId = buildingSelect.value;
    const availableFloors = navigation.getAvailableFloors(nextBuildingId);
    const nextFloorId = availableFloors[0]?.id ?? 'ground';
    switchLocation(nextBuildingId, nextFloorId);
  });

  listen(floorSelect, 'change', () => {
    const nextFloorId = floorSelect.value;
    if (nextFloorId === currentFloorId) return;
    switchLocation(currentBuilding.id, nextFloorId);
  });

  listen(categorySelect, 'change', () => {
    const nextCat = categorySelect.value as FloorClassification;
    setDraft(
      {
        ...draft,
        floorClassification: nextCat,
      },
      true
    );
    report(`Stockwerks-Kategorie auf „${nextCat}“ gesetzt.`);
  });

  listen(roomSelect, 'change', () => {
    const fixture = getFixture();
    if (!fixture) return;
    const val = roomSelect.value;
    assignRoom(fixture, val || undefined);
  });

  listen(objects, 'change', () => {
    selected = objects.value;
    showSelection();
    controls();
  });

  const inputs: { key: 'x' | 'z' | 'yaw' | 'sizeX' | 'sizeY' | 'sizeZ'; input: HTMLInputElement }[] = [];
  for (const [key, name] of [
    ['x', 'X'],
    ['z', 'Z'],
    ['yaw', 'Drehung (°)'],
    ['sizeX', 'Breite'],
    ['sizeY', 'Höhe'],
    ['sizeZ', 'Tiefe'],
  ] as const) {
    const label = document.createElement('label');
    label.textContent = name;
    const input = document.createElement('input');
    input.type = 'number';
    input.step = key === 'yaw' ? '5' : '0.05';
    label.append(input);
    fields.append(label);
    inputs.push({ key, input });
    listen(input, 'change', () => {
      const fixture = getFixture();
      if (!fixture || !canMoveFixture(fixture) || !Number.isFinite(input.valueAsNumber)) return;
      const value = input.valueAsNumber;
      const change = snapshot(fixture);
      if (key === 'x' || key === 'z') change.position[key] = value;
      else if (key === 'yaw') change.yaw = (value * Math.PI) / 180;
      else change.size[key === 'sizeX' ? 'x' : key === 'sizeY' ? 'y' : 'z'] = value;
      setDraft({ ...draft, changes: [...draft.changes.filter(item => item.id !== selected), change] }, true);
    });
  }

  function controls() {
    objects.replaceChildren();
    for (const fixture of getLayout().fixtures ?? []) {
      const draftItem = draft.changes.find(change => change.id === fixture.id);
      const source = draftItem && 'source' in draftItem ? draftItem.source : fixture.id;
      const name = captions[source] ?? source;
      option(
        objects,
        fixture.id,
        name +
        (fixture.id.startsWith('entwurf-')
          ? ' · Kopie'
          : !canMoveFixture(fixture)
            ? ' · geschützt'
            : '')
      );
    }
    objects.value = selected;

    // Raum-Dropdown aktualisieren
    roomSelect.replaceChildren();
    option(roomSelect, '', '[Kein Raum]');
    const availableRooms = getRoomsForLocation(currentBuilding.id, currentFloorId);
    for (const r of availableRooms) {
      option(roomSelect, r.id, `[${r.numericId}] ${r.name}`);
    }

    const fixture = getFixture();
    if (fixture) {
      roomSelect.disabled = false;
      roomSelect.value = fixture.roomId ?? '';

      const values = {
        x: fixture.position.x,
        z: fixture.position.z,
        yaw: ((fixture.yaw ?? 0) * 180) / Math.PI,
        sizeX: fixture.size.x,
        sizeY: fixture.size.y,
        sizeZ: fixture.size.z,
      };
      for (const { key, input } of inputs) {
        input.disabled =
          !canMoveFixture(fixture) ||
          (key === 'yaw' && !canRotateFixture(fixture)) ||
          (key.startsWith('size') && !canResizeFixture(fixture));
        input.value = Number(values[key].toFixed(4)).toString();
      }
    } else {
      roomSelect.disabled = true;
      roomSelect.value = '';
    }

    copy.disabled = !fixture || !canCopyFixture(fixture);
    remove.disabled = !fixture || !canRemoveFixture(fixture);
    undo.disabled = historyIndex === 0;
    redo.disabled = historyIndex === history.length - 1;
    test.disabled = problems.length > 0;
    plan.setAttribute('aria-pressed', String(overhead));
    view.setAttribute('aria-pressed', String(!overhead));

    gizmoModeBtn.disabled = !fixture;
    jumpAssetsBtn.disabled = !fixture;
    jumpLogicBtn.disabled = !fixture;
    zoneEnabledInput.disabled = !fixture;
    zoneTypeSelect.disabled = !fixture;
    zoneRadiusInput.disabled = !fixture;
    zoneYawInput.disabled = !fixture;
    updateGizmoModeButton();
  }

  function locate(event: PointerEvent | MouseEvent | DragEvent) {
    const rect = canvas.getBoundingClientRect();
    cursor.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((event.clientY - rect.top) / rect.height) * 2
    );
    ray.setFromCamera(cursor, camera);
  }

  // --- Input Stack Callbacks ---
  const inputStack = new EditorInputStack({
    isDragActive: () => Boolean(drag || gizmoDrag || zoneDrag || wallDrag),
    cancelDrag: () => {
      if (drag || gizmoDrag || zoneDrag || wallDrag) {
        drag = undefined;
        gizmoDrag = null;
        if (zoneDrag) {
          zoneDrag = null;
          interactionZoneGizmo.endDrag();
        }
        if (wallDrag) {
          wallDrag = null;
          wallGizmo.endDrag();
        }
        gizmo.endDrag();
        redrawRoom();
        report('Drag abgebrochen.');
      }
    },
    isOverlayOpen: () => contextMenu.isOpen || helpOverlay.isOpen,
    closeOverlay: () => {
      contextMenu.close();
      helpOverlay.close();
    },
    isObjectSelected: () => Boolean(selected),
    deselectObject: () => {
      selected = '';
      showSelection();
      controls();
      report('Auswahl aufgehoben.');
    },
    exitEditor: () => {
      requestExit(() => {
        window.location.href = '/?view=app-concept&screen=admin';
      });
    },
    onUndo: () => {
      if (historyIndex > 0) setDraft(history[--historyIndex], false);
    },
    onRedo: () => {
      if (historyIndex + 1 < history.length) setDraft(history[++historyIndex], false);
    },
    onDeleteSelected: () => {
      const fixture = getFixture();
      if (fixture && canRemoveFixture(fixture)) remove.click();
    },
    onToggleHelp: () => {
      helpOverlay.toggle(editor);
    },
    onPan: (dx, dz) => {
      cameraController.pan(dx, dz, 0.5);
    },
    onRotateStep: direction => {
      cameraController.rotateStep(direction);
    },
    onToggleRotateMode: () => {
      gizmo.toggleMode();
      updateGizmoModeButton();
      report(`Modus: ${gizmo.getMode() === 'rotate' ? 'Drehen' : 'Verschieben'}`);
    },
    onFocusSelected: () => {
      const fixture = getFixture();
      if (fixture) {
        cameraController.setTarget(new Vector3(fixture.position.x, layout.floorY, fixture.position.z));
        report(`Kamera auf ${captions[fixture.id] ?? fixture.id} fokussiert.`);
      }
    },
  });

  listen(window, 'keydown', event => {
    inputStack.handleKeyDown(event as KeyboardEvent);
  });

  listen(canvas, 'focus', () => inputStack.setCanvasFocused(true));
  listen(canvas, 'blur', () => inputStack.setCanvasFocused(false));
  listen(window, 'pointerdown', event => {
    if (event.target === canvas) {
      inputStack.setCanvasFocused(true);
    } else if (event.target instanceof HTMLElement && !editor.contains(event.target)) {
      inputStack.setCanvasFocused(false);
    }
  });

  // --- Drag & Drop für Materialien ---
  listen(canvas, 'dragover', event => {
    event.preventDefault();
    const dragEvent = event as DragEvent;
    if (dragEvent.dataTransfer) {
      dragEvent.dataTransfer.dropEffect = 'copy';
    }
  });

  listen(canvas, 'drop', event => {
    event.preventDefault();
    const dragEvent = event as DragEvent;
    locate(dragEvent);
    const matId = dragEvent.dataTransfer?.getData('text/plain');
    if (!matId) return;

    applyMaterialToSelection(matId, palette.getRepeat());
  });

  // --- Wheel Event (Cursoranker-Zoom) ---
  listen(canvas, 'wheel', event => {
    event.preventDefault();
    const wheel = event as WheelEvent;
    locate(wheel);
    const zoomFactor = wheel.deltaY < 0 ? 0.9 : 1.1;
    cameraController.zoomAtCursor(cursor.x, cursor.y, zoomFactor);
  });

  // --- Double Click Handler (Rotations-Modus & Wand-Split) ---
  listen(canvas, 'dblclick', event => {
    const mouseEvent = event as MouseEvent;
    locate(mouseEvent);

    // 1. Doppelklick auf Wandsegment -> Wandpunkt einfügen (nur im Wände-Modus)
    if (wallGizmo.visible) {
      const wallHit = wallGizmo.intersectRay(ray);
      if (wallHit && wallHit.type === 'segment') {
        const point = ray.ray.intersectPlane(floorPlane, intersection);
        if (point) {
          wallGizmo.splitSegment(wallHit.id, [point.x, point.z]);
          setDraft({ ...draft, wallSegments: wallGizmo.getSegments() }, true);
          report('Neuer Wandpunkt eingefügt.');
          return;
        }
      }
    }

    // 2. Doppelklick auf Transform-Gizmo -> Rotationsmodus umschalten
    const gizmoHit = gizmo.intersectRay(ray);
    if (gizmoHit) {
      gizmo.toggleMode();
      updateGizmoModeButton();
      report(`Modus: ${gizmo.getMode() === 'rotate' ? 'Drehen' : 'Verschieben'}`);
      return;
    }

    // 3. Doppelklick auf beliebiges Möbelstück -> selektieren und in Rotationsmodus wechseln
    const fixtures = new Set(getLayout().fixtures?.map(f => f.id));
    const hits = ray.intersectObjects(room?.interior.children ?? [], true);
    for (const hit of hits) {
      let obj = hit.object;
      while (obj.parent && obj.parent !== room?.interior) obj = obj.parent;
      if (obj.parent !== room?.interior || !obj.visible) continue;
      const id = obj.name.replace(/^original-/, '');
      if (!fixtures.has(id)) continue;

      if (selected !== id) {
        selected = id;
        showSelection();
        controls();
      }
      gizmo.toggleMode();
      updateGizmoModeButton();
      report(`Modus: ${gizmo.getMode() === 'rotate' ? 'Drehen' : 'Verschieben'} (${captions[id] ?? id})`);
      return;
    }
  });

  // --- Pointer Down (Left/Right) ---
  listen(canvas, 'pointerdown', event => {
    if (!room) return;
    const pointer = event as PointerEvent;
    locate(pointer);

    // Rechtsklick Tracking
    if (pointer.button === 2) {
      cameraController.onPointerDown(pointer.clientX, pointer.clientY, 2);
      canvas.setPointerCapture(pointer.pointerId);
      return;
    }

    if (pointer.button !== 0) return;

    // 1. Raycast gegen Wall-Gizmo Nodes (nur aktiv wenn Wände-Tab sichtbar ist)
    if (wallGizmo.visible) {
      const wallHit = wallGizmo.intersectRay(ray);
      if (wallHit) {
        if (wallHit.type === 'vertex') {
          wallGizmo.selectVertex(wallHit.id);
          wallDrag = wallGizmo.startDragVertex(wallHit.id, ray);
          if (wallDrag) {
            canvas.setPointerCapture(pointer.pointerId);
            return;
          }
        } else if (wallHit.type === 'segment') {
          wallGizmo.selectSegment(wallHit.id);
        }
      }
    }

    // 2. Raycast gegen Interaktions-Zone Handles
    const zoneHit = interactionZoneGizmo.intersectRay(ray);
    if (zoneHit) {
      zoneDrag = interactionZoneGizmo.startDrag(zoneHit.handleType, ray);
      if (zoneDrag) {
        canvas.setPointerCapture(pointer.pointerId);
        return;
      }
    }

    // 3. Raycast gegen Transform Gizmo (höchste Priorität bei Fixtures!)
    const gizmoHit = gizmo.intersectRay(ray);
    if (gizmoHit) {
      gizmoDrag = gizmo.startDrag(gizmoHit.handleType, ray, camera.position);
      if (gizmoDrag) {
        canvas.setPointerCapture(pointer.pointerId);
        return;
      }
    }

    // 4. Raycast gegen Raum-Möbel
    const fixtures = new Set(getLayout().fixtures?.map(f => f.id));
    for (const hit of ray.intersectObjects(room.interior.children, true)) {
      let object = hit.object;
      while (object.parent && object.parent !== room.interior) object = object.parent;
      if (object.parent !== room.interior || !object.visible) continue;
      const id = object.name.replace(/^original-/, '');
      if (!fixtures.has(id)) continue;

      selected = id;
      showSelection();
      controls();
      const fixture = getFixture();
      const point = ray.ray.intersectPlane(floorPlane, intersection);
      if (fixture && canMoveFixture(fixture) && point) {
        drag = {
          id,
          start: point.clone(),
          position: { ...fixture.position },
          yaw: fixture.yaw ?? 0,
          size: { ...fixture.size },
          moved: false,
        };
        canvas.setPointerCapture(pointer.pointerId);
      }
      break;
    }
  });

  const moveAtPointer = (event: PointerEvent) => {
    if (!drag) return;
    locate(event);
    const point = ray.ray.intersectPlane(floorPlane, intersection);
    if (!point) return;
    const start = toRoom(layout, drag.start);
    const end = toRoom(layout, point);
    const dx = end.x - start.x;
    const dz = end.z - start.z;
    if (Math.hypot(dx, dz) > 0.075) drag.moved = true;
    return {
      x: drag.position.x + dx,
      y: drag.position.y,
      z: drag.position.z + dz,
    };
  };

  // --- Pointer Move ---
  listen(canvas, 'pointermove', event => {
    const pointer = event as PointerEvent;

    // Rechtsdrag Orbit
    if (cameraController.onPointerMove(pointer.clientX, pointer.clientY)) {
      return;
    }

    // Wall Gizmo Drag
    if (wallDrag) {
      locate(pointer);
      wallGizmo.updateDragVertex(wallDrag, ray, snap.checked);
      return;
    }

    // Interaction Zone Drag
    if (zoneDrag) {
      locate(pointer);
      const updated = interactionZoneGizmo.updateDrag(zoneDrag, ray, snap.checked);
      if (updated) {
        if (updated.radius !== undefined) zoneRadiusInput.value = updated.radius.toFixed(1);
        if (updated.yaw !== undefined) zoneYawInput.value = Math.round(((updated.yaw * 180) / Math.PI) % 360).toString();
      }
      return;
    }

    // Gizmo Drag
    if (gizmoDrag) {
      locate(pointer);
      const fixture = getFixture();
      if (!fixture) return;

      const change = gizmo.updateDrag(gizmoDrag, ray, snap.checked);
      if (change) {
        const nextPos = change.position ?? fixture.position;
        const nextYaw = change.yaw ?? (fixture.yaw ?? 0);
        const nextSize = change.size ?? fixture.size;

        const validation = validatePlacement(
          getLayout(),
          getLayout().fixtures ?? [],
          { ...fixture, position: nextPos, yaw: nextYaw, size: nextSize },
          { enableSnap: snap.checked, ignoreId: fixture.id }
        );

        obbHelper.setFromObb(
          {
            center: {
              x: nextPos.x,
              y: nextPos.y + nextSize.y / 2,
              z: nextPos.z,
            },
            halfSize: {
              x: nextSize.x / 2,
              y: nextSize.y / 2,
              z: nextSize.z / 2,
            },
            yaw: nextYaw,
          },
          !validation.valid
        );

        const object = getObject(fixture.id);
        if (object) {
          object.position.x = nextPos.x;
          object.position.y = nextPos.y;
          object.position.z = nextPos.z;
          object.rotation.y = nextYaw;
        }
      }
      return;
    }

    // Fixture Drag
    const position = moveAtPointer(pointer);
    const fixture = getFixture();
    if (!drag?.moved || !position || !fixture) return;

    const next = positionFor(fixture, position);
    const validation = validatePlacement(
      getLayout(),
      getLayout().fixtures ?? [],
      { ...fixture, position: next },
      { enableSnap: snap.checked, ignoreId: fixture.id }
    );

    const curLayout = getLayout();
    const worldPos = toWorld(curLayout, next);
    const worldYaw = (fixture.yaw ?? 0) + (curLayout.yaw ?? 0);
    obbHelper.setFromFixture({ ...fixture, position: next }, !validation.valid, worldPos, worldYaw);

    const object = getObject(drag.id);
    if (object) {
      object.position.x = next.x - curLayout.x;
      object.position.y = next.y;
      object.position.z = next.z - curLayout.z;
    }
  });

  // --- Pointer Up ---
  listen(canvas, 'pointerup', event => {
    const pointer = event as PointerEvent;

    // Rechtsklick vs Rechtsdrag Ende
    if (pointer.button === 2) {
      const wasDrag = cameraController.onPointerUp(2);
      if (!wasDrag) {
        locate(pointer);

        // 1. Rechtsklick auf Wand-Knotenpunkt -> Löschen (nur aktiv wenn Wände-Tab sichtbar ist)
        if (wallGizmo.visible) {
          const wallHit = wallGizmo.intersectRay(ray);
          if (wallHit && wallHit.type === 'vertex') {
            const items: ContextMenuItem[] = [
              {
                id: 'remove-wall-vertex',
                label: 'Wandpunkt entfernen',
                run: () => {
                  wallGizmo.removeVertex(wallHit.id);
                  setDraft({ ...draft, wallSegments: wallGizmo.getSegments() }, true);
                  report('Wandpunkt entfernt.');
                },
              },
            ];
            contextMenu.open(pointer.clientX, pointer.clientY, items);
            return;
          }
        }

        // 2. Rechtsklick auf Möbel
        const hit = ray.intersectObjects(room?.interior.children ?? [], true)[0];
        let hitFixture: RoomFixture | undefined;
        if (hit) {
          let object = hit.object;
          while (object.parent && object.parent !== room?.interior) object = object.parent;
          const id = object.name.replace(/^original-/, '');
          hitFixture = getLayout().fixtures?.find(f => f.id === id);
        }

        const items: ContextMenuItem[] = [];
        if (hitFixture) {
          selected = hitFixture.id;
          showSelection();
          controls();

          const rooms = getRoomsForLocation(currentBuilding.id, currentFloorId);
          const roomItems: ContextMenuItem[] = rooms.map(r => ({
            id: `room-${r.numericId}`,
            label: `[${r.numericId}] ${r.name}`,
            run: () => assignRoom(hitFixture!, r.id),
          }));
          roomItems.push({
            id: 'room-none',
            label: '[Kein Raum]',
            run: () => assignRoom(hitFixture!, undefined),
          });

          items.push(
            {
              id: 'toggleRotateMode',
              label: gizmo.getMode() === 'rotate' ? 'Modus: Verschieben (R)' : 'Modus: Drehen (R)',
              run: () => {
                gizmo.toggleMode();
                updateGizmoModeButton();
              },
            },
            {
              id: 'assignRoom',
              label: 'Raum zuordnen',
              children: roomItems,
            },
            {
              id: 'copy',
              label: 'Duplizieren',
              disabled: !canCopyFixture(hitFixture),
              run: () => add(hitFixture!),
            },
            {
              id: 'rotate90',
              label: 'Um 90° drehen',
              disabled: !canRotateFixture(hitFixture),
              run: () => {
                const nextYaw = ((hitFixture!.yaw ?? 0) + Math.PI / 2) % (Math.PI * 2);
                move(hitFixture!, hitFixture!.position, nextYaw);
              },
            },
            {
              id: 'ground',
              label: 'Auf Boden setzen',
              run: () => {
                move(hitFixture!, { ...hitFixture!.position, y: layout.floorY });
              },
            },
            {
              id: 'delete',
              label: 'Löschen',
              disabled: !canRemoveFixture(hitFixture),
              run: () => remove.click(),
            }
          );
        } else {
          // Klick auf Boden
          items.push(
            {
              id: 'centerCamera',
              label: 'Kamera hier zentrieren',
              run: () => {
                const point = ray.ray.intersectPlane(floorPlane, intersection);
                if (point) cameraController.setTarget(point);
              },
            },
            {
              id: 'testDraft',
              label: 'Entwurf begehen',
              disabled: problems.length > 0,
              run: () => test.click(),
            }
          );
        }
        contextMenu.open(pointer.clientX, pointer.clientY, items);
      }
      return;
    }

    // Wall Drag Abschluss
    if (wallDrag) {
      wallGizmo.endDrag();
      wallDrag = null;
      setDraft({ ...draft, wallSegments: wallGizmo.getSegments() }, true);
      report('Wandgeometrie aktualisiert.');
      return;
    }

    // Zone Drag Abschluss
    if (zoneDrag) {
      interactionZoneGizmo.endDrag();
      zoneDrag = null;
      commitZoneChange();
      report('Interaktions-Zone aktualisiert.');
      return;
    }

    // Gizmo Drag Abschluss
    if (gizmoDrag) {
      const fixture = getFixture();
      if (fixture) {
        const change = gizmo.updateDrag(gizmoDrag, ray, snap.checked);
        if (change) {
          const nextPos = change.position ?? fixture.position;
          const nextYaw = change.yaw ?? (fixture.yaw ?? 0);
          const nextSize = change.size ?? fixture.size;

          const validation = validatePlacement(
            getLayout(),
            getLayout().fixtures ?? [],
            { ...fixture, position: nextPos, yaw: nextYaw, size: nextSize },
            { enableSnap: snap.checked, ignoreId: fixture.id }
          );

          if (validation.valid) {
            move(fixture, nextPos, nextYaw, nextSize);
          } else {
            report(`Platzierung ungültig: ${validation.reason ?? 'Kollision'} – zurückgesetzt.`);
            redrawRoom();
          }
        }
      }
      gizmoDrag = null;
      gizmo.endDrag();
      return;
    }

    // Fixture Drag Abschluss
    const position = moveAtPointer(pointer);
    const fixture = getFixture();
    const moved = drag?.moved;
    drag = undefined;

    if (moved && position && fixture) {
      const next = positionFor(fixture, position);
      const validation = validatePlacement(
        getLayout(),
        getLayout().fixtures ?? [],
        { ...fixture, position: next },
        { enableSnap: snap.checked, ignoreId: fixture.id }
      );

      if (validation.valid) {
        move(fixture, next);
      } else {
        report(`Platzierung ungültig: ${validation.reason ?? 'Außerhalb/Kollision'} – zurückgesetzt.`);
        redrawRoom();
      }
    }
  });

  listen(canvas, 'pointercancel', () => {
    if (drag?.moved || gizmoDrag || zoneDrag || wallDrag) redrawRoom();
    drag = undefined;
    gizmoDrag = null;
    if (zoneDrag) {
      zoneDrag = null;
      interactionZoneGizmo.endDrag();
    }
    if (wallDrag) {
      wallDrag = null;
      wallGizmo.endDrag();
    }
    gizmo.endDrag();
  });

  listen(canvas, 'contextmenu', event => {
    event.preventDefault();
  });

  function stopPreview() {
    session?.dispose();
    session = undefined;
    playRoot?.remove();
    playRoot = undefined;
    editor.hidden = false;
    resize();
    test.focus();
  }

  listen(test, 'click', async () => {
    if (problems.length || session) return;
    const registry = createBuildingRegistry(BUILDINGS.all.map(b => (b.id === currentBuilding.id ? current : b)));
    const shell = document.createElement('div');
    shell.className = 'rdo-room-play';
    const game = document.createElement('div');
    game.className = 'rdo-room-play-game';
    const back = document.createElement('button');
    back.className = 'rdo-room-play-back';
    back.type = 'button';
    back.textContent = 'Zurück zum Entwurf';
    shell.append(game, back);
    root.append(shell);
    playRoot = shell;
    editor.hidden = true;
    listen(back, 'click', stopPreview);

    const selectedFixture = getFixture();
    let previewPos: Position;
    if (selectedFixture) {
      const approach = computeApproachAnchor({
        position: selectedFixture.position,
        size: selectedFixture.size,
        yaw: selectedFixture.yaw ?? 0,
        floorY: layout.floorY,
        distanceOffset: 0.5,
        tolerance: 0.35,
      });
      previewPos = approach.position;
    } else {
      previewPos = {
        x: layout.doorX ?? layout.x,
        y: layout.floorY,
        z: layout.front ?? layout.z,
      };
    }

    const gameSession = bootstrapGame(game, {
      runtimeOptions: {
        devRoomPreview: {
          registry,
          position: toWorld(layout, previewPos),
        },
      },
      onStartupError: () => {
        stopPreview();
        report('Spielvorschau konnte nicht gestartet werden.');
      },
    });
    session = gameSession;
    await gameSession.ready;
    if (session === gameSession) game.querySelector('canvas')?.focus();
  });

  const sizing = new ResizeObserver(resize);
  sizing.observe(stage);
  resize();

  // Initiales Laden aus navigation
  try {
    const initialDraft = navigation.loadDraft(currentBuilding, currentFloorId);
    setDraft(initialDraft, false);
    history = [draft];
    controls();
  } catch {
    setDraft(base, false);
  }

  const draw = () => {
    animation = requestAnimationFrame(draw);
    if (!editor.hidden) renderer.render(scene, camera);
  };
  draw();
  root.dataset.roomEditorReady = 'true';

  function dispose() {
    if (disposed) return;
    disposed = true;
    events.abort();
    sizing.disconnect();
    cancelAnimationFrame(animation);
    session?.dispose();
    playRoot?.remove();
    releaseAppearance?.();
    room?.dispose();
    obbHelper.dispose();
    gizmo.dispose();
    interactionZoneGizmo.dispose();
    wallGizmo.dispose();
    approachGizmo.dispose();
    contextMenu.close();
    helpOverlay.close();
    collabController?.dispose();
    renderer.dispose();
    editor.remove();
    delete root.dataset.roomEditorReady;
  }

  listen(window, 'pagehide', dispose);
  return dispose;
}
