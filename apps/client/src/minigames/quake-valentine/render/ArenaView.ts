import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  Box3,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  FogExp2,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  PerspectiveCamera,
  PlaneGeometry,
  PointLight,
  Quaternion,
  RingGeometry,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  Texture,
  TorusGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import { disposeObjectResources } from '../../../game/world/ResourceDisposer';
import { TextureGenerator } from '../../../world/TextureGenerator';
import { QUAKE_PHYSICS } from '../physics/QuakeMovement';
import { WEAPON_CATALOG } from '../weapons/WeaponCatalog';
import { buildArenaEnvironmentTexture, QuakeAssetLibrary } from './QuakeAssetLibrary';
import type {
  ActiveRocket,
  ArenaActorState,
  ArenaPickupRuntime,
  ArenaVisualEvent,
  QuakeWeaponId,
  Vec3,
} from '../types';

interface TransientMeshVfx {
  mesh: Mesh;
  age: number;
  maxAge: number;
  kind: 'beam' | 'fireball' | 'shockwave' | 'scorch' | 'muzzle';
  startScale: number;
  endScale: number;
  initialOpacity: number;
  sharedGeo?: boolean;
}

interface TransientParticle {
  mesh: Mesh;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
}

interface TransientLight {
  light: PointLight;
  age: number;
  maxAge: number;
  peakIntensity: number;
}

interface WeaponRig {
  root: Group;
  modelHolder: Group;
  muzzlePoint: Object3D;
  muzzleFlash: Group;
  spinTarget?: Object3D;
  basePos: Vector3;
}

interface RocketVisual {
  root: Group;
  thruster: Mesh;
  light: PointLight;
}

const BOT_COLORS = ['#dc2626', '#2563eb', '#16a34a', '#d97706', '#9333ea', '#0d9488'];
const UP_AXIS = new Vector3(0, 1, 0);
const Z_AXIS = new Vector3(0, 0, 1);

function createScorchTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, 'rgba(10, 8, 6, 0.94)');
    g.addColorStop(0.45, 'rgba(22, 16, 12, 0.72)');
    g.addColorStop(0.75, 'rgba(38, 28, 20, 0.32)');
    g.addColorStop(1, 'rgba(38, 28, 20, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

function createFlashTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 60);
    g.addColorStop(0, 'rgba(255, 255, 240, 1)');
    g.addColorStop(0.32, 'rgba(253, 186, 116, 0.85)');
    g.addColorStop(0.68, 'rgba(249, 115, 22, 0.32)');
    g.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new CanvasTexture(c);
  tex.colorSpace = SRGBColorSpace;
  return tex;
}

/**
 * Year-2020-HD First-Person 3D Arena Renderer for Quake Valentine Edition.
 * Features Meshy PBR weapon viewmodels, sway/recoil/bob, 3D rocket projectiles,
 * muzzle flash + dynamic PointLights, fireball/shockwave/scorch decals, and particle bursts.
 */
export class ArenaView {
  readonly canvas: HTMLCanvasElement;
  readonly scene = new Scene();
  readonly camera: PerspectiveCamera;
  readonly assets = new QuakeAssetLibrary();

  private readonly renderer: WebGLRenderer;
  private readonly resizeObserver: ResizeObserver;
  private readonly skyTexture: CanvasTexture;
  private readonly envTexture: Texture;
  private readonly scorchTexture: CanvasTexture;
  private readonly flashTexture: CanvasTexture;

  private readonly sharedParticleGeo = new SphereGeometry(0.065, 6, 5);
  private readonly sharedFireballGeo = new SphereGeometry(0.62, 16, 12);
  private readonly sharedShockRingGeo = new RingGeometry(0.55, 0.92, 28);
  private readonly sharedScorchGeo = new PlaneGeometry(2.3, 2.3);
  private readonly sharedFlashPlaneGeo = new PlaneGeometry(0.42, 0.42);
  private readonly sharedBeamUnitGeo = new CylinderGeometry(1, 1, 1, 8, 1, true);

  private readonly viewmodelRoot = new Group();
  private readonly weaponRigs = new Map<QuakeWeaponId, WeaponRig>();
  private readonly muzzleLight = new PointLight('#fbbf24', 0, 14, 1.8);

  private readonly actorMeshes = new Map<string, { root: Group; quadRing: Mesh }>();
  private readonly pickupMeshes = new Map<string, Group>();
  private readonly rocketMeshes = new Map<string, RocketVisual>();
  private readonly transientVfx: TransientMeshVfx[] = [];
  private readonly particles: TransientParticle[] = [];
  private readonly transientLights: TransientLight[] = [];

  private readonly tmpFrom = new Vector3();
  private readonly tmpTo = new Vector3();
  private readonly tmpDir = new Vector3();
  private readonly tmpQuat = new Quaternion();
  private readonly tmpMid = new Vector3();
  private readonly tmpScale = new Vector3();

  private recoilOffset = 0;
  private recoilPitch = 0;
  private swayX = 0;
  private swayY = 0;
  private bobClock = 0;
  private muzzleFlashTimer = 0;
  private activeFlashWeapon: QuakeWeaponId = 2;
  private barrelSpinSpeed = 0;
  private barrelSpinAngle = 0;
  private smokeEmitClock = 0;
  private disposed = false;

