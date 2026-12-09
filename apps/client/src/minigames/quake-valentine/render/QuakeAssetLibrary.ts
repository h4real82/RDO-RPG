import {
  BackSide,
  BoxGeometry,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PMREMGenerator,
  Scene,
  SphereGeometry,
  Texture,
  WebGLRenderer,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { disposeObjectResources } from '../../../game/world/ResourceDisposer';
import type { QuakePickupKind, QuakeWeaponId } from '../types';

export const QUAKE_WEAPON_ASSET_URLS: Record<QuakeWeaponId, string> = {
  1: '/assets/minigames/quake-valentine/gauntlet.glb',
  2: '/assets/minigames/quake-valentine/machinegun.glb',
  3: '/assets/minigames/quake-valentine/shotgun.glb',
  4: '/assets/minigames/quake-valentine/rocket_launcher.glb',
  5: '/assets/minigames/quake-valentine/lightning_gun.glb',
  6: '/assets/minigames/quake-valentine/railgun.glb',
};

export const QUAKE_EXTRA_ASSET_URLS = {
  rocket: '/assets/minigames/quake-valentine/rocket.glb',
  jumpPad: '/assets/minigames/quake-valentine/jump_pad.glb',
  quadDamage: '/assets/minigames/quake-valentine/quad_damage.glb',
  armorShard: '/assets/minigames/quake-valentine/armor_shard.glb',
  megaHealth: '/assets/minigames/quake-valentine/mega_health.glb',
} as const;

/**
 * Generates a warm Western frontier sky-to-mesa PMREM environment cubemap
 * so PBR metallic weapons, rails, armor and jump pads reflect crisp highlights.
 */
export function buildArenaEnvironmentTexture(renderer: WebGLRenderer): Texture {
  const pmrem = new PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new Scene();

  // Sky-ground gradient dome
  const domeGeo = new SphereGeometry(40, 24, 16);
  const sky = new Mesh(
    domeGeo,
    new MeshBasicMaterial({ color: '#8ab0b8', side: BackSide })
  );
  envScene.add(sky);

  const ground = new Mesh(
    new BoxGeometry(70, 2, 70),
    new MeshBasicMaterial({ color: '#7a5a3a' })
  );
  ground.position.y = -12;
  envScene.add(ground);

  // Warm sun highlight card + cool zenith fill
  const sunCard = new Mesh(
    new BoxGeometry(16, 10, 2),
    new MeshBasicMaterial({ color: new Color(3.6, 2.7, 1.7) })
  );
  sunCard.position.set(-14, 18, -22);
  sunCard.lookAt(0, 0, 0);
  envScene.add(sunCard);

  const coolCard = new Mesh(
    new BoxGeometry(22, 12, 2),
    new MeshBasicMaterial({ color: new Color(0.9, 1.35, 1.8) })
  );
  coolCard.position.set(16, 20, 18);
  coolCard.lookAt(0, 0, 0);
  envScene.add(coolCard);

  envScene.add(new HemisphereLight('#ffe9c4', '#6b533b', 1.4));
  const dir = new DirectionalLight('#fff1d6', 2.0);
  dir.position.set(-12, 16, -18);
  envScene.add(dir);

  const rt = pmrem.fromScene(envScene, 0.04);
  disposeObjectResources(envScene);
  pmrem.dispose();
  return rt.texture;
}

function tunePbrMaterials(
  root: Group,
  options: { envIntensity?: number; emissiveHex?: string; emissiveIntensity?: number; tintHex?: string } = {}
): void {
  const { envIntensity = 1.4, emissiveHex, emissiveIntensity = 0.25, tintHex } = options;
  root.traverse((obj) => {
    if (!(obj instanceof Mesh)) return;
    obj.castShadow = false;
    obj.receiveShadow = true;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (mat instanceof MeshStandardMaterial) {
        mat.envMapIntensity = envIntensity;
        if (tintHex) {
          mat.color.lerp(new Color(tintHex), 0.38);
        }
        if (emissiveHex && !mat.emissiveMap) {
          mat.emissive.set(emissiveHex);
          mat.emissiveIntensity = emissiveIntensity;
        }
        mat.needsUpdate = true;
      }
    }
  });
}

/**
 * Loads, caches, and clones all 11 Meshy PBR .glb assets for Quake Valentine.
 */
export class QuakeAssetLibrary {
  private readonly loader = new GLTFLoader();
  private readonly templates = new Map<string, Group>();
  private readonly inflight = new Map<string, Promise<Group | undefined>>();
  private disposed = false;

