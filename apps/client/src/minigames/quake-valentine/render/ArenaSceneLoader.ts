import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  RingGeometry,
  Scene,
  SRGBColorSpace,
  Texture,
  TextureLoader,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadValentineManifest } from '../../../game/world/ManifestLoader';
import { sceneAssetUrl, sceneManifestUrl } from '../../../game/world/SceneSource';
import { prepareDrawableMaterialPreview } from '../../../game/world/DrawableMaterialPreview';
import { prepareSourceAppearance } from '../../../game/world/SourceAppearance';
import { selectHighestDrawableLod } from '../../../game/world/DrawableLod';
import { prepareSourceRaycasts } from '../../../game/world/SourceRaycasts';
import { disposeObjectResources } from '../../../game/world/ResourceDisposer';
import { TextureGenerator } from '../../../world/TextureGenerator';
import { ARENA_BARRICADES, ARENA_JUMP_PADS, isAssetAllowedInSectorAB } from '../arenaMapConfig';
import { ArenaCollision } from '../physics/ArenaCollision';
import { QuakeAssetLibrary } from './QuakeAssetLibrary';

export interface LoadedArenaWorld {
  worldGroup: Group;
  collision: ArenaCollision;
  jumpPadRings: Mesh[];
  loadedCount: number;
  failedCount: number;
  dispose(): void;
}

function makeWarningSignTexture(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#5a2218';
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = '#d4a359';
    ctx.lineWidth = 5;
    ctx.strokeRect(6, 6, 244, 84);
    ctx.fillStyle = '#f5e6c8';
    ctx.font = 'bold 24px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('ARENA BOUNDARY', 128, 42);
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('SEKTOR A+B ONLY', 128, 70);
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function makeCanvasTarpTextures(): { map: CanvasTexture; normalMap: Texture; roughnessMap: Texture } {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#d4c3a3';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(130, 110, 82, 0.45)';
    for (let x = 0; x < 128; x += 8) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 128);
      ctx.stroke();
    }
    for (let y = 0; y < 128; y += 8) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(128, y);
      ctx.stroke();
    }
  }
  const map = TextureGenerator.createCanvasTexture(canvas, true);
  return {
    map,
    normalMap: TextureGenerator.createNeutralNormalTexture(),
    roughnessMap: TextureGenerator.createNeutralRoughnessTexture(0.88),
  };
}

function buildFallbackWagon(
  woodMat: MeshStandardMaterial,
  tarpMat: MeshStandardMaterial,
  darkIronMat: MeshStandardMaterial
): Group {
  const wagon = new Group();
  wagon.userData.provenance = 'authored-gameplay';

  const bed = new Mesh(new BoxGeometry(2.1, 0.75, 4.1), woodMat);
  bed.position.y = 0.95;
  wagon.add(bed);

  const canopy = new Mesh(new CylinderGeometry(1.05, 1.05, 3.9, 12, 1, false, 0, Math.PI), tarpMat);
  canopy.rotation.z = Math.PI / 2;
  canopy.rotation.y = Math.PI / 2;
  canopy.position.y = 1.35;
  wagon.add(canopy);

  const wheelGeo = new CylinderGeometry(0.6, 0.6, 0.14, 14);
  for (const [wx, wz] of [
    [-1.12, -1.3],
    [1.12, -1.3],
    [-1.12, 1.3],
    [1.12, 1.3],
  ] as const) {
    const wheel = new Mesh(wheelGeo, darkIronMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, 0.6, wz);
    wagon.add(wheel);
  }
  return wagon;
}

