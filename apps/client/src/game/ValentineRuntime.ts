import { matchesShortcut, resolveEffectiveBindings, type ShortcutOverrides } from '@rdo-rpg/shared';
import { FOOT_KEYS, keyLabel } from './input/FootControls';
import { HotelScene, findHotelWalk, hotelBedMarks, type HotelAction } from './venues/HotelScene';
import type { Position } from './buildings/BuildingTypes';
import{CowboyAvatar,DEFAULT_COWBOY_ASSET}from'./player/CowboyAvatar';
import{clone as cloneSkinned}from'three/examples/jsm/utils/SkeletonUtils.js';
import{planEntryRoute,planExitRoute,WaypointMovement}from'./interiors/ExitRoute';
import{prepareDrawableMaterialPreview}from'./world/DrawableMaterialPreview';
import levelDesign from '../../../../data/reference/valentine/level-design.json';
import { HotelCoffeeUse } from './interiors/HotelCoffeeTable';
import { LobbySeating } from './interiors/LobbySeating';
import type { RoomLayout } from './buildings/BuildingTypes';
import { GUNSMITH_ASSET, GunsmithActor } from './npcs/GunsmithActor';
import { SaloonPatrons } from './npcs/SaloonPatrons';
import { HotelAtm } from './venues/HotelAtm';
import { MemorialStore } from './venues/MemorialStore';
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
import { createPlayableBoundary, getChunkId, isRenderablePlacement, VALENTINE_BOUNDARY } from '@rdo-rpg/world-contracts';
import { exportDraftRevisionToLegacyRoomDraft, VALENTINE_SCENE_TARGET, VALENTINE_TARGETS,
  type DraftRevision, type TownSceneChanges } from '@rdo-rpg/shared';
import { inspectSceneObject, inspectionRoot, type SceneInspectionOptions } from './SceneInspection';
import { PublishedVenueLoader } from './venues/PublishedVenueLoader';
import { CharacterVariantRegistry, isCharacterVariantUrl, PAIR_POSE_INTERVAL_MS, playerPairSpawnsOverlap, resolvePlayerPair,
  type CharacterVariant, type JoinedPlayerPair, type PlayerPairPose, type SessionProfileRevision, type SaveGameState, type MountWasteMarker } from '@rdo-rpg/shared';
import { findPlayerPairSpawn } from './sessions/PlayerPairSpawn';
import type { PlayerPairConnection } from './sessions/PlayerPairConnection';
import { interpolatePairPose } from './sessions/PairPoseInterpolation';
import { applyPlayerClothingColor } from './player/PlayerClothingColor';
import { mountApproachFraction, MountPilot, mountSeatBlend } from './player/MountPilot';
import { mountAnimationProfiles } from '@rdo-rpg/shared';
import { bindActivePlayerModels } from './player/ActivePlayerModels';
import { createPlayerMountRig, type MountRig } from './player/MountPilotRig';
import { horseIdleActions, IdleActionLoop, riderIdleActions } from './player/IdleActionLoop';
import { SMOKING_PROPS_ASSET, SmokingProps } from './player/SmokingProps';
import { MOUNTED_REINS_ASSET, MountedReins } from './player/MountedReins';
import { LocalMountWastePort, type MountWastePort } from './sessions/MountWastePort';
import { MountWasteLayer, STREET_CLEANER_ASSET, STREET_CLEANING_ASSET } from './world/MountWasteLayer';
import { isBasePlacement, selectBaseNodes } from './world/BaseWorld';
import { loadProfileWorld } from './world/ProfileWorld';
import { applyRoomDraft, draftFor } from './dev/RoomDraft';
import { TownSimulationManager } from './simulation/TownSimulationManager';
import { TownSimulationVisualBridge } from './simulation/TownSimulationVisualBridge';

import { FallbackMenu } from './interaction/FallbackMenu';
import { InteractionRuntime } from './interaction/InteractionRuntime';
import { isDetachedTarget, isEditableTarget } from './input/InputTarget';
import { OrthographicFollowCamera } from './player/OrthographicFollowCamera';
import { createQuakePortalBeacon } from '../minigames/quake-valentine/worldPortalTrigger';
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
import type { loadTacticalAtlas } from './tactical/TacticalAtlas';
import type { TacticalMapController } from './tactical/TacticalMapController';
import { outdoorMinigameVariant, resolveTacticalOffers, sampleTacticalActivities } from './tactical/TacticalActivityLayer';
import { TACTICAL_STABLE_RACE } from '@rdo-rpg/shared';
import type { HudMinimapSettings } from '../app/AppSettings';
import { bindTacticalSession, type TacticalSessionPort } from './tactical/TacticalSessionPort';
import { TacticalSessionStore, tacticalGeometryKey, tacticalPlayerPin } from './tactical/TacticalSessionStore';
import { TacticalNpcLayer, type TacticalNpcMarker } from './tactical/TacticalNpcLayer';
import { placementRoles } from './world/PlacementRoles';
import {prepareSourceAppearance} from './world/SourceAppearance';
import { SourceTraversal } from './world/SourceTraversal';
import { createAuthoredRoom } from './world/AuthoredBank';
import { BUILDINGS, createBuildingRegistry } from './buildings/BuildingRegistry';
import type { BuildingDefinition } from './buildings/BuildingTypes';
import { onFloor, SpatialContextResolver } from './interiors/SpatialContext';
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
import { isPlayableMinigame, MINIGAMES } from '../minigames/MinigameRegistry';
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

export function initialSpawnPreloadRadius(playable: boolean): number | undefined {
  return playable ? 10 : undefined;
}

export function placementBlocksPlayerAndCamera(placement: Pick<WorldPlacement, 'layer'>): boolean {
  return placement.layer !== 'terrain';
}

export { isRenderablePlacement };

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
      getMountPilot(): { state: string; gait: string; speed: number; stamina: number; calling: boolean; phase: number; yaw: number; position: Position; saddle: Position; notice: string;
        animation?: string; reins: { left: Position; right: Position } } | undefined;
      probeMountMove(from: Position, to: Position, yaw: number): Position | undefined;
      getSessionPairs(): {
        localId?: string; revisionId?: string; chunk: string; ready: boolean;
        local: { player: Position; yaw: number; mount?: Position; state?: string };
        peers: { id: string; player: Position; mount: Position; saddle?: Position; yaw: number; state: string; blend: number; animation?: string }[];
      };
      getIdleActions(): { rider?: string; horse?: string; lastWaste?: MountWasteMarker; propsVisible: boolean };
      getMountWaste(): { count: number; hygiene: number; worker?: string; cleaning: boolean };
      getHotelTint(): { woman: boolean; man: boolean; womanAmount: number; manAmount: number };
      getPerformance(): {drawCalls:number;triangles:number;geometries:number;textures:number;programs:number};
      getSceneState(): { manifestUrl: string; placements: WorldPlacement[]; blockedReason?: string; blocked: boolean; boundary: typeof VALENTINE_BOUNDARY };
      getTacticalAtlas(): ReturnType<typeof loadTacticalAtlas>;
      getTacticalRoute(): ReturnType<TacticalMapController['readRoute']>;
      getTacticalRenderMetrics(): ReturnType<TacticalMapController['readRenderMetrics']>;
      getTacticalRendererState(): {
        viewport: number[]; scissor: number[]; scissorTest: boolean; target: boolean;
        autoClear: boolean; toneMapping: number; exposure: number; clearColor: number; clearAlpha: number;
      };
      getTacticalSession(): ReturnType<TacticalSessionPort['read']>;
      getTacticalActivities(): ReturnType<typeof sampleTacticalActivities>;
      getTacticalNpcs(): { markers: readonly TacticalNpcMarker[];
        world: ReturnType<TownSimulationVisualBridge['inspectTacticalNpcs']>;
        rendered: readonly TacticalNpcMarker[] };
      getTacticalGeometryKey(): ReturnType<TacticalSessionPort['geometryKey']>;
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

export type PlayerSaveState = Pick<SaveGameState, 'pose' | 'activeTimeMs'>;

export interface ValentineRuntimeOptions {
  profileRevision?: SessionProfileRevision;
  initialPlayerState?: PlayerSaveState;
  onRestoreNotice?: (notice: string) => void;
  onPlayerCapture?: (capture: () => PlayerSaveState) => void;
  startPointId?: string;
  /** Profile mode containing authored building shells and interiors only. */
  emptyProfile?: boolean;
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
  readHudMinimapSettings?: () => HudMinimapSettings;
  readShortcutOverrides?: () => ShortcutOverrides;
  updateHudMinimapSettings?: (patch: Partial<HudMinimapSettings>) => void;
  onTacticalMapReady?: (api: { open(): boolean; close(): void; readonly isOpen: boolean }) => void;
  mouseSensitivity?: () => number;
  scrollSensitivity?: () => number;
  onInteractionMenu?: (menu: {readonly isOpen: boolean;close(): void}) => void;
  onRoadRecovery?: (actions:RoadRecoveryActions) => void;
  /** Id of the player-character model folder (e.g. "cowboy-05"). Default: "cowboy-01". */
  characterId?: string;
  characterColor?: string;
  characterVariantUrl?: string;
  /** Id of the player-horse model folder (e.g. "horse-02"). Default: "horse-01". */
  horseId?: string;
  pairConnection?: PlayerPairConnection;
  onTacticalSession?: (port: TacticalSessionPort) => void;
  onMountWasteMarker?: (event: MountWasteMarker) => void;
  mountWaste?: MountWastePort;
}