  async loadUrl(url: string, signal?: AbortSignal): Promise<Group | undefined> {
    if (this.disposed || signal?.aborted) return undefined;
    const cached = this.templates.get(url);
    if (cached) return cached;

    let pending = this.inflight.get(url);
    if (!pending) {
      pending = this.loader
        .loadAsync(url)
        .then((gltf) => {
          if (this.disposed) {
            disposeObjectResources(gltf.scene);
            return undefined;
          }
          this.templates.set(url, gltf.scene);
          return gltf.scene;
        })
        .catch((err) => {
          console.warn('[QuakeAssets] Could not load GLB:', url, err);
          return undefined;
        });
      this.inflight.set(url, pending);
    }
    return pending;
  }

  async preloadAll(signal?: AbortSignal): Promise<void> {
    const urls = [
      ...Object.values(QUAKE_WEAPON_ASSET_URLS),
      ...Object.values(QUAKE_EXTRA_ASSET_URLS),
    ];
    await Promise.all(urls.map((u) => this.loadUrl(u, signal)));
  }

  cloneWeapon(weaponId: QuakeWeaponId): Group | undefined {
    const tpl = this.templates.get(QUAKE_WEAPON_ASSET_URLS[weaponId]);
    if (!tpl) return undefined;
    const clone = tpl.clone(true);
    const emissive = weaponId === 5 ? '#0ea5e9' : weaponId === 6 ? '#06b6d4' : undefined;
    tunePbrMaterials(clone, {
      envIntensity: 1.55,
      emissiveHex: emissive,
      emissiveIntensity: emissive ? 0.22 : 0,
    });
    return clone;
  }

  cloneRocket(quad = false): Group | undefined {
    const tpl = this.templates.get(QUAKE_EXTRA_ASSET_URLS.rocket);
    if (!tpl) return undefined;
    const clone = tpl.clone(true);
    tunePbrMaterials(clone, {
      envIntensity: 1.5,
      emissiveHex: quad ? '#38bdf8' : '#f97316',
      emissiveIntensity: 0.2,
    });
    return clone;
  }

  cloneJumpPad(): Group | undefined {
    const tpl = this.templates.get(QUAKE_EXTRA_ASSET_URLS.jumpPad);
    if (!tpl) return undefined;
    const clone = tpl.clone(true);
    tunePbrMaterials(clone, {
      envIntensity: 1.35,
      emissiveHex: '#0284c7',
      emissiveIntensity: 0.16,
    });
    return clone;
  }

  clonePickup(kind: QuakePickupKind): Group | undefined {
    if (kind === 'quad_damage') {
      const tpl = this.templates.get(QUAKE_EXTRA_ASSET_URLS.quadDamage);
      if (!tpl) return undefined;
      const clone = tpl.clone(true);
      tunePbrMaterials(clone, { envIntensity: 1.8, emissiveHex: '#38bdf8', emissiveIntensity: 0.55 });
      return clone;
    }
    if (kind === 'health_mega') {
      const tpl = this.templates.get(QUAKE_EXTRA_ASSET_URLS.megaHealth);
      if (!tpl) return undefined;
      const clone = tpl.clone(true);
      tunePbrMaterials(clone, { envIntensity: 1.65, emissiveHex: '#22d3ee', emissiveIntensity: 0.35 });
      return clone;
    }
    if (kind.startsWith('armor_')) {
      const tpl = this.templates.get(QUAKE_EXTRA_ASSET_URLS.armorShard);
      if (!tpl) return undefined;
      const clone = tpl.clone(true);
      const scale = kind === 'armor_heavy' ? 1.25 : kind === 'armor_combat' ? 1.05 : 0.72;
      clone.scale.setScalar(scale);
      const tint = kind === 'armor_heavy' ? '#ef4444' : kind === 'armor_combat' ? '#eab308' : '#22c55e';
      tunePbrMaterials(clone, { envIntensity: 1.5, tintHex: tint, emissiveHex: tint, emissiveIntensity: 0.16 });
      return clone;
    }
    if (kind.startsWith('weapon_')) {
      const wid: QuakeWeaponId =
        kind === 'weapon_shotgun'
          ? 3
          : kind === 'weapon_rocket'
            ? 4
            : kind === 'weapon_lightning'
              ? 5
              : 6;
      const clone = this.cloneWeapon(wid);
      if (clone) clone.scale.setScalar(1.32);
      return clone;
    }
    return undefined;
  }

  dispose(): void {
    this.disposed = true;
    for (const tpl of this.templates.values()) {
      disposeObjectResources(tpl);
    }
    this.templates.clear();
    this.inflight.clear();
  }
}