function buildFenceSegment(
  length: number,
  woodMat: MeshStandardMaterial,
  crateMat: MeshStandardMaterial,
  signMat: MeshStandardMaterial,
  withSign: boolean
): Group {
  const group = new Group();
  group.userData.provenance = 'authored-gameplay';
  const posts = Math.max(2, Math.ceil(length / 3.0) + 1);
  const postGeo = new BoxGeometry(0.2, 1.95, 0.2);
  for (let i = 0; i < posts; i++) {
    const z = -length / 2 + (i / (posts - 1)) * length;
    const post = new Mesh(postGeo, woodMat);
    post.position.set(0, 0.96, z);
    group.add(post);
  }
  const railGeo = new BoxGeometry(0.11, 0.16, length);
  for (const h of [0.55, 1.15, 1.68]) {
    const rail = new Mesh(railGeo, woodMat);
    rail.position.set(0, h, 0);
    group.add(rail);
  }
  if (withSign) {
    const board = new Mesh(new BoxGeometry(0.14, 0.78, 2.35), signMat);
    board.position.set(0, 1.4, 0);
    group.add(board);
    // Add flanking supply crates for tactical cover
    const crateGeo = new BoxGeometry(0.95, 0.95, 0.95);
    const c1 = new Mesh(crateGeo, crateMat);
    c1.position.set(0.75, 0.48, -Math.min(3.5, length * 0.22));
    c1.rotation.y = 0.24;
    const c2 = new Mesh(crateGeo, crateMat);
    c2.position.set(-0.75, 0.48, Math.min(3.5, length * 0.22));
    c2.rotation.y = -0.18;
    group.add(c1, c2);
  }
  return group;
}