export async function startValentineRuntime(root: HTMLElement, renderer: WebGLRenderer, options: ValentineRuntimeOptions = {}): Promise<() => void> {
  const roomPreview = import.meta.env.DEV ? options.devRoomPreview : undefined;
  const inspection = options.inspection;
  const isolatedSimulation = options.isolatedSimulation || Boolean(inspection) || Boolean(roomPreview);
  const baseOnly = options.profileRevision ? options.profileRevision.content.kind === 'base-only' : options.emptyProfile;
  const { manifest, revisions } = options.profileRevision
    ? await loadProfileWorld(options.profileRevision, options.signal)
    : await Promise.all([
    loadValentineManifest(sceneManifestUrl()),
    roomPreview ? Promise.resolve(new Map<string, DraftRevision>()) : PublishedVenueLoader.forSession(options.signal),
  ]).then(([manifest, revisions]) => ({ manifest, revisions }));
  const sceneRevision = !options.profileRevision && options.sceneRevision !== undefined ? options.sceneRevision : revisions.get(VALENTINE_SCENE_TARGET);
  const sceneChanges = (!options.profileRevision ? options.sceneChanges : undefined) ?? sceneRevision?.changes.scene;
  MemorialStore.beginVolatileSession();
  const appliedVenueRevisions = new Map<string, string>();
  const buildings = roomPreview?.registry ?? createBuildingRegistry(BUILDINGS.all.map(original => {
    let building = original;
    for (const target of VALENTINE_TARGETS) {
      const buildingId = target.buildingId === 'saloon' ? 'smithfields-saloon' : target.buildingId;
      const revision = revisions.get(target.id);
      if (!revision || !target.floorId || buildingId !== building.id) continue;
      try {
        const localDraft = exportDraftRevisionToLegacyRoomDraft({
          targetId: revision.targetId, changes: revision.changes,
          baseRevision: 'baseRevision' in revision && typeof revision.baseRevision === 'string'
            ? revision.baseRevision : draftFor(building, target.floorId).baseRevision,
        });
        const updated = applyRoomDraft(building, { ...localDraft, buildingId });
        createBuildingRegistry([updated]);
        building = updated;
        appliedVenueRevisions.set(`${buildingId}/${target.floorId}`, revision.id);
      } catch (error) {
        if (options.profileRevision) throw new Error('Profiländerungen für ' + target.id + ' konnten nicht angewendet werden.', { cause: error });
        console.warn('Valentine venue revision could not be loaded.', target.id, error);
      }
    }
    if (baseOnly) building = { ...building, actions: [], floors: building.floors.map(floor => ({ ...floor, layout: { ...floor.layout, fixtures: [], appearance: floor.layout.appearance && { textures: floor.layout.appearance.textures, models: [] } } })) };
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
  const playable = !roomPreview && !inspection;
  const { character, mount, clothingColor } = resolvePlayerPair(options);
  const npcRequests = buildings.playable.flatMap(building => building.floors.flatMap(floor =>
    (floor.layout.appearance?.models ?? []).flatMap((model, index) =>
      /^interiors\/(?:npcs\/|bank\/teller\.glb$|sheriff\/[^/]*prisoner)/.test(model.url)
        ? [{ id: `${building.id}/${floor.id}/${index}`, baseUrl: sceneAssetUrl(model.url) }] : [])));
  npcRequests.push({ id: 'gunsmith', baseUrl: sceneAssetUrl(GUNSMITH_ASSET) }, { id: 'street-cleaner', baseUrl: STREET_CLEANER_ASSET });
  let localAppearance: string | undefined;
  let npcAppearances: Record<string, string | null> = {};
  if (playable) {
    if (options.pairConnection) npcAppearances = await options.pairConnection.reserveNpcAppearances(npcRequests);
    else {
      const variants = await fetch('/api/character-variants', { signal: options.signal }).then(response =>
        response.ok ? response.json() as Promise<CharacterVariant[]> : []).catch(() => []);
      const appearances = new CharacterVariantRegistry(Array.isArray(variants) ? variants : []);
      localAppearance = appearances.reserve('player:solo', character.url, 'player')?.url;
      for (const npc of npcRequests) if (appearances.supports(npc.baseUrl, 'npc')) {
        npcAppearances[npc.id] = appearances.reserve('npc:' + npc.id, npc.baseUrl, 'npc')?.url ?? null;
      }
    }
  }
  const variantUrl = (value: string | undefined) => isCharacterVariantUrl(value) ? value : undefined;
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
  const withMountPilot = !inspection && !roomPreview && Boolean(mountAnimationProfiles[mount.id]);
  const assignedAppearance = variantUrl(options.characterVariantUrl) ?? localAppearance;
  const characterAsset = assignedAppearance ?? character.url;
  const avatar=new CowboyAvatar(async url => {
    const gltf = await new GLTFLoader().loadAsync(url);
    if (!assignedAppearance && clothingColor.hex) applyPlayerClothingColor(gltf.scene, clothingColor.hex);
    if (inspection) avatar.root.userData.sceneInspection.clips = gltf.animations.map(clip => clip.name);
    return gltf.scene;
  }, characterAsset, withMountPilot);
  if (inspection) avatar.root.userData.sceneInspection = {
    id: avatar.root.name, name: 'Spieler-Cowboy', assetUrl: characterAsset,
    provenance: avatar.root.userData.provenance,
  };
  avatar.setPosition(spawn);
  const cameraController = new OrthographicFollowCamera(Math.max(root.clientWidth, 1) / Math.max(root.clientHeight, 1));
  const sensitivity = (read: (()=>number)|undefined):number=>{
    try {const value=read?.()??1;return Number.isFinite(value)?Math.max(.5,Math.min(1.5,value)):1;}
    catch(error){console.error('Could not read input sensitivity.',error);return 1;}
  };
  cameraController.enableSmoothing(!options.reducedMotion?.());
  const cameraClearance = (from: Vector3, to: Vector3) => collision.cameraClearance(from, to);
  const loader = new GLTFLoader();
  const textureLoader = new TextureLoader();
  const assets = new ModelAssetCache(async (asset) => {
    const gunsmithAppearance = asset === GUNSMITH_ASSET ? npcAppearances.gunsmith : undefined;
    if (gunsmithAppearance === null) throw new Error('NPC appearance pool exhausted: gunsmith');
    const gltf = await loader.loadAsync(variantUrl(gunsmithAppearance) ?? variantUrl(asset) ?? sceneAssetUrl(asset));
    if (asset === BARTENDER_ASSET) prepareBartenderSkin(gltf.scene);
    if (asset === SHERIFF_ASSET) prepareSheriffSkin(gltf.scene);
    prepareDrawableMaterialPreview(gltf.scene);
    await prepareSourceAppearance(gltf.scene,{asset,loadTexture:url=>textureLoader.loadAsync(url)});
    await prepareTerrainFourLayerPreview(gltf.scene, (url) => textureLoader.loadAsync(url));
    selectHighestDrawableLod(gltf.scene);
    return { scene: gltf.scene, animations: gltf.animations ?? [] };
  });
  const occluders: Group[] = [];
  const profileManifest = baseOnly ? { ...manifest, placements: manifest.placements.filter(isBasePlacement) } : manifest;
  const world = new WorldChunkManager(profileManifest, async (placement: WorldPlacement) => {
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
    if (baseOnly) selectBaseNodes(placement.id, instance);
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
  const appearanceLoads=new Map<`${string}/${string}`,Promise<void>>();
  let appearancesClosed=false;
  const releaseAppearances=()=>{appearancesClosed=true;appearanceLeases.splice(0).forEach(lease=>lease.dispose());};
  const ensureRoomAppearance=(buildingId:string,floorId:string):void=>{
    const key:`${string}/${string}`=`${buildingId}/${floorId}`;
    if(appearanceLoads.has(key))return;
    const floor=buildings.playable.find(building=>building.id===buildingId)?.floors.find(item=>item.id===floorId);
    const room=authoredRooms.get(key);
    if(!floor?.layout.appearance||!room)return;
    const load=installRoomAppearance(room,floor.layout.appearance,async (url,index)=>{
      const assigned = npcAppearances[`${key}/${index}`];
      if (assigned === null) throw new Error(`NPC appearance pool exhausted: ${key}/${index}`);
      return assets.acquire(variantUrl(assigned) ?? url);
    },url=>textureLoader.loadAsync(sceneAssetUrl(url)))
      .then(lease=>{
        if(disposed||appearancesClosed||options.signal?.aborted){lease.dispose();return;}
        appearanceLeases.push(lease);
        if (key === 'val-03-jail-ext/ground' && sheriffOffice) interiorActors.bindVisitor('sheriff', sheriffOffice);
        if(lease.missing.length)console.warn('Interior source visuals missing; keeping fallback.',lease.missing);
      }).catch(error=>console.warn(`Could not load room appearance ${key}; keeping fallback.`,error));
    appearanceLoads.set(key,load);
  };
  const cancelStartup=(): void=> {try {world.dispose();}catch(error){console.error('Could not cancel source startup.',error);}};
  options.signal?.addEventListener('abort',cancelStartup,{once:true});
  let restored = false;
  let playerMount: Group | undefined;
  let mountPilot: MountPilot | undefined;
  let mountRig: MountRig | undefined;
  let validateMountMove: ((from: Position, to: Position, yaw: number) => Position | undefined) | undefined;
  let mountHalfWidth = 0;
  let smokingProps: SmokingProps | undefined;
  let mountedReins: MountedReins | undefined;
  let wasteLayer: MountWasteLayer | undefined;
  const townSimulation = new TownSimulationManager(undefined, { isolated: true });
  if (options.newGame && !roomPreview) townSimulation.resetToNewGame();
  let lastMountWaste: MountWasteMarker | undefined;
  const riderIdle = withMountPilot ? new IdleActionLoop(riderIdleActions) : undefined;
  const mountIdle = withMountPilot ? new IdleActionLoop(horseIdleActions, undefined, undefined, ({ action, id }) => {
    if (action !== 'waste' || !mountPilot || mountPilot.active) return;
    const { position, yaw } = mountPilot;
    const x = position.x - Math.sin(yaw) * 1.10, z = position.z - Math.cos(yaw) * 1.10;
    const y = ground.heightAt(x, z, position.y);
    if (y === undefined || !boundary.allowsMove(position, { x, z })) return;
    const marker = { id, ownerId: options.pairConnection?.localId ?? 'local-player', position: { x, y, z } };
    lastMountWaste = marker;
    wasteLayer?.add(marker);
    options.onMountWasteMarker?.(marker);
  }) : undefined;
  const saved = options.initialPlayerState;
  const mountAsset = playable ? loader.loadAsync(mount.url).catch(
    cause => new Error(`Das Reittier „${mount.label}“ konnte nicht geladen werden. Versuche es erneut.`, { cause }),
  ) : undefined;
  try {
    options.signal?.throwIfAborted();
    if (saved) {
      const pose = saved.pose;
      if ([pose.x, pose.y, pose.z, pose.facing].every(Number.isFinite) && boundary.allowsMove(pose, pose)) {
        await world.prepareSpawnRegion(pose.x, pose.z, initialSpawnPreloadRadius(playable));
        options.signal?.throwIfAborted();
        const height = ground.heightAt(pose.x, pose.z, pose.y);
        const context = spatial.reset(pose);
        const indoor = context.mode === 'indoor';
        if (world.isRegionReady(pose.x, pose.z) && height !== undefined && Math.abs(height - pose.y) < .08
          && !collision.overlapsBody(pose)
          && (indoor ? context.building?.id : null) === pose.buildingId
          && (indoor ? context.floor?.id : null) === pose.floorId) {
          Object.assign(player.position, { x: pose.x, y: height, z: pose.z });
          avatar.root.rotation.y = pose.facing;
          restored = true;
        }
      }
    }
    if (!restored) await world.prepareSpawnRegion(spawn.x, spawn.z, initialSpawnPreloadRadius(playable));
    options.signal?.throwIfAborted();
    const startPosition = restored ? { ...player.position } : roomPreview?.position
      ?? validateRoadSurface(startPoint.position, ground, collision, boundary);
    if (!startPosition) throw new Error(`„${startPoint.label}“ ist zurzeit nicht begehbar. Bitte wähle einen anderen Startpunkt.`);
    Object.assign(player.position, startPosition);
    await avatar.ready;
    options.signal?.throwIfAborted();
    if (mountAsset) {
      if (!avatar.state.sourceLoaded) throw new Error(`Die Spielfigur „${character.label}“ konnte nicht geladen werden. Versuche es erneut.`);
      const gltf = await mountAsset;
      if (gltf instanceof Error) throw gltf;
      playerMount = gltf.scene;
      options.signal?.throwIfAborted();
      playerMount = groundAndScaleModel(playerMount, 2.05);
      const size = new Box3().setFromObject(playerMount).getSize(new Vector3());
      if (![size.x, size.y, size.z].every(value => Number.isFinite(value) && value > 0)) {
        throw new Error(`Das Reittier „${mount.label}“ hat keine gültige Standfläche.`);
      }
      const footprint = { halfWidth: size.x / 2, halfLength: size.z / 2, height: size.y };
      const pairConnection = options.pairConnection;
      const search = (origin: typeof startPosition, exclude?: typeof startPosition) => {
        const nearby = [[1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5], [3, 0], [-3, 0], [0, 3], [0, -3]]
          .flatMap(([dx, dz]) => {
            const point = { x: origin.x + dx, y: origin.y, z: origin.z + dz };
            return traversal.resolve(origin, point) ? [point] : [];
          });
        return findPlayerPairSpawn([origin, ...nearby], footprint, {
          stand: point => world.isPositionReady(point.x, point.z) && !collision.overlapsBody(point) ? point : undefined,
          height: (x, z, y) => world.isPositionReady(x, z) && boundary.allowsMove(origin, { x, z })
            ? ground.heightAt(x, z, y) : undefined,
          clear: (point, volume) => !collision.overlapsBody(point, volume),
          reachable: (from, to) => traversal.resolve(from, to),
          available: pair => !pairConnection?.occupied.some(other => playerPairSpawnsOverlap(pair, other))
            && !(exclude && Math.hypot(exclude.x - pair.mount.x, exclude.z - pair.mount.z) < .1),
        });
      };
      let pair = search(startPosition);
      if (!pair && restored) {
        await world.prepareSpawnRegion(spawn.x, spawn.z);
        options.signal?.throwIfAborted();
        const road = validateRoadSurface(startPoint.position, ground, collision, boundary);
        if (road) pair = search(road);
      }
      if (pair && pairConnection) {
        let result = await pairConnection.commit(pair);
        if (result.status === 'spawn_conflict') {
          // A simultaneous join may reserve the first candidate while these models load.
          await pairConnection.refresh();
          pair = search(startPosition, pair.mount);
          if (pair) result = await pairConnection.commit(pair);
        }
        if (result.status !== 'joined') pair = undefined;
        else pair = result.pair;
        options.signal?.throwIfAborted();
      }
      if (!pair) throw new Error(`Bei „${startPoint.label}“ wurde kein sicherer gemeinsamer Platz für Figur und Reittier gefunden. Wähle einen anderen Startpunkt oder versuche es erneut.`);
      if (restored && (pair.player.x !== startPosition.x || pair.player.z !== startPosition.z)) restored = false;
      Object.assign(player.position, pair.player);
      playerMount.name = 'player-mount';
      playerMount.position.set(pair.mount.x, pair.mount.y, pair.mount.z);
      playerMount.userData.keepOpaque = true;
      playerMount.userData.playerHorse = mount.id;
      playerMount.userData.ownerId = pairConnection?.localId ?? 'local-player';
      avatar.root.userData.ownerId = playerMount.userData.ownerId;
      if (withMountPilot) {
        mountHalfWidth = footprint.halfWidth;
        validateMountMove = (from, to, yaw) => {
          const candidate = { ...to };
          if (!world.isRegionReady(to.x, to.z) || spatial.restrictsRunning(to) || !traversal.resolve(from, candidate)) return undefined;
          const sx = Math.sin(yaw), cx = Math.cos(yaw);
          const rotated = {
            halfWidth: Math.abs(cx) * footprint.halfWidth + Math.abs(sx) * footprint.halfLength,
            halfLength: Math.abs(sx) * footprint.halfWidth + Math.abs(cx) * footprint.halfLength,
            height: footprint.height + .95,
          };
          const steps = Math.max(1, Math.ceil(Math.hypot(candidate.x - from.x, candidate.z - from.z) / .22));
          for (let index = 1; index <= steps; index++) {
            const fraction = index / steps;
            const point = { x: from.x + (candidate.x - from.x) * fraction, z: from.z + (candidate.z - from.z) * fraction, y: candidate.y };
            if (collision.overlapsBody(point, rotated)) return undefined;
          }
          for (const side of [-1, 1]) for (const end of [-1, 1]) {
            const x = candidate.x + side * footprint.halfWidth * cx + end * footprint.halfLength * sx;
            const z = candidate.z - side * footprint.halfWidth * sx + end * footprint.halfLength * cx;
            const height = ground.heightAt(x, z, candidate.y);
            if (height === undefined || Math.abs(height - candidate.y) > .32 || !boundary.allowsMove(candidate, { x, z })) return undefined;
          }
          return candidate;
        };
        mountRig = createPlayerMountRig(playerMount, mount.id, gltf.animations);
        mountPilot = new MountPilot(pair.mount, 0, footprint.halfWidth + .38, {
          prepareSide(from, to) {
            const side = { ...to };
            // A transfer within the preloaded spawn chunk only needs local terrain and collision.
            const sameChunk = getChunkId(from.x, from.z) === getChunkId(side.x, side.z);
            const ready = sameChunk ? world.isPositionReady(side.x, side.z) : world.isRegionReady(side.x, side.z);
            if (!ready || !traversal.resolve(from, side)
              || Math.abs(side.y - to.y) > .4 || collision.overlapsBody(side)) return undefined;
            return side;
          },
          move: validateMountMove,
        }, mountRig.strideAtSpeed);
      }
      scene.add(playerMount);
      root.dataset.playerMount = mount.id;
    }
    avatar.setPosition(player.position);
    scene.add(avatar.root);
    root.dataset.playerAvatar = avatar.state.sourceLoaded ? character.id : 'cowboy-fallback';
    root.dataset.playerClothingColor = clothingColor.id;
  }
  catch(error) {
    world.dispose();releaseAppearances();authoredRooms.forEach(room=>room.dispose());avatar.dispose();
    mountRig?.dispose?.();
    if (playerMount) disposeObjectResources(playerMount);
    else void mountAsset?.then(gltf => {
      if (!(gltf instanceof Error)) disposeObjectResources(gltf.scene);
    }).catch(cause => console.warn('Could not dispose the canceled player mount.', cause));
    wasteLayer?.dispose();
    MemorialStore.endVolatileSession();throw error;
  }
  finally { options.signal?.removeEventListener('abort',cancelStartup); }
  if (saved && !restored) {
    try { options.onRestoreNotice?.('Am gespeicherten Standort war kein sicherer Start mit Reittier möglich. Beide starten an einem geprüften Ersatzpunkt.'); }
    catch (error) { console.error('Restore notice failed.', error); }
  }
  const quakeEnabled = isPlayableMinigame('quake-valentine', 'valentine-ffa');
  const quakePoi = quakeEnabled ? pois.find((p) => p.category === 'quake-valentine') : undefined;
  if (quakePoi && !baseOnly) {
    const py = ground.heightAt(quakePoi.position.x, quakePoi.position.z, quakePoi.position.y + 4);
    if (py !== undefined) quakePoi.position.y = py;
  }
  const quakePortal = quakePoi && !baseOnly ? createQuakePortalBeacon(scene, quakePoi.position, quakePoi.manifestRef ?? 'valentine:quake-arena-gate') : undefined;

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
  venues.readStationTrainStatus = () => townSimulation.getState().trade.trainDelivery.status;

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
  if (isPlayableMinigame('wettsaufen', 'counter-duel')) {
    venues.onBartenderDuel = () => {
      if (venues.flirtLocation !== 'smithfields-saloon') return;
      const action = buildings.byId.get('smithfields-saloon')?.actions.find(item => item.id === 'wettsaufen');
      if (!action?.gameId || !action.variantId) return;
      venues.close(false);
      void darts.open(action.gameId, action.variantId, {buildingId:'smithfields-saloon',floorId:'ground',actionId:'bartender-duel'});
    };
  }
  if (quakeEnabled) {
    venues.onQuakeArena = () => {
      venues.close(false);
      void darts.open('quake-valentine', 'valentine-ffa', { buildingId: 'bank', floorId: 'ground', actionId: 'bank-clerk' });
    };
  }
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
  const sheriffChair = authoredRooms.get('val-03-jail-ext/ground')?.walls.getObjectByName('office-chair');
  const blocksSheriffWalk = (from: Position, to: Position) =>
    collision.blocksTransition(from, to, sheriffChair instanceof Mesh ? sheriffChair : undefined);
  const hotelUpper = visitorRoom('hotel', 'upper');
  if (!baseOnly && hotelLobby) interiorActors.bindVisitor('hotel_guest', hotelLobby, hotelUpper);
  const hotelGuest = interiorActors.visitorMotion('hotel_guest');
  const hotelClerk = hotelLobby?.interior.getObjectByName('original-hotelier-clerk-npc')
    ?? hotelLobby?.interior.getObjectByName('hotelier-clerk-npc');
  const saloonRoom = visitorRoom('smithfields-saloon', 'ground');
  const saloonPatrons = !baseOnly && saloonRoom
    ? new SaloonPatrons(saloonRoom.interior, saloonRoom.layout.floorY) : undefined;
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
  // Standard ambient horses use the shared Animals model – never player-horse assets.
  const hitchedHorsesList = baseOnly ? [] : mapCompletion.decorativeWorldObjects.animals.hitchedHorses;
  const AMBIENT_HORSE_URL = '/runtime/animals/horse-3d-model_rigged.glb';
  const horseMeshes: Group[] = [];
  if (typeof window !== 'undefined') {
    // Load the ambient horse GLB once, then clone for each hitching post.
    loader.load(AMBIENT_HORSE_URL, (gltf) => {
      if (disposed || options.signal?.aborted) { disposeObjectResources(gltf.scene); return; }
      hitchedHorsesList.forEach((h) => {
        if (disposed) return;
        const horse = groundAndScaleModel(cloneSkinned(gltf.scene) as Group, 2.05);
        horse.rotation.y = h.yaw + Math.PI / 2;
        const offsetX = Math.sin(horse.rotation.y) * 0.75;
        const offsetZ = Math.cos(horse.rotation.y) * 0.75;
        const hx = h.position.x + offsetX;
        const hz = h.position.z + offsetZ;
        const terrain = ground.heightAt(hx, hz) ?? 118;
        const hy = ground.heightAt(hx, hz, terrain + 0.8) ?? terrain;
        horse.position.set(hx, hy, hz);
        horse.userData.keepOpaque = true;
        if (inspection) horse.userData.sceneInspection = {
          id: h.id, name: h.coat, assetUrl: AMBIENT_HORSE_URL, state: 'hitched',
          clips: gltf.animations.map(clip => clip.name), provenance: 'authored-gameplay',
        };
        horse.updateMatrixWorld(true);
        const horseBounds = new Box3().setFromObject(horse);
        if (Number.isFinite(horseBounds.min.y)) horse.position.y += hy - horseBounds.min.y;
        scene.add(horse);
        horseMeshes.push(horse);
      });
    }, undefined, (err) => { console.warn('[ValentineRuntime] Could not load ambient horse:', err); });
  }

  if (playerMount) horseMeshes.push(playerMount);
  const spawnPose = (pair: JoinedPlayerPair): PlayerPairPose => ({
    player: { ...pair.player, yaw: 0 }, mount: { ...pair.mount, yaw: 0, speed: 0, phase: 0 },
    mountState: 'standing', seatBlend: 0,
  });
  type RemotePair = {
    avatar: CowboyAvatar; mount?: Group; rig?: MountRig; halfWidth: number;
    start: PlayerPairPose; current: PlayerPairPose; target: PlayerPairPose; interpolation: number;
  };
  const remotePairs = new Map<string, RemotePair>();
  const removeRemote = (id: string) => {
    const remote = remotePairs.get(id);
    if (!remote) return;
    remotePairs.delete(id);
    remote.avatar.dispose();
    remote.rig?.dispose?.();
    if (remote.mount) {
      remote.mount.removeFromParent();
      disposeObjectResources(remote.mount);
    }
    root.dataset.remotePairs = String(Array.from(remotePairs.values()).filter(pair => pair.mount?.parent === scene).length);
  };
  const stopPairObservation = options.pairConnection?.observe(pairs => {
    const owners = new Set(pairs.map(pair => pair.ownerId));
    for (const id of remotePairs.keys()) if (!owners.has(id)) removeRemote(id);
    for (const pair of pairs) {
      const previous = remotePairs.get(pair.ownerId);
      if (previous) {
        if (pair.pose && previous.target !== pair.pose) {
          previous.start = previous.current;
          previous.target = pair.pose;
          previous.interpolation = 0;
        }
        continue;
      }
      const models = resolvePlayerPair(pair);
      const remoteAppearance = variantUrl(pair.characterVariantUrl);
      const pose = pair.pose ?? spawnPose(pair);
      const remote: RemotePair = {
        start: pose, current: pose, target: pose, interpolation: 1, halfWidth: pair.footprint.halfWidth,
        avatar: new CowboyAvatar(async url => {
          const source = (await loader.loadAsync(url)).scene;
          if (!remoteAppearance && models.clothingColor.hex) applyPlayerClothingColor(source, models.clothingColor.hex);
          return source;
        }, remoteAppearance ?? models.character.url),
      };
      remotePairs.set(pair.ownerId, remote);
      void (async () => {
        try {
          const gltf = await loader.loadAsync(models.mount.url);
          remote.mount = groundAndScaleModel(gltf.scene, 2.05);
          if (remotePairs.get(pair.ownerId) !== remote) {
            disposeObjectResources(remote.mount);
            return;
          }
          await remote.avatar.ready;
          if (remotePairs.get(pair.ownerId) !== remote) return;
          if (!remote.avatar.state.sourceLoaded) throw new Error('Remote player model failed to load.');
          const profile = mountAnimationProfiles[models.mount.id];
          if (profile) remote.rig = createPlayerMountRig(remote.mount, models.mount.id, gltf.animations);
          remote.current = remote.start = remote.target;
          remote.interpolation = 1;
          remote.avatar.setPosition(remote.current.player);
          remote.mount.position.set(remote.current.mount.x, remote.current.mount.y, remote.current.mount.z);
          remote.mount.userData.keepOpaque = true;
          remote.mount.userData.ownerId = pair.ownerId;
          scene.add(remote.avatar.root, remote.mount);
          root.dataset.remotePairs = String(Array.from(remotePairs.values()).filter(pair => pair.mount?.parent === scene).length);
        } catch (error) {
          if (remotePairs.get(pair.ownerId) === remote) removeRemote(pair.ownerId);
          console.error('Das Spielerpaar konnte nicht dargestellt werden.', error);
        }
      })();
    }
  });
  let lastPairPoseAt = -Infinity;
  const syncPlayerPairs = (now: number, delta: number, riderGround: Position, seatBlend: number) => {
    if (options.pairConnection && playerMount && now - lastPairPoseAt >= PAIR_POSE_INTERVAL_MS) {
      lastPairPoseAt = now;
      const yaw = (value: number) => Math.atan2(Math.sin(value), Math.cos(value));
      options.pairConnection.sendPose({
        player: { ...riderGround, yaw: yaw(avatar.root.rotation.y) },
        mount: { ...playerMount.position, yaw: yaw(playerMount.rotation.y), speed: mountPilot?.speed ?? 0, phase: mountPilot?.phase ?? 0 },
        mountState: mountPilot?.state ?? 'standing', seatBlend,
      });
    }
    for (const remote of remotePairs.values()) {
      remote.interpolation = Math.min(1, remote.interpolation + delta * 1000 / PAIR_POSE_INTERVAL_MS);
      const pose = interpolatePairPose(remote.start, remote.target, remote.interpolation);
      remote.current = pose;
      if (remote.mount?.parent !== scene) continue;
      remote.avatar.update(pose.player, delta);
      remote.avatar.root.rotation.y = pose.player.yaw;
      if (!remote.rig) {
        remote.mount.position.set(pose.mount.x, pose.mount.y, pose.mount.z);
        remote.mount.rotation.y = pose.mount.yaw;
        continue;
      }
      const blend = pose.seatBlend;
      remote.rig.update({ position: pose.mount, yaw: pose.mount.yaw, speed: pose.mount.speed, phase: pose.mount.phase,
        state: pose.mountState, progress: pose.mountState === 'dismounting' ? 1 - blend : blend, seatBlend: blend }, delta);
      if (blend > 0) remote.avatar.applyMountedPose({
        contacts: remote.rig.contacts, ground: pose.player, saddle: remote.rig.saddleWorld,
        yaw: pose.mount.yaw, weight: blend * blend * (3 - 2 * blend), rise: Math.sin(blend * Math.PI) * .26,
        lean: remote.rig.riderLean, bounce: remote.rig.riderBounce, halfWidth: remote.halfWidth,
      });
    }
  };
  const tacticalStore = new TacticalSessionStore(
    () => tacticalPlayerPin(options.pairConnection?.localId ?? 'local-player',
      { ...player.position, yaw: avatar.root.rotation.y }, mountPilot?.state ?? 'standing'),
    () => Array.from(remotePairs, ([id, remote]) => tacticalPlayerPin(id, remote.current.player, remote.current.mountState)),
  );
  let geometryKey: Promise<string> | undefined;
  const getTacticalGeometryKey = () => geometryKey ??= (async () => {
    let digest = options.profileRevision?.content.manifestSha256;
    if (!digest) {
      const bytes = new TextEncoder().encode(JSON.stringify(manifest));
      const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
      digest = Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('');
    }
    const publications = Object.fromEntries(Array.from(revisions, ([target, revision]) => [target, revision.id]));
    if (sceneRevision) publications[VALENTINE_SCENE_TARGET] = sceneRevision.id;
    return tacticalGeometryKey(digest, publications, baseOnly);
  })();

  const npcLayer = new TacticalNpcLayer();
  const tacticalPatrols = !baseOnly && !inspection && !roomPreview
    && (!options.pairConnection || !options.profileRevision?.content.publishedRevisions[VALENTINE_SCENE_TARGET]);
  const simulationControls = {
    damageBuilding: (id: string, amount: number) => townSimulation.damageBuilding(id, amount),
    reset: () => {
      townSimulation.resetToNewGame();
      npcLayer.resetLocal();
      if (wasteLayer) townSimulation.setMountWasteCount(wasteLayer.size);
    },
    dispatchWagon: () => townSimulation.dispatchWagon(),
  };
  const townSimBridge = baseOnly ? undefined : new TownSimulationVisualBridge({
    scene,
    ground,
    signal: options.signal,
    simManager: townSimulation,
    changes: sceneChanges,
    canMove: (from, to) => Boolean(traversal.resolve(from, to)),
    isRegionReady: (x, z) => world.isPositionReady(x, z),
    tacticalPatrols,
    onDiagnostics: inspection?.onDiagnostics,
  });
  const indoorPlacements=new Set(buildings.playable.flatMap(b=>b.sourcePlacementIds));
  const outdoorPois = baseOnly ? [] : pois.filter(poi => isOutdoorPoi(poi, indoorPlacements));
  const minigameNames = new Map(MINIGAMES.all.map(game => [game.id, game.name ?? game.id]));
  const tacticalOffers = resolveTacticalOffers({
    buildings: buildings.playable.map(building => ({ ...building, actions: building.actions.filter(action => !venues.supports(action.kind)) })),
    pois: outdoorPois.filter(poi => !venues.supports(poi.category)),
    minigame: (gameId, variantId) => MINIGAMES.isPlayable(gameId, variantId) ? minigameNames.get(gameId) : undefined,
    roomMinigame: (id, gameId, variantId) => id === TACTICAL_STABLE_RACE.id && gameId === TACTICAL_STABLE_RACE.gameId
      && variantId === TACTICAL_STABLE_RACE.variantId ? minigameNames.get(gameId) : undefined,
  });
  const readTacticalActivities = () => {
    const source = tacticalStore.readActivitySource();
    return sampleTacticalActivities(tacticalOffers, source?.entries ?? [], source?.serverTimeMs ?? Date.now(), darts.activeSession);
  };
  const activeHints=()=>baseOnly?[]:resolveProximityHints(spatial.current,player.position,(from,to)=>!collision.blocksTransition(from,to),action=>{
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
    if (baseOnly) return undefined;
    const context=spatial.current;
    if(context.mode==='indoor'){const current=nearbyAction();return current?{id:'authored-'+current.building.id+'-'+current.action.id,name:lobbySeatLabel(current.action.kind,current.action.label)??current.action.id,
      category:'building-action',position:current.hint.position,radius:current.action.radius!}:undefined;}
    const reading = (mapCompletion as { cemeteryReading?: RuntimePoi }).cemeteryReading;
    if (!reading) return outdoorPois.find((poi)=>Math.hypot(player.position.x-poi.position.x,player.position.z-poi.position.z)<=poi.radius);
    const atReading = Math.hypot(player.position.x - reading.position.x, player.position.z - reading.position.z) <= reading.radius
      && Math.abs(player.position.y - reading.position.y) <= 0.6;
    if (atReading && !collision.blocksTransition(player.position, reading.position)) return reading;
    return outdoorPois.find((poi)=>Math.hypot(player.position.x-poi.position.x,player.position.z-poi.position.z)<=poi.radius);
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
  const openPoi = (actionId?: string, conversation?: 'sheriff' | 'hotel_guest' | 'hotel_bed' | 'bartender_flirt' | 'town-routine'): void => {
    if (isolatedSimulation && inspection) return;
    movePath.target=undefined;pressed.clear();movementMode.cancel();gestures?.cancel();
    if (coffeeUse?.active) return;
    if (lobbySeating.active) {
      lobbySeating.stand();
      return;
    }
    if (conversation === 'town-routine') {
      const current = nearbyConversation();
      if (current?.kind === conversation) venues.openTownRoutine(current.name, current.line);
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
      const variant = outdoorMinigameVariant(poi.category);
      if(venues.supports(poi.category))venues.open(poi.category);
      else if(variant && isPlayableMinigame(poi.category, variant)) void darts.open(poi.category,variant,{buildingId:'valentine-outdoors',floorId:'ground',actionId:poi.id});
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
    try {const outdoorQuake = quakeEnabled && !nearbyAction() && nearbyPoi()?.category === 'quake-valentine';
      if(!event || event.defaultPrevented || !dartsPrompt.isConnected || inputCaptured() || hotel.active || (!lobbySeating.active && !nearbyAction() && !outdoorQuake))return;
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
  const canUseMount = (): boolean => !inputCaptured() && !mazdaController.isDriving && !hotel.active
    && !lobbySeating.active && !coffeeUse?.active && !wasteLayer?.cleaning && spatial.current.mode !== 'indoor';
  const activateMount = (): boolean => {
    if (!mountPilot || !canUseMount() || !mountPilot.canInteract(player.position)) return false;
    mountPilot.interact(player.position);
    pressed.clear();
    movementMode.cancel();
    movePath.target = undefined;
    return true;
  };
  const onReenterClick = (event: MouseEvent): void => {
    try {
      if (event && !event.defaultPrevented && reenterPrompt.isConnected && !reenterPrompt.hidden
        && (activateMount() || reenterVehicle())) event.preventDefault();
    } catch (error) { console.error('Could not re-enter the Mazda.', error); }
  };
  reenterPrompt.addEventListener('click', onReenterClick);
  const staminaBar = document.createElement('progress');
  staminaBar.className = 'rdo-mount-stamina';
  staminaBar.setAttribute('aria-label', 'Pferdeausdauer');
  staminaBar.max = 100;
  staminaBar.hidden = true;
  root.append(staminaBar);
  const wastePrompt = document.createElement('button');
  wastePrompt.type = 'button';
  wastePrompt.textContent = 'Pferdeäpfel entfernen';
  wastePrompt.className = 'rdo-activity-prompt';
  wastePrompt.hidden = true;
  root.append(wastePrompt);
  const activateWaste = (): boolean => {
    if (!wasteLayer || inputCaptured() || mountPilot?.active || mazdaController.isDriving || lobbySeating.active
      || hotel.active || coffeeUse?.active || !wasteLayer.beginCleaning(player.position)) return false;
    pressed.clear(); movePath.target = undefined;
    return true;
  };
  const onWasteClick = (event: MouseEvent): void => {
    try {
      if (event && !event.defaultPrevented && wastePrompt.isConnected && !wastePrompt.hidden && activateWaste()) event.preventDefault();
    } catch (error) { console.error('Straßenreinigung konnte nicht gestartet werden.', error); }
  };
  wastePrompt.addEventListener('click', onWasteClick);
  const npcPrompt = document.createElement('button');
  npcPrompt.type = 'button';
  npcPrompt.className = 'rdo-activity-prompt';
  npcPrompt.hidden = true;
  root.append(npcPrompt);
  const npcPosition = new Vector3();
  const npcProjection = new Vector3();
  const townConversation = (current: { actor: Group; name: string; line: string }) => {
    current.actor.getWorldPosition(npcPosition);
    const label = `Mit ${current.name} reden`;
    return { ...current, kind: 'town-routine', label, greeting: label } as const;
  };
  const nearbyConversation = () => {
    const context = spatial.current;
    if (context.mode !== 'indoor') {
      if (inspection || nearbyPoi() || mountPilot?.active || (canUseMount() && mountPilot?.canInteract(player.position))) return;
      const current = townSimBridge?.nearbyTownActor(player.position, (from, to) => !collision.blocksTransition(from, to));
      return current && townConversation(current);
    }
    if (!context.building || !context.floor) return;
    const room = authoredRooms.get(`${context.building.id}/${context.floor.id}`)?.interior;
    if (!room?.visible) return;
    if (!inspection && room === saloonRoom?.interior && !nearbyAction() && !activeHints().some(hint => hint.kind === 'exit')) {
      const patron = saloonPatrons?.nearby(player.position, (from, to) => collision.blocksTransition(from, to));
      if (patron) return townConversation(patron);
    }
    const kind = context.building.id === 'hotel' ? 'hotel_guest'
      : context.building.id === 'smithfields-saloon' ? 'bartender_flirt'
      : context.building.id === 'val-03-jail-ext' && context.floor.id === 'ground' ? 'sheriff' : undefined;
    if (!kind || kind === 'hotel_guest' && hotel.controlsGuest) return;
    if (kind === 'sheriff' && activeHints().some(hint => hint.kind === 'action' || hint.kind === 'exit')) return;
    if (kind === 'hotel_guest' && context.floor.id === 'upper') {
      const actor = hotelGuest?.actor;
      if (!hotelGuest?.resting || !actor || actor.parent !== room || !bedMarks) return;
      if (Math.min(Math.hypot(player.position.x - bedMarks.foot.x, player.position.z - bedMarks.foot.z),
        Math.hypot(player.position.x - bedMarks.side.x, player.position.z - bedMarks.side.z)) > 1.65) return;
      if (![bedMarks.foot, bedMarks.side].some(mark => !collision.blocksTransition(player.position, mark))) return;
      actor.getWorldPosition(npcPosition);
      return { kind: 'hotel_bed', actor, label: 'In das Bett steigen', greeting: 'In das Bett steigen' } as const;
    }
    const actor = kind === 'bartender_flirt' ? room.getObjectByName('original-bartender-npc')
      : kind === 'sheriff' ? room.getObjectByName('original-sheriff-npc') ?? room.getObjectByName('sheriff-npc')
      : interiorActors.visitor(kind);
    if (!actor || actor.parent !== room || !actor.visible
      || kind !== 'sheriff' && !String(actor.userData.sourceAsset).includes('smart-mesh-')) return;
    actor.getWorldPosition(npcPosition);
    const position = player.position;
    const distance = Math.hypot(npcPosition.x - position.x, npcPosition.z - position.z);
    if (distance > (kind === 'bartender_flirt' ? 3 : 2.55) || Math.abs(npcPosition.y - position.y) > .75) return;
    if (kind !== 'bartender_flirt' && distance > .8) {
      const fraction = (distance - .8) / distance;
      const nearActor = { x: position.x + (npcPosition.x - position.x) * fraction, y: position.y,
        z: position.z + (npcPosition.z - position.z) * fraction };
      if (kind === 'sheriff' ? blocksSheriffWalk(position, nearActor) : collision.blocksTransition(position, nearActor)) return;
    }
    if (kind === 'sheriff') return { kind, actor, label: 'Mit der Polizistin reden', greeting: 'Mit der Polizistin reden' } as const;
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
    if(mountPilot?.active) return Promise.resolve({status:'unavailable',message:'Steige zum Zurücksetzen zuerst ab.'});
    hotel.cancel();recovering=true;movementMode.cancel();pressed.clear();movePath.target=undefined;gestures?.cancel();player.setMovement({forward:0,right:0});menu.close();darts.close();venues.close();
    pendingRecovery=(async()=>{
      try {recoveryResult=await recovery.reset();return recoveryResult;}
      finally {
        try {if(!disposed && !options.signal?.aborted) await world.update(player.position.x,player.position.z);}
        finally {recovering=false;pendingRecovery=undefined;}
      }
    })();return pendingRecovery;
  }};
  let tacticalMap: TacticalMapController | undefined;
  const loadSessionAtlas = async () => {
    const { loadTacticalAtlas } = await import('./tactical/TacticalAtlas');
    return loadTacticalAtlas({
      manifest: profileManifest,
      sourceManifest: manifest,
      buildings,
      manifestSha256: options.profileRevision?.content.manifestSha256 ?? undefined,
      pois: baseOnly ? [] : pois,
      publications: revisions,
    }, options.signal);
  };
  const evidenceBuild = import.meta.env.VITE_RDO_SESSION_EVIDENCE === '1';
  const previewApi: Window['__rdoPreview'] = (import.meta.env.DEV || evidenceBuild) && !inspection ? {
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
    probeMountMove: (from, to, yaw) => validateMountMove?.(from, to, yaw),
    getMountPilot: () => mountPilot && mountRig ? {
      state: mountPilot.state, gait: mountPilot.gait.name, speed: mountPilot.speed, phase: mountPilot.phase,
      stamina: mountPilot.stamina, calling: mountPilot.calling,
      yaw: mountPilot.yaw, position: { ...mountPilot.position }, saddle: { ...mountRig.saddleWorld }, notice: mountPilot.notice,
      animation: mountRig.animation, reins: { left: { ...mountRig.reinOrigins.left }, right: { ...mountRig.reinOrigins.right } },
    } : undefined,
    getSessionPairs: () => ({
      localId: options.pairConnection?.localId, revisionId: options.profileRevision?.id,
      chunk: getChunkId(player.position.x, player.position.z), ready: world.isPositionReady(player.position.x, player.position.z),
      local: { player: avatar.root.position, yaw: avatar.root.rotation.y, mount: playerMount?.position, state: mountPilot?.state },
      peers: Array.from(remotePairs).flatMap(([id, remote]) => remote.mount?.parent === scene ? [{
        id, player: remote.avatar.root.position, mount: remote.mount.position, saddle: remote.rig?.saddleWorld,
        yaw: remote.avatar.root.rotation.y, state: remote.current.mountState, blend: remote.current.seatBlend, animation: remote.rig?.animation,
      }] : []),
    }),
    getIdleActions: () => ({
      rider: riderIdle?.frame?.action, horse: mountIdle?.frame?.action,
      lastWaste: lastMountWaste, propsVisible: smokingProps?.root.visible ?? false,
    }),
    getMountWaste: () => ({
      count: wasteLayer?.size ?? 0, hygiene: townSimulation.getState().cleanliness.townCleanliness,
      worker: wasteLayer?.workerPhase, cleaning: wasteLayer?.cleaning ?? false,
    }),
    getHotelTint:()=>hotel.tintProbe(),
    getPerformance:()=>({drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,
      geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,programs:renderer.info.programs?.length??0}),
    getSceneState: () => ({ manifestUrl: sceneManifestUrl(), placements: manifest.placements, blockedReason, blocked: player.blocked,
      boundary: VALENTINE_BOUNDARY }),
    getTacticalAtlas: loadSessionAtlas,
    getTacticalRoute: () => tacticalMap?.readRoute(),
    getTacticalRenderMetrics: () => tacticalMap?.readRenderMetrics(),
    getTacticalRendererState: () => ({
      viewport: renderer.getViewport(new Vector4()).toArray(), scissor: renderer.getScissor(new Vector4()).toArray(),
      scissorTest: renderer.getScissorTest(), target: Boolean(renderer.getRenderTarget()),
      autoClear: renderer.autoClear, toneMapping: renderer.toneMapping, exposure: renderer.toneMappingExposure,
      clearColor: renderer.getClearColor(new Color()).getHex(), clearAlpha: renderer.getClearAlpha(),
    }),
    getTacticalSession: () => tacticalStore.read(),
    getTacticalActivities: readTacticalActivities,
    getTacticalNpcs: () => ({
      markers: townSimBridge?.readTacticalNpcs() ?? [],
      world: townSimBridge?.inspectTacticalNpcs() ?? [],
      rendered: tacticalMap?.readNpcMarkers() ?? [],
    }),
    getTacticalGeometryKey,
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
  const inputCaptured=():boolean=>recovering || disposed || menu.isOpen || darts.isOpen || venues.isOpen
    || Boolean(tacticalMap?.isOpen || options.isInputCaptured?.()) || !root.isConnected;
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
    onRotate:delta=>{if (!inspection?.fixedCamera) cameraController.rotate(delta*sensitivity(options.mouseSensitivity));},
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
      if (mountPilot?.active) return;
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
      if (inspection || mountPilot?.active) return;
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
        const activeBindings = resolveEffectiveBindings(options.readShortcutOverrides?.());
        if (matchesShortcut(event, activeBindings['vehicle.horn'])) {
          event.preventDefault();
          void venues.mazdaVehicle.audio.playHorn();
          return;
        }
        if (matchesShortcut(event, activeBindings['vehicle.headlights'])) {
          event.preventDefault();
          mazdaController.toggleHeadlights();
          return;
        }
        if (matchesShortcut(event, activeBindings['vehicle.radioNext'])) {
          event.preventDefault();
          mazdaController.nextRadioStation();
          return;
        }
        if (matchesShortcut(event, activeBindings['vehicle.camOverhead']) || matchesShortcut(event, activeBindings['vehicle.camChase'])) {
          event.preventDefault();
          mazdaController.toggleCameraMode(matchesShortcut(event, activeBindings['vehicle.camOverhead']) ? 'overhead' : 'chase');
          return;
        }
        if (matchesShortcut(event, activeBindings['vehicle.escort'])) {
          event.preventDefault();
          mazdaController.triggerEscortAction();
          return;
        }
        if (matchesShortcut(event, activeBindings['vehicle.exit'])) {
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
      if (!event.repeat && key === FOOT_KEYS.interact
        && (activateMount() || !mountPilot?.active && !wasteLayer?.cleaning && (reenterVehicle() || activateWaste()))) {
        event.preventDefault();
        return;
      }
      if (!event.repeat && key === FOOT_KEYS.callMount && canUseMount() && mountPilot?.call(player.position)) {
        event.preventDefault();
        return;
      }
      if (!menu.isOpen) {
        if(walkKeys.includes(event.key.toLowerCase()))movePath.target=undefined;
        if(orbitKeys.includes(event.key.toLowerCase()))event.preventDefault();
        pressed.add(event.key.toLowerCase());
        if(event.key===FOOT_KEYS.run)movementMode.setShift(true);
      }
      if (!mountPilot?.active && !wasteLayer?.cleaning) interactions.handleKey(event);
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
      cameraController.adjustZoom(event.deltaY * scale * sensitivity(options.scrollSensitivity));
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
  let activeTimeMs = saved?.activeTimeMs ?? 0;
  const capture = (): PlayerSaveState => {
    if (disposed || recovering || frameFailed || !root.isConnected) throw new Error('Die Szene ist nicht speicherbereit.');
    if (darts.isOpen || venues.isOpen || mazdaController.isDriving || mountPilot?.active || wasteLayer?.cleaning || lobbySeating.active || hotel.active || coffeeUse?.active)
      throw new Error('Bitte beende die laufende Aktion und speichere zu Fuß.');
    const context = spatial.current;
    const facing = avatar.root.rotation.y;
    return { activeTimeMs: Math.floor(activeTimeMs), pose: { ...player.position,
      facing: Math.atan2(Math.sin(facing), Math.cos(facing)),
      buildingId: context.mode === 'indoor' ? context.building!.id : null,
      floorId: context.mode === 'indoor' ? context.floor!.id : null } };
  };
  try { options.onPlayerCapture?.(capture); } catch (error) { console.error('Capture binding failed.', error); }
  let lastInspectionSample = 0;
  let lastRoadObservation=0;
  let renderWidth = 0;
  let renderHeight = 0;
  const render = (now: number): void => {
    if (disposed) return;
    try {
      if (darts.isOpen) { previous = now; return; }
      const frameMs = now - previous;
      const delta = Math.min(frameMs / 1000, 0.5);
      const motionDelta=movementFrameDelta(delta);
      previous = now;
      const captured=inputCaptured() || isEditableTarget(document.activeElement) || frameFailed;
      if (!captured && !document.hidden) activeTimeMs += Math.max(0, delta * 1000);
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
      const requestingMove = Math.hypot(movement.forward, movement.right) >= .01;
      player.setMovement(captured || coffeeUse?.active || wasteLayer?.cleaning ? {forward:0,right:0} : movement);
      blockedReason = undefined;
      const previousPosition={...player.position};
      if (mountPilot?.active) {
        const state = mountPilot.state;
        if (!captured) mountPilot.update(motionDelta, movement, pressed.has(FOOT_KEYS.run.toLowerCase()));
        player.setMovement({ forward: 0, right: 0 });
        if (mountPilot.state === 'riding') Object.assign(player.position, mountPilot.position);
        else if (state === 'dismounting' && !mountPilot.active) Object.assign(player.position, mountPilot.riderGround);
      } else {
        player.update(motionDelta);
        if (!captured) mountPilot?.update(motionDelta, movement, false, canUseMount() ? player.position : undefined);
      }
      if (mountRig && mountPilot) {
        mountIdle?.update(Math.min(.25, delta), !captured && !document.hidden && !mountPilot.active && !mountPilot.calling);
        mountRig.update(mountPilot, captured ? 0 : motionDelta, mountIdle?.pose);
        staminaBar.hidden = captured || mountPilot.state !== 'riding';
        const endurance = Math.round(mountPilot.stamina * 100);
        if (staminaBar.value !== endurance) staminaBar.value = endurance;
      }
      wasteLayer?.update(motionDelta, player.position, !captured && !requestingMove && !mountPilot?.active, !document.hidden && !captured);
      if(player.blocked)movePath.target=undefined;
      if (mazdaController.isDriving) {
        mazdaController.update(delta, pressed);
      }
      shedGarageDoor?.update(delta);
      if (!inspection || inspection.onSimulation) townSimulation.update(delta);
      if (!inspection?.fixedCamera && townSimBridge) {
        if (tacticalPatrols && !options.pairConnection) npcLayer.advanceLocal(delta, id => townSimBridge.isLocalPatrolActive(id));
        const npcs = options.pairConnection ? npcLayer.sampleRoom(tacticalStore.readNpcSource()) : npcLayer.sampleSolo();
        townSimBridge.update(delta, npcs);
      }
      const terrainHeight = ground.heightAt(player.position.x, player.position.z, player.position.y);
      // Floors select presentation and actions; physical support supplies height,
      // including the ramp between two registered floors.
      if (terrainHeight !== undefined) {
        player.position.y = terrainHeight;
      }
      spatial.update(previousPosition,player.position,delta);presentation.apply(spatial.current,player.position);
      if(spatial.current.mode==='indoor'&&spatial.current.building&&spatial.current.floor){
        ensureRoomAppearance(spatial.current.building.id,spatial.current.floor.id);
      }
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
      const locationLabel = spatial.current.mode === 'indoor' ? `${spatial.current.building?.name} · ${spatial.current.floor?.label}` : undefined;
      const cleanliness = wasteLayer ? `Hygiene ${townSimulation.getState().cleanliness.townCleanliness} %` : '';
      hud?.update(player.position, nearbyPoi()?.name, minimap.project(player.position), missingModelCount, player.blocked ? blockedReason : undefined,
        [locationLabel, cleanliness, mountPilot?.notice].filter(Boolean).join(' · ') || undefined);
      if(!recovering) {
        void world.update(player.position.x, player.position.z);
        if(!captured && !menu.isOpen && now-lastRoadObservation>=500) {lastRoadObservation=now;recovery.observe(player.position);}
      }
      const target = new Vector3(player.position.x, player.position.y, player.position.z);
      const width = Math.max(root.clientWidth, 1);
      const height = Math.max(root.clientHeight, 1);
      const aspect = width / height;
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
      const standingStill = !captured && !document.hidden && !mountPilot?.active && !wasteLayer?.cleaning && !mazdaController.isDriving
        && !flirt && !hotel.active && !lobbySeating.active && !coffeeUse?.active && !movePath.target
        && Math.hypot(movement.forward, movement.right) < .01
        && Math.hypot(player.position.x - previousPosition.x, player.position.z - previousPosition.z) < .002;
      riderIdle?.update(Math.min(.25, delta), standingStill);
      avatar.applyIdleAction(riderIdle?.pose, smokingProps);
      if (wasteLayer?.playerTarget) avatar.applyWasteCleanup(wasteLayer.playerTarget.position, wasteLayer.handContact, wasteLayer.playerProgress);
      let pairRiderGround = player.position;
      let pairSeatBlend = 0;
      if (mountPilot?.active && mountRig) {
        const progress = mountPilot.state === 'riding' ? 1
          : mountPilot.state === 'mounting' ? mountPilot.progress : 1 - mountPilot.progress;
        const approach = Math.max(0, Math.min(1, progress / mountApproachFraction));
        const entered = mountPilot.state === 'mounting' && progress < mountApproachFraction;
        const from = entered ? mountPilot.transferStart : mountPilot.riderGround;
        const to = mountPilot.riderGround;
        const weight = mountSeatBlend(progress);
        const eased = weight * weight * (3 - 2 * weight);
        const riderGround = { x: from.x + (to.x - from.x) * approach, y: from.y + (to.y - from.y) * approach, z: from.z + (to.z - from.z) * approach };
        pairRiderGround = mountPilot.state === 'riding' ? mountPilot.position : riderGround;
        pairSeatBlend = weight;
        avatar.applyMountedPose({
          contacts: mountRig.contacts,
          ground: riderGround,
          saddle: mountRig.saddleWorld, yaw: mountPilot.yaw, weight: eased,
          rise: Math.sin(weight * Math.PI) * .26, lean: mountRig.riderLean,
          bounce: mountRig.riderBounce, halfWidth: mountHalfWidth,
        });
      }
      syncPlayerPairs(now, Math.min(delta, .1), pairRiderGround, pairSeatBlend);
      if (mountPilot?.state === 'riding' && mountRig) mountedReins?.update(mountRig.reinOrigins, avatar.getMountedHandContacts());
      else mountedReins?.hide();
      const travelX = target.x - previousPosition.x, travelZ = target.z - previousPosition.z;
      const pathHeading = movePath.target && Math.hypot(travelX, travelZ) > .002
        ? Math.atan2(travelX, travelZ) : undefined;
      cameraController.update(target, delta, cameraClearance, cinemaFocused || mazdaController.isDriving, pathHeading);
      const activeCamera = flirt ? flirtShot.camera : cameraController.activeCamera;
      const shoulder = !flirt && activeCamera !== cameraController.camera;
      avatar.root.visible = !mazdaController.isDriving && (!shoulder || Math.hypot(activeCamera.position.x-target.x,activeCamera.position.z-target.z) > .45);
      venues.updateCinemaProjection(cinemaViewport&&cinemaSurface instanceof Mesh?cinemaScreenPose(cinemaSurface,cameraController.camera,cinemaViewport).corners:undefined);
      quakePortal?.update(delta, systemPaused);
      const outdoorPoi = !actionHint && !lobbySeating.active && spatial.current.mode !== 'indoor' ? nearbyPoi() : undefined;
      const outdoorQuakePoi = quakeEnabled && outdoorPoi?.category === 'quake-valentine' ? outdoorPoi : undefined;
      const promptOrigin = outdoorQuakePoi
        ? new Vector3(outdoorQuakePoi.position.x, outdoorQuakePoi.position.y + 1.5, outdoorQuakePoi.position.z)
        : new Vector3(anchor.x, anchor.y, anchor.z);
      const activityPoint=promptOrigin.project(activeCamera);
      dartsPrompt.hidden=captured || hotel.active || Boolean(coffeeUse?.active) || (!lobbySeating.active && !actionHint && !outdoorQuakePoi)
        || Math.abs(activityPoint.x)>.95 || Math.abs(activityPoint.y)>.9 || Math.abs(activityPoint.z)>1;
      if(!dartsPrompt.hidden){
        const label = lobbySeating.active ? 'Aufstehen'
          : outdoorQuakePoi ? 'Quake Arena (Sektor A+B)'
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
      const nearMount = !mazdaController.isDriving && spatial.current.mode !== 'indoor' && mountPilot?.canInteract(player.position);
      const stableMount = mountPilot?.state === 'standing' || mountPilot?.state === 'riding';
      reenterPrompt.hidden = captured || hotel.active || (nearMount ? !stableMount : !mazdaController.canReenter(player.position));
      if (!reenterPrompt.hidden) {
        const mount = nearMount ? mountPilot : undefined;
        const anchor = mount?.position ?? mazdaController.vehiclePose;
        reenterPrompt.textContent = mount?.notice || (mount ? mount.active ? 'Absteigen · F' : 'Aufsteigen · F' : 'Einsteigen · F');
        const projected = new Vector3(anchor.x, anchor.y + (mount ? 2.3 : 1.7), anchor.z).project(activeCamera);
        const point = placeActivityPrompt(
          { x: (projected.x + 1) * root.clientWidth / 2, y: (1 - projected.y) * root.clientHeight / 2 },
          { width: root.clientWidth, height: root.clientHeight }, reenterPrompt.offsetWidth);
        reenterPrompt.style.left = point.x + 'px';
        reenterPrompt.style.top = point.y + 'px';
      }
      const exitHint=activeHints().find(h=>h.kind==='exit');
      const wasteTarget = !captured && !mountPilot?.active && !wasteLayer?.cleaning && !mazdaController.isDriving
        && !hotel.active && wasteLayer?.nearby(player.position);
      wastePrompt.hidden = !wasteTarget;
      if (wasteTarget) {
        const { x, y, z } = wasteTarget.position;
        const point = new Vector3(x, y + .42, z).project(activeCamera);
        wastePrompt.hidden = Math.abs(point.x) > 1 || Math.abs(point.y) > 1 || Math.abs(point.z) > 1;
        wastePrompt.style.left = `${(point.x + 1) * root.clientWidth / 2}px`;
        wastePrompt.style.top = `${(1 - point.y) * root.clientHeight / 2}px`;
      }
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
          if (spatial.current.mode==='indoor') interiorActors?.update(room.interior,player.position,delta,now,flirt);
        }
      }
      const activeBuilding = spatial.current.mode === 'indoor' ? spatial.current.building?.id : undefined;
      if (activeBuilding === 'smithfields-saloon') {
        saloonPatrons?.update(townSimulation.getState().social.venueVisitors.smithfieldsSaloon,
          captured ? 0 : delta, (from, to) => !traversal.resolve(from, to));
      }
      if (!hotel.controlsGuest && (activeBuilding === 'hotel' || hotelGuest?.actor.parent === hotelUpper?.interior)) {
        if (coffeeUse?.actor === 'guest' && coffeeGrip) {
          hotelGuest?.reachLobbyProp(coffeeGrip);
        } else interiorActors?.updateVisitor('hotel_guest', player.position, delta);
      }
      if (activeBuilding === 'val-03-jail-ext' && (!captured || flirt?.role === 'sheriff')) {
        if (interiorActors?.updateVisitor('sheriff', player.position, delta, flirt, blocksSheriffWalk)) flirtShot.confirmShoulderTouch();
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
          const message = conversation.kind === 'town-routine' || conversation.kind === 'sheriff' ? `${conversation.label} · F`
            : gesture === 'flirting' || gesture === 'greeting' ? conversation.greeting : conversation.label;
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
      // Setting the canvas dimensions reallocates its drawing buffer even when the size is unchanged.
      if (width !== renderWidth || height !== renderHeight) {
        renderer.setSize(width, height, false);
        renderWidth = width;
        renderHeight = height;
      }
      // Venue overlays fully cover the world; avoid rendering two 3D scenes.
      if (mazdaController.isDriving) {
        mazdaController.camera.aspect = aspect;
        mazdaController.camera.updateProjectionMatrix();
      }
      // The software-rendered evidence build gives both fixture scenes time to simulate between full WebGL draws.
      if (tacticalMap?.isOpen) {
        tacticalMap.render(now);
      } else if (!darts.isOpen && (!evidenceBuild || frameCount % 8 === 0)) {
        renderer.render(scene, mazdaController.isDriving ? mazdaController.camera : activeCamera);
        if (bedMarks) hotel.renderPrivacy(renderer.domElement, activeCamera, bedMarks.screenBounds);
        tacticalMap?.render(now);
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
  if (assignedAppearance) root.dataset.playerCharacterVariant = assignedAppearance;
  else delete root.dataset.playerCharacterVariant;
  root.dataset.gameReady = 'true';
  if (mountRig) {
    const loadAccessory = (url: string, install: (model: Group) => void): void => {
      void loader.loadAsync(url).then(({ scene: model }) => {
        if (disposed || options.signal?.aborted) {
          disposeObjectResources(model);
          return;
        }
        try { install(model); }
        catch (error) { disposeObjectResources(model); throw error; }
      }).catch(error => console.warn('Optional player accessory could not be loaded:', url, error));
    };
    loadAccessory(SMOKING_PROPS_ASSET, model => {
      smokingProps = new SmokingProps(model);
      scene.add(smokingProps.root);
    });
    loadAccessory(MOUNTED_REINS_ASSET, model => {
      mountedReins = new MountedReins(model);
      scene.add(mountedReins.root);
    });
  }
  if(playable && npcAppearances['street-cleaner'] !== null){
    void Promise.all([loader.loadAsync(STREET_CLEANING_ASSET),loader.loadAsync(variantUrl(npcAppearances['street-cleaner']) ?? STREET_CLEANER_ASSET)]).then(async ([wasteModel,workerModel])=>{
      if(disposed||options.signal?.aborted){disposeObjectResources(wasteModel.scene);disposeObjectResources(workerModel.scene);return;}
      const worker=groundAndScaleModel(workerModel.scene,1.8);
      const layer=new MountWasteLayer(wasteModel.scene,worker,options.pairConnection?.mountWaste??options.mountWaste??new LocalMountWastePort(),
        count=>townSimulation.setMountWasteCount(count),
        (from,to)=>{const target={...to};return world.isRegionReady(to.x,to.z)&&traversal.resolve(from,target)&&!collision.overlapsBody(target)?target:undefined;},
        ()=>{const from=player.position;for(const offset of [-6,6,-4,4])for(const point of [{x:from.x+offset,z:from.z},{x:from.x,z:from.z+offset}]){const start=validateRoadSurface(point,ground,collision,boundary);if(start&&!spatial.restrictsRunning(start))return start;}return undefined;});
      await layer.initialize();
      if(disposed||options.signal?.aborted){layer.dispose();return;}
      wasteLayer=layer;scene.add(layer.root);
    }).catch(error=>console.warn('Optional town cleanup assets could not be loaded.',error));
  }
  const releaseActiveModels = !inspection && !roomPreview
    ? bindActivePlayerModels({ characterId: character.id, horseId: mount.id, characterColor: clothingColor.id })
    : undefined;
  options.onRoadRecovery?.(recoveryActions);
  const tacticalSession = !inspection && !roomPreview ? bindTacticalSession({
    store: tacticalStore, profileRevisionId: options.profileRevision?.id ?? 'local-default',
    geometryKey: getTacticalGeometryKey, connection: options.pairConnection, signal: options.signal,
  }) : undefined;
  if (tacticalSession) options.onTacticalSession?.(tacticalSession.port);
  if (tacticalSession && renderer.domElement instanceof HTMLCanvasElement) {
    void Promise.all([import('./tactical/TacticalMapController'), loadSessionAtlas(),
      import('./tactical/TacticalRouteNavigation'), tacticalSession.port.geometryKey()])
      .then(async ([{ TacticalMapController }, atlas, { makeTacticalRouteNavigation }, geometry]) => {
        const route = await makeTacticalRouteNavigation(atlas, geometry, {
          ground, collision, traversal: new SourceTraversal(ground, collision, boundary),
          context: () => spatial.current, onFoot: () => !mountPilot?.active && !mazdaController.isDriving,
          ready: (x, z) => world.isTraversalReady(x, z),
          readyRevision: () => world.traversalRevision,
          inside: point => buildings.playable.some(building => building.floors.some(floor => onFloor(floor, point))),
          within: point => boundary.allowsMove(point, point),
        }, options.signal);
        if (disposed || options.signal?.aborted || !root.isConnected) return;
        tacticalMap = new TacticalMapController({
          root, renderer, atlas, roadTargets, session: tacticalSession.port, route,
          position: () => player.position, updateRouteHud: (text, status) => hud?.setRoute(text, status),
          readNpcs: () => townSimBridge?.readTacticalNpcs() ?? [],
          readActivities: readTacticalActivities,
          canOpen: () => !inputCaptured() && !hotel.active && !lobbySeating.active && !coffeeUse?.active && !mazdaController.isDriving,
          capture: clearMovement,
          reducedMotion: () => options.reducedMotion?.() ?? false,
          readHudSettings: options.readHudMinimapSettings,
          updateHudSettings: options.updateHudMinimapSettings,
          readHeading: () => Math.atan2(player.facing.x, -player.facing.z),
        });
        options.onTacticalMapReady?.(tacticalMap);
      })
      .catch(error => console.error('Die Taktikkarte konnte nicht initialisiert werden.', error));
  }
  if (!inspection) window.dispatchEvent(new Event('rdo-game-ready'));
  frame = requestAnimationFrame(render);

  return () => {
    disposed = true;
    tacticalMap?.dispose();
    tacticalSession?.dispose();
    releaseActiveModels?.();
    cancelAnimationFrame(frame);
    window.removeEventListener('keydown', onKeyDown);
    renderer.domElement.removeEventListener('pointermove', onVehicleLook);
    renderer.domElement.removeEventListener('pointerleave', onVehicleLook);
    reenterPrompt.removeEventListener('click', onReenterClick);
    reenterPrompt.remove();
    staminaBar.remove();
    wastePrompt.removeEventListener('click', onWasteClick);
    wastePrompt.remove();
    root.removeEventListener('wheel', onWheel);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', clearMovement);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('pagehide', saveGameDay);
    hotelAtm?.dispose();
    gunsmith?.dispose();
    saloonPatrons?.dispose();
    menu.close();
    escort.dispose();
    mazdaController.dispose();
    shedGarageDoor?.dispose();
    townSimBridge?.dispose();
    quakePortal?.dispose();
    smokingProps?.dispose();
    mountedReins?.dispose();
    wasteLayer?.dispose();
    stopPairObservation?.();
    mountRig?.dispose?.();
    for (const id of remotePairs.keys()) removeRemote(id);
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
    interiorActors?.dispose();
    hud?.dispose();
    world.dispose();presentation.dispose();MemorialStore.endVolatileSession();
    artwork.forEach(binding => binding.dispose());releaseAppearances();authoredRooms.forEach(room=>room.dispose());
    occlusion.dispose();
    avatar.dispose();
    delete root.dataset.playerAvatar;
    delete root.dataset.playerClothingColor;
    delete root.dataset.playerMount;
    delete root.dataset.remotePairs;
    delete root.dataset.gameReady;
    delete root.dataset.playerCharacterVariant;
    if (previewApi && window.__rdoPreview === previewApi) delete window.__rdoPreview;
  };
}
