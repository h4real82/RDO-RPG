import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NormalBlending,
  Points,
  PointsMaterial,
  RingGeometry,
  Scene,
  Vector3
} from 'three';

interface Particle {
  position: Vector3;
  velocity: Vector3;
  color: Color;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  drag: number;
}

interface DecalMark {
  mesh: Mesh;
  createdAt: number;
  lifetime: number;
}

/**
 * Three.js Particle and Decal System for Chaos Ecosystem (V5.0)
 * Manages water splashes, wooden splinter debris, toxic chemical clouds,
 * shockwave expansion rings, blood/gore splatters, blood trails, and feces splashes.
 */
export class ChaosParticleSystem {
  private particles: Particle[] = [];
  private group = new Group();
  private pointsMesh: Points;
  private geometry: BufferGeometry;
  private material: PointsMaterial;
  private shockwaveMeshes: { mesh: Mesh; currentRadius: number; maxRadius: number; speed: number; opacity: number }[] = [];
  private decalMarks: DecalMark[] = [];

  private maxParticles = 600;
  private positionsArray: Float32Array;
  private colorsArray: Float32Array;

  constructor(private scene: Scene) {
    this.group.name = 'chaos_particle_system';
    this.scene.add(this.group);

    this.geometry = new BufferGeometry();
    this.positionsArray = new Float32Array(this.maxParticles * 3);
    this.colorsArray = new Float32Array(this.maxParticles * 3);

    this.geometry.setAttribute('position', new Float32BufferAttribute(this.positionsArray, 3));
    this.geometry.setAttribute('color', new Float32BufferAttribute(this.colorsArray, 3));

    this.material = new PointsMaterial({
      size: 0.28,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      blending: NormalBlending,
      depthWrite: false
    });

    this.pointsMesh = new Points(this.geometry, this.material);
    this.group.add(this.pointsMesh);
  }

  /**
   * 1. Water Trough Chemical Detonation
   * Upward cyan water fountain, flying wood shards, toxic green vapor, expanding shockwave ring
   */
  public triggerTroughExplosion(pos: { x: number; y: number; z: number }): void {
    const origin = new Vector3(pos.x, pos.y + 0.35, pos.z);

    // 1. Water splash fountain (80 droplets)
    for (let i = 0; i < 80; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 3.5 + Math.random() * 7.0;
      const upward = 6.0 + Math.random() * 8.5;
      this.addParticle({
        position: origin.clone(),
        velocity: new Vector3(Math.cos(angle) * speed, upward, Math.sin(angle) * speed),
        color: new Color(0x38bdf8), // Cyan / Blue water
        size: 0.35 + Math.random() * 0.25,
        alpha: 0.95,
        life: 0,
        maxLife: 1.2 + Math.random() * 0.8,
        gravity: 14.5,
        drag: 0.98
      });
    }

    // 2. Wooden splinter debris (40 shards)
    for (let i = 0; i < 40; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 4.0 + Math.random() * 9.0;
      const upward = 4.0 + Math.random() * 6.0;
      this.addParticle({
        position: origin.clone(),
        velocity: new Vector3(Math.cos(angle) * speed, upward, Math.sin(angle) * speed),
        color: new Color(0x78350f), // Dark wood brown
        size: 0.45 + Math.random() * 0.3,
        alpha: 1.0,
        life: 0,
        maxLife: 1.5 + Math.random() * 1.0,
        gravity: 16.0,
        drag: 0.96
      });
    }

    // 3. Toxic green chemical vapor (25 soft expanding clouds)
    for (let i = 0; i < 25; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.0 + Math.random() * 2.5;
      this.addParticle({
        position: origin.clone().add(new Vector3((Math.random() - 0.5) * 0.8, 0.4, (Math.random() - 0.5) * 0.8)),
        velocity: new Vector3(Math.cos(angle) * speed, 1.8 + Math.random() * 2.2, Math.sin(angle) * speed),
        color: new Color(0x22c55e), // Toxic green
        size: 0.8 + Math.random() * 0.6,
        alpha: 0.8,
        life: 0,
        maxLife: 2.2 + Math.random() * 1.0,
        gravity: -0.4, // float upwards
        drag: 0.92
      });
    }

    // 4. Expanding shockwave ring along ground
    const ringGeom = new RingGeometry(0.2, 0.6, 24);
    ringGeom.rotateX(-Math.PI / 2);
    const ringMat = new MeshBasicMaterial({
      color: 0x4ade80,
      transparent: true,
      opacity: 0.85,
      side: 2, // DoubleSide
      blending: AdditiveBlending,
      depthWrite: false
    });
    const ringMesh = new Mesh(ringGeom, ringMat);
    ringMesh.position.set(pos.x, pos.y + 0.05, pos.z);
    this.group.add(ringMesh);

    this.shockwaveMeshes.push({
      mesh: ringMesh,
      currentRadius: 0.2,
      maxRadius: 10.5,
      speed: 18.0,
      opacity: 0.85
    });

    // 5. Explosion crater decal on ground
    this.addGroundDecal(pos.x, pos.y + 0.02, pos.z, 2.2, 0x1c1917, 30.0);
  }

  /**
   * 2. Dynamite & Gore Splatters
   * Blood droplets, fleshy particulate, and terrain blood pools
   */
  public triggerGoreSplatter(pos: { x: number; y: number; z: number }): void {
    const origin = new Vector3(pos.x, pos.y + 0.5, pos.z);

    // Blood particulate burst
    for (let i = 0; i < 45; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2.5 + Math.random() * 5.0;
      const upward = 2.0 + Math.random() * 4.5;
      this.addParticle({
        position: origin.clone(),
        velocity: new Vector3(Math.cos(angle) * speed, upward, Math.sin(angle) * speed),
        color: new Color(0x991b1b), // Deep crimson blood
        size: 0.25 + Math.random() * 0.2,
        alpha: 0.95,
        life: 0,
        maxLife: 1.0 + Math.random() * 0.5,
        gravity: 15.0,
        drag: 0.95
      });
    }

    // Ground blood splatter decal
    this.addGroundDecal(pos.x, pos.y + 0.02, pos.z, 1.4, 0x7f1d1d, 40.0);
  }