  constructor(private readonly parent: HTMLElement) {
    this.renderer = new WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.canvas = this.renderer.domElement;
    this.canvas.className = 'qv-canvas';
    this.canvas.tabIndex = 0;
    this.parent.appendChild(this.canvas);

    this.camera = new PerspectiveCamera(100, 16 / 9, 0.06, 260);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.skyTexture = this.buildSkyTexture();
    this.envTexture = buildArenaEnvironmentTexture(this.renderer);
    this.scorchTexture = createScorchTexture();
    this.flashTexture = createFlashTexture();

    this.scene.background = this.skyTexture;
    this.scene.environment = this.envTexture;
    this.scene.fog = new FogExp2('#d7bfa0', 0.0032);

    this.scene.add(new HemisphereLight('#fff2da', '#6e5c45', 1.85));
    const sun = new DirectionalLight('#ffe2b4', 2.8);
    sun.position.set(-160, 260, -520);
    this.scene.add(sun);
    const rim = new DirectionalLight('#a5c9e0', 0.85);
    rim.position.set(180, 120, -900);
    this.scene.add(rim);

    this.buildWeaponRigs();
    this.muzzleLight.position.set(0.24, -0.18, -0.95);
    this.camera.add(this.viewmodelRoot);
    this.camera.add(this.muzzleLight);

    this.resizeObserver = new ResizeObserver(() => {
      if (!this.disposed && this.parent.isConnected) this.resize();
    });
    this.resizeObserver.observe(this.parent);
    this.resize();
  }

  async preloadAssets(signal?: AbortSignal): Promise<void> {
    await this.assets.preloadAll(signal);
    if (this.disposed || signal?.aborted) return;
    this.attachLoadedWeaponModels();
  }

