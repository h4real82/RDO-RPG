import { Box3, Matrix3, Mesh, Raycaster, Vector3, type Intersection } from 'three';
import { isPointInSectorAB } from '../arenaMapConfig';
import { QUAKE_PHYSICS, type ArenaCollider, type MoveCollisionResult } from './QuakeMovement';
import type { WorldRayHit } from '../weapons/WeaponSystem';
import type { Vec3 } from '../types';

interface MeshEntry {
  mesh: Mesh;
  bounds: Box3;
  isTerrain: boolean;
}

/**
 * BVH-accelerated 3D FPS collision & raycast world for Valentine Sectors A+B.
 * Uses pre-allocated scratch vectors to maintain zero GC allocations per frame.
 */
export class ArenaCollision implements ArenaCollider {
  private readonly entries: MeshEntry[] = [];
  private readonly ray = new Raycaster();
  private readonly hits: Intersection[] = [];
  private readonly scratchOrigin = new Vector3();
  private readonly scratchDir = new Vector3();
  private readonly scratchNormal = new Vector3();
  private readonly scratchBoxHit = new Vector3();
  private readonly normalMatrix = new Matrix3();

  constructor() {
    Object.assign(this.ray, { firstHitOnly: true });
  }

  addMesh(mesh: Mesh, isTerrain: boolean): void {
    mesh.updateWorldMatrix(true, true);
    const bounds = new Box3().setFromObject(mesh);
    if (bounds.isEmpty()) return;
    this.entries.push({ mesh, bounds, isTerrain });
  }

  clear(): void {
    this.entries.length = 0;
  }

  private raycastMeshes(origin: Vec3, dir: Vec3, maxDist: number, terrainOnly = false): WorldRayHit | undefined {
    this.scratchOrigin.set(origin.x, origin.y, origin.z);
    this.scratchDir.set(dir.x, dir.y, dir.z).normalize();
    this.ray.set(this.scratchOrigin, this.scratchDir);
    this.ray.near = 0;
    this.ray.far = maxDist;

    let closestDist = maxDist;
    let bestHit: Intersection | undefined;

    for (let i = 0; i < this.entries.length; i++) {
      const entry = this.entries[i];
      if (terrainOnly && !entry.isTerrain) continue;
      if (!entry.bounds.containsPoint(this.scratchOrigin)) {
        const boxHit = this.ray.ray.intersectBox(entry.bounds, this.scratchBoxHit);
        if (!boxHit || this.scratchOrigin.distanceTo(boxHit) > closestDist) continue;
      }
      this.hits.length = 0;
      const [hit] = this.ray.intersectObject(entry.mesh, false, this.hits);
      if (hit && hit.face && hit.distance < closestDist) {
        closestDist = hit.distance;
        this.ray.far = closestDist;
        bestHit = hit;
      }
    }

    if (!bestHit || !bestHit.face) return undefined;
    this.normalMatrix.getNormalMatrix(bestHit.object.matrixWorld);
    this.scratchNormal.copy(bestHit.face.normal).applyMatrix3(this.normalMatrix).normalize();

    return {
      distance: bestHit.distance,
      point: { x: bestHit.point.x, y: bestHit.point.y, z: bestHit.point.z },
      normal: { x: this.scratchNormal.x, y: this.scratchNormal.y, z: this.scratchNormal.z },
    };
  }

  raycastWorld = (origin: Vec3, dir: Vec3, maxDistance: number): WorldRayHit | undefined => {
    return this.raycastMeshes(origin, dir, maxDistance, false);
  };

  sampleFloorHeight(x: number, z: number, fromY: number, maxDrop = 30): number | undefined {
    const hit = this.raycastMeshes(
      { x, y: fromY, z },
      { x: 0, y: -1, z: 0 },
      maxDrop,
      false
    );
    if (!hit || hit.normal.y < 0.52) return undefined;
    return hit.point.y;
  }

