import {
  BoxGeometry,
  Color,
  DirectionalLight,
  EdgesGeometry,
  Group,
  HemisphereLight,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Path,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  Raycaster,
  RepeatWrapping,
  Scene,
  Shape,
  ShapeGeometry,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { isRenderablePlacement } from '@rdo-rpg/world-contracts';
import type { RoomLayout } from '../game/buildings/BuildingTypes';
import { isDetachedTarget, isEditableTarget } from '../game/input/InputTarget';
import { disposeObjectResources } from '../game/world/ResourceDisposer';
import {
  applyPlacementTransform,
  disableTerrainVertexColorMultiplication,
  prepareTerrainFourLayerPreview,
} from '../game/ValentineRuntime';
import { DEFAULT_VALENTINE_START_POINT } from '../game/player/ValentineStartPoints';
import { isBasePlacement, selectBaseNodes } from '../game/world/BaseWorld';
import { selectHighestDrawableLod } from '../game/world/DrawableLod';
import { prepareDrawableMaterialPreview } from '../game/world/DrawableMaterialPreview';
import { loadValentineManifest } from '../game/world/ManifestLoader';
import { ModelAssetCache } from '../game/world/ModelAssetCache';
import { sceneAssetUrl } from '../game/world/SceneSource';
import { prepareSourceAppearance } from '../game/world/SourceAppearance';
import { TerrainGround } from '../game/world/TerrainGround';
import { WorldChunkManager } from '../game/world/WorldChunkManager';
import {
  collectEditorBuildings,
  createBuildingPickLayer,
  type EditorBuildingRecord,
} from './WorldEditorBuildings';
import {
  WorldEditorOrbitCamera,
  type GizmoAxisPoint,
  type OrbitCameraSnapshot,
} from './WorldEditorOrbitCamera';
import {
  createWorldEditorPlacementLayer,
  type EditorPlacedObject,
} from './WorldEditorPlacementLayer';
import {
  clipSegmentAroundEntrance,
  constrainPointToDoorways,
  getRoomDoorways,
  isOuterWallEdge,
  polygonCentroid,
  roomAtPoint,
  splitEdgeAroundDoorways,
  subtractSegmentsOnEdge,
  wallTextureKey,
} from './WorldEditorRoomTool';
import type { EditorRoomEntry, SelectedSurface } from './WorldEditorPanel';

export interface WorldEditorHoverInfo {
  building: EditorBuildingRecord;
  screenX: number;
  screenY: number;
}

export interface PlacementRaycastHit {
  position: { x: number; y: number; z: number };
  normal: { x: number; y: number; z: number };
  surface: 'ground' | 'floor' | 'wall';
  roomId?: string;
}

export interface WorldEditorViewportOptions {
  canvasHost: HTMLElement;
  statusEl: HTMLElement;
  coordsEl: HTMLOutputElement;
  onGizmoUpdate?: (axes: GizmoAxisPoint[]) => void;
  onHoverBuilding?: (hover: WorldEditorHoverInfo | null) => void;
  onSelectBuilding?: (building: EditorBuildingRecord | null) => void;
  onSelectSurface?: (surface: SelectedSurface | null) => void;
  onSelectPlacement?: (placementId: string | null) => void;
  onPivotRoomChange?: (room: EditorRoomEntry | null) => void;
}

export interface WorldEditorViewport {
  readonly buildingRecords: EditorBuildingRecord[];
  enterExterior(restoreCamera?: boolean): void;
  setSelectedBuilding(buildingId: string | null): void;
  enterInterior(layout: RoomLayout, rooms: EditorRoomEntry[], selectedRoomId: string | null, selectedSurface?: SelectedSurface | null): void;
  updateInterior(layout: RoomLayout, rooms: EditorRoomEntry[], selectedRoomId: string | null, selectedSurface?: SelectedSurface | null): void;
  syncPlacements(area: 'outdoor' | 'interior', placements: readonly EditorPlacedObject[], selectedPlacementId: string | null): void;
  pickPlacementTargetAt(clientX?: number, clientY?: number): PlacementRaycastHit | null;
  pickInteriorSurfaceAt(clientX: number, clientY: number): SelectedSurface | null;
  setPaused(paused: boolean): void;
  dispose(): void;
}

export function mountWorldEditorViewport(options: WorldEditorViewportOptions): WorldEditorViewport {
  const { canvasHost, statusEl, coordsEl } = options;
  const orbit = new WorldEditorOrbitCamera();
  const raycaster = new Raycaster();
  const pointerNdc = new Vector2(-2, -2);
  let pointerInsideCanvas = false;
  let lastPointerClientX = 0;
  let lastPointerClientY = 0;

  const buildingRecords = collectEditorBuildings();
  const buildingLayer = createBuildingPickLayer(buildingRecords);
  const outdoorPlacementLayer = createWorldEditorPlacementLayer('world-editor-placements-outdoor');
  const indoorPlacementLayer = createWorldEditorPlacementLayer('world-editor-placements-interior');
  let hoveredPlacementId: string | null = null;

  let renderer: WebGLRenderer | undefined;
  let exteriorScene: Scene | undefined;
  let interiorScene: Scene | undefined;
  let exteriorGroup: Group | undefined;
  let interiorDynamicGroup: Group | undefined;
  let world: WorldChunkManager | undefined;
  let camera: PerspectiveCamera | undefined;
  let observer: ResizeObserver | undefined;
  let frame = 0;
  let prevFrame = 0;
  let disposed = false;
  let paused = false;
  let mode: 'exterior' | 'interior-3d' = 'exterior';
  let activeInteriorLayout: RoomLayout | null = null;
  let activeInteriorRooms: EditorRoomEntry[] = [];
  let interiorPickMeshes: Mesh[] = [];
  let lastPivotRoomId: string | null = null;
  let exteriorReady = false;
  let savedExteriorCamera: OrbitCameraSnapshot | null = null;
  let hoveredBuildingId: string | null = null;
  let activeOrbitPointer: number | undefined;
  let leftDownPos: { x: number; y: number } | null = null;
  let lastGizmoKey = '';
  const cleanup: Array<() => void> = [];
  const texLoader = new TextureLoader();
  const ground = new TerrainGround();
  const roads = new TerrainGround();

  const listen = (target: EventTarget | null, type: string, handler: (event: Event) => void, passive?: boolean): void => {
    if (!target) return;
    const guarded = (event: Event): void => {
      try {
        if (disposed || !event || isDetachedTarget(event)) return;
        handler(event);
      } catch (err) {
        console.error(`WorldEditorViewport ${type} error`, err);
      }
    };
    target.addEventListener(type, guarded, passive === undefined ? undefined : { passive });
    cleanup.push(() => target.removeEventListener(type, guarded));
  };

  function sampleExteriorHeight(x: number, z: number): number | undefined {
    return roads.heightAt(x, z) ?? ground.heightAt(x, z);
  }

  function makeWallSideMaterial(
    texSpec: { url: string; tileSize: number } | undefined,
    isSelected: boolean,
    isOuter = false
  ): MeshBasicMaterial | MeshStandardMaterial {
    if (texSpec?.url) {
      const mat = new MeshStandardMaterial({
        color: isSelected ? '#bfdbfe' : '#ffffff',
        roughness: 0.85,
        transparent: false,
      });
      const repeat = Math.max(0.5, Math.min(8, 256 / Math.max(48, texSpec.tileSize)));
      texLoader.load(texSpec.url, tex => {
        if (disposed) { tex.dispose(); return; }
        tex.wrapS = RepeatWrapping;
        tex.wrapT = RepeatWrapping;
        tex.repeat.set(repeat, repeat);
        mat.map = tex;
        mat.needsUpdate = true;
      });
      return mat;
    }
    if (isOuter) {
      return new MeshStandardMaterial({
        color: isSelected ? '#60a5fa' : '#4a3423',
        roughness: 0.9,
        transparent: true,
        opacity: isSelected ? 0.68 : 0.42,
        depthWrite: false,
      });
    }
    return new MeshBasicMaterial({
      color: isSelected ? '#60a5fa' : '#ffffff',
      transparent: true,
      opacity: isSelected ? 0.42 : 0.14,
      depthWrite: false,
    });
  }

  function rebuildInteriorScene(
    layout: RoomLayout,
    rooms: EditorRoomEntry[],
    selectedRoomId: string | null,
    selectedSurface: SelectedSurface | null = null
  ): void {
    if (!interiorDynamicGroup) return;
    interiorPickMeshes = [];
    while (interiorDynamicGroup.children.length > 0) {
      const child = interiorDynamicGroup.children[0];
      interiorDynamicGroup.remove(child);
      disposeObjectResources(child);
    }

    const W = Math.max(2, layout.width);
    const D = Math.max(2, layout.depth);
    const H = Math.max(2.4, layout.wallHeight ?? 3.1);

    // Base floor from real building floorLayout
    const baseFloor = new Mesh(
      new PlaneGeometry(W, D),
      new MeshStandardMaterial({ color: '#6a4c35', roughness: 0.9, metalness: 0.05 })
    );
    baseFloor.rotation.x = -Math.PI / 2;
    interiorDynamicGroup.add(baseFloor);

    // Room floor textures + selectable dual-sided outer & interior walls
    const transparentWallMat = new MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    const edgeMat = new LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.65 });
    const outerEdgeMat = new LineBasicMaterial({ color: '#3b2618', transparent: true, opacity: 0.5 });

    const carvedRooms = rooms.filter(r => r.numericId > 1 && r.polygon.length >= 3);

    const addSelectableWallMesh = (
      room: EditorRoomEntry,
      idx: number,
      p1: [number, number],
      p2: [number, number],
      centX: number,
      centZ: number,
      isOuter: boolean
    ) => {
      const x1 = (p1[0] - 0.5) * W;
      const z1 = (p1[1] - 0.5) * D;
      const x2 = (p2[0] - 0.5) * W;
      const z2 = (p2[1] - 0.5) * D;
      const len = Math.hypot(x2 - x1, z2 - z1);
      if (len < 0.05) return;
      const wallH = isOuter ? H : H * 0.82;
      const thickness = isOuter ? 0.22 : 0.14;
      const wallGeo = new BoxGeometry(len, wallH, thickness);
      const angle = -Math.atan2(z2 - z1, x2 - x1);
      const mx = (x1 + x2) / 2;
      const mz = (z1 + z2) / 2;
      const localPosZWorldX = Math.sin(angle);
      const localPosZWorldZ = Math.cos(angle);
      const dotToCenter = (centX - mx) * localPosZWorldX + (centZ - mz) * localPosZWorldZ;
      const inTex = room.wallTextures?.[wallTextureKey(idx, 'inside')];
      const outTex = room.wallTextures?.[wallTextureKey(idx, 'outside')];
      const inSel = selectedSurface?.kind === 'wall' && selectedSurface.roomId === room.id && selectedSurface.edgeIndex === idx && selectedSurface.side === 'inside';
      const outSel = selectedSurface?.kind === 'wall' && selectedSurface.roomId === room.id && selectedSurface.edgeIndex === idx && selectedSurface.side === 'outside';
      const inMat = makeWallSideMaterial(inTex, inSel, isOuter);
      const outMat = makeWallSideMaterial(outTex, outSel, isOuter);
      const facePlusZ = dotToCenter >= 0 ? inMat : outMat;
      const faceMinusZ = dotToCenter >= 0 ? outMat : inMat;
      const edgeCap = isOuter ? makeWallSideMaterial(undefined, false, true) : transparentWallMat;
      const wall = new Mesh(wallGeo, [edgeCap, edgeCap, edgeCap, edgeCap, facePlusZ, faceMinusZ]);
      wall.position.set(mx, wallH / 2, mz);
      wall.rotation.y = angle;
      wall.userData.wallMeta = { roomId: room.id, edgeIndex: idx, insideIsPlusZ: dotToCenter >= 0 };
      wall.add(new LineSegments(new EdgesGeometry(wallGeo), isOuter ? outerEdgeMat : edgeMat));
      interiorDynamicGroup?.add(wall);
      interiorPickMeshes.push(wall);
    };

    for (const room of rooms) {
      if (room.polygon.length < 3) continue;
      const shape = new Shape();
      room.polygon.forEach(([nx, nz], idx) => {
        const px = (nx - 0.5) * W;
        const py = -(nz - 0.5) * D;
        if (idx === 0) shape.moveTo(px, py);
        else shape.lineTo(px, py);
      });
      shape.closePath();

      // Carve Rooms 2+ strictly out of Room 1's 3D floor geometry (zero overlap/z-fighting)
      if (room.numericId === 1) {
        for (const cut of carvedRooms) {
          const hole = new Path();
          cut.polygon.forEach(([nx, nz], idx) => {
            const px = (nx - 0.5) * W;
            const py = -(nz - 0.5) * D;
            if (idx === 0) hole.moveTo(px, py);
            else hole.lineTo(px, py);
          });
          hole.closePath();
          shape.holes.push(hole);
        }
      }

      const floorGeo = new ShapeGeometry(shape);
      const isSelected = room.id === selectedRoomId;
      const floorMat = new MeshStandardMaterial({
        color: room.floorTexture?.url ? '#ffffff' : (isSelected ? '#3b82f6' : '#6a4c35'),
        transparent: !room.floorTexture?.url,
        opacity: room.floorTexture?.url ? 1 : (isSelected ? 0.2 : 0.08),
        roughness: 0.85,
      });

      if (room.floorTexture?.url) {
        const repeat = Math.max(0.5, Math.min(8, 256 / Math.max(48, room.floorTexture.tileSize)));
        texLoader.load(room.floorTexture.url, tex => {
          if (disposed) { tex.dispose(); return; }
          tex.wrapS = RepeatWrapping;
          tex.wrapT = RepeatWrapping;
          tex.repeat.set(repeat, repeat);
          floorMat.map = tex;
          floorMat.needsUpdate = true;
        });
      }

      const floorMesh = new Mesh(floorGeo, floorMat);
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.position.y = 0.02 + room.numericId * 0.002;
      floorMesh.userData.surface = { kind: 'floor', roomId: room.id } satisfies SelectedSurface;
      interiorDynamicGroup.add(floorMesh);
      interiorPickMeshes.push(floorMesh);

      if (selectedSurface?.kind === 'floor' && selectedSurface.roomId === room.id) {
        const outlinePts = room.polygon.map(([nx, nz]) => [nx, nz] as [number, number]);
        const edgeMatSel = new LineBasicMaterial({ color: '#2563eb' });
        const outline = new LineSegments(new EdgesGeometry(floorGeo), edgeMatSel);
        outline.rotation.x = -Math.PI / 2;
        outline.position.y = 0.05 + room.numericId * 0.002;
        interiorDynamicGroup.add(outline);
        void outlinePts;
      }

      if (room.numericId === 1) {
        room.polygon.forEach((a, idx) => {
          const b = room.polygon[(idx + 1) % room.polygon.length];
          for (const [sa, sb] of subtractSegmentsOnEdge(a, b, carvedRooms)) {
            for (const [p1, p2] of clipSegmentAroundEntrance(sa, sb, layout)) {
              addSelectableWallMesh(room, idx, p1, p2, 0, 0, true);
            }
          }
        });
      } else {
        const doors = getRoomDoorways(room);
        const [pcx, pcz] = polygonCentroid(room.polygon);
        const centX = (pcx - 0.5) * W;
        const centZ = (pcz - 0.5) * D;
        room.polygon.forEach((a, idx) => {
          const b = room.polygon[(idx + 1) % room.polygon.length];
          const outer = isOuterWallEdge(a, b);
          if (outer) {
            for (const [p1, p2] of clipSegmentAroundEntrance(a, b, layout)) {
              addSelectableWallMesh(room, idx, p1, p2, centX, centZ, true);
            }
          } else {
            const edgeDoors = doors.filter(d => d.edgeIndex % room.polygon.length === idx);
            for (const [p1, p2] of splitEdgeAroundDoorways(a, b, edgeDoors)) {
              addSelectableWallMesh(room, idx, p1, p2, centX, centZ, false);
            }
          }
        });
      }
    }
  }

  function pickInteriorSurfaceAt(clientX: number, clientY: number): SelectedSurface | null {
    if (mode !== 'interior-3d' || !camera || !renderer || interiorPickMeshes.length === 0) return null;
    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ndc = new Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(interiorPickMeshes, false);
    if (!hits.length) return null;
    const hit = hits[0];
    if (hit.object.userData.wallMeta) {
      const meta = hit.object.userData.wallMeta as { roomId: string; edgeIndex: number; insideIsPlusZ: boolean };
      const nz = hit.face?.normal.z ?? 1;
      const isPlusZ = nz >= 0;
      const side: 'inside' | 'outside' = (isPlusZ === meta.insideIsPlusZ) ? 'inside' : 'outside';
      return { kind: 'wall', roomId: meta.roomId, edgeIndex: meta.edgeIndex, side };
    }
    if (hit.object.userData.surface) {
      return hit.object.userData.surface as SelectedSurface;
    }
    return null;
  }

  function pickPlacementAt(clientX: number, clientY: number): string | null {
    if (!camera || !renderer) return null;
    const layer = mode === 'exterior' ? outdoorPlacementLayer : indoorPlacementLayer;
    if (layer.pickMeshes.length === 0) return null;
    const rect = renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const ndc = new Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(layer.pickMeshes, false);
    const id = hits[0]?.object.userData.placementId;
    return typeof id === 'string' ? id : null;
  }

  function pickPlacementTargetAt(clientX?: number, clientY?: number): PlacementRaycastHit | null {
    if (!camera || !renderer) {
      return {
        position: { x: orbit.pivot.x, y: mode === 'exterior' ? (sampleExteriorHeight(orbit.pivot.x, orbit.pivot.z) ?? orbit.pivot.y) : 0.02, z: orbit.pivot.z },
        normal: { x: 0, y: 1, z: 0 },
        surface: mode === 'exterior' ? 'ground' : 'floor',
        roomId: lastPivotRoomId ?? undefined,
      };
    }

    const rect = renderer.domElement.getBoundingClientRect();
    const usePointer = typeof clientX === 'number' && typeof clientY === 'number' && rect.width > 0 && rect.height > 0;
    const ndc = usePointer
      ? new Vector2(
          ((clientX - rect.left) / rect.width) * 2 - 1,
          -((clientY - rect.top) / rect.height) * 2 + 1
        )
      : new Vector2(0, 0);
    raycaster.setFromCamera(ndc, camera);

    if (mode === 'interior-3d' && interiorPickMeshes.length > 0) {
      const hits = raycaster.intersectObjects(interiorPickMeshes, false);
      if (hits.length > 0) {
        const hit = hits[0];
        const worldNormal = new Vector3(0, 1, 0);
        if (hit.face) {
          worldNormal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).normalize();
        }
        const isWall = Boolean(hit.object.userData.wallMeta);
        const roomId = isWall
          ? (hit.object.userData.wallMeta as { roomId?: string }).roomId
          : (hit.object.userData.surface as SelectedSurface | undefined)?.roomId;
        return {
          position: { x: hit.point.x, y: isWall ? Math.max(0.2, hit.point.y) : 0.02, z: hit.point.z },
          normal: { x: worldNormal.x, y: worldNormal.y, z: worldNormal.z },
          surface: isWall ? 'wall' : 'floor',
          roomId,
        };
      }
      return {
        position: { x: orbit.pivot.x, y: 0.02, z: orbit.pivot.z },
        normal: { x: 0, y: 1, z: 0 },
        surface: 'floor',
        roomId: lastPivotRoomId ?? undefined,
      };
    }

    // Exterior: intersect horizontal plane at pivot height, then sample exact terrain/road height
    const hitPoint = new Vector3();
    const groundPlane = new Plane(new Vector3(0, 1, 0), -(sampleExteriorHeight(orbit.pivot.x, orbit.pivot.z) ?? orbit.pivot.y));
    const hit = raycaster.ray.intersectPlane(groundPlane, hitPoint);
    const x = hit ? hitPoint.x : orbit.pivot.x;
    const z = hit ? hitPoint.z : orbit.pivot.z;
    const y = sampleExteriorHeight(x, z) ?? orbit.pivot.y;
    return {
      position: { x, y, z },
      normal: { x: 0, y: 1, z: 0 },
      surface: 'ground',
    };
  }

  function updateHoverRaycast(): void {
    if (mode !== 'exterior' || !camera || !renderer || paused || orbit.isRightDragging) {
      if (hoveredBuildingId !== null) {
        hoveredBuildingId = null;
        buildingLayer.setHover(null);
        renderer?.domElement.classList.remove('is-pointer');
        options.onHoverBuilding?.(null);
      }
      return;
    }

    // Priority 1: mouse cursor when inside canvas
    let hitBuildingId: string | null = null;
    let labelX = lastPointerClientX;
    let labelY = lastPointerClientY;

    if (pointerInsideCanvas) {
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(buildingLayer.pickMeshes, false);
      if (hits.length > 0 && typeof hits[0].object.userData.buildingId === 'string') {
        hitBuildingId = hits[0].object.userData.buildingId;
      }
    }

    // Priority 2: white focus point reticle (NDC 0,0) when mouse isn't hovering a building
    if (!hitBuildingId && !pointerInsideCanvas) {
      raycaster.setFromCamera(new Vector2(0, 0), camera);
      const hits = raycaster.intersectObjects(buildingLayer.pickMeshes, false);
      if (hits.length > 0 && typeof hits[0].object.userData.buildingId === 'string') {
        hitBuildingId = hits[0].object.userData.buildingId;
        const rect = renderer.domElement.getBoundingClientRect();
        labelX = rect.left + rect.width / 2;
        labelY = rect.top + rect.height / 2;
      }
    }

    if (hitBuildingId !== hoveredBuildingId) {
      hoveredBuildingId = hitBuildingId;
      buildingLayer.setHover(hoveredBuildingId);
      renderer.domElement.classList.toggle('is-pointer', Boolean(hoveredBuildingId));
    }

    if (hoveredBuildingId) {
      const rec = buildingLayer.byId.get(hoveredBuildingId);
      options.onHoverBuilding?.(rec ? { building: rec, screenX: labelX, screenY: labelY } : null);
    } else {
      options.onHoverBuilding?.(null);
    }
  }

  try {
    exteriorScene = new Scene();
    exteriorScene.background = new Color('#b7c9d6');
    const sun = new DirectionalLight('#fff0d6', 2);
    sun.position.set(-80, 120, 40);
    exteriorScene.add(new HemisphereLight('#fff8e9', '#867567', 1.8), sun);
    exteriorGroup = new Group();
    exteriorScene.add(exteriorGroup);
    exteriorScene.add(buildingLayer.group);
    exteriorScene.add(outdoorPlacementLayer.group);

    interiorScene = new Scene();
    interiorScene.background = new Color('#0b0f19');
    const intSun = new DirectionalLight('#fff4e0', 1.6);
    intSun.position.set(10, 18, 12);
    interiorScene.add(new HemisphereLight('#e2e8f0', '#3a2b1e', 1.4), intSun);
    interiorDynamicGroup = new Group();
    interiorScene.add(interiorDynamicGroup);
    interiorScene.add(indoorPlacementLayer.group);

    renderer = new WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.tabIndex = 0;
    renderer.domElement.setAttribute('aria-label', 'Interaktiver World-Editor Viewport');
    canvasHost.replaceChildren(renderer.domElement);

    camera = new PerspectiveCamera(55, 1, 0.1, 1200);
    const resize = (): void => {
      if (!renderer || !camera) return;
      const w = Math.max(1, canvasHost.clientWidth);
      const h = Math.max(1, canvasHost.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    observer = new ResizeObserver(resize);
    observer.observe(canvasHost);
    resize();

    // Load Valentine exterior ground map (reusing existing pipeline)
    const start = DEFAULT_VALENTINE_START_POINT.position;
    const loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
    const loadTexture = (url: string) => texLoader.loadAsync(url);
    const assets = new ModelAssetCache(async asset => {
      const model = await loader.loadAsync(sceneAssetUrl(asset));
      prepareDrawableMaterialPreview(model.scene);
      await prepareSourceAppearance(model.scene, { asset, loadTexture });
      await prepareTerrainFourLayerPreview(model.scene, loadTexture);
      selectHighestDrawableLod(model.scene);
      return model;
    });

    statusEl.textContent = 'Valentine wird geladen …';
    void loadValentineManifest()
      .then(async manifest => {
        if (disposed || !exteriorGroup) return;
        const placements = manifest.placements.filter(
          p =>
            isBasePlacement(p) &&
            isRenderablePlacement(p) &&
            !p.tags?.some(tag => tag === 'render:authored-replaced' || tag === 'render:physics-only')
        );
        world = new WorldChunkManager({ ...manifest, placements }, async placement => {
          const lease = await assets.acquire(placement.asset);
          const instance = lease.instance;
          if (disposed) { lease.dispose(); return { dispose() {} }; }
          applyPlacementTransform(instance, placement);
          selectBaseNodes(placement.id, instance);
          const surface = placement.layer === 'terrain' ? ground : placement.layer === 'roadsAndRails' ? roads : undefined;
          if (placement.layer === 'terrain') disableTerrainVertexColorMultiplication(instance);
          exteriorGroup?.add(instance);
          surface?.add(instance);
          return {
            dispose() {
              exteriorGroup?.remove(instance);
              surface?.remove(instance);
              lease.dispose();
            },
          };
        });
        await world.prepareSpawnRegion(start.x, start.z);
        if (disposed) return;
        const h = sampleExteriorHeight(start.x, start.z) ?? 0;
        orbit.pivot.set(start.x, h, start.z);
        orbit.yaw = 0.55;
        orbit.pitch = 0.72;
        orbit.distance = 44;
        orbit.minDistance = 8;
        orbit.maxDistance = 220;
        savedExteriorCamera = orbit.captureState();
        exteriorReady = true;
        if (mode === 'exterior') statusEl.textContent = '';
      })
      .catch(err => {
        if (disposed) return;
        statusEl.textContent = 'Außenkarte konnte nicht geladen werden.';
        console.warn('WorldEditorViewport exterior load failed.', err);
      });

    const tick = (now: number): void => {
      if (disposed || !renderer || !camera) return;
      const dt = prevFrame ? (now - prevFrame) / 1000 : 0;
      prevFrame = now;

      if (!paused) {
        if (mode === 'exterior' && exteriorReady && exteriorScene) {
          orbit.update(dt, 20, sampleExteriorHeight);
          orbit.applyToCamera(camera);
          updateHoverRaycast();
          const value = `X ${orbit.pivot.x.toFixed(1)} · Y ${(-orbit.pivot.z).toFixed(1)} · Z ${orbit.pivot.y.toFixed(1)} · ${orbit.distance.toFixed(0)}m`;
          if (coordsEl.value !== value) coordsEl.value = value;
          renderer.render(exteriorScene, camera);
        } else if (mode === 'interior-3d' && interiorScene && activeInteriorLayout) {
          const W = Math.max(2, activeInteriorLayout.width);
          const D = Math.max(2, activeInteriorLayout.depth);
          const prevNorm: [number, number] = [orbit.pivot.x / W + 0.5, orbit.pivot.z / D + 0.5];
          orbit.update(dt, 10);
          const nextNorm: [number, number] = [orbit.pivot.x / W + 0.5, orbit.pivot.z / D + 0.5];
          const constrained = constrainPointToDoorways(activeInteriorRooms, prevNorm, nextNorm);
          orbit.pivot.x = (constrained[0] - 0.5) * W;
          orbit.pivot.z = (constrained[1] - 0.5) * D;
          orbit.applyToCamera(camera);
          const currentRoom = roomAtPoint(activeInteriorRooms, constrained);
          if ((currentRoom?.id ?? null) !== lastPivotRoomId) {
            lastPivotRoomId = currentRoom?.id ?? null;
            options.onPivotRoomChange?.(currentRoom);
          }
          const value = `Innen 3D · ${currentRoom ? `Raum ${currentRoom.numericId} · ` : ''}${orbit.distance.toFixed(0)}m`;
          if (coordsEl.value !== value) coordsEl.value = value;
          renderer.render(interiorScene, camera);
        }

        // Push live Z-up gizmo axes only when camera orientation changed
        const key = `${orbit.yaw.toFixed(3)}:${orbit.pitch.toFixed(3)}`;
        if (key !== lastGizmoKey) {
          lastGizmoKey = key;
          options.onGizmoUpdate?.(orbit.gizmoAxes());
        }
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);

    listen(renderer.domElement, 'contextmenu', e => e.preventDefault());

    listen(renderer.domElement, 'pointerdown', e => {
      const p = e as PointerEvent;
      if (p.button === 2) {
        p.preventDefault();
        activeOrbitPointer = p.pointerId;
        try {
          renderer?.domElement.setPointerCapture(p.pointerId);
        } catch {
          // Synthetic/edge pointer events without active hardware capture
        }
        renderer?.domElement.classList.add('is-orbiting');
        orbit.setRightDragging(true);
      } else if (p.button === 0) {
        leftDownPos = { x: p.clientX, y: p.clientY };
      }
    });

    listen(renderer.domElement, 'pointermove', e => {
      const p = e as PointerEvent;
      pointerInsideCanvas = true;
      lastPointerClientX = p.clientX;
      lastPointerClientY = p.clientY;
      const rect = renderer?.domElement.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) {
        pointerNdc.x = ((p.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((p.clientY - rect.top) / rect.height) * 2 + 1;
      }
      if (orbit.isRightDragging && (activeOrbitPointer === undefined || p.pointerId === activeOrbitPointer)) {
        orbit.orbit(p.movementX, p.movementY);
      } else if (!paused && !orbit.isRightDragging && camera) {
        const pId = pickPlacementAt(p.clientX, p.clientY);
        if (pId !== hoveredPlacementId) {
          hoveredPlacementId = pId;
          outdoorPlacementLayer.setHover(mode === 'exterior' ? pId : null);
          indoorPlacementLayer.setHover(mode === 'interior-3d' ? pId : null);
        }
      }
    });

    listen(renderer.domElement, 'pointerleave', () => {
      pointerInsideCanvas = false;
    });

    const releaseOrbit = () => {
      const id = activeOrbitPointer;
      activeOrbitPointer = undefined;
      orbit.setRightDragging(false);
      renderer?.domElement.classList.remove('is-orbiting');
      if (id !== undefined && renderer?.domElement.hasPointerCapture(id)) {
        renderer.domElement.releasePointerCapture(id);
      }
    };

    listen(renderer.domElement, 'pointerup', e => {
      const p = e as PointerEvent;
      if (p.button === 2) {
        releaseOrbit();
      } else if (p.button === 0 && leftDownPos) {
        const moved = Math.hypot(p.clientX - leftDownPos.x, p.clientY - leftDownPos.y);
        leftDownPos = null;
        if (moved < 5) {
          const hitPlacementId = pickPlacementAt(p.clientX, p.clientY);
          if (hitPlacementId) {
            options.onSelectPlacement?.(hitPlacementId);
            if (mode === 'exterior') options.onSelectBuilding?.(null);
            return;
          }
          options.onSelectPlacement?.(null);
          if (mode === 'exterior') {
            const rec = hoveredBuildingId ? buildingLayer.byId.get(hoveredBuildingId) ?? null : null;
            options.onSelectBuilding?.(rec);
          } else if (mode === 'interior-3d') {
            const surface = pickInteriorSurfaceAt(p.clientX, p.clientY);
            options.onSelectSurface?.(surface);
          }
        }
      }
    });

    listen(renderer.domElement, 'pointercancel', () => { leftDownPos = null; releaseOrbit(); });
    listen(renderer.domElement, 'lostpointercapture', () => { leftDownPos = null; releaseOrbit(); });

    listen(renderer.domElement, 'wheel', e => {
      if (paused) return;
      const w = e as WheelEvent;
      w.preventDefault();
      orbit.zoom(w.deltaY);
    }, false);

    listen(window, 'keydown', e => {
      if (paused) return;
      const k = e as KeyboardEvent;
      const editable = isEditableTarget(k.target) || isEditableTarget(document.activeElement);
      orbit.keyDown(k.key, editable, k.shiftKey);
      if (!editable && ['w', 'a', 's', 'd'].includes(k.key.toLowerCase())) k.preventDefault();
    });
    listen(window, 'keyup', e => {
      const k = e as KeyboardEvent;
      orbit.keyUp(k.key, k.shiftKey);
    });
    listen(window, 'blur', () => { orbit.clearInput(); releaseOrbit(); });
  } catch (err) {
    statusEl.textContent = 'WebGL ist nicht verfügbar. 2D-Ansicht & Werkzeuge bleiben nutzbar.';
    console.warn('WorldEditorViewport init failed.', err);
  }

  return {
    buildingRecords,
    enterExterior(restoreCamera = false) {
      mode = 'exterior';
      paused = false;
      if (restoreCamera && savedExteriorCamera) {
        orbit.restoreState(savedExteriorCamera);
      }
      if (exteriorReady) statusEl.textContent = '';
    },
    setSelectedBuilding(buildingId) {
      buildingLayer.setSelected(buildingId);
    },
    enterInterior(layout, rooms, selectedRoomId, selectedSurface = null) {
      if (mode === 'exterior') {
        savedExteriorCamera = orbit.captureState();
      }
      mode = 'interior-3d';
      paused = false;
      activeInteriorLayout = layout;
      activeInteriorRooms = rooms;
      lastPivotRoomId = null;
      buildingLayer.setHover(null);
      hoveredBuildingId = null;
      options.onHoverBuilding?.(null);
      rebuildInteriorScene(layout, rooms, selectedRoomId, selectedSurface);
      const fitDist = Math.max(12, Math.hypot(layout.width, layout.depth) * 0.95);
      orbit.pivot.set(0, 0, Math.max(0, layout.depth * 0.2));
      orbit.yaw = 0.45;
      orbit.pitch = 0.78;
      orbit.minDistance = 4;
      orbit.maxDistance = Math.max(45, fitDist * 2.2);
      orbit.distance = fitDist;
      const startRoom = roomAtPoint(rooms, [orbit.pivot.x / Math.max(2, layout.width) + 0.5, orbit.pivot.z / Math.max(2, layout.depth) + 0.5]);
      lastPivotRoomId = startRoom?.id ?? null;
      options.onPivotRoomChange?.(startRoom);
      statusEl.textContent = '';
    },
    updateInterior(layout, rooms, selectedRoomId, selectedSurface = null) {
      activeInteriorLayout = layout;
      activeInteriorRooms = rooms;
      rebuildInteriorScene(layout, rooms, selectedRoomId, selectedSurface);
    },
    syncPlacements(area, placements, selectedPlacementId) {
      if (area === 'outdoor') {
        outdoorPlacementLayer.sync(placements, selectedPlacementId);
      } else {
        indoorPlacementLayer.sync(placements, selectedPlacementId);
      }
    },
    pickPlacementTargetAt,
    pickInteriorSurfaceAt,
    setPaused(nextPaused) {
      paused = nextPaused;
      if (paused) {
        orbit.clearInput();
        options.onHoverBuilding?.(null);
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      orbit.clearInput();
      if (frame) cancelAnimationFrame(frame);
      observer?.disconnect();
      world?.dispose();
      buildingLayer.dispose();
      outdoorPlacementLayer.dispose();
      indoorPlacementLayer.dispose();
      cleanup.forEach(fn => fn());
      if (renderer) {
        try { renderer.dispose(); } catch { /* noop */ }
      }
      if (exteriorScene) disposeObjectResources(exteriorScene);
      if (interiorScene) disposeObjectResources(interiorScene);
    },
  };
}