  private buildSkyTexture(): CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 256;
    const ctx = c.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, 256);
      grad.addColorStop(0, '#2c4c60');
      grad.addColorStop(0.46, '#7ba4ad');
      grad.addColorStop(0.8, '#e6c89d');
      grad.addColorStop(1, '#f3dab6');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 16, 256);
    }
    const tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    return tex;
  }

  private buildMuzzleFlashMesh(): Group {
    const g = new Group();
    const mat = new MeshBasicMaterial({
      map: this.flashTexture,
      color: '#ffedd5',
      transparent: true,
      opacity: 0.95,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    });
    const p1 = new Mesh(this.sharedFlashPlaneGeo, mat);
    const p2 = new Mesh(this.sharedFlashPlaneGeo, mat);
    p2.rotation.z = Math.PI / 3;
    const p3 = new Mesh(this.sharedFlashPlaneGeo, mat);
    p3.rotation.y = Math.PI / 2;
    g.add(p1, p2, p3);
    g.visible = false;
    return g;
  }

  private buildWeaponRigs(): void {
    const offsets: Record<QuakeWeaponId, { pos: [number, number, number]; muzzleZ: number }> = {
      1: { pos: [0.22, -0.22, -0.44], muzzleZ: -0.28 },
      2: { pos: [0.24, -0.23, -0.52], muzzleZ: -0.42 },
      3: { pos: [0.24, -0.24, -0.52], muzzleZ: -0.42 },
      4: { pos: [0.27, -0.22, -0.54], muzzleZ: -0.44 },
      5: { pos: [0.24, -0.23, -0.52], muzzleZ: -0.41 },
      6: { pos: [0.24, -0.22, -0.55], muzzleZ: -0.47 },
    };

    const steel = new MeshStandardMaterial({ color: '#4b5563', metalness: 0.78, roughness: 0.28 });
    const brass = new MeshStandardMaterial({ color: '#d97706', metalness: 0.85, roughness: 0.24 });

    for (const id of [1, 2, 3, 4, 5, 6] as const) {
      const cfg = offsets[id];
      const root = new Group();
      root.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      root.visible = false;

      const modelHolder = new Group();
      // Weapon GLBs are normalized facing +Z; camera looks down -Z -> rotate Y by PI
      modelHolder.rotation.y = Math.PI;
      root.add(modelHolder);

      // Lightweight fallback silhouette until GLB attaches
      const fallback = new Mesh(
        id === 1 ? new TorusGeometry(0.1, 0.022, 8, 16) : new BoxGeometry(0.1, 0.11, 0.55),
        id === 1 ? brass : steel
      );
      modelHolder.add(fallback);

      const muzzlePoint = new Object3D();
      muzzlePoint.position.set(0, 0.03, cfg.muzzleZ);
      root.add(muzzlePoint);

      const muzzleFlash = this.buildMuzzleFlashMesh();
      muzzlePoint.add(muzzleFlash);

      this.viewmodelRoot.add(root);
      this.weaponRigs.set(id, {
        root,
        modelHolder,
        muzzlePoint,
        muzzleFlash,
        basePos: new Vector3(...cfg.pos),
      });
    }
  }

  private attachLoadedWeaponModels(): void {
    for (const [id, rig] of this.weaponRigs) {
      const model = this.assets.cloneWeapon(id);
      if (!model) continue;
      while (rig.modelHolder.children.length > 0) {
        const old = rig.modelHolder.children[0];
        rig.modelHolder.remove(old);
        disposeObjectResources(old);
      }
      rig.modelHolder.add(model);
      rig.spinTarget = id === 1 || id === 2 ? rig.modelHolder : undefined;
    }
  }

  resize(): void {
    const w = Math.max(1, this.parent.clientWidth);
    const h = Math.max(1, this.parent.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  addMouseSway(deltaX: number, deltaY: number): void {
    this.swayX = Math.max(-0.045, Math.min(0.045, this.swayX - deltaX * 0.00018));
    this.swayY = Math.max(-0.04, Math.min(0.04, this.swayY + deltaY * 0.00018));
  }

  triggerRecoil(weaponId: QuakeWeaponId = 2, quad = false): void {
    this.recoilOffset = weaponId === 4 || weaponId === 6 ? 0.13 : weaponId === 3 ? 0.11 : 0.065;
    this.recoilPitch = weaponId === 4 || weaponId === 6 ? 0.07 : 0.035;
    this.activeFlashWeapon = weaponId;
    this.muzzleFlashTimer = weaponId === 1 ? 0 : 0.068; // 68ms crisp flash (50-80ms target)
    if (weaponId === 1 || weaponId === 2) {
      this.barrelSpinSpeed = 24;
    }

    const rig = this.weaponRigs.get(weaponId);
    if (rig && weaponId !== 1) {
      const flashColor = quad ? '#38bdf8' : WEAPON_CATALOG[weaponId].color;
      this.muzzleLight.color.set(flashColor);
      this.muzzleLight.intensity = weaponId === 6 || weaponId === 4 ? 7.5 : 5.2;
      rig.muzzleFlash.visible = true;
      rig.muzzleFlash.rotation.z = Math.random() * Math.PI * 2;
      rig.muzzleFlash.scale.setScalar((weaponId === 4 || weaponId === 6 ? 1.25 : 0.85) * (0.85 + Math.random() * 0.35));
      rig.muzzleFlash.traverse((obj) => {
        if (obj instanceof Mesh && obj.material instanceof MeshBasicMaterial) {
          obj.material.color.set(quad ? '#7dd3fc' : '#ffedd5');
        }
      });
    }
  }

  private resolveVisualOrigin(ev: ArenaVisualEvent, localPlayerId: string, actorOwnerId?: string): Vec3 | undefined {
    // If fired by local player and rig muzzle is active, start visible beam from 3D weapon muzzle
    const rig = this.weaponRigs.get(ev.weaponId ?? this.activeFlashWeapon);
    if (rig && rig.root.visible && (!actorOwnerId || actorOwnerId === localPlayerId) && ev.from) {
      this.camera.updateMatrixWorld(true);
      rig.muzzlePoint.getWorldPosition(this.tmpFrom);
      // Only use muzzle origin if camera origin matches ev.from closely (local shot)
      if (
        Math.hypot(
          this.tmpFrom.x - ev.from.x,
          this.tmpFrom.y - ev.from.y,
          this.tmpFrom.z - ev.from.z
        ) < 1.35
      ) {
        return { x: this.tmpFrom.x, y: this.tmpFrom.y, z: this.tmpFrom.z };
      }
    }
    return ev.from;
  }

  emitVisualEvent(ev: ArenaVisualEvent, localPlayerId = 'local-player'): void {
    if (ev.type === 'rail' && ev.from && ev.to) {
      const origin = this.resolveVisualOrigin(ev, localPlayerId) ?? ev.from;
      const color = ev.quad ? '#7dd3fc' : ev.color ?? '#22d3ee';
      this.spawnRailSpiral(origin, ev.to, color);
      this.spawnImpactSparks(ev.to, ev.normal ?? { x: 0, y: 1, z: 0 }, color, 16, 7.5);
    } else if (ev.type === 'lightning' && ev.from && ev.to) {
      const origin = this.resolveVisualOrigin(ev, localPlayerId) ?? ev.from;
      const color = ev.quad ? '#7dd3fc' : '#38bdf8';
      this.spawnLightningArc(origin, ev.to, color);
      this.spawnImpactSparks(ev.to, ev.normal ?? { x: 0, y: 1, z: 0 }, '#bae6fd', 7, 5.5);
      this.spawnFlashLight(ev.to, '#38bdf8', 5.0, 10, 0.08);
    } else if (ev.type === 'hitscan' && ev.from && ev.to) {
      const origin = this.resolveVisualOrigin(ev, localPlayerId) ?? ev.from;
      const color = ev.quad ? '#38bdf8' : ev.color ?? '#fde047';
      this.spawnThickBeam(origin, ev.to, color, 0.016, 0.085, 0.9);
      this.spawnImpactSparks(ev.to, ev.normal ?? { x: 0, y: 1, z: 0 }, '#fbbf24', 5, 4.8);
    } else if (ev.type === 'explosion' && ev.position) {
      this.spawnRocketExplosion(ev.position, ev.normal ?? { x: 0, y: 1, z: 0 }, Boolean(ev.quad));
    }
  }

  private spawnThickBeam(
    from: Vec3,
    to: Vec3,
    color: string,
    radius: number,
    maxAge: number,
    opacity = 0.95
  ): void {
    this.tmpFrom.set(from.x, from.y, from.z);
    this.tmpTo.set(to.x, to.y, to.z);
    const len = this.tmpFrom.distanceTo(this.tmpTo);
    if (len < 0.05) return;

    this.tmpDir.subVectors(this.tmpTo, this.tmpFrom).divideScalar(len);
    this.tmpMid.addVectors(this.tmpFrom, this.tmpTo).multiplyScalar(0.5);
    this.tmpQuat.setFromUnitVectors(UP_AXIS, this.tmpDir);

    const mat = new MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    });
    const beam = new Mesh(this.sharedBeamUnitGeo, mat);
    beam.position.copy(this.tmpMid);
    beam.quaternion.copy(this.tmpQuat);
    beam.scale.set(radius, len, radius);
    this.scene.add(beam);
    this.transientVfx.push({
      mesh: beam,
      age: 0,
      maxAge,
      kind: 'beam',
      startScale: 1,
      endScale: 1,
      initialOpacity: opacity,
      sharedGeo: true,
    });
  }

  private spawnLightningArc(from: Vec3, to: Vec3, color: string): void {
    const segs = 8;
    let prev: Vec3 = from;
    for (let i = 1; i <= segs; i++) {
      const t = i / segs;
      const jitter = i < segs ? 0.24 : 0;
      const next: Vec3 = {
        x: from.x + (to.x - from.x) * t + (Math.random() - 0.5) * jitter,
        y: from.y + (to.y - from.y) * t + (Math.random() - 0.5) * jitter,
        z: from.z + (to.z - from.z) * t + (Math.random() - 0.5) * jitter,
      };
      this.spawnThickBeam(prev, next, '#ffffff', 0.015, 0.08, 0.95);
      this.spawnThickBeam(prev, next, color, 0.042, 0.095, 0.55);
      prev = next;
    }
  }

  private spawnRailSpiral(from: Vec3, to: Vec3, color: string): void {
    // Glowing inner white core + outer cyan aura
    this.spawnThickBeam(from, to, '#ffffff', 0.022, 0.95, 0.98);
    this.spawnThickBeam(from, to, color, 0.055, 1.05, 0.45);

    const dir = new Vector3(to.x - from.x, to.y - from.y, to.z - from.z);
    const len = dir.length();
    if (len < 0.2) return;
    dir.divideScalar(len);

    const up = Math.abs(dir.y) < 0.95 ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0);
    const sideA = new Vector3().crossVectors(dir, up).normalize();
    const sideB = new Vector3().crossVectors(dir, sideA).normalize();

    // Helical Q3 spiral ribbon particles along beam
    const count = Math.min(72, Math.max(16, Math.floor(len * 2.4)));
    for (let i = 0; i < count; i++) {
      const dist = (i / Math.max(1, count - 1)) * len;
      const angle = dist * 2.6;
      const rad = 0.22;
      const ox = sideA.x * Math.cos(angle) + sideB.x * Math.sin(angle);
      const oy = sideA.y * Math.cos(angle) + sideB.y * Math.sin(angle);
      const oz = sideA.z * Math.cos(angle) + sideB.z * Math.sin(angle);
      const pMat = new MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.92,
        blending: AdditiveBlending,
        depthWrite: false,
      });
      const pMesh = new Mesh(this.sharedParticleGeo, pMat);
      pMesh.position.set(from.x + dir.x * dist + ox * rad, from.y + dir.y * dist + oy * rad, from.z + dir.z * dist + oz * rad);
      pMesh.scale.setScalar(0.55);
      this.scene.add(pMesh);
      this.particles.push({
        mesh: pMesh,
        vx: ox * 0.55,
        vy: oy * 0.55,
        vz: oz * 0.55,
        gravity: 0,
        age: 0,
        maxAge: 0.95,
        startScale: 0.65,
        endScale: 0.08,
      });
    }
  }

  private spawnImpactSparks(pos: Vec3, normal: Vec3, color: string, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const pMat = new MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.95,
        blending: AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new Mesh(this.sharedParticleGeo, pMat);
      mesh.position.set(pos.x, pos.y, pos.z);
      this.scene.add(mesh);
      this.particles.push({
        mesh,
        vx: normal.x * speed * (0.4 + Math.random() * 0.7) + (Math.random() - 0.5) * speed,
        vy: normal.y * speed * (0.4 + Math.random() * 0.7) + Math.random() * speed * 0.5,
        vz: normal.z * speed * (0.4 + Math.random() * 0.7) + (Math.random() - 0.5) * speed,
        gravity: 14,
        age: 0,
        maxAge: 0.25 + Math.random() * 0.22,
        startScale: 0.5 + Math.random() * 0.45,
        endScale: 0.05,
      });
    }
  }

  private spawnRocketExplosion(pos: Vec3, normal: Vec3, quad: boolean): void {
    const coreColor = quad ? '#e0f2fe' : '#fef08a';
    const blastColor = quad ? '#38bdf8' : '#f97316';

    // 1. Inner white-hot fireball + outer blast sphere
    const coreMat = new MeshBasicMaterial({
      color: coreColor,
      transparent: true,
      opacity: 0.96,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    const core = new Mesh(this.sharedFireballGeo, coreMat);
    core.position.set(pos.x, pos.y, pos.z);
    this.scene.add(core);
    this.transientVfx.push({
      mesh: core,
      age: 0,
      maxAge: 0.26,
      kind: 'fireball',
      startScale: 0.55,
      endScale: 3.1,
      initialOpacity: 0.96,
      sharedGeo: true,
    });

    const outerMat = new MeshBasicMaterial({
      color: blastColor,
      transparent: true,
      opacity: 0.78,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    const outer = new Mesh(this.sharedFireballGeo, outerMat);
    outer.position.set(pos.x, pos.y, pos.z);
    this.scene.add(outer);
    this.transientVfx.push({
      mesh: outer,
      age: 0,
      maxAge: 0.42,
      kind: 'fireball',
      startScale: 0.7,
      endScale: 5.2,
      initialOpacity: 0.78,
      sharedGeo: true,
    });

    // 2. Expanding Shockwave Ring aligned to impact normal
    const ringMat = new MeshBasicMaterial({
      color: quad ? '#7dd3fc' : '#fdba74',
      transparent: true,
      opacity: 0.85,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    });
    const ring = new Mesh(this.sharedShockRingGeo, ringMat);
    const nVec = new Vector3(normal.x, normal.y, normal.z).normalize();
    ring.position.set(pos.x + nVec.x * 0.08, pos.y + nVec.y * 0.08, pos.z + nVec.z * 0.08);
    ring.quaternion.setFromUnitVectors(Z_AXIS, nVec);
    this.scene.add(ring);
    this.transientVfx.push({
      mesh: ring,
      age: 0,
      maxAge: 0.36,
      kind: 'shockwave',
      startScale: 0.65,
      endScale: 6.2,
      initialOpacity: 0.85,
      sharedGeo: true,
    });

    // 3. Particle Burst (embers + smoke puffs)
    this.spawnImpactSparks(pos, normal, blastColor, 22, 11.5);
    for (let i = 0; i < 10; i++) {
      const smokeMat = new MeshBasicMaterial({
        color: '#292524',
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      });
      const smoke = new Mesh(this.sharedParticleGeo, smokeMat);
      smoke.position.set(pos.x, pos.y, pos.z);
      this.scene.add(smoke);
      this.particles.push({
        mesh: smoke,
        vx: (Math.random() - 0.5) * 4.5 + nVec.x * 2.5,
        vy: 1.8 + Math.random() * 3.5 + nVec.y * 2.5,
        vz: (Math.random() - 0.5) * 4.5 + nVec.z * 2.5,
        gravity: -1.4,
        age: 0,
        maxAge: 0.75 + Math.random() * 0.35,
        startScale: 2.2,
        endScale: 6.8,
      });
    }

    // 4. Temporary Scorch Decal aligned onto surface normal
    const scorchMat = new MeshBasicMaterial({
      map: this.scorchTexture,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      side: DoubleSide,
    });
    const scorch = new Mesh(this.sharedScorchGeo, scorchMat);
    scorch.position.set(pos.x + nVec.x * 0.035, pos.y + nVec.y * 0.035, pos.z + nVec.z * 0.035);
    scorch.quaternion.setFromUnitVectors(Z_AXIS, nVec);
    scorch.rotateZ(Math.random() * Math.PI * 2);
    this.scene.add(scorch);
    this.transientVfx.push({
      mesh: scorch,
      age: 0,
      maxAge: 7.0,
      kind: 'scorch',
      startScale: 1,
      endScale: 1,
      initialOpacity: 0.85,
      sharedGeo: true,
    });

    // 5. Dynamic Explosion Flash Light
    this.spawnFlashLight(pos, blastColor, 14, 22, 0.32);
  }

  private spawnFlashLight(pos: Vec3, color: string, peakIntensity: number, distance: number, maxAge: number): void {
    if (this.transientLights.length >= 6) return;
    const light = new PointLight(color, peakIntensity, distance, 1.8);
    light.position.set(pos.x, pos.y, pos.z);
    this.scene.add(light);
    this.transientLights.push({ light, age: 0, maxAge, peakIntensity });
  }

  private getOrCreatePickupMesh(pk: ArenaPickupRuntime): Group {
    let group = this.pickupMeshes.get(pk.def.id);
    if (group) return group;

    group = new Group();
    const k = pk.def.kind;
    const glbModel = this.assets.clonePickup(k);

    if (glbModel) {
      group.add(glbModel);
      if (k === 'quad_damage') {
        const ring = new Mesh(
          new TorusGeometry(0.68, 0.035, 8, 24),
          new MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.75, blending: AdditiveBlending })
        );
        group.add(ring);
        const light = new PointLight('#38bdf8', 3.4, 9, 1.8);
        group.add(light);
      }
    } else {
      const woodPbr = TextureGenerator.getWoodPlankTextures('dark_cedar');
      const isHealth = k.startsWith('health_');
      const color = isHealth ? '#10b981' : '#f59e0b';
      const box = new Mesh(
        new BoxGeometry(0.48, 0.34, 0.42),
        new MeshStandardMaterial({
          color,
          map: woodPbr.diffuse,
          normalMap: woodPbr.normal,
          roughnessMap: woodPbr.roughness,
          emissive: color,
          emissiveIntensity: 0.25,
          roughness: 0.45,
          metalness: 0.3,
        })
      );
      group.add(box);
      if (isHealth) {
        const crossMat = new MeshBasicMaterial({ color: '#ffffff' });
        group.add(
          new Mesh(new BoxGeometry(0.24, 0.06, 0.44), crossMat),
          new Mesh(new BoxGeometry(0.06, 0.24, 0.44), crossMat)
        );
      }
    }

    group.position.set(pk.def.position.x, pk.def.position.y + 0.72, pk.def.position.z);
    this.scene.add(group);
    this.pickupMeshes.set(pk.def.id, group);
    return group;
  }

  private getOrCreateActorMesh(actor: ArenaActorState, index: number): { root: Group; quadRing: Mesh } {
    let entry = this.actorMeshes.get(actor.id);
    if (entry) return entry;

    const color = BOT_COLORS[index % BOT_COLORS.length];
    const root = new Group();
    const clothPbr = TextureGenerator.getWoodPlankTextures('dark_cedar');
    const vestMat = new MeshStandardMaterial({
      color,
      normalMap: clothPbr.normal,
      roughness: 0.58,
      metalness: 0.15,
    });
    const coatMat = new MeshStandardMaterial({
      color: '#2b2119',
      normalMap: clothPbr.normal,
      roughness: 0.78,
    });
    const hatMat = new MeshStandardMaterial({ color: '#221811', roughness: 0.8 });
    const skinMat = new MeshStandardMaterial({ color: '#d6b08c', roughness: 0.72 });
    const visorMat = new MeshBasicMaterial({ color });

    const legs = new Mesh(new CylinderGeometry(0.24, 0.27, 0.65, 10), coatMat);
    legs.position.y = 0.34;
    const body = new Mesh(new CylinderGeometry(0.32, 0.34, 0.72, 12), vestMat);
    body.position.y = 1.02;
    const shoulders = new Mesh(new BoxGeometry(0.74, 0.24, 0.36), coatMat);
    shoulders.position.y = 1.26;
    const head = new Mesh(new SphereGeometry(0.22, 12, 10), skinMat);
    head.position.y = 1.54;
    const visor = new Mesh(new BoxGeometry(0.28, 0.07, 0.12), visorMat);
    visor.position.set(0, 1.56, -0.17);
    const brim = new Mesh(new CylinderGeometry(0.42, 0.42, 0.045, 16), hatMat);
    brim.position.y = 1.71;
    const crown = new Mesh(new CylinderGeometry(0.2, 0.24, 0.2, 12), hatMat);
    crown.position.y = 1.82;

    // Weapon silhouette in bot's hand
    const gun = new Mesh(
      new BoxGeometry(0.1, 0.12, 0.56),
      new MeshStandardMaterial({ color: '#374151', metalness: 0.75, roughness: 0.3 })
    );
    gun.position.set(0.34, 1.15, -0.32);

    const quadRing = new Mesh(
      new TorusGeometry(0.68, 0.055, 8, 20),
      new MeshBasicMaterial({ color: '#38bdf8', blending: AdditiveBlending, transparent: true, opacity: 0.9 })
    );
    quadRing.rotation.x = Math.PI / 2;
    quadRing.position.y = 0.98;
    quadRing.visible = false;

    root.add(legs, body, shoulders, head, visor, brim, crown, gun, quadRing);
    this.scene.add(root);
    entry = { root, quadRing };
    this.actorMeshes.set(actor.id, entry);
    return entry;
  }

  private getOrCreateRocketVisual(r: ActiveRocket): RocketVisual {
    let rv = this.rocketMeshes.get(r.id);
    if (rv) return rv;

    const root = new Group();
    const glb = this.assets.cloneRocket(r.quad);
    if (glb) {
      root.add(glb);
    } else {
      const body = new Mesh(
        new CylinderGeometry(0.08, 0.1, 0.5, 10),
        new MeshStandardMaterial({ color: '#374151', metalness: 0.75, roughness: 0.3 })
      );
      body.rotation.x = Math.PI / 2;
      root.add(body);
    }

    // Glowing thruster cone at rear (-Z since rocket faces +Z)
    const thruster = new Mesh(
      new ConeGeometry(0.11, 0.44, 10),
      new MeshBasicMaterial({
        color: r.quad ? '#38bdf8' : '#fb923c',
        transparent: true,
        opacity: 0.92,
        blending: AdditiveBlending,
        depthWrite: false,
      })
    );
    thruster.rotation.x = -Math.PI / 2;
    thruster.position.z = -0.38;
    root.add(thruster);

    const light = new PointLight(r.quad ? '#38bdf8' : '#f97316', 4.5, 12, 1.8);
    light.position.z = -0.2;
    root.add(light);

    root.position.set(r.position.x, r.position.y, r.position.z);
    this.scene.add(root);
    rv = { root, thruster, light };
    this.rocketMeshes.set(r.id, rv);
    return rv;
  }

  updateAndRender(
    dt: number,
    elapsedSec: number,
    localPlayer: ArenaActorState,
    allActors: Iterable<ArenaActorState>,
    pickups: ArenaPickupRuntime[],
    rockets: ActiveRocket[],
    jumpPadRings: Mesh[]
  ): void {
    if (this.disposed) return;

    // 1. Update First-Person Camera
    const horizSpeed = Math.hypot(localPlayer.velocity.x, localPlayer.velocity.z);
    if (localPlayer.grounded && horizSpeed > 1.0) {
      this.bobClock += dt * (4.6 + horizSpeed * 0.45);
    }
    const bobY = localPlayer.grounded ? Math.sin(this.bobClock * 2) * 0.032 : 0;
    const eyeY = localPlayer.alive
      ? localPlayer.position.y + QUAKE_PHYSICS.eyeHeight + bobY
      : localPlayer.position.y + 0.55;

    this.camera.position.set(localPlayer.position.x, eyeY, localPlayer.position.z);
    this.camera.rotation.set(localPlayer.pitch, localPlayer.yaw, 0, 'YXZ');

    const targetFov = 100 + Math.min(8, Math.max(0, horizSpeed - 11.5) * 0.6);
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = targetFov;
      this.camera.updateProjectionMatrix();
    }

    // 2. Update First-Person Viewmodel (Sway, Recoil, Walk-Bob, Sub-Mesh Spin, Muzzle Flash)
    this.recoilOffset = Math.max(0, this.recoilOffset - dt * 0.55);
    this.recoilPitch = Math.max(0, this.recoilPitch - dt * 0.35);
    const swayDecay = Math.exp(-dt * 14);
    this.swayX *= swayDecay;
    this.swayY *= swayDecay;

    this.viewmodelRoot.visible = localPlayer.alive;
    this.viewmodelRoot.position.set(
      Math.cos(this.bobClock) * 0.013 + this.swayX,
      Math.sin(this.bobClock * 2) * 0.012 + this.swayY,
      this.recoilOffset
    );
    this.viewmodelRoot.rotation.set(this.recoilPitch, this.swayX * 0.65, -this.swayX * 0.5);

    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer = Math.max(0, this.muzzleFlashTimer - dt);
      if (this.muzzleFlashTimer <= 0) {
        this.muzzleLight.intensity = 0;
        for (const rig of this.weaponRigs.values()) rig.muzzleFlash.visible = false;
      } else {
        this.muzzleLight.intensity *= Math.max(0.25, 1 - dt * 10);
      }
    }

    this.barrelSpinSpeed = Math.max(0, this.barrelSpinSpeed - dt * 38);
    this.barrelSpinAngle += this.barrelSpinSpeed * dt;

    for (const [wid, rig] of this.weaponRigs) {
      const active = wid === localPlayer.activeWeapon;
      rig.root.visible = active;
      if (!active && rig.muzzleFlash.visible) rig.muzzleFlash.visible = false;
      if (active && rig.spinTarget && (wid === 1 || wid === 2)) {
        rig.spinTarget.rotation.z = this.barrelSpinAngle;
      }
    }

    // 3. Update Remote Players & Bots
    const seenActors = new Set<string>();
    let idx = 0;
    for (const actor of allActors) {
      if (actor.id === localPlayer.id) continue;
      seenActors.add(actor.id);
      const entry = this.getOrCreateActorMesh(actor, idx++);
      entry.root.visible = actor.alive;
      entry.root.position.set(actor.position.x, actor.position.y, actor.position.z);
      entry.root.rotation.y = actor.yaw;
      entry.quadRing.visible = actor.alive && actor.quadRemainingSec > 0;
      if (entry.quadRing.visible) entry.quadRing.rotation.z = elapsedSec * 4.5;
    }
    for (const [id, entry] of this.actorMeshes) {
      if (!seenActors.has(id)) {
        this.scene.remove(entry.root);
        disposeObjectResources(entry.root);
        this.actorMeshes.delete(id);
      }
    }

    // 4. Update Pickups & Jump Pad Rings
    for (const pk of pickups) {
      const m = this.getOrCreatePickupMesh(pk);
      m.visible = pk.available;
      if (pk.available) {
        m.rotation.y = elapsedSec * 2.1;
        m.position.y = pk.def.position.y + 0.72 + Math.sin(elapsedSec * 3.2) * 0.14;
      }
    }
    for (const ring of jumpPadRings) {
      ring.rotation.z = elapsedSec * 2.8;
    }

    // 5. Update 3D Rockets + Smoke Trail
    const seenRockets = new Set<string>();
    this.smokeEmitClock += dt;
    const emitSmoke = this.smokeEmitClock >= 0.025;
    if (emitSmoke) this.smokeEmitClock = 0;

    for (const r of rockets) {
      seenRockets.add(r.id);
      const rv = this.getOrCreateRocketVisual(r);
      rv.root.position.set(r.position.x, r.position.y, r.position.z);
      this.tmpTo.set(
        r.position.x + r.velocity.x,
        r.position.y + r.velocity.y,
        r.position.z + r.velocity.z
      );
      rv.root.lookAt(this.tmpTo);
      rv.thruster.scale.set(1, 0.8 + Math.random() * 0.65, 1);

      if (emitSmoke && this.particles.length < 180) {
        const sMat = new MeshBasicMaterial({
          color: r.quad ? '#38bdf8' : '#78716c',
          transparent: true,
          opacity: 0.52,
          depthWrite: false,
        });
        const smoke = new Mesh(this.sharedParticleGeo, sMat);
        smoke.position.set(
          r.position.x + (Math.random() - 0.5) * 0.08,
          r.position.y + (Math.random() - 0.5) * 0.08,
          r.position.z + (Math.random() - 0.5) * 0.08
        );
        this.scene.add(smoke);
        this.particles.push({
          mesh: smoke,
          vx: (Math.random() - 0.5) * 0.5,
          vy: 0.45 + Math.random() * 0.45,
          vz: (Math.random() - 0.5) * 0.5,
          gravity: -0.3,
          age: 0,
          maxAge: 0.45,
          startScale: 1.1,
          endScale: 3.4,
        });
      }
    }
    for (const [id, rv] of this.rocketMeshes) {
      if (!seenRockets.has(id)) {
        this.scene.remove(rv.root);
        disposeObjectResources(rv.root);
        this.rocketMeshes.delete(id);
      }
    }

    // 6. Transient VFX Meshes (Beams, Fireballs, Shockwaves, Scorch Decals)
    for (let i = this.transientVfx.length - 1; i >= 0; i--) {
      const v = this.transientVfx[i];
      v.age += dt;
      if (v.age >= v.maxAge) {
        this.scene.remove(v.mesh);
        if (v.sharedGeo) {
          (v.mesh.material as MeshBasicMaterial).dispose();
        } else {
          disposeObjectResources(v.mesh);
        }
        this.transientVfx.splice(i, 1);
      } else {
        const t = v.age / v.maxAge;
        const mat = v.mesh.material as MeshBasicMaterial;
        mat.opacity = Math.max(0, v.initialOpacity * (v.kind === 'scorch' ? 1 - t * t : 1 - t));
        if (v.kind === 'fireball' || v.kind === 'shockwave') {
          const s = v.startScale + (v.endScale - v.startScale) * t;
          v.mesh.scale.setScalar(s);
        }
      }
    }

    // 7. Transient Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.maxAge) {
        this.scene.remove(p.mesh);
        (p.mesh.material as MeshBasicMaterial).dispose();
        this.particles.splice(i, 1);
      } else {
        const t = p.age / p.maxAge;
        p.vy -= p.gravity * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        p.mesh.scale.setScalar(p.startScale + (p.endScale - p.startScale) * t);
        (p.mesh.material as MeshBasicMaterial).opacity = Math.max(0, (1 - t) * 0.85);
      }
    }

    // 8. Transient Flash Lights
    for (let i = this.transientLights.length - 1; i >= 0; i--) {
      const tl = this.transientLights[i];
      tl.age += dt;
      if (tl.age >= tl.maxAge) {
        this.scene.remove(tl.light);
        this.transientLights.splice(i, 1);
      } else {
        tl.light.intensity = tl.peakIntensity * Math.max(0, 1 - tl.age / tl.maxAge);
      }
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.resizeObserver.disconnect();
    for (const v of this.transientVfx.splice(0)) {
      this.scene.remove(v.mesh);
      if (v.sharedGeo) (v.mesh.material as MeshBasicMaterial).dispose();
      else disposeObjectResources(v.mesh);
    }
    for (const p of this.particles.splice(0)) {
      this.scene.remove(p.mesh);
      (p.mesh.material as MeshBasicMaterial).dispose();
    }
    for (const tl of this.transientLights.splice(0)) {
      this.scene.remove(tl.light);
    }
    for (const rv of this.rocketMeshes.values()) {
      this.scene.remove(rv.root);
      disposeObjectResources(rv.root);
    }
    this.rocketMeshes.clear();
    for (const p of this.pickupMeshes.values()) {
      this.scene.remove(p);
      disposeObjectResources(p);
    }
    this.pickupMeshes.clear();
    for (const a of this.actorMeshes.values()) {
      this.scene.remove(a.root);
      disposeObjectResources(a.root);
    }
    this.actorMeshes.clear();
    disposeObjectResources(this.viewmodelRoot);
    this.sharedParticleGeo.dispose();
    this.sharedFireballGeo.dispose();
    this.sharedShockRingGeo.dispose();
    this.sharedScorchGeo.dispose();
    this.sharedFlashPlaneGeo.dispose();
    this.sharedBeamUnitGeo.dispose();
    this.assets.dispose();
    this.skyTexture.dispose();
    this.envTexture.dispose();
    this.scorchTexture.dispose();
    this.flashTexture.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
    this.scene.clear();
  }
}