export async function loadQuakeArenaWorld(
  scene: Scene,
  onProgress: (text: string) => void,
  signal?: AbortSignal,
  assets?: QuakeAssetLibrary
): Promise<LoadedArenaWorld> {
  onProgress('Valentine Manifest (Sektor A + B) laden …');
  const manifest = await loadValentineManifest(sceneManifestUrl());
  signal?.throwIfAborted();

  const worldGroup = new Group();
  worldGroup.name = 'quake-valentine-sector-ab';
  scene.add(worldGroup);

  const collision = new ArenaCollision();
  const gltfLoader = new GLTFLoader();
  const textureLoader = new TextureLoader();
  const assetCache = new Map<string, Promise<Group>>();
  const createdTextures: Texture[] = [];

  const filtered = manifest.placements.filter((p) => {
    if (p.tags?.includes('terrain:authored-replaced')) return false;
    if (p.tags?.some((t) => t === 'render:authored-replaced' || t === 'render:physics-only')) return false;
    return isAssetAllowedInSectorAB(p.asset, p.layer, p.position.x, p.position.z);
  });

  let loadedCount = 0;
  let failedCount = 0;
  let cursor = 0;

  const loadAsset = (asset: string): Promise<Group> => {
    let promise = assetCache.get(asset);
    if (!promise) {
      promise = gltfLoader.loadAsync(sceneAssetUrl(asset)).then(async (gltf) => {
        prepareDrawableMaterialPreview(gltf.scene);
        await prepareSourceAppearance(gltf.scene, {
          asset,
          loadTexture: async (url) => {
            const tex = await textureLoader.loadAsync(url);
            createdTextures.push(tex);
            return tex;
          },
        });
        selectHighestDrawableLod(gltf.scene);
        gltf.scene.traverse((obj) => {
          if (obj instanceof Mesh) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const mat of mats) {
              if (mat instanceof MeshStandardMaterial) {
                mat.envMapIntensity = Math.max(mat.envMapIntensity ?? 1, 0.85);
              }
            }
          }
        });
        return gltf.scene;
      });
      assetCache.set(asset, promise);
    }
    return promise;
  };

  // Preload official Valentine freight wagon for Sector C/D barricades
  const wagonTemplatePromise = gltfLoader
    .loadAsync('/runtime/vehicles/vehicle_delivery_wagon_1899.glb')
    .then((gltf) => {
      prepareDrawableMaterialPreview(gltf.scene);
      return gltf.scene;
    })
    .catch(() => undefined);

  const worker = async (): Promise<void> => {
    while (cursor < filtered.length) {
      if (signal?.aborted) return;
      const p = filtered[cursor++];
      try {
        const template = await loadAsset(p.asset);
        if (signal?.aborted) return;
        const instance = template.clone(true);
        instance.position.set(p.position.x, p.position.y, p.position.z);
        instance.rotation.set(p.rotation.x, p.rotation.y, p.rotation.z);
        instance.scale.set(p.scale.x, p.scale.y, p.scale.z);
        worldGroup.add(instance);
        instance.updateWorldMatrix(true, true);
        prepareSourceRaycasts(instance);

        const isTerrain = p.layer === 'terrain' || p.layer === 'roadsAndRails';
        const skipCollision = p.tags?.includes('collision:none') && !isTerrain;
        if (!skipCollision) {
          instance.traverseVisible((obj) => {
            if (obj instanceof Mesh && !obj.name.toLowerCase().includes('decal')) {
              collision.addMesh(obj, isTerrain);
            }
          });
        }
        loadedCount++;
      } catch (err) {
        failedCount++;
        console.warn('[QuakeArena] Asset unavailable in Sector A+B:', p.asset, err);
      }
      if ((loadedCount + failedCount) % 8 === 0 || cursor === filtered.length) {
        onProgress(`Sektor A + B aufbauen · ${loadedCount + failedCount} / ${filtered.length}`);
      }
    }
  };

  const [wagonTemplate] = await Promise.all([
    wagonTemplatePromise,
    worker(),
    worker(),
    worker(),
    worker(),
  ]);
  signal?.throwIfAborted();

  // Build visible Western Barricades using real PBR Normal/Roughness maps + Valentine freight wagons
  const agedWoodPbr = TextureGenerator.getAgedWoodTextures();
  const crateWoodPbr = TextureGenerator.getWoodPlankTextures('honey_pine');
  const tarpPbr = makeCanvasTarpTextures();
  const signTex = makeWarningSignTexture();
  createdTextures.push(tarpPbr.map, signTex);

  const woodMat = new MeshStandardMaterial({
    map: agedWoodPbr.diffuse,
    normalMap: agedWoodPbr.normal,
    roughnessMap: agedWoodPbr.roughness,
    roughness: 0.88,
    metalness: 0.04,
  });
  const crateMat = new MeshStandardMaterial({
    map: crateWoodPbr.diffuse,
    normalMap: crateWoodPbr.normal,
    roughnessMap: crateWoodPbr.roughness,
    roughness: 0.82,
    metalness: 0.06,
  });
  const tarpMat = new MeshStandardMaterial({
    map: tarpPbr.map,
    normalMap: tarpPbr.normalMap,
    roughnessMap: tarpPbr.roughnessMap,
    roughness: 0.9,
  });
  const ironMat = new MeshStandardMaterial({
    color: '#342d26',
    roughness: 0.48,
    metalness: 0.65,
    normalMap: agedWoodPbr.normal,
  });
  const signMat = new MeshStandardMaterial({
    map: signTex,
    normalMap: crateWoodPbr.normal,
    roughness: 0.75,
  });
  const clipMat = new MeshBasicMaterial({ visible: false });

  const barricadesGroup = new Group();
  barricadesGroup.name = 'quake-sector-barricades';
  barricadesGroup.userData.provenance = 'authored-gameplay';

  for (const seg of ARENA_BARRICADES) {
    const dx = seg.to.x - seg.from.x;
    const dz = seg.to.z - seg.from.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.5) continue;

    const midX = (seg.from.x + seg.to.x) / 2;
    const midZ = (seg.from.z + seg.to.z) / 2;
    const groundY =
      collision.sampleFloorHeight(midX, midZ, 138, 45) ?? (seg.from.y + seg.to.y) / 2;
    const yaw = Math.atan2(dx, dz);

    // Tall invisible clip wall (0 draw calls, full BVH collision)
    const clipWall = new Mesh(new BoxGeometry(1.1, seg.wallHeight, len + 1.5), clipMat);
    clipWall.position.set(midX, groundY + seg.wallHeight * 0.45, midZ);
    clipWall.rotation.y = yaw;
    barricadesGroup.add(clipWall);
    prepareSourceRaycasts(clipWall);
    collision.addMesh(clipWall, false);

    // Visible PBR timber fence + supply crates
    const fence = buildFenceSegment(len, woodMat, crateMat, signMat, seg.style === 'wagon-fence');
    fence.position.set(midX, groundY, midZ);
    fence.rotation.y = yaw;
    barricadesGroup.add(fence);
    prepareSourceRaycasts(fence);
    fence.traverse((o) => {
      if (o instanceof Mesh) collision.addMesh(o, false);
    });

    // Place Western wagons along road blockade segments
    if (seg.style === 'wagon-fence') {
      const wagonCount = len > 28 ? 2 : 1;
      for (let w = 0; w < wagonCount; w++) {
        const t = wagonCount === 1 ? 0.5 : 0.32 + w * 0.36;
        const wx = seg.from.x + dx * t;
        const wz = seg.from.z + dz * t;
        const wy = collision.sampleFloorHeight(wx, wz, 138, 45) ?? groundY;
        const wagon = wagonTemplate
          ? wagonTemplate.clone(true)
          : buildFallbackWagon(woodMat, tarpMat, ironMat);
        wagon.position.set(wx, wy, wz);
        wagon.rotation.y = yaw + (w % 2 === 0 ? 0.15 : -0.2);
        barricadesGroup.add(wagon);
        prepareSourceRaycasts(wagon);
        wagon.traverse((o) => {
          if (o instanceof Mesh) collision.addMesh(o, false);
        });
      }
    }
  }
  worldGroup.add(barricadesGroup);

  // Build visible Jump Pads using Meshy PBR jump_pad.glb + glowing energy rings & lights
  const jumpPadRings: Mesh[] = [];
  const padBaseMat = new MeshStandardMaterial({
    color: '#463728',
    normalMap: crateWoodPbr.normal,
    roughness: 0.45,
    metalness: 0.72,
  });
  const padGlowMat = new MeshBasicMaterial({
    color: new Color('#38bdf8'),
    transparent: true,
    opacity: 0.9,
    side: DoubleSide,
    blending: AdditiveBlending,
    depthWrite: false,
  });
  const jumpPadGroup = new Group();
  jumpPadGroup.name = 'quake-jump-pads';

  for (const pad of ARENA_JUMP_PADS) {
    const groundY = collision.sampleFloorHeight(pad.position.x, pad.position.z, 138, 45) ?? pad.position.y;
    pad.position.y = groundY;

    const padModel = assets?.cloneJumpPad();
    if (padModel) {
      padModel.position.set(pad.position.x, groundY + 0.04, pad.position.z);
      jumpPadGroup.add(padModel);
    } else {
      const base = new Mesh(new CylinderGeometry(pad.radius * 0.9, pad.radius, 0.24, 18), padBaseMat);
      base.position.set(pad.position.x, groundY + 0.12, pad.position.z);
      jumpPadGroup.add(base);
    }

    const ring = new Mesh(new RingGeometry(pad.radius * 0.48, pad.radius * 0.82, 24), padGlowMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(pad.position.x, groundY + 0.36, pad.position.z);
    jumpPadGroup.add(ring);
    jumpPadRings.push(ring);

    const padLight = new PointLight('#38bdf8', 3.2, 8.5, 1.8);
    padLight.position.set(pad.position.x, groundY + 1.1, pad.position.z);
    jumpPadGroup.add(padLight);
  }
  worldGroup.add(jumpPadGroup);

  const dispose = (): void => {
    collision.clear();
    scene.remove(worldGroup);
    disposeObjectResources(worldGroup);
    createdTextures.forEach((t) => t.dispose());
    if (wagonTemplate) disposeObjectResources(wagonTemplate);
    for (const p of assetCache.values()) {
      void p.then((g) => disposeObjectResources(g)).catch(() => {});
    }
    assetCache.clear();
  };

  return {
    worldGroup,
    collision,
    jumpPadRings,
    loadedCount,
    failedCount,
    dispose,
  };
}