  /**
   * 3. Blood Trail Drag
   * Leaves persistent blood marks when dragged or run over
   */
  public addBloodTrail(pos: { x: number; y: number; z: number }): void {
    this.addGroundDecal(pos.x, pos.y + 0.02, pos.z, 0.45, 0x991b1b, 25.0);
  }

  /**
   * 4. Feces Throw & Face Dunk Splatter
   * Muddy brown particulate burst on impact
   */
  public triggerFecesSplatter(pos: { x: number; y: number; z: number }): void {
    const origin = new Vector3(pos.x, pos.y, pos.z);

    for (let i = 0; i < 30; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1.5 + Math.random() * 4.0;
      const upward = 1.5 + Math.random() * 3.5;
      this.addParticle({
        position: origin.clone(),
        velocity: new Vector3(Math.cos(angle) * speed, upward, Math.sin(angle) * speed),
        color: new Color(0x451a03), // Muddy brown feces
        size: 0.3 + Math.random() * 0.2,
        alpha: 0.95,
        life: 0,
        maxLife: 0.9 + Math.random() * 0.6,
        gravity: 12.0,
        drag: 0.94
      });
    }

    this.addGroundDecal(pos.x, pos.y + 0.02, pos.z, 0.75, 0x451a03, 30.0);
  }

  private addParticle(p: Particle): void {
    if (this.particles.length < this.maxParticles) {
      this.particles.push(p);
    } else {
      // Replace oldest
      this.particles.shift();
      this.particles.push(p);
    }
  }

  private addGroundDecal(x: number, y: number, z: number, radius: number, hexColor: number, lifetime: number): void {
    try {
      const geom = new RingGeometry(0.01, radius, 12);
      geom.rotateX(-Math.PI / 2);
      const mat = new MeshStandardMaterial({
        color: hexColor,
        roughness: 0.9,
        transparent: true,
        opacity: 0.85,
        depthWrite: false
      });
      const mesh = new Mesh(geom, mat);
      mesh.position.set(x, y, z);
      this.group.add(mesh);
      this.decalMarks.push({ mesh, createdAt: Date.now(), lifetime });
    } catch (err) {
      console.error('[ChaosParticleSystem] addGroundDecal error:', err);
    }
  }

  public update(deltaSeconds: number): void {
    const dt = Math.min(deltaSeconds, 0.1);

    // 1. Update Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }

      // Physics
      p.velocity.y -= p.gravity * dt;
      p.velocity.multiplyScalar(Math.pow(p.drag, dt * 60));
      p.position.addScaledVector(p.velocity, dt);

      // Floor clamp
      if (p.position.y < 0.05) {
        p.position.y = 0.05;
        p.velocity.set(0, 0, 0);
      }
    }

    // Refresh Buffer Attributes
    let ptr = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      this.positionsArray[ptr] = p.position.x;
      this.positionsArray[ptr + 1] = p.position.y;
      this.positionsArray[ptr + 2] = p.position.z;

      const progress = p.life / p.maxLife;
      const fade = 1.0 - progress;

      this.colorsArray[ptr] = p.color.r * fade;
      this.colorsArray[ptr + 1] = p.color.g * fade;
      this.colorsArray[ptr + 2] = p.color.b * fade;
      ptr += 3;
    }

    // Zero out unused slots
    for (let i = this.particles.length; i < this.maxParticles; i++) {
      this.positionsArray[ptr] = 0;
      this.positionsArray[ptr + 1] = -999;
      this.positionsArray[ptr + 2] = 0;
      this.colorsArray[ptr] = 0;
      this.colorsArray[ptr + 1] = 0;
      this.colorsArray[ptr + 2] = 0;
      ptr += 3;
    }

    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;

    // 2. Update Shockwave Rings
    for (let i = this.shockwaveMeshes.length - 1; i >= 0; i--) {
      const sw = this.shockwaveMeshes[i];
      sw.currentRadius += sw.speed * dt;
      const progress = sw.currentRadius / sw.maxRadius;
      if (progress >= 1.0) {
        this.group.remove(sw.mesh);
        sw.mesh.geometry.dispose();
        (sw.mesh.material as MeshBasicMaterial).dispose();
        this.shockwaveMeshes.splice(i, 1);
      } else {
        const scale = sw.currentRadius / 0.2;
        sw.mesh.scale.set(scale, 1, scale);
        (sw.mesh.material as MeshBasicMaterial).opacity = (1.0 - progress) * sw.opacity;
      }
    }

    // 3. Update Decals Fade
    const now = Date.now();
    for (let i = this.decalMarks.length - 1; i >= 0; i--) {
      const decal = this.decalMarks[i];
      const ageSeconds = (now - decal.createdAt) / 1000;
      if (ageSeconds >= decal.lifetime) {
        this.group.remove(decal.mesh);
        decal.mesh.geometry.dispose();
        (decal.mesh.material as MeshStandardMaterial).dispose();
        this.decalMarks.splice(i, 1);
      }
    }
  }

  public dispose(): void {
    this.particles = [];
    this.group.clear();
    this.scene.remove(this.group);
    this.geometry.dispose();
    this.material.dispose();
  }
}
