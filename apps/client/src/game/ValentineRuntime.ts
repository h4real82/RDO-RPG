import{CowboyAvatar}from'./player/CowboyAvatar';
import{planEntryRoute,planExitRoute,WaypointMovement}from'./interiors/ExitRoute';
import{prepareDrawableMaterialPreview}from'./world/DrawableMaterialPreview';
import levelDesign from '../../../../data/reference/valentine/level-design.json';
import {VenueActivities} from './venues/VenueActivities';
import {cinemaScreenPose} from './venues/CinemaScreen';
import { WalletService } from './economy/WalletService';
import { ACESFilmicToneMapping, Box3, Color, CylinderGeometry, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial, Raycaster, RepeatWrapping, Scene, SphereGeometry, Texture, TextureLoader, Vector2, Vector3, Vector4, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { WorldManifest, WorldPlacement } from '@rdo-rpg/world-contracts';
import { createPlayableBoundary, VALENTINE_BOUNDARY } from '@rdo-rpg/world-contracts';
import { createRibbon } from './world/RibbonFactory';
import { WorldMapModal } from './presentation/WorldMapModal';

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
import { BUILDINGS } from './buildings/BuildingRegistry';
import { SpatialContextResolver } from './interiors/SpatialContext';
import {toWorld} from './buildings/RoomTransform';
import {updateInteriorWalls} from './interiors/InteriorWalls';
import {InteriorActors} from './interiors/InteriorActors';
import {pickEntrance} from './interiors/EntrancePicking';
import {installRoomAppearance} from './interiors/RoomAppearance';
import {placeActivityPrompt} from './interiors/ActivityPrompt';
import {bindNativeContextGuard} from './input/NativeContextGuard';
import { resolveProximityHints } from './interiors/ProximityHints';
import { InteriorPresentation } from './interiors/InteriorPresentation';
import { resolveContextCamera } from './player/ContextCamera';
import { MovementMode, type TravelMode } from './input/MovementMode';
import { CanvasPointerGestures } from './input/CanvasPointerGestures';
import { MinigameHost } from './minigames/MinigameHost';
import { MINIGAMES } from './minigames/MinigameRegistry';
import type { ContextAction } from './interaction/FallbackMenu';
import { validateRoadSurface } from './world/RoadRecoverySurface';
import previewSpawn from './data/preview-spawn.json';
import{isOutdoorPoi}from'./interaction/LegacyPoiPolicy';
import{createAuthoredCollisionOwnership}from'./interiors/CollisionOwnership';
import { FaunaManager } from './fauna/FaunaManager';
import { CatSwarmSystem } from './fauna/CatSwarmSystem';
import { VendorVengeanceRuntime } from './venues/VendorVengeanceRuntime';
import { NestManager } from './fauna/NestManager';
import { StrayAnimalController } from './fauna/StrayAnimalController';
import { ChaosManager } from './chaos/ChaosManager';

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
      })());
    }
  });
  await Promise.all(pending);
}

const PLAYER_VISIBILITY_HEIGHT = 0.4;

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
      setReferenceCamera(position: { x: number; y: number; z: number }, target: { x: number; y: number; z: number }, visibleHeight?: number): void;
      waitForChunks(): Promise<void>;
      getState(): { frame: number; player: { x: number; y: number; z: number }; cameraType: string; context:{mode:string;buildingId?:string;floorId?:string};travelMode:string;speed:number;visibleSources:number;viewHeight: number; cameraPosition: {x:number;y:number;z:number}; moveTarget?: {x:number;y:number;z:number} };
      project(position: {x:number;y:number;z:number}): {x:number;y:number};
      getCollisionHit(): { asset: string; mesh: string } | undefined;
      getInteriorVisuals(): {room:string;models:string[];texturedMeshes:number;missing:string[]}[];
      getLoadedTransforms(): { asset: string; determinant: number }[];
      getAvatarState():CowboyAvatar['state'];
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
      getOcclusionState(): ReturnType<OcclusionController['getState']>;
      triggerChaosEvent?: (event: 'spawn_gremlin' | 'spawn_alf' | 'spawn_care_bear' | 'dispatch_gsg9' | 'open_phone') => void;
      getChaosStats?: () => { chaosIndex: number; hygiene: number };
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
  onAccountChanged?:()=>void;
  signal?: AbortSignal;
  isInputCaptured?: () => boolean;
  reducedMotion?: () => boolean;
  onInteractionMenu?: (menu: {readonly isOpen: boolean;close(): void}) => void;
  onRoadRecovery?: (actions:RoadRecoveryActions) => void;
}

