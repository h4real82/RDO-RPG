import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Points,
  PointsMaterial,
  type Scene,
  type Texture
} from 'three';

/**
 * Rear wheel-arch scrape emitters for the overloaded barn-find.
 *
 * The spec (`H4R-136`) asks for a particle emitter on both rear arches that
 * throws sparks once all three rear-bench places are taken and the car rolls
 * forwards. The cloud therefore lives in **world space**: the imported Tripo GLB
 * sits inside a room fixture that carries a non-uniform scale, so parenting the
 * particles to the car group would distort them.
 */

/** Rear wheel-arch anchors in car space (+Z forward, +X right). */
export const SPARK_ARCH_OFFSETS: readonly { readonly x: number; readonly y: number; readonly z: number }[] = [
  { x: -0.78, y: 0.32, z: -1.12 },
  { x: 0.78, y: 0.32, z: -1.12 }
];

/** Dead particles are parked far below the map instead of being resorted. */
const PARKED_Y = -9999;

/**
 * Soft round glow sprite so the debris reads as sparks instead of hard squares.
 * Returns undefined in headless test environments without a 2D canvas context.
 */
function sparkSprite(): Texture | undefined {
  try {
    if (typeof document === 'undefined') return undefined;
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const context = canvas.getContext('2d');
    if (!context) return undefined;
    const gradient = context.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
    gradient.addColorStop(0.35, 'rgba(255, 214, 120, 0.9)');
    gradient.addColorStop(1, 'rgba(255, 120, 0, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 32, 32);
    const texture = new CanvasTexture(canvas);
    texture.needsUpdate = true;
    return texture;
  } catch {
    return undefined;
  }
}

export interface SparkEmitterOptions {
  scene: Scene;
  /** Spark spawns per second across both arches at full scrape intensity. */
  rate?: number;
  maxParticles?: number;
  gravity?: number;
  color?: string;
  size?: number;
}

interface SparkParticle {
  vx: number;
  vy: number;
  vz: number;
  life: number;
  ttl: number;
}

export class SparkEmitter {
  readonly points: Points<BufferGeometry, PointsMaterial>;
  private readonly positions: Float32Array;
  private readonly particles: SparkParticle[];
  private readonly rate: number;
  private readonly maxParticles: number;
  private readonly gravity: number;
  private readonly pose = { x: 0, y: 0, z: 0, yaw: 0 };
  private intensityValue = 0;
  private carry = 0;
  private alive = 0;
  private anchor = 0;
  private disposed = false;

  constructor(private readonly options: SparkEmitterOptions) {
    this.rate = Math.max(1, options.rate ?? 160);
    this.maxParticles = Math.max(2, Math.floor(options.maxParticles ?? 280));
    this.gravity = options.gravity ?? -9.81;
    this.positions = new Float32Array(this.maxParticles * 3).fill(PARKED_Y);

    const geometry = new BufferGeometry();
    // BufferAttribute keeps this very buffer (Float32BufferAttribute would copy it).
    geometry.setAttribute('position', new BufferAttribute(this.positions, 3));
    const sprite = sparkSprite();
    const material = new PointsMaterial({
      color: new Color(options.color ?? '#ffb347'),
      size: options.size ?? 0.14,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: AdditiveBlending,
      ...(sprite ? { map: sprite, alphaTest: 0.01 } : {})
    });
    this.points = new Points(geometry, material);
    this.points.name = 'mazda-overload-sparks';
    // The cloud spans metres around the car while its origin stays at the car.
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.points.userData.rdo_vehicle_overload_sparks = true;

    this.particles = Array.from({ length: this.maxParticles }, () => ({ vx: 0, vy: 0, vz: 0, life: 0, ttl: 1 }));
    options.scene.add(this.points);
  }

  /** True while the arches are actually scraping. */
  get isEmitting(): boolean {
    return this.points.visible;
  }

  /** Live particle count; used by the dev-preview diagnostics and the tests. */
  get particlesAlive(): number {
    return this.alive;
  }

  /** Current scrape strength (0 = off). */
  get intensity(): number {
    return this.intensityValue;
  }

  /** First live spark in world space, plus material facts (diagnostics only). */
  sample(): { x: number; y: number; z: number; visible: boolean; color: string; size: number } | undefined {
    for (let index = 0; index < this.particles.length; index += 1) {
      if (this.particles[index].life <= 0) continue;
      const offset = index * 3;
      return {
        x: this.positions[offset],
        y: this.positions[offset + 1],
        z: this.positions[offset + 2],
        visible: this.points.visible,
        color: this.points.material.color.getHexString(),
        size: this.points.material.size
      };
    }
    return undefined;
  }

  /** World pose of the car; sparks are spawned around it. */
  setPose(x: number, y: number, z: number, yaw: number): void {
    if (![x, y, z, yaw].every((value) => Number.isFinite(value))) return;
    this.pose.x = x;
    this.pose.y = y;
    this.pose.z = z;
    this.pose.yaw = yaw;
  }

  /** 0 turns the shower off and clears the cloud, 1 is a full scrape. */
  setIntensity(value: number): void {
    const next = Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
    this.intensityValue = next;
    this.points.visible = next > 0;
    if (next <= 0) this.clear();
  }

  update(deltaSeconds: number): void {
    if (this.disposed || !Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return;
    const dt = Math.min(deltaSeconds, 0.1);
    const moved = this.integrate(dt);
    if (this.intensityValue > 0) this.emit(dt);
    if (moved || this.intensityValue > 0) {
      const attribute = this.points.geometry.getAttribute('position');
      if (attribute) attribute.needsUpdate = true;
    }
  }

  clear(): void {
    for (const particle of this.particles) particle.life = 0;
    this.positions.fill(PARKED_Y);
    this.carry = 0;
    this.alive = 0;
    const attribute = this.points.geometry.getAttribute('position');
    if (attribute) attribute.needsUpdate = true;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.clear();
    try {
      this.options.scene.remove(this.points);
    } catch (error) {
      console.error('[SparkEmitter] Could not detach the spark cloud.', error);
    }
    this.points.geometry.dispose();
    this.points.material.map?.dispose();
    this.points.material.dispose();
  }

  /** Moves every live spark one step; returns true when anything moved. */
  private integrate(dt: number): boolean {
    let moved = false;
    this.alive = 0;
    for (let index = 0; index < this.particles.length; index += 1) {
      const particle = this.particles[index];
      if (particle.life <= 0) continue;
      particle.life -= dt;
      const offset = index * 3;
      if (particle.life <= 0) {
        this.park(offset);
        moved = true;
        continue;
      }
      particle.vy += this.gravity * dt;
      this.positions[offset] += particle.vx * dt;
      this.positions[offset + 1] += particle.vy * dt;
      this.positions[offset + 2] += particle.vz * dt;
      this.alive += 1;
      moved = true;
    }
    return moved;
  }

  /** Spawns the sparks accounted for by the current rate, capped per frame. */
  private emit(dt: number): void {
    this.carry += this.rate * this.intensityValue * dt;
    let budget = Math.min(Math.floor(this.carry), this.maxParticles);
    this.carry -= budget;
    if (budget <= 0) return;
    const forwardX = Math.sin(this.pose.yaw);
    const forwardZ = Math.cos(this.pose.yaw);
    const rightX = Math.cos(this.pose.yaw);
    const rightZ = -Math.sin(this.pose.yaw);
    while (budget > 0) {
      budget -= 1;
      const index = this.spawnIndex();
      if (index < 0) break;
      const arch = SPARK_ARCH_OFFSETS[this.anchor % SPARK_ARCH_OFFSETS.length];
      this.anchor += 1;
      const offset = index * 3;
      // Arch offset rotated into world space.
      this.positions[offset] = this.pose.x + arch.x * rightX + arch.z * forwardX;
      this.positions[offset + 1] = this.pose.y + arch.y;
      this.positions[offset + 2] = this.pose.z + arch.z * forwardZ + arch.x * rightZ;
      // Sparks are thrown backwards and up while the body drags on the tyres.
      const back = 2.2 + Math.random() * 3.1;
      const sideways = (Math.random() - 0.5) * 1.5;
      const particle = this.particles[index];
      particle.vx = -forwardX * back + rightX * sideways;
      particle.vz = -forwardZ * back + rightZ * sideways;
      particle.vy = 0.5 + Math.random() * 1.4;
      particle.ttl = 0.16 + Math.random() * 0.28;
      particle.life = particle.ttl;
      this.alive += 1;
    }
  }

  /** First free slot, so live sparks are never overwritten early. */
  private spawnIndex(): number {
    for (let index = 0; index < this.particles.length; index += 1) {
      if (this.particles[index].life <= 0) return index;
    }
    return -1;
  }

  private park(offset: number): void {
    this.positions[offset] = 0;
    this.positions[offset + 1] = PARKED_Y;
    this.positions[offset + 2] = 0;
  }
}
