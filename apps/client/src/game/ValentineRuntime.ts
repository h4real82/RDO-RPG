import { FOOT_KEYS, keyLabel } from './input/FootControls';
import { HotelScene, findHotelWalk, hotelBedMarks, type HotelAction } from './venues/HotelScene';
import type { Position } from './buildings/BuildingTypes';
import{CowboyAvatar,COWBOY_ASSET}from'./player/CowboyAvatar';
import{planEntryRoute,planExitRoute,WaypointMovement}from'./interiors/ExitRoute';
import{prepareDrawableMaterialPreview}from'./world/DrawableMaterialPreview';
import levelDesign from '../../../../data/reference/valentine/level-design.json';
import { HotelCoffeeUse } from './interiors/HotelCoffeeTable';
import { LobbySeating } from './interiors/LobbySeating';
import type { RoomLayout } from './buildings/BuildingTypes';
import { GunsmithActor } from './npcs/GunsmithActor';
import { HotelAtm } from './venues/HotelAtm';
import {VenueActivities} from './venues/VenueActivities';
import { ArtworkStore, bindSaloonArtwork } from './venues/SaloonArtwork';
import {cinemaScreenPose} from './venues/CinemaScreen';
import {WalletService} from './economy/WalletService';
import mapCompletion from '../../../../data/reference/valentine/map-completion.json';
import {MazdaVehicleController, type VehicleSeatRole} from './venues/MazdaVehicleController';
import {ShedRollerDoor} from './venues/ShedRollerDoor';
import {VehicleEscortService, type EscortStopDefinition} from './venues/VehicleEscortService';
import {ScreenEffects} from './venues/ScreenEffects';
import {groundAndScaleModel} from './world/GroundedModel';
import { disposeObjectResources } from './world/ResourceDisposer';
import { ACESFilmicToneMapping, Box3, Color, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial, PointLight, Raycaster, RepeatWrapping, Scene, Texture, TextureLoader, Vector2, Vector3, Vector4, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { WorldManifest, WorldPlacement } from '@rdo-rpg/world-contracts';
import { createPlayableBoundary, VALENTINE_BOUNDARY } from '@rdo-rpg/world-contracts';
import { exportDraftRevisionToLegacyRoomDraft, VALENTINE_SCENE_TARGET, VALENTINE_TARGETS,
  type DraftRevision, type TownSceneChanges } from '@rdo-rpg/shared';
import { inspectSceneObject, inspectionRoot, type SceneInspectionOptions } from './SceneInspection';
import { PublishedVenueLoader } from './venues/PublishedVenueLoader';
import { applyRoomDraft } from './dev/RoomDraft';
import { TownSimulationManager } from './simulation/TownSimulationManager';
import { TownSimulationVisualBridge } from './simulation/TownSimulationVisualBridge';

import { FallbackMenu } from './interaction/FallbackMenu';
import { InteractionRuntime } from './interaction/InteractionRuntime';
import { isDetachedTarget, isEditableTarget } from './input/InputTarget';
import { OrthographicFollowCamera } from './player/OrthographicFollowCamera';
import { OcclusionController } from './player/OcclusionController';
import { prepareSourceRaycasts } from './world/SourceRaycasts';
import { PlayerController,movementFrameDelta } from './player/PlayerController';
import { RoadRecovery, parseSourceRoadTargets, type RoadRecoveryActions, type RoadRecoveryResult, type RoadTarget } from './player/RoadRecovery';
import { Hud } from './presentation/Hud';
import { Minimap } from './presentation/Minimap';
import { ModelAssetCache } from './world/ModelAssetCache';
import { loadValentineManifest } from './world/ManifestLoader';
import { WorldChunkManager } from './world/WorldChunkManager';
import { selectHighestDrawableLod } from './world/DrawableLod';
import { TerrainGround } from './world/TerrainGround';
import { VisibleMeshCollision } from './world/VisibleMeshCollision';
import { sceneAssetUrl, sceneManifestUrl } from './world/SceneSource';
import { placementRoles } from './world/PlacementRoles';
import {prepareSourceAppearance} from './world/SourceAppearance';
import { SourceTraversal } from './world/SourceTraversal';
import { createAuthoredRoom } from './world/AuthoredBank';
import { BUILDINGS, createBuildingRegistry } from './buildings/BuildingRegistry';
import type { BuildingDefinition } from './buildings/BuildingTypes';
import { SpatialContextResolver } from './interiors/SpatialContext';
import { containsRoomPoint, toRoom, toWorld } from './buildings/RoomTransform';
import {updateInteriorWalls} from './interiors/InteriorWalls';
import {InteriorActors} from './interiors/InteriorActors';
import {SaloonFlirtShot} from './interiors/SaloonFlirtShot';
import {BARTENDER_ASSET, prepareBartenderSkin, prepareSheriffSkin, SHERIFF_ASSET} from './interiors/BartenderSkin';
import {pickEntrance} from './interiors/EntrancePicking';
import {installRoomAppearance} from './interiors/RoomAppearance';
import {placeActivityPrompt} from './interiors/ActivityPrompt';
import {bindNativeContextGuard} from './input/NativeContextGuard';
import { resolveProximityHints } from './interiors/ProximityHints';
import { InteriorPresentation } from './interiors/InteriorPresentation';
import { resolveContextCamera } from './player/ContextCamera';
import { MovementMode, type TravelMode } from './input/MovementMode';
import { CanvasPointerGestures } from './input/CanvasPointerGestures';
import { MinigameHost } from '../minigames/MinigameHost';
import { MINIGAMES } from '../minigames/MinigameRegistry';
import type { ContextAction } from './interaction/FallbackMenu';
import { validateRoadSurface } from './world/RoadRecoverySurface';
import { DEFAULT_VALENTINE_START_POINT, findValentineStartPoint } from './player/ValentineStartPoints';
import{isOutdoorPoi}from'./interaction/LegacyPoiPolicy';
import{createAuthoredCollisionOwnership}from'./interiors/CollisionOwnership';

export function selectSpawnPosition(manifest: WorldManifest, roadPoint?: { x: number; z: number }): { x: number; y: number; z: number } {
  if (roadPoint && Number.isFinite(roadPoint.x) && Number.isFinite(roadPoint.z)) {
    return { x: roadPoint.x, y: 0, z: roadPoint.z };
  }
  const placement = manifest.placements.find((candidate) => candidate.layer !== 'terrain') ?? manifest.placements[0];
  return placement ? { ...placement.position } : { x: 0, y: 0, z: 0 };
}

export function placementBlocksPlayerAndCamera(placement: Pick<WorldPlacement, 'layer'>): boolean {
  return placement.layer !== 'terrain';
}

export function isRenderablePlacement(placement: Pick<WorldPlacement, 'asset'|'tags'>): boolean {
  return !placement.tags?.includes('terrain:authored-replaced') && !placement.asset.endsWith('_reflection_proxy.glb') && !placement.asset.includes('road_d_');
}

export function disableTerrainVertexColorMultiplication(instance: Group): void {
  instance.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if ('vertexColors' in material && material.vertexColors && material.userData.provenance!=='authored-gameplay') {
        material.vertexColors = false;
        material.needsUpdate = true;
      }
    }
  });
}

export {prepareDrawableMaterialPreview} from './world/DrawableMaterialPreview';