  moveActor(position: Vec3, velocity: Vec3, dt: number, grounded: boolean): MoveCollisionResult {
    let x = position.x;
    let y = position.y;
    let z = position.z;
    let vx = velocity.x;
    let vy = velocity.y;
    let vz = velocity.z;
    let hitWall = false;

    // 1. Horizontal swept move with up to 2 wall-slide iterations
    let remX = vx * dt;
    let remZ = vz * dt;
    const radius = QUAKE_PHYSICS.playerRadius;

    for (let iter = 0; iter < 2; iter++) {
      const moveLen = Math.hypot(remX, remZ);
      if (moveLen < 1e-5) break;
      const dirX = remX / moveLen;
      const dirZ = remZ / moveLen;

      // Probe chest & knee heights so railings/fences block properly
      let hit: WorldRayHit | undefined;
      for (const hOff of [0.65, 1.35]) {
        const probe = this.raycastMeshes(
          { x, y: y + hOff, z },
          { x: dirX, y: 0, z: dirZ },
          moveLen + radius,
          false
        );
        if (probe && Math.abs(probe.normal.y) < 0.55) {
          if (!hit || probe.distance < hit.distance) hit = probe;
        }
      }

      if (!hit) {
        x += remX;
        z += remZ;
        break;
      }

      hitWall = true;
      const safeDist = Math.max(0, hit.distance - radius - 0.02);
      x += dirX * safeDist;
      z += dirZ * safeDist;

      // Project remaining horizontal displacement and velocity onto wall plane
      const nx = hit.normal.x;
      const nz = hit.normal.z;
      const nLen = Math.hypot(nx, nz) || 1;
      const unx = nx / nLen;
      const unz = nz / nLen;

      const leftDist = Math.max(0, moveLen - safeDist);
      remX = dirX * leftDist;
      remZ = dirZ * leftDist;
      const remDot = remX * unx + remZ * unz;
      if (remDot < 0) {
        remX -= remDot * unx;
        remZ -= remDot * unz;
      }

      const velDot = vx * unx + vz * unz;
      if (velDot < 0) {
        vx -= velDot * unx;
        vz -= velDot * unz;
      }
    }

    // 2. Vertical movement & terrain/roof support clamping
    let nextGrounded = false;
    if (vy > 0) {
      const upDist = vy * dt;
      const ceil = this.raycastMeshes(
        { x, y: y + QUAKE_PHYSICS.playerHeight - 0.25, z },
        { x: 0, y: 1, z: 0 },
        upDist + 0.25,
        false
      );
      if (ceil && ceil.normal.y < -0.5) {
        y += Math.max(0, ceil.distance - 0.25);
        vy = 0;
      } else {
        y += upDist;
      }
    } else {
      const stepUp = 0.62;
      const dropProbe = grounded ? 0.85 : Math.abs(vy * dt) + 0.22;
      const floorHit = this.raycastMeshes(
        { x, y: y + stepUp, z },
        { x: 0, y: -1, z: 0 },
        stepUp + dropProbe,
        false
      );
      if (floorHit && floorHit.normal.y >= 0.52) {
        const candidateY = floorHit.point.y;
        const deltaY = candidateY - y;
        if (deltaY <= stepUp && (grounded || y + vy * dt <= candidateY + 0.06)) {
          y = candidateY;
          vy = 0;
          nextGrounded = true;
        } else {
          y += vy * dt;
        }
      } else {
        y += vy * dt;
      }
    }

    // 3. Sector A+B safety containment guard
    if (!isPointInSectorAB(x, z, 2.5) || y < 95) {
      x = position.x;
      z = position.z;
      const safeFloor = this.sampleFloorHeight(x, z, Math.max(y + 5, 132), 45);
      if (safeFloor !== undefined && y < 95) {
        y = safeFloor;
        vy = 0;
        nextGrounded = true;
      }
      vx *= -0.2;
      vz *= -0.2;
      hitWall = true;
    }

    return {
      position: { x, y, z },
      velocity: { x: vx, y: vy, z: vz },
      grounded: nextGrounded,
      hitWall,
    };
  }
}