export async function startValentineRuntime(root: HTMLElement, renderer: WebGLRenderer, options: ValentineRuntimeOptions = {}): Promise<() => void> {
  const manifest = await loadValentineManifest(sceneManifestUrl());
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

  const spawn = selectSpawnPosition(manifest, previewSpawn.position);
  const collision = new VisibleMeshCollision();
  const ground = new TerrainGround();
  const ownership=createAuthoredCollisionOwnership(BUILDINGS.playable.flatMap(b=>b.floors.map(f=>f.layout)));
  collision.setAuthoredSourceMask(ownership.coversTransition);ground.setAuthoredSourceMask(ownership.coversSupport);
  const boundary = createPlayableBoundary(VALENTINE_BOUNDARY.polygon, VALENTINE_BOUNDARY.playerRadiusMetres);
  const traversal = new SourceTraversal(ground, collision, boundary);
  const authoredRooms = new Map(BUILDINGS.playable.flatMap(building=>building.floors.map(floor=>[
    `${building.id}/${floor.id}`,{...createAuthoredRoom(floor.layout),floorY:floor.layout.floorY,key:`${building.id}/${floor.id}`},
  ] as const)));
  const cinemaSurface=authoredRooms.get('val-07-magiclantern-ext/ground')?.interior.getObjectByName('woven-projection-cloth');
  const roomsForPlacement=(id:string)=>{
    const building=BUILDINGS.byPlacement.get(id);
    // Supporting shell/detail aliases share collision ownership but must not
    // register the same authored floor twice while separate chunks stream.
    return building?.sourcePlacementIds[0]===id ? building.floors.flatMap(floor=>{
      const room=authoredRooms.get(`${building.id}/${floor.id}`);return room?[room]:[];
    }):[];
  };
  const presentation=new InteriorPresentation();
  const spatial=new SpatialContextResolver(BUILDINGS.playable,(_building,floor,position)=>{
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
  const avatar=new CowboyAvatar(async url=>(await new GLTFLoader().loadAsync(url)).scene);
  avatar.setPosition(spawn);scene.add(avatar.root);
  void avatar.ready.then(()=>{if(!avatar.state.disposed)root.dataset.playerAvatar=avatar.state.sourceLoaded?'cowboy-01':'cowboy-fallback';});
  const cameraController = new OrthographicFollowCamera(Math.max(root.clientWidth, 1) / Math.max(root.clientHeight, 1));
  cameraController.enableSmoothing(!options.reducedMotion?.());
  const loader = new GLTFLoader();
  const textureLoader = new TextureLoader();
  const assets = new ModelAssetCache(async (asset) => {
    const gltf = await loader.loadAsync(sceneAssetUrl(asset));
    prepareDrawableMaterialPreview(gltf.scene);
    await prepareSourceAppearance(gltf.scene,{asset,loadTexture:url=>textureLoader.loadAsync(url)});
    await prepareTerrainFourLayerPreview(gltf.scene, (url) => textureLoader.loadAsync(url));
    selectHighestDrawableLod(gltf.scene);
    return gltf.scene;
  });
  const occluders: Group[] = [];
  const world = new WorldChunkManager(manifest, async (placement: WorldPlacement) => {
    if (options.signal?.aborted) return {dispose() {}};
    if (!isRenderablePlacement(placement)) return { dispose() {} };
    const lease = await assets.acquire(placement.asset);
    if (options.signal?.aborted) {lease.dispose();return {dispose() {}};}
    const instance = lease.instance;
    prepareSourceRaycasts(instance);
    instance.userData.sourceAsset = placement.asset;
    instance.userData.placementId = placement.id;
    applyPlacementTransform(instance, placement);
    if (placement.layer === 'terrain') disableTerrainVertexColorMultiplication(instance);
    scene.add(instance);
    const roles = placementRoles(placement, Boolean(BUILDINGS.byPlacement.get(placement.id)?.floors.length));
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
    for(const building of BUILDINGS.playable)for(const floor of building.floors){
      const appearance=floor.layout.appearance,room=authoredRooms.get(`${building.id}/${floor.id}`);if(!appearance || !room)continue;
      const lease=await installRoomAppearance(room,appearance,url=>assets.acquire(url),url=>textureLoader.loadAsync(sceneAssetUrl(url)));
      appearanceLeases.push(lease);if(lease.missing.length)console.warn('Interior source visuals missing; keeping fallback.',lease.missing);
    }
    options.signal?.throwIfAborted();
    await world.update(player.position.x, player.position.z);
  }
  catch(error) {world.dispose();releaseAppearances();authoredRooms.forEach(room=>room.dispose());avatar.dispose();throw error;}
  finally { options.signal?.removeEventListener('abort',cancelStartup); }
  const spawnGroundHeight = ground.heightAt(player.position.x, player.position.z);
  if (options.signal?.aborted || spawnGroundHeight===undefined) {
    world.dispose();releaseAppearances();authoredRooms.forEach(room=>room.dispose());avatar.dispose();
    if(options.signal?.aborted) options.signal.throwIfAborted();
    throw new Error('Am Startpunkt fehlt belegtes Terrain. Bitte Quelldaten prüfen.');
  }
  if (spawnGroundHeight !== undefined) {
    player.position.y = spawnGroundHeight;
    avatar.setPosition(player.position);
  }

  spatial.reset(player.position);presentation.apply(spatial.current,player.position);
  ground.setPickFilter(group=>group.visible);
  const releaseNativeContext=bindNativeContextGuard(root);
  const menu = new FallbackMenu();
  const darts = new MinigameHost(root,MINIGAMES,message=>menu.open(message));

  const hud = new Hud(root);
  const chaosManager = new ChaosManager(
    scene,
    root,
    cameraController.camera,
    () => new Vector3(player.position.x, player.position.y, player.position.z),
    {
      onChaosEvent: (_type, message) => {
        menu.open(message);
      }
    }
  );
  let waypointRibbonMesh: Mesh | null = null;
  let waypointPinMesh: Group | null = null;
  let lastWaypointRibbonUpdate = 0;

  const updateWaypointVisuals = (wp: { x: number; z: number; label: string } | null) => {
    try {
      if (waypointRibbonMesh) {
        scene.remove(waypointRibbonMesh);
        waypointRibbonMesh.geometry.dispose();
        (waypointRibbonMesh.material as any)?.dispose?.();
        waypointRibbonMesh = null;
      }
      if (waypointPinMesh) {
        scene.remove(waypointPinMesh);
        waypointPinMesh = null;
      }

      if (!wp) {
        hud.setWaypoint(null);
        return;
      }

      // 1. Create 3D Ground Guidance Ribbon
      const p1 = { x: player.position.x, y: 0, z: player.position.z };
      const p2 = { x: (player.position.x + wp.x) / 2, y: 0, z: (player.position.z + wp.z) / 2 };
      const p3 = { x: wp.x, y: 0, z: wp.z };
      const ribbonGeo = createRibbon([p1, p2, p3], 'terrain', 0.65);
      const ribbonMat = new MeshStandardMaterial({
        color: 0xbf2a2a,
        emissive: 0x8b0000,
        emissiveIntensity: 0.6,
        roughness: 0.4,
        transparent: true,
        opacity: 0.75
      });
      waypointRibbonMesh = new Mesh(ribbonGeo, ribbonMat);
      scene.add(waypointRibbonMesh);

      // 2. Create 3D Waypoint Pin Beacon
      const pinGroup = new Group();
      pinGroup.position.set(wp.x, 0, wp.z);

      const pinCylinder = new Mesh(
        new CylinderGeometry(0.12, 0.02, 3.2, 8),
        new MeshStandardMaterial({ color: 0xff3333, emissive: 0xff2222, emissiveIntensity: 0.8 })
      );
      pinCylinder.position.y = 1.6;

      const pinHead = new Mesh(
        new SphereGeometry(0.45, 12, 12),
        new MeshStandardMaterial({ color: 0xff4444, emissive: 0xcc0000, emissiveIntensity: 0.9 })
      );
      pinHead.position.y = 3.3;

      pinGroup.add(pinCylinder, pinHead);
      scene.add(pinGroup);
      waypointPinMesh = pinGroup;
    } catch (err) {
      console.warn('[ValentineRuntime] Failed to update waypoint visuals:', err);
    }
  };

  const worldMap = new WorldMapModal(root, {
    getPlayerPosition: () => ({ x: player.position.x, y: player.position.y, z: player.position.z }),
    getPlayerHeading: () => cameraController.yawRadians,
    onWaypointChange: (wp) => updateWaypointVisuals(wp)
  });

  const venues=new VenueActivities(root,()=>{options.onAccountChanged?.();hud.setWallet(WalletService.getSyncBalance());},()=>{darts.close();menu.close();});
  options.onInteractionMenu?.({get isOpen(){return menu.isOpen || darts.isOpen || venues.isOpen || chaosManager.isPhoneOpen || worldMap.open;},close(){menu.close();darts.close();venues.close(false);chaosManager.closeSmartphone();worldMap.close();}});

  hud.setWallet(WalletService.getSyncBalance());
  const minimap = new Minimap();
  const interiorActors = new InteriorActors();
  const occlusion = new OcclusionController(occluders);
  const faunaManager = new FaunaManager(scene, {
    onEagleShot: eagleId => {
      console.log(`[ValentineRuntime] Eagle shot down: ${eagleId}`);
    },
    onPetRescued: pet => {
      hud.setWallet(WalletService.getSyncBalance());
      menu.open(`🦅💥 Adler abgeschossen! Du hast die Katze gerettet! (Loyalty = ${pet.loyalty}%)`);
    }
  });
  const catSwarm = new CatSwarmSystem(16, {
    onFatalityStart: targetId => {
      menu.open(`🐾 Katzenrudel stürzt sich von den Dächern auf Ziel ${targetId}!`);
    },
    onSocialEncounter: res => {
      menu.open(`💋 ${res.npcName}: ${res.dialogue}`);
    }
  });
  const vendorRuntime = new VendorVengeanceRuntime(root, {
    onAssassinated: (vendorId, spawnPoint) => {
      Object.assign(player.position, spawnPoint);
      avatar.setPosition(player.position);
      spatial.reset(player.position);
    }
  });
  const nestManager = new NestManager({
    onParentAttack: (nestId, species, dmg) => {
      menu.open(`⚠️ Ein wütender ${species} verteidigt sein Nest und pickt nach dir! (-${dmg} HP)`);
    }
  });
  const strayController = new StrayAnimalController({
    onLootSuccess: (items, loyalty) => {
      hud.setWallet(WalletService.getSyncBalance());
      menu.open(`💰 Beutezug erfolgreich! Deine Katze hat erbeutet: ${items.join(', ')} (+${loyalty}% Loyalität)`);
    },
    onVendorEnmityTriggered: (vendorId, grudge) => {
      vendorRuntime.registerGrudge(vendorId, 'Valentine Shopkeeper', grudge, true);
      menu.open(`⚠️ Der Ladenbesitzer von ${vendorId} schwört blutige Rache!`);
    }
  });
  strayController.registerAnimal({
    id: 'valentine_cat_cleo',
    name: 'Cleo',
    species: 'cat',
    position: new Vector3(player.position.x, player.position.y, player.position.z),
    hunger: 90,
    loyalty: 35,
    state: 'crime_burglary',
    targetShopId: 'val-01-general-store'
  });
  const indoorPlacements=new Set(BUILDINGS.playable.flatMap(b=>b.sourcePlacementIds));
  const activeHints=()=>resolveProximityHints(spatial.current,player.position,(from,to)=>!collision.blocksTransition(from,to),action=>{
    if(venues.supports(action.kind))return true;
    try{MINIGAMES.resolve(action.gameId!,action.variantId!);return true;}catch{return false;}
  });
  const nearbyAction=()=>{
    const context=spatial.current;if(context.mode!=='indoor')return;
    const hints=activeHints().filter(h=>h.kind==='action').sort((a,b)=>Math.hypot(player.position.x-a.position.x,player.position.z-a.position.z)-Math.hypot(player.position.x-b.position.x,player.position.z-b.position.z));
    const hint=hints[0],action=context.building?.actions.find(a=>a.id===hint?.actionId);
    return hint && action && context.building?{hint,action,building:context.building}:undefined;
  };
  const nearbyPoi = (): RuntimePoi | undefined => {
    const context=spatial.current;
    if(context.mode==='indoor'){const current=nearbyAction();return current?{id:'authored-'+current.building.id+'-'+current.action.id,name:current.action.label??current.action.id,
      category:'building-action',position:current.hint.position,radius:current.action.radius!}:undefined;}
    return pois.filter(p=>isOutdoorPoi(p,indoorPlacements)).find((poi)=>Math.hypot(player.position.x-poi.position.x,player.position.z-poi.position.z)<=poi.radius);
  };
  const movePath=new WaypointMovement();
  const openPoi = (): void => {
    movePath.target=undefined;pressed.clear();movementMode.cancel();gestures?.cancel();
    const poi=nearbyPoi();
    if(poi?.category==='building-action'){const current=nearbyAction();if(!current)return;const {action,building}=current;
      if(venues.supports(action.kind))venues.open(action.kind);else void darts.open(action.gameId!,action.variantId!,{buildingId:building.id,floorId:action.floorId!,actionId:action.id});}
    else if(poi) {
      if(venues.supports(poi.category))venues.open(poi.category);
      else if(poi.category==='archery') void darts.open('archery','target-practice',{buildingId:'valentine-outdoors',floorId:'ground',actionId:poi.id});
      else menu.open(`Interaktion für „${poi.name}“ ist noch nicht verfügbar.`);
    }
  };
  const interactions = new InteractionRuntime({ getActivePoi: () => nearbyPoi(), menu,onInteract:openPoi });
  const dartsPrompt=document.createElement('button');
  dartsPrompt.type='button';dartsPrompt.className='rdo-activity-prompt';dartsPrompt.textContent='Darts spielen · F';
  dartsPrompt.setAttribute('aria-label','Saloon-Darts spielen');dartsPrompt.hidden=true;root.append(dartsPrompt);
  const onDartsPrompt=(event:MouseEvent):void=>{
    try {if(!event || event.defaultPrevented || !dartsPrompt.isConnected || inputCaptured() || !nearbyAction())return;
      event.preventDefault();openPoi();
    } catch(error){console.error('Could not open saloon activity.',error);}
  };
  dartsPrompt.addEventListener('click',onDartsPrompt);
  const exitPrompt=document.createElement('button');exitPrompt.type='button';exitPrompt.className='rdo-activity-prompt';exitPrompt.textContent='↗ Draußen';exitPrompt.setAttribute('aria-label','Gebäude verlassen');
  exitPrompt.hidden=true;root.append(exitPrompt);
  const onExitPrompt=(event:MouseEvent)=>{try{
    if(!event || event.defaultPrevented || !exitPrompt.isConnected || inputCaptured() || spatial.current.mode!=='indoor' || !spatial.current.floor)return;
    const route=planExitRoute(spatial.current.floor.layout,player.position,(x,z,y)=>ground.heightAt(x,z,y),(from,to)=>traversal.resolve(from,to));
    if(!route)return;
    event.preventDefault();movementMode.cancel();pressed.clear();gestures.cancel();pathMode='walk';movePath.start(route);
  }catch(error){console.error('Could not leave interior.',error);}};
  exitPrompt.addEventListener('click',onExitPrompt);
  const validateRoadTarget=(target:RoadTarget)=>validateRoadSurface(target.position,ground,collision,boundary);
  const spawnTarget:RoadTarget={id:`${previewSpawn.source.traceId}#${previewSpawn.source.pointIndex}`,position:{...previewSpawn.position},
    source:{path:previewSpawn.source.file,traceId:previewSpawn.source.traceId,pointIndex:previewSpawn.source.pointIndex}};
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
    recovering=true;movementMode.cancel();pressed.clear();movePath.target=undefined;gestures?.cancel();player.setMovement({forward:0,right:0});menu.close();darts.close();venues.close();
    pendingRecovery=(async()=>{
      try {recoveryResult=await recovery.reset();return recoveryResult;}
      finally {
        try {if(!disposed && !options.signal?.aborted) await world.update(player.position.x,player.position.z);}
        finally {recovering=false;pendingRecovery=undefined;}
      }
    })();return pendingRecovery;
  }};
  const previewApi: Window['__rdoPreview'] = import.meta.env.DEV ? {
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
    waitForChunks: () => world.waitForIdle(),
    getCollisionHit: () => collision.lastHit,
    getRecoveryState:()=>({result:recoveryResult,lastSafe:recovery.lastSafeTarget,lastBlock,recovering}),
    getOcclusionState:()=>occlusion.getState(),
    triggerChaosEvent: (event) => {
      if (event === 'spawn_gremlin') chaosManager.triggerGizmoThrowSequence();
      else if (event === 'spawn_alf') chaosManager.spawnAlfMesh();
      else if (event === 'spawn_care_bear') chaosManager.spawnCareBearMesh();
      else if (event === 'dispatch_gsg9') chaosManager.dispatchGSG9Squad();
      else if (event === 'open_phone') chaosManager.openSmartphone();
    },
    getChaosStats: () => chaosManager.getChaosStats(),
    getAvatarState:()=>avatar.state,
    getPerformance:()=>({drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,
      geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,programs:renderer.info.programs?.length??0}),
    getSceneState: () => ({ manifestUrl: sceneManifestUrl(), placements: manifest.placements, blockedReason, blocked: player.blocked,
      boundary: VALENTINE_BOUNDARY }),
    sampleGround: (x, z, referenceY) => ground.heightAt(x, z, referenceY),
    getBuildingLayouts:()=>BUILDINGS.playable,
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
    getState: () => ({ frame: frameCount, player: { ...player.position }, cameraType: cameraController.camera.type,context:{mode:spatial.current.mode,buildingId:spatial.current.building?.id,floorId:spatial.current.floor?.id},travelMode,speed:player.speedPerSecond,visibleSources:occluders.filter(g=>g.visible).length,
      cameraPosition:{x:cameraController.camera.position.x,y:cameraController.camera.position.y,z:cameraController.camera.position.z},moveTarget:movePath.target,
      viewHeight: (cameraController.camera.top - cameraController.camera.bottom) / cameraController.camera.zoom }),
    project: position=> {const p=new Vector3(position.x,position.y,position.z).project(cameraController.camera);
      const rect=renderer.domElement.getBoundingClientRect();return {x:rect.left+(p.x+1)*rect.width/2,y:rect.top+(1-p.y)*rect.height/2};},
  } : undefined;
  if (previewApi) window.__rdoPreview = previewApi;
  const pressed = new Set<string>();
  const inputCaptured=():boolean=>recovering || disposed || menu.isOpen || darts.isOpen || venues.isOpen || chaosManager.isPhoneOpen || worldMap.open || Boolean(options.isInputCaptured?.()) || !root.isConnected;
  const pickDestination=(x:number,y:number):{point?:Vector3;route?:{x:number;y:number;z:number}[];message:string}=> {
    const rect=renderer.domElement.getBoundingClientRect();
    if(rect.width<=0 || rect.height<=0)return {message:'Die Weltansicht ist noch nicht bereit.'};
    const ray=new Raycaster();ray.setFromCamera(new Vector2((x-rect.left)/rect.width*2-1,1-(y-rect.top)/rect.height*2),cameraController.camera);
    let entryRoute:ReturnType<typeof planEntryRoute>;
    const entrance=pickEntrance(ray,player.position,BUILDINGS.playable,point=>traversal.resolve(player.position,{...point}),layout=>{
      entryRoute=planEntryRoute(layout,player.position,(x,z,y)=>ground.heightAt(x,z,y),(from,to)=>traversal.resolve(from,to));return Boolean(entryRoute);
    });
    if(entrance){const context=spatial.current,route=context.mode==='indoor'&&context.floor?planExitRoute(context.floor.layout,player.position,(x,z,y)=>ground.heightAt(x,z,y),(from,to)=>traversal.resolve(from,to)):entryRoute;return {point:entrance,...(route?{route}:{}),message:route?'Der Weg führt über den Gebäudezugang.':'Der Eingang ist frei.'};}
    let message='Dort ist kein erreichbarer Boden sichtbar.';
    const point=ground.pick(ray,player.position.y,(hit,surface)=>{
      if(Math.hypot(hit.x-player.position.x,hit.z-player.position.z)>30){message='Bitte wähle ein näheres Ziel (bis 30 Meter).';return false;}
      const candidate={x:hit.x,y:hit.y,z:hit.z};
      if(!traversal.resolve(player.position,candidate)){message=traversal.blockedReason==='boundary'?'Das Ziel liegt hinter der Ortsgrenze.':
        traversal.blockedReason==='terrain'?'Auf dem direkten Weg fehlt begehbarer Boden.':'Der direkte Weg ist versperrt. Wähle Zwischenziele um das Hindernis.';return false;}
      // A ray may hit an inaccessible roof first: only accept the surface actually reached by walking.
      // A registered stair can meet a source landing slightly above its ramp.
      // The complete collision-checked walk must still reach that landing.
      return Math.abs(candidate.y-hit.y)<(surface.userData.stairConnector?ground.maxStep:0.08);
    });
    return point?{point,message:'Direkter Weg ist frei.'}:{message};
  };
  const gestures=new CanvasPointerGestures(renderer.domElement,{
    isCaptured:inputCaptured,
    onCancel:()=>{movementMode.cancel();pressed.clear();movePath.target=undefined;},
    onRotate:delta=>cameraController.rotate(delta),
    onTilt:delta=>cameraController.tilt(delta),
    onOrbitStart:()=>{renderer.domElement.style.cursor='grabbing';},
    onOrbitEnd:()=>{renderer.domElement.style.cursor='';},
    onMoveClick:(x,y)=> {
      if(chaosManager.fecesEquipped){
        chaosManager.handleFecesAction('throw');
        return;
      }
      const poi=nearbyPoi();
      if(poi && poi.category!=='building-action') {
        const rect=renderer.domElement.getBoundingClientRect();
        const ray=new Raycaster();ray.setFromCamera(new Vector2((x-rect.left)/rect.width*2-1,1-(y-rect.top)/rect.height*2),cameraController.camera);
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
      movePath.target=undefined;pressed.clear();
      const result=pickDestination(x,y), actions:ContextAction[]=[];
      if(result.point){const point={x:result.point.x,y:result.point.y,z:result.point.z};actions.push({label:'LAUFEN',run:()=>{pathMode='walk';if(result.route)movePath.start(result.route);else movePath.target=point;}});
        if(!spatial.restrictsRunning(player.position) && spatial.current.mode!=='indoor')actions.push({label:'RENNEN',run:()=>{pathMode='run';if(result.route)movePath.start(result.route);else movePath.target=point;}});}
      const poi=nearbyPoi();
      if(poi)actions.push({label:poi.category==='building-action'?poi.name:`${poi.name}: Interagieren`,run:openPoi});
      menu.open(poi?`${poi.name} · ${result.message}`:result.message,actions);
    },
  });
  let frameFailed = false;
  const onKeyDown = (event: KeyboardEvent): void => {
    try {
      if (!event || frameFailed || !root.isConnected || isDetachedTarget(event) || event.defaultPrevented || event.isComposing
        || event.ctrlKey || event.metaKey || event.altKey || event.key==='Process'
        || isEditableTarget(event.target) || isEditableTarget(document.activeElement)) {
        pressed.clear();movementMode.cancel();return;
      }
      if (chaosManager.isPhoneOpen) {
        if (event.key === 'Escape') {
          event.preventDefault();
          chaosManager.closeSmartphone();
        }
        return;
      }
      if (worldMap.open) {
        if (event.key === 'Escape' || event.key.toLowerCase() === 'm') {
          event.preventDefault();
          worldMap.close();
        }
        return;
      }
      if (recovering || darts.isOpen || venues.isOpen || options.isInputCaptured?.()) {
        pressed.clear();movementMode.cancel();if(event.key==='Escape') {menu.close();darts.close();venues.close(false);chaosManager.closeSmartphone();worldMap.close();}return;
      }
      if (!menu.isOpen && !event.ctrlKey && !event.metaKey && !event.altKey) {
        if (['+', '=', '-', '0', 'Home'].includes(event.key)) {
          event.preventDefault();
          if (event.key === '0' || event.key === 'Home') cameraController.resetView();
          else cameraController.adjustZoom(event.key === '-' ? 120 : -120);
          return;
        }
      }
      // A key held across a captured field/menu needs a fresh press to re-enter gameplay.
      if (event.repeat && !pressed.has(event.key.toLowerCase())) return;
      if (!menu.isOpen) {
        if(['w','a','s','d'].includes(event.key.toLowerCase()))movePath.target=undefined;
        if(['q','e'].includes(event.key.toLowerCase()))event.preventDefault();
        if(event.key.toLowerCase()==='g'){
          event.preventDefault();
          const triggered = catSwarm.triggerFatalityAttack('Feind', new Vector3(player.position.x + 4, player.position.y, player.position.z));
          if(!triggered) {
            menu.open(`Katzenrudel-Fatality noch im Cooldown (${catSwarm.remainingFatalityCooldown}s).`);
          }
        }
        if(event.key.toLowerCase()==='h'){
          event.preventDefault();
          const heistResult = strayController.playerWhistleCompanion();
          if (!heistResult.success) {
            menu.open('🔔 Du pfeifst nach deinem vierbeinigen Begleiter. Er streunt wachsam in deiner Nähe.');
          }
        }
        if(event.key.toLowerCase()==='x'){
          event.preventDefault();
          const intimidated = strayController.playerAimAtVendor('val-01-general-store');
          if (intimidated) {
            menu.open('🔫 Du zielst mit dem Revolver! Der Ladenbesitzer hebt zitternd die Hände: „Nimm was du willst!“');
          } else {
            const ray = new Raycaster();
            ray.setFromCamera(new Vector2(0, 0), cameraController.camera);
            const hitEagle = faunaManager.checkGunshot(ray);
            if (!hitEagle) {
              menu.open('🔫 Schuss in die Luft abgefeuert. Kein Raubvogel getroffen.');
            }
          }
        }
        if(event.key.toLowerCase()==='n'){
          event.preventDefault();
          const playerPos = new Vector3(player.position.x, player.position.y, player.position.z);
          const nearbyNest = nestManager.getAllNests().find(n => n.position.distanceTo(playerPos) < 15.0);
          if (nearbyNest) {
            const res = nestManager.interact(nearbyNest.id, 'plunder', true);
            if (res.success && res.eggsHarvested > 0) {
              menu.open(`🥚 Nest geplündert: ${res.eggsHarvested}x ${nearbyNest.species}-Eier eingesammelt!`);
            } else {
              menu.open(`Das Nest von ${nearbyNest.species} ist leer oder wurde bereits geplündert.`);
            }
          } else {
            menu.open('Kein Tiernest in unmittelbarer Nähe (Radius 15m).');
          }
        }
        if(event.key.toLowerCase()==='p'){
          event.preventDefault();
          chaosManager.openSmartphone();
        }
        if(event.key.toLowerCase()==='m'){
          event.preventDefault();
          worldMap.toggle();
          return;
        }
        if(event.key.toLowerCase()==='f'){
          if(chaosManager.handleInteraction()){
            event.preventDefault();
            return;
          }
        }
        pressed.add(event.key.toLowerCase());
        if(event.key==='Shift')movementMode.setShift(true);
      }
      interactions.handleKey(event);
      if (menu.isOpen) {pressed.clear();movementMode.cancel();}
    } catch (error) {
      console.error('Could not process game keydown.', error);
    }
  };
  const onKeyUp = (event: KeyboardEvent): void => {
    try { if(!event || typeof event.key !== 'string')return;pressed.delete(event.key.toLowerCase());if(event.key==='Shift')movementMode.setShift(false); }
    catch (error) { console.error('Could not process game keyup.', error); }
  };
  const clearMovement = (): void => {
    try { movementMode.cancel();pressed.clear();movePath.target=undefined;gestures.cancel(); }
    catch (error) { console.error('Could not clear game movement.', error); }
  };
  const onVisibilityChange = (): void => {
    try { if (document.hidden) clearMovement(); }
    catch (error) { console.error('Could not process game visibility.', error); }
  };
  window.addEventListener('keydown', onKeyDown);
  const onWheel = (event: WheelEvent): void => {
    try {
      if (!root.isConnected || isDetachedTarget(event) || event.defaultPrevented || isEditableTarget(document.activeElement)) return;
      if (inputCaptured() || event.ctrlKey || event.metaKey || event.altKey) return;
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

  let frame = 0;
  let previous = performance.now();
  let frameCount = 0;
  let lastRoadObservation=0;
  const render = (now: number): void => {
    if (disposed) return;
    try {
      const delta = Math.min((now - previous) / 1000, 0.5);
      const motionDelta=movementFrameDelta(delta);
      previous = now;
      const captured=inputCaptured() || isEditableTarget(document.activeElement) || frameFailed;
      if(captured) {movementMode.cancel();travelMode='stopped';pressed.clear();movePath.target=undefined;gestures.cancel();}
      if(!captured)cameraController.rotate((Number(pressed.has('e'))-Number(pressed.has('q')))*Math.min(delta,0.1)*1.8);
      let movement=cameraController.getMovement(Number(pressed.has('w'))-Number(pressed.has('s')),Number(pressed.has('d'))-Number(pressed.has('a')));
      if(movePath.target && !captured) {
        const dx=movePath.target.x-player.position.x,dz=movePath.target.z-player.position.z,length=Math.hypot(dx,dz);
        if(length<0.12)movePath.advance();
        else {const speed=Math.min(1,length/Math.max(player.speedPerSecond*motionDelta,0.001));movement={forward:-dz/length*speed,right:dx/length*speed};}
      }
      player.setMovement(captured?{forward:0,right:0}:movement);
      blockedReason = undefined;
      const previousPosition={...player.position};
      player.update(motionDelta);
      if(player.blocked)movePath.target=undefined;
      const terrainHeight = ground.heightAt(player.position.x, player.position.z, player.position.y);
      // Floors select presentation and actions; physical support supplies height,
      // including the ramp between two registered floors.
      if (terrainHeight !== undefined) {
        player.position.y = terrainHeight;
      }
      spatial.update(previousPosition,player.position,delta);presentation.apply(spatial.current,player.position);
      const lightingBlend=1-Math.exp(-Math.min(delta,.1)*5),inside=spatial.current.mode==='indoor';
      skyLight.intensity+=((inside?2.3:daylight.hemisphereIntensity)-skyLight.intensity)*lightingBlend;
      renderer.toneMappingExposure+=((inside?1.5:daylight.exposure)-renderer.toneMappingExposure)*lightingBlend;
      venues.setBuilding(spatial.current.mode==='indoor'?spatial.current.building?.id:undefined);
      venues.setSystemPaused(Boolean(options.isInputCaptured?.()));
      if(spatial.current.mode==='indoor')pathMode='walk';
      avatar.update(player.position,delta);
      hud.update(player.position, nearbyPoi()?.name, minimap.project(player.position), missingModelCount, player.blocked ? blockedReason : undefined,spatial.current.mode==='indoor'?`${spatial.current.building?.name} · ${spatial.current.floor?.label}`:undefined);
      if(!recovering) {
        void world.update(player.position.x, player.position.z);
        if(!captured && !menu.isOpen && now-lastRoadObservation>=500) {lastRoadObservation=now;recovery.observe(player.position);}
      }
      const target = new Vector3(player.position.x, player.position.y, player.position.z);
      const aspect=Math.max(root.clientWidth,1)/Math.max(root.clientHeight,1);
      cameraController.resize(aspect);
      const cinemaViewport=cinemaSurface instanceof Mesh&&spatial.current.mode==='indoor'&&spatial.current.building?.id==='val-07-magiclantern-ext'?renderer.domElement.getBoundingClientRect():undefined;
      const cinemaPose=cinemaViewport&&cinemaSurface instanceof Mesh?cinemaScreenPose(cinemaSurface,cameraController.camera,cinemaViewport):undefined;
      cameraController.setContextGoal(venues.cinemaProjecting&&cinemaPose?cinemaPose.goal:resolveContextCamera(spatial.current,player.position,aspect,cameraController.yawRadians),options.reducedMotion?.()??false);
      cameraController.update(target, delta);
      venues.updateCinemaProjection(cinemaViewport&&cinemaSurface instanceof Mesh?cinemaScreenPose(cinemaSurface,cameraController.camera,cinemaViewport).corners:undefined);
      const actionHint=nearbyAction(),anchor=actionHint?.hint.position??player.position;
      const activityPoint=new Vector3(anchor.x,anchor.y,anchor.z).project(cameraController.camera);
      dartsPrompt.hidden=captured || !actionHint || Math.abs(activityPoint.x)>.95 || Math.abs(activityPoint.y)>.9 || Math.abs(activityPoint.z)>1;
      if(!dartsPrompt.hidden && actionHint){
        const label=actionHint.action.label??actionHint.action.id;dartsPrompt.textContent=(actionHint.action.id==='darts'?'Darts spielen':label)+' · F';dartsPrompt.setAttribute('aria-label',label);
        const p=placeActivityPrompt({x:(activityPoint.x+1)*root.clientWidth/2,y:(1-activityPoint.y)*root.clientHeight/2},{width:root.clientWidth,height:root.clientHeight},dartsPrompt.offsetWidth);dartsPrompt.style.left=`${p.x}px`;dartsPrompt.style.top=`${p.y}px`;
      }
      const exitHint=activeHints().find(h=>h.kind==='exit');
      exitPrompt.hidden=captured || !exitHint;
      if(!exitPrompt.hidden && exitHint){const p=new Vector3(exitHint.position.x,exitHint.position.y,exitHint.position.z).project(cameraController.camera);
        exitPrompt.style.left=`${(p.x+1)*root.clientWidth/2}px`;exitPrompt.style.top=`${(1-p.y)*root.clientHeight/2}px`;exitPrompt.style.opacity=String(exitHint.opacity);}
      for(const room of authoredRooms.values()){
        const stripe=room.support.getObjectByName('entrance-stripe');
        if(stripe){const position=new Vector3();stripe.getWorldPosition(position);stripe.visible=spatial.current.mode==='indoor' && room.interior.visible && position.distanceTo(new Vector3(player.position.x,player.position.y,player.position.z))<3.5;}
        if(room.interior.visible){
          updateInteriorWalls(room.interior,cameraController.camera.position,options.reducedMotion?.()?10:delta);
          interiorActors.update(room.interior,player.position,delta,now);
        }
      }
      faunaManager.update(delta, now);
      catSwarm.update(target, delta);
      vendorRuntime.update(player.position, Boolean(captured || (pressed.size === 0 && !movePath.target) || menu.isOpen || venues.isOpen), delta);
      nestManager.updateIncubation(delta);
      strayController.updateNeeds('valentine_cat_cleo', {
        nearbyNpcCount: spatial.current.mode === 'indoor' ? 3 : 1,
        localRodentCount: 0,
        nearestShopId: 'val-01-general-store'
      });
      chaosManager.update(delta, now);
      const chaosStats = chaosManager.getChaosStats();
      hud.setChaosStatus(chaosStats.chaosIndex, chaosStats.hygiene);
      if (worldMap.waypoint) {
        const dx = worldMap.waypoint.x - player.position.x;
        const dz = worldMap.waypoint.z - player.position.z;
        const dist = Math.hypot(dx, dz);
        const bearingRad = Math.atan2(dx, -dz);
        const bearingDeg = (bearingRad * 180 / Math.PI + 360) % 360;
        hud.setWaypoint({
          label: worldMap.waypoint.label,
          distance: dist,
          bearingDegrees: bearingDeg
        });
        if (!waypointRibbonMesh || now - lastWaypointRibbonUpdate >= 500) {
          lastWaypointRibbonUpdate = now;
          updateWaypointVisuals(worldMap.waypoint);
        }
      } else {
        hud.setWaypoint(null);
      }
      const ray = createOcclusionRay(cameraController.camera.position, target);
      occlusion.update(ray,target,delta);
      renderer.setSize(Math.max(root.clientWidth, 1), Math.max(root.clientHeight, 1), false);
      cameraController.resize(Math.max(root.clientWidth, 1) / Math.max(root.clientHeight, 1));
      // Venue overlays fully cover the world; avoid rendering two 3D scenes.
      if(!darts.isOpen)renderer.render(scene, cameraController.camera);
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
  root.dataset.gameReady = 'true';
  options.onRoadRecovery?.(recoveryActions);
  window.dispatchEvent(new Event('rdo-game-ready'));
  frame = requestAnimationFrame(render);

  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    window.removeEventListener('keydown', onKeyDown);
    root.removeEventListener('wheel', onWheel);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', clearMovement);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    menu.close();
    worldMap.close();
    if (waypointRibbonMesh) {
      scene.remove(waypointRibbonMesh);
      waypointRibbonMesh.geometry.dispose();
      (waypointRibbonMesh.material as any)?.dispose?.();
      waypointRibbonMesh = null;
    }
    if (waypointPinMesh) {
      scene.remove(waypointPinMesh);
      waypointPinMesh = null;
    }
    darts.dispose();venues.dispose();gestures.dispose();releaseNativeContext();
    dartsPrompt.removeEventListener('click',onDartsPrompt);dartsPrompt.remove();exitPrompt.removeEventListener('click',onExitPrompt);exitPrompt.remove();
    interiorActors.dispose();
    hud.dispose();
    world.dispose();presentation.dispose();
    releaseAppearances();authoredRooms.forEach(room=>room.dispose());
    occlusion.dispose();
    chaosManager.dispose();
    faunaManager.dispose();
    vendorRuntime.dispose();
    avatar.dispose();
    delete root.dataset.playerAvatar;
    delete root.dataset.gameReady;
    if (previewApi && window.__rdoPreview === previewApi) delete window.__rdoPreview;
  };
}