export async function prepareTerrainFourLayerPreview(
  instance: Group,
  loadTexture: (url: string) => Promise<Texture>,
): Promise<void> {
  const pending: Promise<void>[] = [];
  const prepared=new Set<MeshStandardMaterial>();
  instance.traverse((object) => {
    if (!(object instanceof Mesh) || !object.geometry.getAttribute('uv')) return;
    // Sollumz get_color_attr_name(0) -> "Color 1": the source's FIRST
    // channel, exported as COLOR_0 / Three's color. COLOR_1 is not Color 1.
    const controlAttribute=object.geometry.getAttribute('color')?'color':object.geometry.getAttribute('color_1')?'color_1':undefined;
    if(!controlAttribute)return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (!(material instanceof MeshStandardMaterial) || material.userData.rdo_material_status !== 'terrain-four-layer-preview') continue;
      if(prepared.has(material))continue;
      prepared.add(material);
      const authoredTerrain=material.userData.provenance==='authored-gameplay';
      const names = ['rdo_terrain_lookup', 'rdo_terrain_layer0', 'rdo_terrain_layer1', 'rdo_terrain_layer2', 'rdo_terrain_layer3']
        .map((key) => material.userData[key]);
      if (!names.every((name): name is string => typeof name === 'string' && name.length > 0)) continue;
      const vector4 = (key: string, fallback: number[]): number[] => {
        const value = material.userData[key];
        if (value === undefined) return fallback;
        if (!Array.isArray(value) || value.length !== 4 || !value.every((n) => typeof n === 'number' && Number.isFinite(n))) {
          throw new Error(`Invalid terrain parameter: ${key}`);
        }
        return value;
      };
      const scaleBias = vector4('rdo_terrain_uv_scale_bias', [1, 1, 0, 0]);
      const uvSets = vector4('rdo_terrain_uv_set', [1, 1, 1, 1]);
      for (const set of uvSets) {
        if (![1, 2, 3].includes(set) || !object.geometry.getAttribute(set === 1 ? 'uv' : `uv${set - 1}`)) {
          throw new Error(`Terrain geometry is missing source UV set ${set}`);
        }
      }
      const uvDeclarations = [2, 3].filter((set) => uvSets.includes(set))
        .map((set) => `#ifndef USE_UV${set - 1}\nattribute vec2 uv${set - 1};\n#endif`).join('\n');
      const layerVaryings = uvSets.map((_, i) => `varying vec2 vRdoLayerUv${i};`).join('\n');
      const layerAssignments = uvSets.map((set, i) => `vRdoLayerUv${i} = ${set === 1
        ? 'vec2(uv.x * rdoUvScaleBias.x + rdoUvScaleBias.z, uv.y * rdoUvScaleBias.y + 1.0 - rdoUvScaleBias.y - rdoUvScaleBias.w)'
        : `uv${set - 1}`};`).join('\n');
      pending.push((async () => {
        try {
          const textures = await Promise.all(names.map((name) => loadTexture(sceneAssetUrl(`textures/terrain/${encodeURIComponent(name)}`))));
          for (const texture of textures) {
            texture.wrapS = RepeatWrapping;
            texture.wrapT = RepeatWrapping;
            texture.flipY = false;
          }
          material.vertexColors = false;
          material.onBeforeCompile = (shader) => {
            Object.assign(shader.uniforms, {
              rdoLookup: { value: textures[0] },
              rdoLayer0: { value: textures[1] },
              rdoLayer1: { value: textures[2] },
              rdoLayer2: { value: textures[3] },
              rdoLayer3: { value: textures[4] },
              rdoUvScaleBias: { value: new Vector4(...scaleBias as [number, number, number, number]) },
              rdoGrassLayers:{value:new Vector4(...names.slice(1).map(n=>levelDesign.grassAppearance.sourceTextures.includes(n)?1:0) as [number,number,number,number])},
              rdoGrassGain:{value:new Vector3(...levelDesign.grassAppearance.linearGain as [number,number,number])},
              rdoGrassLift:{value:new Vector3(...levelDesign.grassAppearance.linearLift as [number,number,number])},
              rdoTerrainMinimum:{value:new Vector3(...levelDesign.grassAppearance.minimumTerrainLinear as [number,number,number])},
            });
            shader.vertexShader = `uniform vec4 rdoUvScaleBias;\n${uvDeclarations}\n${layerVaryings}\nattribute vec4 ${controlAttribute};\nvarying vec4 vRdoColor1;\nvarying vec2 vRdoUv;\n${shader.vertexShader}`
              .replace('#include <color_vertex>', `#include <color_vertex>\nvRdoColor1 = ${controlAttribute};\nvRdoUv = uv;\n${layerAssignments}`);
            shader.fragmentShader = `uniform sampler2D rdoLookup;\nuniform sampler2D rdoLayer0;\nuniform sampler2D rdoLayer1;\nuniform sampler2D rdoLayer2;\nuniform sampler2D rdoLayer3;\nuniform vec4 rdoGrassLayers;\nuniform vec3 rdoGrassGain;\nuniform vec3 rdoGrassLift;\nuniform vec3 rdoTerrainMinimum;\nvec3 rdoAlbedo(sampler2D layer,vec2 uv,float grass){vec3 source=sRGBTransferEOTF(texture2D(layer,uv)).rgb;return mix(source,source*rdoGrassGain+rdoGrassLift,grass);}\n${layerVaryings}\nvarying vec4 vRdoColor1;\nvarying vec2 vRdoUv;\n${shader.fragmentShader}`
              .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
                vec3 rdoControl = mix(texture2D(rdoLookup, vRdoUv).rgb, vRdoColor1.rgb, vRdoColor1.a);
                vec3 rdo01 = mix(rdoAlbedo(rdoLayer0,vRdoLayerUv0,rdoGrassLayers.x),rdoAlbedo(rdoLayer1,vRdoLayerUv1,rdoGrassLayers.y),1.0-rdoControl.r);
                vec3 rdo23 = mix(rdoAlbedo(rdoLayer2,vRdoLayerUv2,rdoGrassLayers.z),rdoAlbedo(rdoLayer3,vRdoLayerUv3,rdoGrassLayers.w),rdoControl.g);
                vec4 diffuseColor = vec4(max(mix(rdo01,rdo23,rdoControl.b),rdoTerrainMinimum),opacity);
              `)
              // The custom layer mix already supplies albedo. Multiplying the
              // standard GLTF map again darkens/tints it a second time.
              .replace('#include <map_fragment>','');
            if(authoredTerrain){
              // Own terrain uses two real albedos. Low-frequency variation breaks
              // repetition without changing imported building/source materials.
              shader.fragmentShader=`float rdoHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float rdoMacro(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(rdoHash(i),rdoHash(i+vec2(1.0,0.0)),f.x),mix(rdoHash(i+vec2(0.0,1.0)),rdoHash(i+vec2(1.0)),f.x),f.y);}
  ${shader.fragmentShader}`
                .replace(/vec3 rdo01 =[^;]+;/,`vec3 rdoSoil=rdoAlbedo(rdoLayer1,vRdoLayerUv1,0.0)*vec3(1.20,1.14,0.95)+vec3(0.035,0.028,0.017);
  vec3 rdo01=mix(rdoSoil,rdoAlbedo(rdoLayer0,vRdoLayerUv0,1.0),rdoControl.r);`)
                .replace(/vec3 rdo23 =[^;]+;/,'')
                .replace('mix(rdo01,rdo23,rdoControl.b)','rdo01*mix(0.94,1.06,rdoMacro(vRdoLayerUv0*0.09))')
                .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(0.94,0.98,rdoControl.r);');
            }
          };
          material.customProgramCacheKey = () => `rdo-terrain-four-layer-v7:${authoredTerrain}:${controlAttribute}:${uvSets.join(',')}`;
          material.userData.rdo_terrain_control_attribute=controlAttribute;
          material.userData.rdo_terrain_preview_ready = true;
          material.needsUpdate = true;
        } catch (error) {
          console.warn('Terrain texture failed to load, keeping default material:', error);
        }
      })());
    }
  });
  await Promise.all(pending);
}

const PLAYER_VISIBILITY_HEIGHT = 1;

/** Player positions are feet; occlusion protects the centre of the rendered marker. */
export function createOcclusionRay(cameraPosition: Vector3, playerPosition: Vector3): Raycaster {
  const direction = playerPosition.clone();
  direction.y += PLAYER_VISIBILITY_HEIGHT;
  direction.sub(cameraPosition);
  const distance = direction.length();
  return new Raycaster(cameraPosition, direction.normalize(), 0, distance);
}

export function applyPlacementTransform(instance: Group, placement: Pick<WorldPlacement, 'position' | 'rotation' | 'scale'>): void {
  instance.position.set(placement.position.x, placement.position.y, placement.position.z);
  // GLB and world both use the proper-rotation (game X, game Z, -game Y)
  // basis. A negative instance scale would reflect signs and facades.
  instance.rotation.set(placement.rotation.x, placement.rotation.y, placement.rotation.z, 'XYZ');
  instance.scale.set(placement.scale.x, placement.scale.y, placement.scale.z);
}

interface RuntimePoi {
  id: string;
  name: string;
  position: { x: number; y: number; z: number };
  radius: number;
  category: string;
  manifestRef?: string;
}

declare global {
  interface Window {
    __rdoPreview?: {
      teleport(position: { x: number; y: number; z: number }): void;
      driveTo(position: { x: number; y: number; z: number }, yaw?: number): void;
      setVehicleOccupancy(seats: readonly VehicleSeatRole[]): void;
      getVehicleState(): { driving: boolean; speed: number; yaw: number; position: {x:number;y:number;z:number}; escort?: { phase: string; walkers: number };
      occupancy: { seats: number; rear: number; overloaded: boolean; sag: number; sparks: { emitting: boolean; particles: number; intensity: number;
        sample?: { x: number; y: number; z: number; visible: boolean; color: string; size: number } } } };
      setReferenceCamera(position: { x: number; y: number; z: number }, target: { x: number; y: number; z: number }, visibleHeight?: number): void;
      waitForChunks(): Promise<void>;
      getState(): { frame: number; player: { x: number; y: number; z: number }; cameraType: string; context:{mode:string;buildingId?:string;floorId?:string};travelMode:string;speed:number;visibleSources:number;viewHeight: number; cameraPosition: {x:number;y:number;z:number}; moveTarget?: {x:number;y:number;z:number} };
      project(position: {x:number;y:number;z:number}): {x:number;y:number};
      getCollisionHit(): { asset: string; mesh: string } | undefined;
      getInteriorVisuals(): {room:string;models:string[];texturedMeshes:number;missing:string[]}[];
      getActorProbe(): {room:string;name:string;source:string;x:number;y:number;z:number;height:number;gesture?:string;
        service?:ReturnType<InteriorActors['getServiceState']>}[];
      getLoadedTransforms(): { asset: string; determinant: number }[];
      getAvatarState():CowboyAvatar['state'];
      getHotelTint(): { woman: boolean; man: boolean; womanAmount: number; manAmount: number };
      getPerformance(): {drawCalls:number;triangles:number;geometries:number;textures:number;programs:number};
      getSceneState(): { manifestUrl: string; placements: WorldPlacement[]; blockedReason?: string; blocked: boolean; boundary: typeof VALENTINE_BOUNDARY };
      sampleGround(x: number, z: number, referenceY?: number): number | undefined;
      getBuildingLayouts():typeof BUILDINGS.playable;
      getSupportSurfaces(x:number,z:number):ReturnType<TerrainGround['inspectSupport']>;
      probeClick(x:number,y:number):{point?:{x:number;y:number;z:number};message:string};
      inspectRenderRay(x:number,y:number):unknown[];
      probeMove(from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }): {
        allowed: boolean; position: { x: number; y: number; z: number }; reason?: string; hit?: { asset: string; mesh: string };
      };
      getRecoveryState(): {result?:RoadRecoveryResult;lastSafe?:RoadTarget;lastBlock?:unknown;recovering:boolean};
      loadPublishedVenue(buildingId: string, floorId: string): Promise<boolean>;
      getOcclusionState(): ReturnType<OcclusionController['getState']>;
    };
  }
}

async function loadPois(): Promise<RuntimePoi[]> {
  try {
    const response = await fetch('/runtime/valentine/pois.json');
    const payload: unknown = await response.json();
    return Array.isArray(payload) ? payload.filter((poi): poi is RuntimePoi => {
      if (!poi || typeof poi !== 'object') return false;
      const value = poi as Record<string, unknown>;
      const position = value.position as Record<string, unknown> | undefined;
      return typeof value.id === 'string' && typeof value.name === 'string' && typeof value.category === 'string'
        && typeof value.radius === 'number' && Number.isFinite(value.radius) && value.radius > 0
        && Boolean(position) && ['x', 'y', 'z'].every((axis) => typeof position?.[axis] === 'number' && Number.isFinite(position[axis] as number));
    }) : [];
  } catch (error) {
    console.error('Could not load Valentine POIs.', error);
    return [];
  }
}

async function loadMissingModelCount(): Promise<number> {
  try {
    const response = await fetch(sceneAssetUrl('missing-models.json'));
    if (!response.ok) return 0;
    const payload: unknown = await response.json();
    const models = payload && typeof payload === 'object' ? (payload as { missingModels?: unknown }).missingModels : undefined;
    return Array.isArray(models) ? models.length : 0;
  } catch { return 0; }
}

export interface ValentineRuntimeOptions {
  startPointId?: string;
  newGame?: boolean;
  isolatedSimulation?: boolean;
  sceneRevision?: DraftRevision | null;
  sceneChanges?: TownSceneChanges;
  inspection?: SceneInspectionOptions;
  devRoomPreview?: { registry: typeof BUILDINGS; position: Position };
  onAccountChanged?:()=>void;
  signal?: AbortSignal;
  isInputCaptured?: () => boolean;
  reducedMotion?: () => boolean;
  onInteractionMenu?: (menu: {readonly isOpen: boolean;close(): void}) => void;
  onRoadRecovery?: (actions:RoadRecoveryActions) => void;
}

export async function startValentineRuntime(root: HTMLElement, renderer: WebGLRenderer, options: ValentineRuntimeOptions = {}): Promise<() => void> {
  const roomPreview = import.meta.env.DEV ? options.devRoomPreview : undefined;
  const inspection = options.inspection;
  const isolatedSimulation = options.isolatedSimulation || Boolean(inspection) || Boolean(roomPreview);
  const [manifest, revisions] = await Promise.all([
    loadValentineManifest(sceneManifestUrl()),
    roomPreview ? Promise.resolve(new Map<string, DraftRevision>()) : PublishedVenueLoader.forSession(options.signal),
  ]);
  const sceneRevision = options.sceneRevision !== undefined ? options.sceneRevision : revisions.get(VALENTINE_SCENE_TARGET);
  const sceneChanges = options.sceneChanges ?? sceneRevision?.changes.scene;
  const appliedVenueRevisions = new Map<string, string>();
  const buildings = roomPreview?.registry ?? createBuildingRegistry(BUILDINGS.all.map(original => {
    let building = original;
    for (const target of VALENTINE_TARGETS) {
      const buildingId = target.buildingId === 'saloon' ? 'smithfields-saloon' : target.buildingId;
      const revision = revisions.get(target.id);
      if (!revision || !target.floorId || buildingId !== building.id) continue;
      try {
        const localDraft = exportDraftRevisionToLegacyRoomDraft(revision);
        const updated = applyRoomDraft(building, { ...localDraft, buildingId });
        createBuildingRegistry([updated]);
        building = updated;
        appliedVenueRevisions.set(`${buildingId}/${target.floorId}`, revision.id);
      } catch (error) {
        console.warn('Valentine venue revision could not be loaded.', target.id, error);
      }
    }
    return building;
  }));
  options.signal?.throwIfAborted();
  const [pois, missingModelCount, roadTargets] = await Promise.all([loadPois(), loadMissingModelCount(),
    fetch('/runtime/valentine/local-preview/ground-truth-traces.json').then(async response=>response.ok?parseSourceRoadTargets(await response.json()):[]).catch(()=>[]),
  ]);
  options.signal?.throwIfAborted();
  const scene = new Scene();
  renderer.toneMapping = ACESFilmicToneMapping;
  const daylight=levelDesign.daylight;
  renderer.toneMappingExposure = daylight.exposure;
  scene.background = new Color(daylight.sky);
  // This bounded 2.5D town uses clear overview framing; distance haze would
  // wash out the map as the orthographic camera backs away at wide zoom.
  scene.fog = null;
  const skyLight=new HemisphereLight(daylight.hemisphereSky, daylight.hemisphereGround, daylight.hemisphereIntensity);
  scene.add(skyLight);
  const sunlight = new DirectionalLight(daylight.sun, daylight.sunIntensity);
  sunlight.position.set(40, 55, 25);
  const fillLight = new DirectionalLight(daylight.fill, daylight.fillIntensity);
  fillLight.position.set(-25, 30, -20);
  scene.add(fillLight);
  scene.add(sunlight);

  const startPoint = findValentineStartPoint(options.startPointId) ?? DEFAULT_VALENTINE_START_POINT;
  const spawn = roomPreview?.position ?? selectSpawnPosition(manifest, startPoint.position);
  const collision = new VisibleMeshCollision();
  const ground = new TerrainGround();
  const ownership=createAuthoredCollisionOwnership(buildings.playable.flatMap(b=>b.floors.map(f=>f.layout)));
  collision.setAuthoredSourceMask(ownership.coversTransition);ground.setAuthoredSourceMask(ownership.coversSupport);
  const boundary = createPlayableBoundary(VALENTINE_BOUNDARY.polygon, VALENTINE_BOUNDARY.playerRadiusMetres);
  const traversal = new SourceTraversal(ground, collision, boundary);
  const authoredRooms = new Map(buildings.playable.flatMap(building=>building.floors.map(floor=>[
    `${building.id}/${floor.id}`,{...createAuthoredRoom(floor.layout),floorY:floor.layout.floorY,x:floor.layout.x,z:floor.layout.z,key:`${building.id}/${floor.id}`},
  ] as const)));
  const cinemaSurface=authoredRooms.get('val-07-magiclantern-ext/ground')?.interior.getObjectByName('woven-projection-cloth');

  const roomsForPlacement=(id:string)=>{
    const building=buildings.byPlacement.get(id);
    // Supporting shell/detail aliases share collision ownership but must not
    // register the same authored floor twice while separate chunks stream.
    return building?.sourcePlacementIds[0]===id ? building.floors.flatMap(floor=>{
      const room=authoredRooms.get(`${building.id}/${floor.id}`);return room?[room]:[];
    }):[];
  };
  const presentation=new InteriorPresentation();
  const spatial=new SpatialContextResolver(buildings.playable,(_building,floor,position)=>{
    const c=floor.layout,candidate=toWorld(c,{x:c.doorX,y:position.y,z:c.front+c.frontDirection*.3});
    return traversal.resolve(position,candidate);
  });
  const movementMode=new MovementMode();
  let pathMode:TravelMode='walk',travelMode:TravelMode|'stopped'='walk';
  let player: PlayerController | undefined;
  let blockedReason: 'terrain' | 'obstacle' | 'boundary' | undefined;
  let disposed=false,recovering=false;
  let recoveryResult:RoadRecoveryResult|undefined;
  let lastBlock: {reason?:string;from:{x:number;y:number;z:number};attempt:{x:number;y:number;z:number};hit?:{asset:string;mesh:string}}|undefined;
  const canOccupy = (position: { x: number; y: number; z: number }): boolean => {
    if (!player) return false;
    const allowed = traversal.resolve(player.position, position);
    if (!allowed && blockedReason !== 'terrain') blockedReason = traversal.blockedReason;
    if(!allowed) lastBlock={reason:traversal.blockedReason,from:{...player.position},attempt:{...position},hit:collision.lastHit?{...collision.lastHit}:undefined};
    return allowed;
  };
  player = new PlayerController(spawn, 6, canOccupy,position=>{
    const restricted=spatial.restrictsRunning(position);
    if(restricted)pathMode='walk';
    travelMode=movementMode.resolve(restricted,false,movePath.target?pathMode:undefined);
    return restricted?levelDesign.access.restrictedSpeedScale:travelMode==='run'?1.5:1;
  });
  const avatar=new CowboyAvatar(async url => {
    const gltf = await new GLTFLoader().loadAsync(url);
    if (inspection) avatar.root.userData.sceneInspection.clips = gltf.animations.map(clip => clip.name);
    return gltf.scene;
  });
  if (inspection) avatar.root.userData.sceneInspection = {
    id: avatar.root.name, name: 'Spieler-Cowboy', assetUrl: COWBOY_ASSET,
    provenance: avatar.root.userData.provenance,
  };
  avatar.setPosition(spawn);scene.add(avatar.root);
  void avatar.ready.then(()=>{if(!avatar.state.disposed)root.dataset.playerAvatar=avatar.state.sourceLoaded?'cowboy-01':'cowboy-fallback';});
  const cameraController = new OrthographicFollowCamera(Math.max(root.clientWidth, 1) / Math.max(root.clientHeight, 1));
  cameraController.enableSmoothing(!options.reducedMotion?.());
  const cameraClearance = (from: Vector3, to: Vector3) => collision.cameraClearance(from, to);
  const loader = new GLTFLoader();
  const textureLoader = new TextureLoader();
  const assets = new ModelAssetCache(async (asset) => {
    const gltf = await loader.loadAsync(sceneAssetUrl(asset));
    if (asset === BARTENDER_ASSET) prepareBartenderSkin(gltf.scene);
    if (asset === SHERIFF_ASSET) prepareSheriffSkin(gltf.scene);
    prepareDrawableMaterialPreview(gltf.scene);
    await prepareSourceAppearance(gltf.scene,{asset,loadTexture:url=>textureLoader.loadAsync(url)});
    await prepareTerrainFourLayerPreview(gltf.scene, (url) => textureLoader.loadAsync(url));
    selectHighestDrawableLod(gltf.scene);
    return { scene: gltf.scene, animations: gltf.animations ?? [] };
  });
  const occluders: Group[] = [];
  const world = new WorldChunkManager(manifest, async (placement: WorldPlacement) => {
    if (options.signal?.aborted) return {dispose() {}};
    if (!isRenderablePlacement(placement)) return { dispose() {} };
    let lease;
    try {
      lease = await assets.acquire(placement.asset);
    } catch (error) {
      const isCritical = placement.layer === 'terrain';
      if (isCritical) {
        throw error;
      }
      console.warn(`Non-critical prop failed to load (${placement.id}: ${placement.asset}):`, error);
      return { dispose() {} };
    }
    if (options.signal?.aborted) {lease.dispose();return {dispose() {}};}
    const instance = lease.instance;
    if (inspection) instance.userData.sceneInspection = {
      id: placement.id, name: placement.asset, assetUrl: sceneAssetUrl(placement.asset),
      provenance: placement.tags?.find(tag => tag.startsWith('source:')), clips: lease.animations.map(clip => clip.name),
    };
    prepareSourceRaycasts(instance);
    instance.userData.sourceAsset = placement.asset;
    instance.userData.placementId = placement.id;
    applyPlacementTransform(instance, placement);
    if (placement.layer === 'terrain') disableTerrainVertexColorMultiplication(instance);
    scene.add(instance);
    const roles = placementRoles(placement, Boolean(buildings.byPlacement.get(placement.id)?.floors.length));
    const placementRooms=roomsForPlacement(placement.id);
    for(const authoredRoom of placementRooms) {
      scene.add(authoredRoom.support,authoredRoom.interior); ground.add(authoredRoom.support,'structure'); collision.add(authoredRoom.walls);
      presentation.registerRoom(authoredRoom.key,authoredRoom);
      // Interior furniture can obstruct the player just like an exterior wall.
      // Floor/support remains separate so the walking surface never fades.
      occluders.push(authoredRoom.interior);
    }
    if (roles.occluder) occluders.push(instance);
    instance.updateWorldMatrix(true, true);
    if (roles.support) ground.add(instance, placement.layer === 'terrain' ? 'terrain' : 'structure');
    if (roles.obstacle) collision.add(instance);
    // Retain source provenance/loading and the shared room owner while showing
    // an explicitly authored replacement shell. Never restore the broken shell.
    if(placement.tags?.some(tag=>tag==='render:authored-replaced'||tag==='render:physics-only'))instance.visible=false;
    presentation.trackSource(instance);
    return { dispose: () => {
      presentation.untrackSource(instance);scene.remove(instance);
      const index = occluders.indexOf(instance);
      if (index >= 0) occluders.splice(index, 1);
      collision.remove(instance);
      ground.remove(instance);
      for(const authoredRoom of placementRooms) {const i=occluders.indexOf(authoredRoom.interior);if(i>=0)occluders.splice(i,1);presentation.unregisterRoom(authoredRoom.key);scene.remove(authoredRoom.support,authoredRoom.interior);ground.remove(authoredRoom.support);collision.remove(authoredRoom.walls);}
      lease.dispose();
    } };
  });
  const appearanceLeases:Awaited<ReturnType<typeof installRoomAppearance>>[]=[];
  const releaseAppearances=()=>{appearanceLeases.splice(0).forEach(lease=>lease.dispose());};
  const cancelStartup=(): void=> {try {world.dispose();}catch(error){console.error('Could not cancel source startup.',error);}};
  options.signal?.addEventListener('abort',cancelStartup,{once:true});
  try {
    for(const building of buildings.playable)for(const floor of building.floors){
      const appearance=floor.layout.appearance,room=authoredRooms.get(`${building.id}/${floor.id}`);if(!appearance || !room)continue;
      const lease=await installRoomAppearance(room,appearance,url=>assets.acquire(url),url=>textureLoader.loadAsync(sceneAssetUrl(url)));
      appearanceLeases.push(lease);if(lease.missing.length)console.warn('Interior source visuals missing; keeping fallback.',lease.missing);
    }
    options.signal?.throwIfAborted();
    await world.update(player.position.x, player.position.z);
  }
  catch(error) {world.dispose();releaseAppearances();authoredRooms.forEach(room=>room.dispose());avatar.dispose();throw error;}
  finally { options.signal?.removeEventListener('abort',cancelStartup); }
  const startPosition = roomPreview?.position ?? validateRoadSurface(startPoint.position, ground, collision, boundary);
  if (options.signal?.aborted || !startPosition) {
    world.dispose();releaseAppearances();authoredRooms.forEach(room=>room.dispose());avatar.dispose();
    if(options.signal?.aborted) options.signal.throwIfAborted();
    throw new Error(`„${startPoint.label}“ ist zurzeit nicht begehbar. Bitte wähle einen anderen Startpunkt.`);
  }
  player.position.y = startPosition.y;
  avatar.setPosition(player.position);

  spatial.reset(player.position);presentation.apply(spatial.current,player.position);
  ground.setPickFilter(group=>group.visible);
  const releaseNativeContext=bindNativeContextGuard(root);
  const menu = new FallbackMenu();
  const darts = new MinigameHost(root,MINIGAMES,message=>menu.open(message));

  const hud = inspection ? undefined : new Hud(root);
  const artworkStore = new ArtworkStore();
  const artwork = (['smithfields-saloon/ground', 'hotel/ground', 'hotel/upper'] as const).map(room =>
    bindSaloonArtwork(authoredRooms.get(room)?.interior, artworkStore));
  const venues=new VenueActivities(root,()=>{options.onAccountChanged?.();hud?.setWallet(WalletService.getSyncBalance());},()=>{darts.close();menu.close();},artworkStore);

  const atmModel = authoredRooms.get('hotel/ground')?.interior.getObjectByName('hotel-atm');
  const hotelAtm = !inspection && atmModel instanceof Group ? new HotelAtm(root, atmModel, () => {
    options.onAccountChanged?.();
    hud?.setWallet(WalletService.getSyncBalance());
  }) : undefined;
  venues.hotelAtm = hotelAtm;
  const gunsmithFallback = authoredRooms.get('gunsmith/ground')?.interior.getObjectByName('gunsmith-npc');
  const gunsmith = gunsmithFallback ? new GunsmithActor(gunsmithFallback, assets) : undefined;
  venues.onGunsmithPurchase = () => gunsmith?.passGoods();
  hud?.setWallet(WalletService.getSyncBalance());
  const minimap = new Minimap();
  const interiorActors = new InteriorActors();
  const flirtShot = new SaloonFlirtShot();
  venues.onBartenderHonk = () => flirtShot.requestHonk();
  venues.onBartenderDuel = () => {
    if (venues.flirtLocation !== 'smithfields-saloon') return;
    const action = buildings.byId.get('smithfields-saloon')?.actions.find(item => item.id === 'wettsaufen');
    if (!action?.gameId || !action.variantId) return;
    venues.close(false);
    void darts.open(action.gameId, action.variantId, {buildingId:'smithfields-saloon',floorId:'ground',actionId:'bartender-duel'});
  };
  const visitorRoom = (buildingId: string, floorId: string) => {
    const room = authoredRooms.get(`${buildingId}/${floorId}`);
    const layout = buildings.byId.get(buildingId)?.floors.find(floor => floor.id === floorId)?.layout;
    return room && layout ? { interior: room.interior, layout } : undefined;
  };
  const sheriffOffice = visitorRoom('val-03-jail-ext', 'ground');
  const hotelLobby = visitorRoom('hotel', 'ground');
  const lobbySeating = new LobbySeating();
  const coffeeProp = hotelLobby?.interior.getObjectByName('hotel-coffee-bong');
  const coffeeUse = coffeeProp instanceof Group ? new HotelCoffeeUse(coffeeProp) : undefined;
  const coffeeTarget = new Vector3();
  const coffeeDirection = new Vector3();
  const hearthFire = hotelLobby?.interior.getObjectByName('hotel-firelight');
  const hearthLight = hotelLobby?.interior.getObjectByName('hotel-hearth-light');
  const isLobbySeat = (kind?: string) => kind === 'hotel_sofa' || kind === 'hotel_armchair';
  const isHotelSeat = (kind?: string) => isLobbySeat(kind) || kind === 'hotel_upper_chair' || kind === 'hotel_toilet';
  const television = authoredRooms.get('hotel/upper')?.interior.getObjectByName('hotel-tv-broadcast');
  const lobbySeatLabel = (kind?: string, label?: string): string | undefined => {
    if (kind === 'hotel_tv') return television?.visible ? 'Fernseher ausschalten' : 'Fernseher einschalten';
    if (isHotelSeat(kind) && lobbySeating.active) return 'Aufstehen';
    if (kind !== 'hotel_sofa' || !hotelLobby) return label;
    const actor = interiorActors.visitor('hotel_guest');
    if (actor?.parent !== hotelLobby.interior) return label;
    const posture = actor.userData.actorGesture;
    return posture === 'sitting' || posture === 'smoking' || posture === 'drinking' ? 'Danebensetzen' : label;
  };
  if (sheriffOffice) interiorActors.bindVisitor('sheriff', sheriffOffice);
  const sheriffChair = authoredRooms.get('val-03-jail-ext/ground')?.walls.getObjectByName('office-chair');
  const blocksSheriffWalk = (from: Vector3, to: Vector3) =>
    collision.blocksTransition(from, to, sheriffChair instanceof Mesh ? sheriffChair : undefined);
  const hotelUpper = visitorRoom('hotel', 'upper');
  if (hotelLobby) interiorActors.bindVisitor('hotel_guest', hotelLobby, hotelUpper);
  const hotelGuest = interiorActors.visitorMotion('hotel_guest');
  const hotelClerk = hotelLobby?.interior.getObjectByName('original-hotelier-clerk-npc')
    ?? hotelLobby?.interior.getObjectByName('hotelier-clerk-npc');
  const saloonRoom = visitorRoom('smithfields-saloon', 'ground');
  const bedMarks = hotelUpper && hotelBedMarks(hotelUpper.layout);
  let walkPlayer: ((target: Position, via?: Position[]) => boolean) | undefined;
  const hotel = new HotelScene(root, hotelGuest, hotelLobby?.interior, scene,
    position => {
      for (const room of [hotelUpper, hotelLobby, saloonRoom]) {
        if (room?.interior.visible && Math.abs(position.y - room.layout.floorY) < 1.85
          && containsRoomPoint(room.layout, toRoom(room.layout, position))) return room.interior;
      }
    }, (from, to) => {
      const candidate = { ...to };
      return traversal.resolve(from, candidate) ? candidate.y : undefined;
    }, hotelClerk instanceof Group ? hotelClerk : undefined,
    () => { options.onAccountChanged?.(); hud?.setWallet(WalletService.getSyncBalance()); },
    avatar.root, (target, via) => walkPlayer?.(target, via) ?? false, hotelUpper?.interior);
  const occlusion = new OcclusionController(occluders);
  const shoulderSightline = new Raycaster();
  const shoulderSightTarget = new Vector3();
  const shoulderSightProjection = new Vector3();
  const shoulderSightScreen = new Vector2();
  const shedRoom = authoredRooms.get('doctor-yard-map-shed/ground');
  const shedLayout = buildings.byId.get('doctor-yard-map-shed')?.floors.find(floor => floor.id === 'ground')?.layout;
  let shedGarageDoor: ShedRollerDoor | undefined;
  if (shedRoom) {
    // The barn interior stays visible from outside so the parked barn-find can be
    // seen through the opening; it hides together with the room once far away.
    shedRoom.interior.userData.exteriorVisible = true;
    shedRoom.support.userData.exteriorVisible = true;
    if (shedLayout) {
      // A real roll-up shutter instead of two swinging leaves: the curtain coils
      // into a drum above the lintel and therefore frees the whole opening.
      shedGarageDoor = new ShedRollerDoor({
        width: shedLayout.doorWidth,
        height: 2.4,
        frontLocalZ: shedLayout.depth / 2,
        floorY: shedLayout.floorY,
        roomX: shedLayout.x,
        roomZ: shedLayout.z,
        roomYaw: shedLayout.yaw ?? 0,
      });
      shedRoom.interior.add(shedGarageDoor.group);
      scene.add(shedGarageDoor.collider);
      collision.add(shedGarageDoor.collider);
    }
  }

  let isGarageDoorOpen = false;
  const toggleGarageDoor = (): boolean => {
    isGarageDoorOpen = !isGarageDoorOpen;
    if (shedGarageDoor) {
      shedGarageDoor.setOpen(isGarageDoorOpen);
      // Walk collision keeps a cached bounds snapshot per group, so the door
      // collider is registered/removed instead of being moved out of the way.
      if (isGarageDoorOpen) collision.remove(shedGarageDoor.collider);
      else collision.add(shedGarageDoor.collider);
    }
    void venues.mazdaVehicle.audio.playGarageDoor(isGarageDoorOpen);
    venues.mazdaVehicle.setGarageDoorOpen(isGarageDoorOpen);
    occlusion.setPlacementOpaque('authored:map-building:doctor-yard-map-shed', !isGarageDoorOpen);
    return true;
  };

  const parkedMazdaCollider = shedRoom?.walls.getObjectByName('mazda-car-dummy');
  const mazdaController = new MazdaVehicleController({
    blocksMotion: (from, to) => collision.blocksTransition(from, to,
      parkedMazdaCollider instanceof Mesh ? parkedMazdaCollider : undefined),
    scene,
    ground,
    audio: venues.mazdaVehicle.audio,
    player,
    avatar,
    root,
    onExit: () => {
      cameraController.snapView();
    },
    onHealPlayer: () => {
      options.onAccountChanged?.();
    }
  });

  if (shedRoom) {
    const carMesh =
      shedRoom.interior.getObjectByName('original-mazda-car-dummy') ??
      shedRoom.interior.getObjectByName('mazda-car-dummy');
    if (carMesh instanceof Group) {
      mazdaController.setCarMesh(carMesh);
    }
  }

  // Escort stops are authored per building and stay hidden until the barn-find is
  // parked still in front of them; they are never listed in a menu.
  const escortStops: EscortStopDefinition[] = buildings.playable
    .filter(building => building.vehicleEscort)
    .map(building => {
      const escortStop = building.vehicleEscort!;
      return {
        id: building.id,
        invite: escortStop.invite,
        stop: escortStop.stop,
        radius: escortStop.radius,
        exit: escortStop.exit,
        curb: escortStop.curb,
        honks: escortStop.honks,
        privateDurationMs: escortStop.privateDurationMs,
        guests: escortStop.guests
      } satisfies EscortStopDefinition;
    });
  const escort = new VehicleEscortService({
    scene,
    ground,
    stops: escortStops,
    getCar: () => mazdaController.carObject,
    onHonk: () => venues.mazdaVehicle.audio.playHorn(),
    onCensor: durationMs => ScreenEffects.applyCensorshipPixelEffect(durationMs),
    onCompleted: () => { options.onAccountChanged?.(); },
    // Boarding ladies take their authored places, so the barn-find knows how many
    // of its five seats are taken (and when the rear bench is full).
    onSeatsChanged: guests => {
      mazdaController.setOccupancy([mazdaController.currentSeat, ...guests.map(guest => guest.seat)]);
    }
  });
  mazdaController.setEscort(escort);

  venues.onGarageToggle = toggleGarageDoor;
  venues.onDriveVehicle = (role) => {
    // Both shed fixtures enter the real cockpit; the seat only shifts the camera.
    mazdaController.enterVehicle(role);
    return true;
  };

  venues.mazdaVehicle.setGarageDoorListener((isOpen) => {
    occlusion.setPlacementOpaque('authored:map-building:doctor-yard-map-shed', !isOpen);
  });

  // Authentic 3D hitched horses around Valentine hitching posts
  const hitchedHorsesList = mapCompletion.decorativeWorldObjects.animals.hitchedHorses;
  const horseFolders = ['horse-01', 'horse-02', 'horse-03', 'horse-04', 'horse-05'];
  const horseMeshes: Group[] = [];
  if (typeof window !== 'undefined') {
    hitchedHorsesList.forEach((h, idx) => {
      const folder = horseFolders[idx % horseFolders.length];
      const url = `/runtime/player-models/horses/${folder}/model.glb`;
      loader.load(url, (gltf) => {
        if (disposed || options.signal?.aborted) { disposeObjectResources(gltf.scene); return; }
        // Imported horse models keep a centred origin (~5 m raw height), so
        // ground them first; otherwise they sink about half their body into the terrain.
        const horse = groundAndScaleModel(gltf.scene, 2.05);
        horse.rotation.y = h.yaw + Math.PI / 2;
        // A hitched horse stands beside the rail, not straddling it.
        const offsetX = Math.sin(horse.rotation.y) * 0.75;
        const offsetZ = Math.cos(horse.rotation.y) * 0.75;
        const hx = h.position.x + offsetX;
        const hz = h.position.z + offsetZ;
        // Probe from the town floor upwards so boardwalk/deck surfaces count, then
        // drop the model until its own bounding box touches that surface.
        const terrain = ground.heightAt(hx, hz) ?? 118;
        const hy = ground.heightAt(hx, hz, terrain + 0.8) ?? terrain;
        horse.position.set(hx, hy, hz);
        horse.userData.keepOpaque = true;
        if (inspection) horse.userData.sceneInspection = {
          id: h.id, name: h.coat, assetUrl: url, state: 'hitched',
          clips: gltf.animations.map(clip => clip.name), provenance: 'authored-gameplay',
        };
        horse.updateMatrixWorld(true);
        const horseBounds = new Box3().setFromObject(horse);
        if (Number.isFinite(horseBounds.min.y)) horse.position.y += hy - horseBounds.min.y;
        scene.add(horse);
        horseMeshes.push(horse);
      });
    });
  }

  const townSimulation = new TownSimulationManager(undefined, { isolated: true });
  const simulationControls = {
    damageBuilding: (id: string, amount: number) => townSimulation.damageBuilding(id, amount),
    reset: () => townSimulation.resetToNewGame(),
    dispatchWagon: () => townSimulation.dispatchWagon(),
  };
  const townSimBridge = new TownSimulationVisualBridge({
    scene,
    ground,
    signal: options.signal,
    simManager: townSimulation,
    changes: sceneChanges,
    canMove: (from, to) => Boolean(traversal.resolve(from, to)),
    onDiagnostics: inspection?.onDiagnostics,
  });
  const indoorPlacements=new Set(buildings.playable.flatMap(b=>b.sourcePlacementIds));
  const activeHints=()=>resolveProximityHints(spatial.current,player.position,(from,to)=>!collision.blocksTransition(from,to),action=>{
    if (action.id === 'hotel-guest-lady' && interiorActors.visitor('hotel_guest')) return false;
    if(isHotelSeat(action.kind) || action.kind === 'hotel_tv' && television || venues.supports(action.kind))return true;
    try{MINIGAMES.resolve(action.gameId!,action.variantId!);return true;}catch{return false;}
  });
  const nearbyActions=()=>{
    const context=spatial.current, building=context.building;
    if(context.mode!=='indoor'||!building)return [];
    const hints=activeHints().filter(h=>h.kind==='action').sort((a,b)=>Math.hypot(player.position.x-a.position.x,player.position.z-a.position.z)-Math.hypot(player.position.x-b.position.x,player.position.z-b.position.z));
    return hints.flatMap(hint => {
      const action = building.actions.find(action => action.id === hint.actionId);
      return action ? [{ hint, action, building }] : [];
    });
  };
  const nearbyAction = () => nearbyActions()[0];
  const nearbyPoi = (): RuntimePoi | undefined => {
    const context=spatial.current;
    if(context.mode==='indoor'){const current=nearbyAction();return current?{id:'authored-'+current.building.id+'-'+current.action.id,name:lobbySeatLabel(current.action.kind,current.action.label)??current.action.id,
      category:'building-action',position:current.hint.position,radius:current.action.radius!}:undefined;}
    const reading = (mapCompletion as { cemeteryReading?: RuntimePoi }).cemeteryReading;
    if (!reading) return pois.filter(p=>isOutdoorPoi(p,indoorPlacements)).find((poi)=>Math.hypot(player.position.x-poi.position.x,player.position.z-poi.position.z)<=poi.radius);
    const atReading = Math.hypot(player.position.x - reading.position.x, player.position.z - reading.position.z) <= reading.radius
      && Math.abs(player.position.y - reading.position.y) <= 0.6;
    if (atReading && !collision.blocksTransition(player.position, reading.position)) return reading;
    return pois.filter(p=>isOutdoorPoi(p,indoorPlacements)).find((poi)=>Math.hypot(player.position.x-poi.position.x,player.position.z-poi.position.z)<=poi.radius);
  };
  const movePath=new WaypointMovement();
  walkPlayer = (target: Position, via: Position[] = []) => {
    const route = findHotelWalk(player.position, target, via,
      (from, to) => Boolean(traversal.resolve(from, { ...to })) && !collision.blocksTransition(from, to));
    if (!route?.length) return false;
    pathMode = 'walk';
    movementMode.cancel();
    pressed.clear();
    movePath.start(route);
    return true;
  };
  const sitInHotel = (layout: RoomLayout, id: string, stand: Position, offset?: { x: number; y: number; z: number; yaw?: number }) => {
    const destination = toWorld(layout, stand);
    const alreadyThere = Math.hypot(player.position.x - destination.x, player.position.z - destination.z) < .25;
    return (alreadyThere || walkPlayer?.(destination)) && lobbySeating.start(layout, id, stand, offset);
  };
  venues.onHotelUpperSeat = (kind, seat) => {
    if (!hotelUpper || hotel.active || !Number.isInteger(seat) || seat < 0 || seat > 5) return false;
    const action = nearbyActions().find(item => item.action.kind === kind)?.action;
    if (!action?.interactionPosition) return false;
    const stand = { ...action.interactionPosition };
    if (kind === 'hotel_upper_sofa') {
      const x = (seat - 2.5) * (3.55 - .34) / 6;
      stand.x -= x;
      return Boolean(sitInHotel(hotelUpper.layout, 'hotel-upper-sofa', stand, { x, y: .11, z: .063 }));
    }
    const angle = seat * Math.PI / 3;
    const x = Math.cos(angle) * .83, z = Math.sin(angle) * .64;
    return Boolean(sitInHotel(hotelUpper.layout, 'hotel-whirlpool', stand, { x, y: .035, z, yaw: Math.atan2(-x, -z) }));
  };
  const canOfferHotelCoffee = () => {
    const actor = interiorActors.visitor('hotel_guest');
    if (!actor || actor.parent !== hotelLobby?.interior || hotel.controlsGuest) return false;
    const posture = actor.userData.actorGesture;
    if (!['sitting', 'drinking', 'smoking', 'standing', 'flirting'].includes(posture)) return false;
    const position = actor.getWorldPosition(coffeeTarget);
    return Math.hypot(position.x - player.position.x, position.z - player.position.z) < 2.45
      && Math.abs(position.y - player.position.y) < .4;
  };
  if (coffeeUse) {
    venues.canOfferHotelCoffee = canOfferHotelCoffee;
    venues.onHotelCoffeeUse = actor => !hotel.active
      && nearbyActions().some(item => item.action.kind === 'hotel_coffee')
      && (actor === 'player' || canOfferHotelCoffee()) && coffeeUse.begin(actor);
  }
  const startHotel = (action: HotelAction): boolean => {
    if (!hotelGuest || !hotelLobby || !hotelUpper || !bedMarks || hotel.controlsGuest) return false;
    const context = spatial.current;
    if (context.mode !== 'indoor' || context.building?.id !== 'hotel'
      || context.floor?.id !== (action === 'bed' ? 'upper' : 'ground')) return false;
    if (action === 'bed' && nearbyConversation()?.kind !== 'hotel_bed') return false;
    if (action === 'robbery' && (!hotel.canRob || !(hotelClerk instanceof Group))) return false;
    const from = player.position;
    const lobby = hotelLobby.layout;
    const reachable = (a: Position, b: Position) =>
      traversal.resolve(a, { ...b }) && !collision.blocksTransition(a, b);
    const walk = (a: Position, b: Position, via: Position[] = []) => findHotelWalk(a, b, via, reachable);
    const landmark = (x: number, z: number) => toWorld(lobby, { x, y: lobby.floorY, z });
    const lobbyAisle = [landmark(lobby.x + .55, -764.9), landmark(lobby.x + .6, -770.3),
      landmark(lobby.x + .6, -775.45), landmark(lobby.doorX, -775.62)];
    let destination = bedMarks.foot;
    let route: Position[] | undefined;
    if (action === 'bed') {
      route = walk(from, destination, [bedMarks.corner]);
    } else if (action === 'room') {
      const stairs = lobby.stairs?.find(stair => stair.toFloorId === 'upper');
      const ascent = hotelGuest.hotelApproach;
      if (!stairs || ascent.length < 5) return false;
      const foot = toWorld(lobby, stairs.from), top = toWorld(lobby, stairs.to);
      const toStair = walk(from, foot, [...lobbyAisle, ...ascent.filter(p => p.y === lobby.floorY)]);
      const upstairs = walk(top, destination, [...ascent.filter(p => p.y === hotelUpper.layout.floorY),
        bedMarks.corner]);
      if (toStair && upstairs && traversal.resolve(foot, { ...top })) route = [...toStair, top, ...upstairs];
    } else if (action === 'robbery') {
      const desk = lobby.fixtures?.find(fixture => fixture.id === 'reception-desk');
      if (!desk) return false;
      destination = landmark(desk.position.x + desk.size.x / 2 + .83, desk.position.z);
      route = walk(from, destination, lobbyAisle);
    } else {
      if (!saloonRoom) return false;
      const threshold = lobby.porch?.stairs.find(stair => stair.role === 'threshold');
      const west = lobby.porch?.stairs.find(stair => stair.id === 'lower-west');
      if (!threshold || !west) return false;
      const exit = [...[threshold.to, threshold.from, west.to, west.from].map(p => toWorld(lobby, p))];
      const toDoor = walk(from, exit[0], lobbyAisle);
      const street = exit.at(-1)!;
      const bar = saloonRoom.layout.fixtures?.find(fixture => fixture.id === 'bar-counter');
      if (!toDoor || !bar) return false;
      const streetCandidates = [
        street, { x: -325.7, z: -787 }, { x: -321, z: -789 }, { x: -317.5, z: -790.5 },
        { x: -315, z: -792 }, { x: -313, z: -789.5 }, { x: -310, z: -791 },
        { x: -307.2, z: -791 }, { x: -329, z: -784.5 },
      ].flatMap(p => {
        const y = ground.heightAt(p.x, p.z, street.y);
        return y === undefined ? [] : [{ ...p, y }];
      });
      const saloon = saloonRoom.layout;
      const entry = planEntryRoute(saloon, streetCandidates.at(-1) ?? street,
        (x, z, y) => ground.heightAt(x, z, y), () => true);
      if (!entry) return false;
      const across = walk(street, entry[0], streetCandidates);
      const inside = entry.at(-1)!;
      destination = toWorld(saloon, { x: bar.position.x + bar.size.x / 2 + 1.25,
        y: saloon.floorY, z: bar.position.z });
      const toBar = walk(inside, destination, [-802, -806, -809].map(z =>
        toWorld(saloon, { x: -310.35, y: saloon.floorY, z })));
      const transition = [...exit, ...entry];
      if (!across || !toBar
        || exit.slice(1).some((p, i) => !traversal.resolve(exit[i], { ...p }))
        || entry.slice(1).some((p, i) => !traversal.resolve(entry[i], { ...p }))) return false;
      route = [...toDoor, ...transition.slice(1, exit.length), ...across, ...entry.slice(1), ...toBar];
    }
    if (!route?.length || !hotel.start(action, {
      destination, clerk: hotelClerk instanceof Group ? hotelClerk : undefined,
      seat: action === 'room' || action === 'bed' ? bedMarks.seat : undefined,
      seatDoggy: bedMarks.seatDoggy,
      mattress: bedMarks.mattress,
      garments: bedMarks.garments, skirtDrop: bedMarks.skirtDrop, notes: bedMarks.notes,
      leave: bedMarks.leave, leaveVia: [bedMarks.corner],
    })) return false;
    pathMode = 'walk';
    movementMode.cancel(); pressed.clear();
    movePath.start(route);
    return true;
  };
  venues.onHotelScene = startHotel;
  options.onInteractionMenu?.({
    get isOpen() { return Boolean(coffeeUse?.active) || lobbySeating.active || hotel.active || menu.isOpen || darts.isOpen || venues.isOpen; },
    close() {
      coffeeUse?.cancel();
      if (lobbySeating.active) {
        lobbySeating.stand();
        movePath.target = undefined;
      }
      if (hotel.cancel()) movePath.target = undefined;
      menu.close();
      darts.close();
      venues.close(false);
    },
  });
  const openPoi = (actionId?: string, conversation?: 'sheriff' | 'hotel_guest' | 'hotel_bed' | 'bartender_flirt'): void => {
    if (isolatedSimulation && inspection) return;
    movePath.target=undefined;pressed.clear();movementMode.cancel();gestures?.cancel();
    if (coffeeUse?.active) return;
    if (lobbySeating.active) {
      lobbySeating.stand();
      return;
    }
    if (conversation === 'bartender_flirt') {
      const actor = nearbyConversation()?.actor;
      if (!(actor instanceof Group)) return;
      flirtShot.start(actor);
      venues.open(conversation);
      return;
    }
    if (conversation === 'hotel_bed') { startHotel('bed'); return; }
    if (conversation) { venues.open(conversation); return; }
    const poi=nearbyPoi();
    if(poi?.category==='building-action'){const current=actionId?nearbyActions().find(item=>item.action.id===actionId):nearbyAction();if(!current)return;const {action,building}=current;
      if (action.kind === 'hotel_tv' && television) {
        television.visible = !television.visible;
        return;
      }
      if (isHotelSeat(action.kind) && action.interactionPosition) {
        const layout = isLobbySeat(action.kind) ? hotelLobby?.layout : hotelUpper?.layout;
        const id = action.kind === 'hotel_sofa' ? 'lobby-sofa'
          : action.kind === 'hotel_armchair' ? 'lobby-armchair'
          : action.kind === 'hotel_toilet' ? 'hotel-toilet' : 'room-armchair';
        if (layout && sitInHotel(layout, id, action.interactionPosition)) return;
        menu.open('Der Platz ist von hier gerade nicht erreichbar.');
        return;
      }
      if(venues.supports(action.kind))venues.open(action.kind,action.artworkSlot,building.id);else void darts.open(action.gameId!,action.variantId!,{buildingId:building.id,floorId:action.floorId!,actionId:action.id});}
    else if(poi) {
      if(venues.supports(poi.category))venues.open(poi.category);
      else if(poi.category==='archery') void darts.open('archery','target-practice',{buildingId:'valentine-outdoors',floorId:'ground',actionId:poi.id});
      else menu.open(`Interaktion für „${poi.name}“ ist noch nicht verfügbar.`);
    }
  };
  const interactions = new InteractionRuntime({
    isExitPriority: () => spatial.current.mode === 'indoor' && activeHints().some(hint => hint.kind === 'exit'),
    onExit: () => startInteriorExit(),
    getActivePoi: () => {
      const poi = nearbyPoi();
      const conversation = nearbyConversation();
      const actionKind = nearbyAction()?.action.kind;
      if (poi && (isHotelSeat(actionKind) || actionKind === 'hotel_coffee')) return poi;
      return conversation && (conversation.kind === 'hotel_guest' || conversation.kind === 'hotel_bed' || !poi)
        ? { id: conversation.kind, category: 'npc-conversation' } : poi;
    },
    menu,
    onInteract: poi => {
      if (poi.category === 'npc-conversation') {
        const conversation = nearbyConversation();
        if (conversation?.kind === poi.id) openPoi(undefined, conversation.kind);
      } else openPoi();
    },
    onUnclaimedInteract: () => startInteriorExit(),
  });
  const dartsPrompt=document.createElement('button');
  dartsPrompt.type='button';dartsPrompt.className='rdo-activity-prompt';dartsPrompt.textContent='Darts spielen · F';
  dartsPrompt.setAttribute('aria-label','Saloon-Darts spielen');dartsPrompt.hidden=true;root.append(dartsPrompt);
  const onDartsPrompt=(event:MouseEvent):void=>{
    try {if(!event || event.defaultPrevented || !dartsPrompt.isConnected || inputCaptured() || hotel.active || (!lobbySeating.active && !nearbyAction()))return;
      event.preventDefault();openPoi();
    } catch(error){console.error('Could not open saloon activity.',error);}
  };
  dartsPrompt.addEventListener('click',onDartsPrompt);
  const coffeePrompt = document.createElement('button');
  coffeePrompt.type = 'button';
  coffeePrompt.className = 'rdo-activity-prompt';
  coffeePrompt.textContent = 'Couchtisch benutzen';
  coffeePrompt.hidden = true;
  root.append(coffeePrompt);
  const onCoffeePrompt = (event: MouseEvent) => {
    try {
      if (!event || event.defaultPrevented || coffeePrompt.hidden || !coffeePrompt.isConnected
        || !lobbySeating.active || inputCaptured() || coffeeUse?.active) return;
      const action = nearbyActions().find(item => item.action.kind === 'hotel_coffee' || item.action.kind === 'hotel_tv')?.action;
      if (!action) return;
      event.preventDefault();
      if (action.kind === 'hotel_tv' && television) television.visible = !television.visible;
      else venues.open('hotel_coffee');
    } catch (error) {
      console.error('Could not open the hotel coffee table.', error);
    }
  };
  coffeePrompt.addEventListener('click', onCoffeePrompt);
  const reenterPrompt = document.createElement('button');
  reenterPrompt.type = 'button';
  reenterPrompt.className = 'rdo-activity-prompt';
  reenterPrompt.textContent = 'Einsteigen · F';
  reenterPrompt.hidden = true;
  root.append(reenterPrompt);
  const reenterVehicle = (): boolean => {
    if (inputCaptured() || hotel.active || !mazdaController.canReenter(player.position)) return false;
    pressed.clear();
    movePath.target = undefined;
    mazdaController.enterVehicle();
    return true;
  };
  const onReenterClick = (event: MouseEvent): void => {
    try {
      if (event && !event.defaultPrevented && reenterPrompt.isConnected && reenterVehicle()) event.preventDefault();
    } catch (error) { console.error('Could not re-enter the Mazda.', error); }
  };
  reenterPrompt.addEventListener('click', onReenterClick);
  const npcPrompt = document.createElement('button');
  npcPrompt.type = 'button';
  npcPrompt.className = 'rdo-activity-prompt';
  npcPrompt.hidden = true;
  root.append(npcPrompt);
  const npcPosition = new Vector3();
  const npcProjection = new Vector3();
  const nearbyConversation = () => {
    const context = spatial.current;
    if (context.mode !== 'indoor' || !context.building || !context.floor) return;
    const room = authoredRooms.get(`${context.building.id}/${context.floor.id}`)?.interior;
    if (!room?.visible) return;
    const kind = context.building.id === 'hotel' ? 'hotel_guest'
      : context.building.id === 'smithfields-saloon' ? 'bartender_flirt' : undefined;
    if (!kind || kind === 'hotel_guest' && hotel.controlsGuest) return;
    if (kind === 'hotel_guest' && context.floor.id === 'upper') {
      const actor = hotelGuest?.actor;
      if (!hotelGuest?.resting || !actor || actor.parent !== room || !bedMarks) return;
      if (Math.min(Math.hypot(player.position.x - bedMarks.foot.x, player.position.z - bedMarks.foot.z),
        Math.hypot(player.position.x - bedMarks.side.x, player.position.z - bedMarks.side.z)) > 1.65) return;
      if (![bedMarks.foot, bedMarks.side].some(mark => !collision.blocksTransition(player.position, mark))) return;
      actor.getWorldPosition(npcPosition);
      return { kind: 'hotel_bed', actor, label: 'In das Bett steigen', greeting: 'In das Bett steigen' } as const;
    }
    const actor = kind === 'bartender_flirt' ? room.getObjectByName('original-bartender-npc') : interiorActors.visitor(kind);
    if (!actor || actor.parent !== room || !actor.visible || !String(actor.userData.sourceAsset).includes('smart-mesh-')) return;
    actor.getWorldPosition(npcPosition);
    const position = player.position;
    const distance = Math.hypot(npcPosition.x - position.x, npcPosition.z - position.z);
    if (distance > (kind === 'bartender_flirt' ? 3 : 2.55) || Math.abs(npcPosition.y - position.y) > .75) return;
    if (kind === 'hotel_guest' && distance > .8) {
      const fraction = (distance - .8) / distance;
      const nearActor = { x: position.x + (npcPosition.x - position.x) * fraction, y: position.y,
        z: position.z + (npcPosition.z - position.z) * fraction };
      if (collision.blocksTransition(position, nearActor)) return;
    }
    return { kind, actor, label: kind === 'hotel_guest' ? 'Mit der Hotelbesucherin reden' : 'Mit der Barkeeperin flirten',
      greeting: kind === 'hotel_guest'
        ? '„Leistest du mir Gesellschaft?“' : '„Für dich ist ein Platz frei.“' } as const;
  };
  const onNpcPrompt = (event: MouseEvent): void => {
    try {
      if (!event || event.defaultPrevented || !npcPrompt.isConnected || npcPrompt.hidden || inputCaptured()) return;
      const current = nearbyConversation();
      if (!current) return;
      event.preventDefault();
      openPoi(undefined, current.kind);
    } catch (error) {
      console.error('Could not open nearby NPC conversation.', error);
    }
  };
  npcPrompt.addEventListener('click', onNpcPrompt);
  const exitPrompt=document.createElement('button');exitPrompt.type='button';exitPrompt.className='rdo-activity-prompt';exitPrompt.textContent='↗ Draußen';exitPrompt.setAttribute('aria-label','Gebäude verlassen');
  exitPrompt.hidden=true;root.append(exitPrompt);
  const startInteriorExit = (): void => {
    const {mode, floor} = spatial.current;
    if (inputCaptured() || hotel.active || mode !== 'indoor' || !floor || !activeHints().some(hint => hint.kind === 'exit')) return;
    const route = planExitRoute(floor.layout, player.position, (x,z,y) => ground.heightAt(x,z,y), (from,to) => traversal.resolve(from,to));
    if (!route) return;
    movementMode.cancel();
    pressed.clear();
    gestures.cancel();
    pathMode = 'walk';
    movePath.start(route);
  };
  const onExitPrompt=(event:MouseEvent)=>{try{
    if(!event || event.defaultPrevented || !exitPrompt.isConnected)return;
    event.preventDefault();
    startInteriorExit();
  }catch(error){console.error('Could not leave interior.',error);}};
  exitPrompt.addEventListener('click',onExitPrompt);
  const validateRoadTarget=(target:RoadTarget)=>validateRoadSurface(target.position,ground,collision,boundary);
  const spawnTarget: RoadTarget = {
    id: `${startPoint.source.traceId}#${startPoint.source.pointIndex}`,
    position: { ...startPoint.position },
    source: { path: startPoint.source.file, traceId: startPoint.source.traceId, pointIndex: startPoint.source.pointIndex },
  };
  const recovery=new RoadRecovery(roadTargets,spawnTarget,{
    prepare:target=>world.prepareRegion(target.position.x,target.position.z),validate:validateRoadTarget,
    isActive:()=>!disposed && !options.signal?.aborted && root.isConnected,
    apply:position=>{
      pressed.clear();movePath.target=undefined;gestures?.cancel();player.setMovement({forward:0,right:0});Object.assign(player.position,position);player.blocked=false;
      blockedReason=undefined;frameFailed=false;menu.close();cameraController.clearReferencePose();
      avatar.setPosition(position);
      movementMode.cancel();spatial.reset(position);presentation.apply(spatial.current,player.position);
      cameraController.update(position);lastBlock=undefined;
    },
  });
  let pendingRecovery:Promise<RoadRecoveryResult>|undefined;
  const recoveryActions:RoadRecoveryActions={resetToRoad:()=>{
    if(pendingRecovery) return pendingRecovery;
    if(disposed || options.signal?.aborted || !root.isConnected) return Promise.resolve({status:'cancelled',message:'Die Szene ist beendet.'});
    hotel.cancel();recovering=true;movementMode.cancel();pressed.clear();movePath.target=undefined;gestures?.cancel();player.setMovement({forward:0,right:0});menu.close();darts.close();venues.close();
    pendingRecovery=(async()=>{
      try {recoveryResult=await recovery.reset();return recoveryResult;}
      finally {
        try {if(!disposed && !options.signal?.aborted) await world.update(player.position.x,player.position.z);}
        finally {recovering=false;pendingRecovery=undefined;}
      }
    })();return pendingRecovery;
  }};
  const previewApi: Window['__rdoPreview'] = import.meta.env.DEV && !inspection ? {
    teleport(position): void {
      movePath.target=undefined;
      player.position.x = position.x;
      player.position.y = position.y;
      player.position.z = position.z;
      movementMode.cancel();spatial.reset(position);presentation.apply(spatial.current,player.position);
    },
    setReferenceCamera(position, target, visibleHeight): void {
      cameraController.setReferencePose(position, target, visibleHeight);
    },
    driveTo(position, yaw): void {
      mazdaController.placeVehicle(position, yaw);
    },
    setVehicleOccupancy(seats): void {
      mazdaController.setOccupancy(seats);
    },
    getVehicleState: () => ({
      driving: mazdaController.isDriving,
      speed: mazdaController.vehiclePose.speed,
      yaw: mazdaController.vehiclePose.yaw,
      position: {
        x: mazdaController.vehiclePose.x,
        y: mazdaController.vehiclePose.y,
        z: mazdaController.vehiclePose.z
      },
      escort: mazdaController.escortState,
      occupancy: mazdaController.overloadState
    }),
    waitForChunks: () => world.waitForIdle(),
    getCollisionHit: () => collision.lastHit,
    getRecoveryState:()=>({result:recoveryResult,lastSafe:recovery.lastSafeTarget,lastBlock,recovering}),
    getOcclusionState:()=>occlusion.getState(),
    getAvatarState:()=>avatar.state,
    getHotelTint:()=>hotel.tintProbe(),
    getPerformance:()=>({drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,
      geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,programs:renderer.info.programs?.length??0}),
    getSceneState: () => ({ manifestUrl: sceneManifestUrl(), placements: manifest.placements, blockedReason, blocked: player.blocked,
      boundary: VALENTINE_BOUNDARY }),
    sampleGround: (x, z, referenceY) => ground.heightAt(x, z, referenceY),
    getBuildingLayouts:()=>buildings.playable,
    getSupportSurfaces:(x,z)=>ground.inspectSupport(x,z),
    probeClick:(x,y)=>pickDestination(x,y),
    inspectRenderRay:(x,y)=>{
      const rect=renderer.domElement.getBoundingClientRect(),ray=new Raycaster();
      ray.setFromCamera(new Vector2((x-rect.left)/rect.width*2-1,-(y-rect.top)/rect.height*2+1),cameraController.camera);
      return ray.intersectObjects(occluders,true).filter(hit=>{let o=hit.object;while(o){if(!o.visible)return false;if(!o.parent)break;o=o.parent;}return true;}).slice(0,12).map(hit=>{
        let owner=hit.object;while(owner.parent&&!owner.userData.sourceAsset)owner=owner.parent;
        const mesh=hit.object,material=mesh instanceof Mesh?(Array.isArray(mesh.material)?mesh.material[hit.face?.materialIndex??0]:mesh.material):undefined;
        return {asset:owner.userData.sourceAsset,mesh:mesh.name,point:hit.point,normal:hit.face?.normal,uv:hit.uv,material:material?.name,texture:material instanceof MeshStandardMaterial?material.map?.name:undefined,
          appearance:material instanceof MeshStandardMaterial?{color:material.color.getHexString(),emissive:material.emissive.getHexString(),vertexColors:material.vertexColors,normalMap:material.normalMap?.name,opacity:material.opacity,...material.userData}:undefined};
      });
    },
    probeMove: (from, to) => {
      const candidate = { ...to };
      const allowed = traversal.resolve(from, candidate);
      return { allowed, position: candidate, reason: traversal.blockedReason, hit: collision.lastHit };
    },
    getInteriorVisuals:()=>Array.from(authoredRooms.values()).map(room=>{
      let texturedMeshes=0;for(const group of [room.support,room.interior])group.traverse(object=>{
        if(object instanceof Mesh && (Array.isArray(object.material)?object.material:[object.material]).some(material=>material instanceof MeshStandardMaterial && Boolean(material.map)))texturedMeshes++;
      });
      return {room:room.key,models:room.interior.children.filter(child=>child.userData.provenance==='source-derived-gameplay-variant').map(child=>String(child.userData.sourceAsset)),texturedMeshes,missing:appearanceLeases.flatMap(lease=>lease.missing)};
    }),
    getActorProbe:()=>{
      scene.updateMatrixWorld(true);
      const probe:ReturnType<NonNullable<Window['__rdoPreview']>['getActorProbe']>=[];
      for(const room of authoredRooms.values()){
        if(!room.interior.visible)continue;
        room.interior.traverse(object=>{
          const source=String(object.userData?.sourceAsset??'');
          if(!object.name.startsWith('original-')||!source.includes('npcs/'))return;
          const box=new Box3().setFromObject(object),center=box.getCenter(new Vector3());
          probe.push({room:room.key,name:object.name,source,x:center.x,y:center.y,z:center.z,
            height:box.max.y-box.min.y,gesture:object.userData.actorGesture ?? object.userData.counterGesture,
            service:object instanceof Group?interiorActors.getServiceState(object):undefined});
        });
      }
      return probe;
    },
    getLoadedTransforms: () => {
      scene.updateMatrixWorld(true);
      const transforms: { asset: string; determinant: number }[] = [];
      scene.traverse((object) => {
        if (typeof object.userData.sourceAsset === 'string') {
          transforms.push({ asset: object.userData.sourceAsset, determinant: object.matrixWorld.determinant() });
        }
      });
      return transforms;
    },
    loadPublishedVenue: async (buildingId, floorId) => appliedVenueRevisions.has(`${buildingId}/${floorId}`),
    getState: () => ({ frame: frameCount, player: { ...player.position }, cameraType: cameraController.activeCamera.type,context:{mode:spatial.current.mode,buildingId:spatial.current.building?.id,floorId:spatial.current.floor?.id},travelMode,speed:player.speedPerSecond,visibleSources:occluders.filter(g=>g.visible).length,
      cameraPosition:{...cameraController.activeCamera.position},moveTarget:movePath.target,
      viewHeight: (cameraController.camera.top - cameraController.camera.bottom) / cameraController.camera.zoom }),
    project: position=> {const p=new Vector3(position.x,position.y,position.z).project(cameraController.activeCamera);
      const rect=renderer.domElement.getBoundingClientRect();return {x:rect.left+(p.x+1)*rect.width/2,y:rect.top+(1-p.y)*rect.height/2};},
  } : undefined;
  if (previewApi) window.__rdoPreview = previewApi;
  const pressed = new Set<string>();
  const inputCaptured=():boolean=>recovering || disposed || menu.isOpen || darts.isOpen || venues.isOpen || Boolean(options.isInputCaptured?.()) || !root.isConnected;
  const pickDestination=(x:number,y:number):{point?:Vector3;route?:{x:number;y:number;z:number}[];message:string}=> {
    const rect=renderer.domElement.getBoundingClientRect();
    if(rect.width<=0 || rect.height<=0)return {message:'Die Weltansicht ist noch nicht bereit.'};
    const ray=new Raycaster();cameraController.setScreenRay(ray,new Vector2((x-rect.left)/rect.width*2-1,1-(y-rect.top)/rect.height*2));
    let entryRoute:ReturnType<typeof planEntryRoute>;
    const entrance=pickEntrance(ray,player.position,buildings.playable,point=>traversal.resolve(player.position,{...point}),layout=>{
      entryRoute=planEntryRoute(layout,player.position,(x,z,y)=>ground.heightAt(x,z,y),(from,to)=>traversal.resolve(from,to));
      return Boolean(entryRoute);
    });
    if(entrance){const context=spatial.current,route=context.mode==='indoor'&&context.floor?planExitRoute(context.floor.layout,player.position,(x,z,y)=>ground.heightAt(x,z,y),(from,to)=>traversal.resolve(from,to)):entryRoute;return {point:entrance,...(route?{route}:{}),message:route?'Der Weg führt über den Gebäudezugang.':'Der Eingang ist frei.'};}
    const segmentLength = 30;
    let message='Dort ist kein erreichbarer Boden sichtbar.';
    let route: {x:number;y:number;z:number}[] | undefined;
    const point=ground.pick(ray,player.position.y,(hit,surface)=>{
      const origin = player.position;
      const dx = hit.x - origin.x, dz = hit.z - origin.z;
      const distance = Math.hypot(dx, dz);
      const count = Math.max(1, Math.ceil(distance / segmentLength));
      const waypoints: {x:number;y:number;z:number}[] = [];
      let previous = origin;
      for (let step = 1; step <= count; step++) {
        const candidate = { x: origin.x + dx * step / count, y: previous.y, z: origin.z + dz * step / count };
        if (!traversal.resolve(previous, candidate)) {
          message = traversal.blockedReason === 'boundary' ? 'Das Ziel liegt hinter der Ortsgrenze.'
            : traversal.blockedReason === 'terrain' ? 'Auf dem direkten Weg fehlt begehbarer Boden.'
            : 'Der direkte Weg ist versperrt. Wähle Zwischenziele um das Hindernis.';
          return false;
        }
        waypoints.push(candidate);
        previous = candidate;
      }
      // A ray may hit an inaccessible roof first: only accept the surface actually reached by walking.
      // A registered stair can meet a source landing slightly above its ramp.
      // The complete collision-checked walk must still reach that landing.
      if (Math.abs(previous.y-hit.y)>=(surface.userData.stairConnector?ground.maxStep:0.08)) return false;
      route = count > 1 ? waypoints : undefined;
      return true;
    }, spatial.current.mode !== 'indoor');
    return point?{point,route,message:'Direkter Weg ist frei.'}:{message};
  };
  let inspectedObject: import('three').Object3D | undefined;
  const inspectionRay = new Raycaster();
  const inspectionPoint = new Vector2();
  const gestures=new CanvasPointerGestures(renderer.domElement,{
    isCaptured: () => inspection ? disposed || !root.isConnected : inputCaptured() || mazdaController.isDriving || hotel.active || lobbySeating.active || Boolean(coffeeUse?.active),
    onCancel:()=>{movementMode.cancel();pressed.clear();if (!hotel.active) movePath.target=undefined;},
    onRotate:delta=>{if (!inspection?.fixedCamera) cameraController.rotate(delta);},
    onTilt:delta=>{if (!inspection?.fixedCamera) cameraController.tilt(delta);},
    onOrbitStart:()=>{renderer.domElement.style.cursor='grabbing';},
    onOrbitEnd:()=>{renderer.domElement.style.cursor='';},
    onMoveClick:(x,y)=> {
      if (inspection) {
        const rect = renderer.domElement.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        inspectionPoint.set((x - rect.left) / rect.width * 2 - 1, 1 - (y - rect.top) / rect.height * 2);
        inspectionRay.setFromCamera(inspectionPoint, cameraController.activeCamera);
        inspectedObject = inspectionRay.intersectObjects(scene.children, true)
          .map(hit => inspectionRoot(hit.object)).find(Boolean);
        inspection.onSelection(inspectedObject ? inspectSceneObject(inspectedObject, sceneRevision?.id) : null);
        return;
      }
      const poi=nearbyPoi();
      if(poi && poi.category!=='building-action') {
        const rect=renderer.domElement.getBoundingClientRect();
        const ray=new Raycaster();cameraController.setScreenRay(ray,new Vector2((x-rect.left)/rect.width*2-1,1-(y-rect.top)/rect.height*2));
        const hit=ray.intersectObjects(occluders,true)[0];
        let object: typeof hit.object | undefined=hit?.object;
        while(object && typeof object.userData.placementId!=='string')object=object.parent??undefined;
        if(object && object.userData.placementId===poi.manifestRef) {openPoi();return;}
      }
      const result=pickDestination(x,y);movePath.target=undefined;pressed.clear();
      if(result.point){pathMode='walk';if(result.route)movePath.start(result.route);else movePath.target={x:result.point.x,y:result.point.y,z:result.point.z};}
      else menu.open(result.message);
    },
    onContext:(x,y)=> {
      if (inspection) return;
      movePath.target=undefined;pressed.clear();
      const result=pickDestination(x,y), actions:ContextAction[]=[];
      if(result.point){const point={x:result.point.x,y:result.point.y,z:result.point.z};actions.push({label:'LAUFEN',run:()=>{pathMode='walk';if(result.route)movePath.start(result.route);else movePath.target=point;}});
        if(!spatial.restrictsRunning(player.position) && spatial.current.mode!=='indoor')actions.push({label:'RENNEN',run:()=>{pathMode='run';if(result.route)movePath.start(result.route);else movePath.target=point;}});}
      const poi=nearbyPoi();
      if(poi?.category==='building-action')for(const {action} of nearbyActions()) {
        actions.push({label:lobbySeatLabel(action.kind,action.label)??action.id,run:()=>openPoi(action.id)});
      } else if(poi) actions.push({label:`${poi.name}: Interagieren`,run:openPoi});
      const conversation = nearbyConversation();
      if (conversation) actions.push({
        label: conversation.label,
        run: () => {
          if (nearbyConversation()?.kind === conversation.kind) openPoi(undefined, conversation.kind);
        },
      });
      menu.open(poi?`${poi.name} · ${result.message}`:result.message,actions);
    },
  });
  const walkKeys: readonly string[] = [FOOT_KEYS.forward, FOOT_KEYS.left, FOOT_KEYS.backward, FOOT_KEYS.right];
  const orbitKeys: readonly string[] = [FOOT_KEYS.rotateLeft, FOOT_KEYS.rotateRight];
  const viewKeys: readonly string[] = [
    FOOT_KEYS.zoomIn, FOOT_KEYS.zoomInAlternate, FOOT_KEYS.zoomOut, FOOT_KEYS.resetView, FOOT_KEYS.resetViewAlternate,
  ];
  let frameFailed = false;
  const onKeyDown = (event: KeyboardEvent): void => {
    try {
      if (!event || frameFailed || !root.isConnected || isDetachedTarget(event) || event.defaultPrevented || event.isComposing
        || event.ctrlKey || event.metaKey || event.altKey || event.key==='Process'
        || isEditableTarget(event.target) || isEditableTarget(document.activeElement)) {
        pressed.clear();movementMode.cancel();return;
      }
      const key = event.key.toLowerCase();
      if (inspection && (inspection.fixedCamera || !walkKeys.includes(key) && !orbitKeys.includes(key) && !viewKeys.includes(event.key))) return;
      if (coffeeUse?.active) {
        if (event.key === FOOT_KEYS.menu || walkKeys.includes(key)) coffeeUse.cancel();
        pressed.clear();
        event.preventDefault();
        return;
      }
      if (lobbySeating.active && (key === FOOT_KEYS.interact || walkKeys.includes(key) || event.key === FOOT_KEYS.menu)) {
        if (!event.repeat) lobbySeating.stand();
        movePath.target = undefined;
        pressed.clear();
        event.preventDefault();
        return;
      }
      if (hotel.active) {
        if (event.key === FOOT_KEYS.menu && hotel.cancel()) movePath.target = undefined;
        event.preventDefault();
        return;
      }
      if (recovering || darts.isOpen || venues.isOpen || options.isInputCaptured?.()) {
        pressed.clear();movementMode.cancel();if(event.key===FOOT_KEYS.menu) {menu.close();darts.close();venues.close(false);}return;
      }
      if (!menu.isOpen && !event.ctrlKey && !event.metaKey && !event.altKey) {
        if (viewKeys.includes(event.key)) {
          event.preventDefault();
          if (event.key === FOOT_KEYS.resetView || event.key === FOOT_KEYS.resetViewAlternate) cameraController.resetView();
          else cameraController.adjustZoom(event.key === FOOT_KEYS.zoomOut ? 120 : -120);
          return;
        }
      }
      // A key held across a captured field/menu needs a fresh press to re-enter gameplay.
      if (event.repeat && !pressed.has(event.key.toLowerCase())) return;
      if (mazdaController.isDriving) {
        const k = event.key.toLowerCase();
        if (k === 'h') {
          event.preventDefault();
          void venues.mazdaVehicle.audio.playHorn();
          return;
        }
        if (k === 'r') {
          event.preventDefault();
          mazdaController.toggleHeadlights();
          return;
        }
        if (k === 'm') {
          event.preventDefault();
          mazdaController.nextRadioStation();
          return;
        }
        if (k === 'v' || k === 'c') {
          event.preventDefault();
          mazdaController.toggleCameraMode(k === 'v' ? 'overhead' : 'chase');
          return;
        }
        if (k === 'g') {
          event.preventDefault();
          mazdaController.triggerEscortAction();
          return;
        }
        if (k === 'f') {
          event.preventDefault();
          // A discovered invitation takes the key; otherwise F leaves the car.
          if (mazdaController.triggerEscortAction()) return;
          mazdaController.exitVehicle();
          return;
        }
        if (event.key === FOOT_KEYS.menu) {
          event.preventDefault();
          mazdaController.exitVehicle();
          return;
        }
      }
      if (!event.repeat && event.key.toLowerCase() === FOOT_KEYS.interact && reenterVehicle()) {
        event.preventDefault();
        return;
      }
      if (!menu.isOpen) {
        if(walkKeys.includes(event.key.toLowerCase()))movePath.target=undefined;
        if(orbitKeys.includes(event.key.toLowerCase()))event.preventDefault();
        pressed.add(event.key.toLowerCase());
        if(event.key===FOOT_KEYS.run)movementMode.setShift(true);
      }
      interactions.handleKey(event);
      if (menu.isOpen) {pressed.clear();movementMode.cancel();}
    } catch (error) {
      console.error('Could not process game keydown.', error);
    }
  };
  const onKeyUp = (event: KeyboardEvent): void => {
    try { if(!event || typeof event.key !== 'string')return;pressed.delete(event.key.toLowerCase());if(event.key===FOOT_KEYS.run)movementMode.setShift(false); }
    catch (error) { console.error('Could not process game keyup.', error); }
  };
  const clearMovement = (): void => {
    try { movementMode.cancel();pressed.clear();movePath.target=undefined;if (!inspection) gestures.cancel(); }
    catch (error) { console.error('Could not clear game movement.', error); }
  };
  const onVisibilityChange = (): void => {
    try { if (document.hidden) clearMovement(); }
    catch (error) { console.error('Could not process game visibility.', error); }
  };
  const onVehicleLook = (event: PointerEvent): void => {
    try {
      if (!event || event.pointerType !== 'mouse' || !mazdaController.isDriving || inputCaptured()) return;
      const { left, width } = renderer.domElement.getBoundingClientRect();
      const horizontal = event.type === 'pointerleave' ? 0 : (event.clientX - left) / Math.max(1, width) * 2 - 1;
      mazdaController.setCockpitLook(horizontal);
    } catch (error) { console.error('Could not process cockpit pointer movement.', error); }
  };
  renderer.domElement.addEventListener('pointermove', onVehicleLook);
  renderer.domElement.addEventListener('pointerleave', onVehicleLook);
  window.addEventListener('keydown', onKeyDown);
  const onWheel = (event: WheelEvent): void => {
    try {
      if (!root.isConnected || isDetachedTarget(event) || event.defaultPrevented || isEditableTarget(document.activeElement)) return;
      if (inspection?.fixedCamera || !inspection && inputCaptured() || event.ctrlKey || event.metaKey || event.altKey) return;
      if (!(event.target instanceof Element) || !event.target.closest('canvas')) return;
      event.preventDefault();
      const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? Math.max(root.clientHeight, 1) : 1;
      cameraController.adjustZoom(event.deltaY * scale);
    } catch (error) { console.error('Could not process camera zoom.', error); }
  };
  root.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', clearMovement);
  document.addEventListener('visibilitychange', onVisibilityChange);
  const saveGameDay = (event: PageTransitionEvent) => {
    try {
      if (event && !isolatedSimulation) hotelAtm?.save();
    } catch (error) {
      console.warn('[HotelAtm] Could not checkpoint the game day.', error);
    }
  };
  window.addEventListener('pagehide', saveGameDay);

  let frame = 0;
  let previous = performance.now();
  let frameCount = 0;
  let lastInspectionSample = 0;
  let lastRoadObservation=0;
  const render = (now: number): void => {
    if (disposed) return;
    try {
      const frameMs = now - previous;
      const delta = Math.min(frameMs / 1000, 0.5);
      const motionDelta=movementFrameDelta(delta);
      previous = now;
      const captured=inputCaptured() || isEditableTarget(document.activeElement) || frameFailed;
      if(captured) {
        if (hotel.cancel()) movePath.target = undefined;
        movementMode.cancel();travelMode='stopped';pressed.clear();movePath.target=undefined;if (!inspection) gestures.cancel();
      }
      if(!captured)cameraController.rotate((Number(pressed.has(FOOT_KEYS.rotateRight))-Number(pressed.has(FOOT_KEYS.rotateLeft)))*Math.min(delta,0.1)*1.8);
      let movement=cameraController.getMovement(Number(pressed.has(FOOT_KEYS.forward))-Number(pressed.has(FOOT_KEYS.backward)),Number(pressed.has(FOOT_KEYS.right))-Number(pressed.has(FOOT_KEYS.left)));
      if(movePath.target && !captured && !hotel.waitingForGuide) {
        const dx=movePath.target.x-player.position.x,dz=movePath.target.z-player.position.z,length=Math.hypot(dx,dz);
        if(length<0.12)movePath.advance();
        else {const speed=Math.min(1,length/Math.max(player.speedPerSecond*motionDelta,0.001));movement={forward:-dz/length*speed,right:dx/length*speed};}
      }
      player.setMovement(captured || coffeeUse?.active ? {forward:0,right:0} : movement);
      blockedReason = undefined;
      const previousPosition={...player.position};
      player.update(motionDelta);
      if(player.blocked)movePath.target=undefined;
      if (mazdaController.isDriving) {
        mazdaController.update(delta, pressed);
      }
      shedGarageDoor?.update(delta);
      if (!inspection || inspection.onSimulation) townSimulation.update(delta);
      if (!inspection?.fixedCamera) townSimBridge.update(delta);
      const terrainHeight = ground.heightAt(player.position.x, player.position.z, player.position.y);
      // Floors select presentation and actions; physical support supplies height,
      // including the ramp between two registered floors.
      if (terrainHeight !== undefined) {
        player.position.y = terrainHeight;
      }
      spatial.update(previousPosition,player.position,delta);presentation.apply(spatial.current,player.position);
      const inLobby = spatial.current.mode === 'indoor' && spatial.current.building?.id === 'hotel'
        && spatial.current.floor?.id === 'ground';
      lobbySeating.tick(player.position, delta, Boolean(movePath.target),
        spatial.current.mode === 'indoor' && spatial.current.building?.id === 'hotel');
      if (!inLobby) coffeeUse?.cancel();
      if (hearthFire && hearthLight instanceof PointLight && inLobby) {
        const reduced = options.reducedMotion?.();
        hearthFire.children.forEach((flame, index) => {
          flame.scale.y = .15 + index % 2 * .075 + (reduced ? 0 : Math.sin(now * .012 + index * 1.7) * .045);
        });
        hearthLight.intensity = reduced ? 10 : 10 + Math.sin(now * .009) * 1.5 + Math.sin(now * .023) * .7;
      }
      const lightingBlend=1-Math.exp(-Math.min(delta,.1)*5),inside=spatial.current.mode==='indoor';
      skyLight.intensity+=((inside?2.3:daylight.hemisphereIntensity)-skyLight.intensity)*lightingBlend;
      renderer.toneMappingExposure+=((inside?1.5:daylight.exposure)-renderer.toneMappingExposure)*lightingBlend;
      venues.setBuilding(spatial.current.mode==='indoor'?spatial.current.building?.id:undefined);
      const systemPaused = Boolean(options.isInputCaptured?.());
      venues.setSystemPaused(systemPaused);
      hotelAtm?.tick(delta, inside && spatial.current.building?.id === 'hotel' && spatial.current.floor?.id === 'ground',
        !isolatedSimulation && !systemPaused && !menu.isOpen && !document.hidden);
      if(spatial.current.mode==='indoor')pathMode='walk';
      hud?.update(player.position, nearbyPoi()?.name, minimap.project(player.position), missingModelCount, player.blocked ? blockedReason : undefined,spatial.current.mode==='indoor'?`${spatial.current.building?.name} · ${spatial.current.floor?.label}`:undefined);
      if(!recovering) {
        void world.update(player.position.x, player.position.z);
        if(!captured && !menu.isOpen && now-lastRoadObservation>=500) {lastRoadObservation=now;recovery.observe(player.position);}
      }
      const target = new Vector3(player.position.x, player.position.y, player.position.z);
      const aspect=Math.max(root.clientWidth,1)/Math.max(root.clientHeight,1);
      cameraController.resize(aspect);
      const cinemaViewport=cinemaSurface instanceof Mesh&&spatial.current.mode==='indoor'&&spatial.current.building?.id==='val-07-magiclantern-ext'?renderer.domElement.getBoundingClientRect():undefined;
      const cinemaPose=cinemaViewport&&cinemaSurface instanceof Mesh?cinemaScreenPose(cinemaSurface,cameraController.camera,cinemaViewport):undefined;
      const actionHint=nearbyAction(),anchor=actionHint?.hint.position??player.position;
      gunsmith?.update(systemPaused ? 0 : delta, actionHint?.action.id === 'gunsmith-service');
      const bedConversation = !captured && !hotel.active && nearbyConversation()?.kind === 'hotel_bed';
      const hotelActionFocus = hotel.actionFocus;
      const actionCamera = actionHint?.action.camera;
      const focus = actionCamera && { ...actionCamera, position: anchor,
        weight: Math.min(1, (actionHint?.hint.opacity ?? 0) * 3) * cameraController.actionFocusScale,
        yaw: actionCamera.yaw === undefined ? undefined : actionCamera.yaw + (spatial.current.floor?.layout.yaw ?? 0) };
      const cinemaFocused = Boolean(venues.cinemaProjecting && cinemaPose);
      cameraController.setContextGoal(cinemaFocused&&cinemaPose?cinemaPose.goal:resolveContextCamera(spatial.current,player.position,aspect,cameraController.yawRadians,
        (bedConversation || hotel.focusesBed) && bedMarks ? { position: { ...bedMarks.seat.position, y: bedMarks.seat.position.y + .82 },
          visibleHeight: 4.0 } : hotelActionFocus ? { position: hotelActionFocus, visibleHeight: 5.8 } : focus),options.reducedMotion?.()??false);
      if (venues.flirtLocation && spatial.current.building?.id !== venues.flirtLocation) venues.close(false);
      if (!venues.flirtLocation) flirtShot.stop();
      const flirt = flirtShot.update(player.position, delta, aspect, options.reducedMotion?.() ?? false);
      if (flirt) venues.setFlirtCaption(flirt.caption);
      hotel.tick(player.position, movePath.target, player.blocked, delta);
      let coffeeGrip: Vector3 | undefined;
      if (coffeeUse?.active && coffeeProp) {
        const actor = coffeeUse.actor === 'guest' ? interiorActors.visitor('hotel_guest') : undefined;
        if (coffeeUse.actor === 'guest' && (!actor || actor.parent !== hotelLobby?.interior)) coffeeUse.cancel();
        else {
          const seated = Boolean(lobbySeating.pose?.weight && lobbySeating.pose.weight > .65);
          const at = seated ? lobbySeating.pose!.position : player.position;
          if (actor) actor.getWorldPosition(coffeeTarget);
          else coffeeTarget.set(at.x, at.y, at.z);
          coffeeProp.getWorldPosition(coffeeDirection);
          coffeeDirection.sub(coffeeTarget).setY(0).normalize();
          coffeeTarget.addScaledVector(coffeeDirection, .23);
          coffeeTarget.y += actor ? .74 : seated ? .72 : 1.12;
          coffeeGrip = coffeeUse.update(systemPaused ? 0 : delta, coffeeTarget);
        }
      }
      const coffeeFacing = coffeeGrip && coffeeUse?.actor === 'player' ? {target:coffeeGrip,greeting:0} : undefined;
      const contact = avatar.update(player.position,delta,flirt ? {target:flirtShot.bartender,greeting:flirt.greeting,
        reach:flirt.role === 'bartender' ? flirt.reach : 0,reachTarget:flirt.reachTarget} : coffeeFacing,
        hotel.handTarget ?? (coffeeUse?.actor === 'player' ? coffeeGrip : undefined), hotel.bedSeat ?? lobbySeating.pose);
      if (flirt) flirtShot.confirmContact(contact);
      const travelX = target.x - previousPosition.x, travelZ = target.z - previousPosition.z;
      const pathHeading = movePath.target && Math.hypot(travelX, travelZ) > .002
        ? Math.atan2(travelX, travelZ) : undefined;
      cameraController.update(target, delta, cameraClearance, cinemaFocused || mazdaController.isDriving, pathHeading);
      const activeCamera = flirt ? flirtShot.camera : cameraController.activeCamera;
      const shoulder = !flirt && activeCamera !== cameraController.camera;
      avatar.root.visible = !mazdaController.isDriving && (!shoulder || Math.hypot(activeCamera.position.x-target.x,activeCamera.position.z-target.z) > .45);
      venues.updateCinemaProjection(cinemaViewport&&cinemaSurface instanceof Mesh?cinemaScreenPose(cinemaSurface,cameraController.camera,cinemaViewport).corners:undefined);
      const activityPoint=new Vector3(anchor.x,anchor.y,anchor.z).project(activeCamera);
      dartsPrompt.hidden=captured || hotel.active || Boolean(coffeeUse?.active) || (!lobbySeating.active && !actionHint)
        || Math.abs(activityPoint.x)>.95 || Math.abs(activityPoint.y)>.9 || Math.abs(activityPoint.z)>1;
      if(!dartsPrompt.hidden){
        const label = lobbySeating.active ? 'Aufstehen'
          : lobbySeatLabel(actionHint?.action.kind,actionHint?.action.label) ?? actionHint?.action.id ?? 'Interagieren';
        dartsPrompt.textContent = label + ' · F';
        dartsPrompt.setAttribute('aria-label',label);
        const p=placeActivityPrompt({x:(activityPoint.x+1)*root.clientWidth/2,y:(1-activityPoint.y)*root.clientHeight/2},{width:root.clientWidth,height:root.clientHeight},dartsPrompt.offsetWidth);dartsPrompt.style.left=`${p.x}px`;dartsPrompt.style.top=`${p.y}px`;
      }
      coffeePrompt.hidden = true;
      if (!captured && lobbySeating.active && !coffeeUse?.active) {
        const coffee = nearbyActions().find(item => item.action.kind === 'hotel_coffee' || item.action.kind === 'hotel_tv');
        if (coffee) {
          coffeePrompt.textContent = lobbySeatLabel(coffee.action.kind, coffee.action.label) ?? 'Interagieren';
          const anchor = coffee.action.kind === 'hotel_tv' ? lobbySeating.pose?.position ?? coffee.hint.position : coffee.hint.position;
          const p = new Vector3(anchor.x, anchor.y, anchor.z).project(activeCamera);
          if (Math.abs(p.x) < .9 && Math.abs(p.y) < .95 && Math.abs(p.z) < 1) {
            coffeePrompt.hidden = false;
            const at = placeActivityPrompt({x:(p.x+1)*root.clientWidth/2,y:(1-p.y)*root.clientHeight/2 + 52},
              {width:root.clientWidth,height:root.clientHeight},coffeePrompt.offsetWidth);
            coffeePrompt.style.left = at.x + 'px';
            coffeePrompt.style.top = at.y + 'px';
          }
        }
      }
      reenterPrompt.hidden = captured || hotel.active || !mazdaController.canReenter(player.position);
      if (!reenterPrompt.hidden) {
        const car = mazdaController.vehiclePose;
        const projected = new Vector3(car.x, car.y + 1.7, car.z).project(activeCamera);
        const point = placeActivityPrompt(
          { x: (projected.x + 1) * root.clientWidth / 2, y: (1 - projected.y) * root.clientHeight / 2 },
          { width: root.clientWidth, height: root.clientHeight }, reenterPrompt.offsetWidth);
        reenterPrompt.style.left = point.x + 'px';
        reenterPrompt.style.top = point.y + 'px';
      }
      const exitHint=activeHints().find(h=>h.kind==='exit');
      exitPrompt.hidden=captured || hotel.active || !exitHint;
      if(!exitPrompt.hidden && exitHint){const p=new Vector3(exitHint.position.x,exitHint.position.y,exitHint.position.z).project(activeCamera);
      const exitKeyAvailable = Boolean(exitHint) && !lobbySeating.active && !coffeeUse?.active;
        exitPrompt.textContent = exitKeyAvailable ? `${exitHint.label} · ${keyLabel(FOOT_KEYS.interact)}` : exitHint.label;
        exitPrompt.hidden=Math.abs(p.x)>1||Math.abs(p.y)>1||Math.abs(p.z)>1;
        exitPrompt.style.left=`${(p.x+1)*root.clientWidth/2}px`;exitPrompt.style.top=`${(1-p.y)*root.clientHeight/2}px`;exitPrompt.style.opacity=String(exitHint.opacity);}
      // Restore the additive actor poses before applying the baked idle.
      interiorActors.prepareFrame();
      for(const lease of appearanceLeases)lease.update(delta,actionHint?.action.id);
      for(const room of authoredRooms.values()){
        const stripe=room.support.getObjectByName('entrance-stripe');
        if(stripe){const position=new Vector3();stripe.getWorldPosition(position);stripe.visible=spatial.current.mode==='indoor' && room.interior.visible && position.distanceTo(new Vector3(player.position.x,player.position.y,player.position.z))<3.5;}
        if(room.interior.visible){
          updateInteriorWalls(room.interior,activeCamera.position,options.reducedMotion?.()?10:delta);
          if (spatial.current.mode==='indoor') interiorActors.update(room.interior,player.position,delta,now,flirt);
        }
      }
      const activeBuilding = spatial.current.mode === 'indoor' ? spatial.current.building?.id : undefined;
      if (!hotel.controlsGuest && (activeBuilding === 'hotel' || hotelGuest?.actor.parent === hotelUpper?.interior)) {
        if (coffeeUse?.actor === 'guest' && coffeeGrip) {
          hotelGuest?.reachLobbyProp(coffeeGrip);
        } else interiorActors.updateVisitor('hotel_guest', player.position, delta);
      }
      if (activeBuilding === 'val-03-jail-ext' && (!captured || flirt?.role === 'sheriff')) {
        if (interiorActors.updateVisitor('sheriff', player.position, delta, flirt, blocksSheriffWalk)) flirtShot.confirmShoulderTouch();
      }
      const conversation = captured || hotel.active || lobbySeating.active || coffeeUse?.active ? undefined : nearbyConversation();
      npcPrompt.hidden = true;
      if (conversation) {
        const gesture = conversation.actor.userData.actorGesture ?? conversation.actor.userData.counterGesture;
        const height = gesture === 'resting' ? .78
          : ['sitting', 'smoking', 'drinking', 'bed-edge', 'leaning', 'uniform'].includes(gesture) ? 1.34 : 1.75;
        npcProjection.copy(npcPosition).add(new Vector3(0, height, 0)).project(activeCamera);
        if (Math.abs(npcProjection.x) < .95 && Math.abs(npcProjection.y) < .93 && Math.abs(npcProjection.z) <= 1) {
          npcPrompt.hidden = false;
          const message = gesture === 'flirting' || gesture === 'greeting' ? conversation.greeting : conversation.label;
          if (npcPrompt.textContent !== message) npcPrompt.textContent = message;
          if (npcPrompt.getAttribute('aria-label') !== conversation.label) npcPrompt.setAttribute('aria-label', conversation.label);
          const point = placeActivityPrompt({ x: (npcProjection.x + 1) * root.clientWidth / 2,
            y: (1 - npcProjection.y) * root.clientHeight / 2 - 26 },
          { width: root.clientWidth, height: root.clientHeight }, npcPrompt.offsetWidth);
          npcPrompt.style.left = `${point.x}px`;
          npcPrompt.style.top = `${point.y}px`;
        }
      }
      let ray: Raycaster;
      if (shoulder) {
        shoulderSightTarget.copy(target);
        shoulderSightTarget.y += .9;
        shoulderSightProjection.copy(shoulderSightTarget).project(activeCamera);
        shoulderSightScreen.set(shoulderSightProjection.x, shoulderSightProjection.y);
        cameraController.setScreenRay(shoulderSightline, shoulderSightScreen);
        shoulderSightline.far = shoulderSightline.ray.origin.distanceTo(shoulderSightTarget);
        ray = shoulderSightline;
      } else {
        ray = createOcclusionRay(activeCamera.position, target);
      }
      occlusion.update(ray,target,delta);
      renderer.setSize(Math.max(root.clientWidth, 1), Math.max(root.clientHeight, 1), false);
      cameraController.resize(Math.max(root.clientWidth, 1) / Math.max(root.clientHeight, 1));
      // Venue overlays fully cover the world; avoid rendering two 3D scenes.
      if (mazdaController.isDriving) {
        mazdaController.camera.aspect = Math.max(root.clientWidth, 1) / Math.max(root.clientHeight, 1);
        mazdaController.camera.updateProjectionMatrix();
      }
      if (!darts.isOpen) {
        renderer.render(scene, mazdaController.isDriving ? mazdaController.camera : activeCamera);
        if (bedMarks) hotel.renderPrivacy(renderer.domElement, activeCamera, bedMarks.screenBounds);
      }
      if (inspection && now - lastInspectionSample >= 250) {
        lastInspectionSample = now;
        if (inspectedObject && !inspectedObject.parent) inspectedObject = undefined;
        if (inspectedObject) inspection.onSelection(inspectSceneObject(inspectedObject, sceneRevision?.id));
        inspection.onSimulation?.(townSimulation.getState(), simulationControls);
        inspection.onPerformance?.({
          drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
          geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, frameMs,
        });
      }
      frameCount += 1;
      frameFailed = false;
    } catch (error) {
      pressed.clear();player.setMovement({forward:0,right:0});
      if (!frameFailed) console.error('Could not update game frame.',error);
      frameFailed = true;
    } finally {
      if (!disposed) frame = requestAnimationFrame(render);
    }
  };
  if (options.newGame && !roomPreview) townSimulation.resetToNewGame();
  root.dataset.gameReady = 'true';
  options.onRoadRecovery?.(recoveryActions);
  if (!inspection) window.dispatchEvent(new Event('rdo-game-ready'));
  frame = requestAnimationFrame(render);

  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    window.removeEventListener('keydown', onKeyDown);
    renderer.domElement.removeEventListener('pointermove', onVehicleLook);
    renderer.domElement.removeEventListener('pointerleave', onVehicleLook);
    reenterPrompt.removeEventListener('click', onReenterClick);
    reenterPrompt.remove();
    root.removeEventListener('wheel', onWheel);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', clearMovement);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('pagehide', saveGameDay);
    hotelAtm?.dispose();
    gunsmith?.dispose();
    menu.close();
    escort.dispose();
    mazdaController.dispose();
    shedGarageDoor?.dispose();
    townSimBridge.dispose();
    for (const horse of horseMeshes.splice(0)) {
      scene.remove(horse);
      disposeObjectResources(horse);
    }
    flirtShot.dispose();darts.dispose();venues.dispose();gestures.dispose();releaseNativeContext();
    dartsPrompt.removeEventListener('click',onDartsPrompt);dartsPrompt.remove();exitPrompt.removeEventListener('click',onExitPrompt);exitPrompt.remove();
    npcPrompt.removeEventListener('click', onNpcPrompt);
    npcPrompt.remove();
    coffeePrompt.removeEventListener('click', onCoffeePrompt);
    coffeePrompt.remove();
    coffeeUse?.cancel();
    lobbySeating.clear();
    hotel.dispose();
    interiorActors.dispose();
    hud?.dispose();
    world.dispose();presentation.dispose();
    artwork.forEach(binding => binding.dispose());releaseAppearances();authoredRooms.forEach(room=>room.dispose());
    occlusion.dispose();
    avatar.dispose();
    delete root.dataset.playerAvatar;
    delete root.dataset.gameReady;
    if (previewApi && window.__rdoPreview === previewApi) delete window.__rdoPreview;
  };
}
