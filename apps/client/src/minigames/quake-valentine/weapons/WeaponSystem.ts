import type {
  ActiveRocket,
  ArenaActorState,
  ArenaHitEvent,
  ArenaVisualEvent,
  QuakeWeaponId,
  Vec3,
} from '../types';
import { applyKnockbackImpulse, QUAKE_PHYSICS } from '../physics/QuakeMovement';
import { WEAPON_CATALOG } from './WeaponCatalog';

export interface WorldRayHit {
  distance: number;
  point: Vec3;
  normal: Vec3;
}

export type WorldRaycastFn = (origin: Vec3, direction: Vec3, maxDistance: number) => WorldRayHit | undefined;

export interface DamageCallback {
  (attackerId: string, victimId: string, weaponId: QuakeWeaponId, baseDamage: number): ArenaHitEvent | undefined;
}

let rocketCounter = 0;

function raySphereDistance(origin: Vec3, dir: Vec3, center: Vec3, radius: number, maxDistance: number): number | undefined {
  const ocX = origin.x - center.x;
  const ocY = origin.y - center.y;
  const ocZ = origin.z - center.z;
  const b = ocX * dir.x + ocY * dir.y + ocZ * dir.z;
  const c = ocX * ocX + ocY * ocY + ocZ * ocZ - radius * radius;
  if (c > 0 && b > 0) return undefined;
  const disc = b * b - c;
  if (disc < 0) return undefined;
  let t = -b - Math.sqrt(disc);
  if (t < 0) t = 0;
  return t <= maxDistance ? t : undefined;
}

function rayCapsuleApprox(origin: Vec3, dir: Vec3, actor: ArenaActorState, maxDistance: number): number | undefined {
  // Check lower torso and head/chest spheres for fast reliable FPS hit registration
  const lower = raySphereDistance(
    origin,
    dir,
    { x: actor.position.x, y: actor.position.y + 0.65, z: actor.position.z },
    0.58,
    maxDistance
  );
  const upper = raySphereDistance(
    origin,
    dir,
    { x: actor.position.x, y: actor.position.y + 1.38, z: actor.position.z },
    0.52,
    maxDistance
  );
  if (lower === undefined) return upper;
  if (upper === undefined) return lower;
  return Math.min(lower, upper);
}

function buildSpreadDirection(dir: Vec3, spreadRad: number, rng: () => number): Vec3 {
  if (spreadRad <= 0) return { ...dir };
  // Orthonormal basis around dir
  const upX = Math.abs(dir.y) < 0.99 ? 0 : 1;
  const upY = Math.abs(dir.y) < 0.99 ? 1 : 0;
  const upZ = 0;
  let rx = dir.y * upZ - dir.z * upY;
  let ry = dir.z * upX - dir.x * upZ;
  let rz = dir.x * upY - dir.y * upX;
  const rLen = Math.hypot(rx, ry, rz) || 1;
  rx /= rLen;
  ry /= rLen;
  rz /= rLen;

  const ux = ry * dir.z - rz * dir.y;
  const uy = rz * dir.x - rx * dir.z;
  const uz = rx * dir.y - ry * dir.x;

  const angle = rng() * Math.PI * 2;
  const radius = Math.sqrt(rng()) * spreadRad;
  const ox = Math.cos(angle) * radius;
  const oy = Math.sin(angle) * radius;

  const dx = dir.x + rx * ox + ux * oy;
  const dy = dir.y + ry * ox + uy * oy;
  const dz = dir.z + rz * ox + uz * oy;
  const len = Math.hypot(dx, dy, dz) || 1;
  return { x: dx / len, y: dy / len, z: dz / len };
}

export function canActorFire(actor: ArenaActorState, weaponId: QuakeWeaponId): boolean {
  if (!actor.alive || actor.weaponCooldownSec > 0) return false;
  if (!actor.ownedWeapons.has(weaponId)) return false;
  const spec = WEAPON_CATALOG[weaponId];
  if (!spec.usesAmmo) return true;
  return actor.ammo[weaponId] > 0;
}

export function fireActorWeapon(
  actor: ArenaActorState,
  origin: Vec3,
  rawDir: Vec3,
  actors: Iterable<ArenaActorState>,
  raycastWorld: WorldRaycastFn,
  rockets: ActiveRocket[],
  visuals: ArenaVisualEvent[],
  onDamage: DamageCallback,
  rng: () => number = Math.random
): ArenaHitEvent[] {
  const weaponId = actor.activeWeapon;
  if (!canActorFire(actor, weaponId)) return [];

  const spec = WEAPON_CATALOG[weaponId];
  const len = Math.hypot(rawDir.x, rawDir.y, rawDir.z) || 1;
  const dir: Vec3 = { x: rawDir.x / len, y: rawDir.y / len, z: rawDir.z / len };

  actor.weaponCooldownSec = spec.cooldownSec;
  if (spec.usesAmmo) {
    actor.ammo[weaponId] = Math.max(0, actor.ammo[weaponId] - 1);
  }

  const hits: ArenaHitEvent[] = [];

  if (weaponId === 4) {
    // Rocket Launcher: spawn physical projectile
    const spawnOffset = 0.65;
    rockets.push({
      id: `rkt-${++rocketCounter}`,
      ownerId: actor.id,
      position: {
        x: origin.x + dir.x * spawnOffset,
        y: origin.y + dir.y * spawnOffset,
        z: origin.z + dir.z * spawnOffset,
      },
      velocity: {
        x: dir.x * spec.projectileSpeed,
        y: dir.y * spec.projectileSpeed,
        z: dir.z * spec.projectileSpeed,
      },
      ageSec: 0,
      quad: actor.quadRemainingSec > 0,
    });
    return hits;
  }

  if (weaponId === 6) {
    actor.railShots += 1;
  }

  let railHitAny = false;
  const targetList = Array.from(actors);

  for (let p = 0; p < spec.pellets; p++) {
    const shotDir = buildSpreadDirection(dir, spec.spreadRad, rng);
    const worldHit = raycastWorld(origin, shotDir, spec.range);
    const worldDist = worldHit ? worldHit.distance : spec.range;

    let bestTarget: ArenaActorState | undefined;
    let bestDist = worldDist;

    for (const candidate of targetList) {
      if (candidate.id === actor.id || !candidate.alive) continue;
      const dist = rayCapsuleApprox(origin, shotDir, candidate, bestDist);
      if (dist !== undefined && dist < bestDist) {
        bestDist = dist;
        bestTarget = candidate;
      }
    }

    const endPoint: Vec3 = {
      x: origin.x + shotDir.x * bestDist,
      y: origin.y + shotDir.y * bestDist,
      z: origin.z + shotDir.z * bestDist,
    };

    const hitNormal = bestTarget
      ? { x: -shotDir.x, y: -shotDir.y, z: -shotDir.z }
      : worldHit?.normal;
    const quad = actor.quadRemainingSec > 0;

    if (weaponId === 6) {
      visuals.push({ type: 'rail', weaponId, from: { ...origin }, to: endPoint, normal: hitNormal, color: spec.color, quad });
    } else if (weaponId === 5) {
      visuals.push({ type: 'lightning', weaponId, from: { ...origin }, to: endPoint, normal: hitNormal, color: spec.color, quad });
    } else if (weaponId !== 1) {
      visuals.push({ type: 'hitscan', weaponId, from: { ...origin }, to: endPoint, normal: hitNormal, color: spec.color, quad });
    }

    if (bestTarget) {
      applyKnockbackImpulse(bestTarget, shotDir.x, shotDir.y + 0.18, shotDir.z, spec.knockback);
      const hitEvent = onDamage(actor.id, bestTarget.id, weaponId, spec.damage);
      if (hitEvent) {
        hits.push(hitEvent);
        railHitAny = true;
      }
    }
  }

  if (weaponId === 6) {
    if (railHitAny) {
      actor.railHits += 1;
      actor.railStreak += 1;
      if (actor.railStreak >= 2 && hits.length > 0) {
        hits[hits.length - 1].impressive = true;
      }
    } else {
      actor.railStreak = 0;
    }
  }

  return hits;
}

export function stepRockets(
  rockets: ActiveRocket[],
  dt: number,
  actors: Iterable<ArenaActorState>,
  raycastWorld: WorldRaycastFn,
  visuals: ArenaVisualEvent[],
  onDamage: DamageCallback
): ArenaHitEvent[] {
  const hits: ArenaHitEvent[] = [];
  const actorList = Array.from(actors);
  const spec = WEAPON_CATALOG[4];

  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i];
    r.ageSec += dt;
    const stepX = r.velocity.x * dt;
    const stepY = r.velocity.y * dt;
    const stepZ = r.velocity.z * dt;
    const stepDist = Math.hypot(stepX, stepY, stepZ);
    let exploded = r.ageSec >= 5.5;
    let impactPoint: Vec3 = { ...r.position };
    let impactNormal: Vec3 = { x: 0, y: 1, z: 0 };

    if (!exploded && stepDist > 1e-6) {
      const dir = { x: stepX / stepDist, y: stepY / stepDist, z: stepZ / stepDist };
      const worldHit = raycastWorld(r.position, dir, stepDist);
      let hitDist = worldHit ? worldHit.distance : Infinity;
      let hitActor = false;

      for (const candidate of actorList) {
        if (!candidate.alive) continue;
        if (candidate.id === r.ownerId && r.ageSec < 0.08) continue;
        const d = rayCapsuleApprox(r.position, dir, candidate, Math.min(stepDist, hitDist));
        if (d !== undefined && d < hitDist) {
          hitDist = d;
          hitActor = true;
        }
      }

      if (hitDist <= stepDist) {
        exploded = true;
        impactPoint = {
          x: r.position.x + dir.x * hitDist,
          y: r.position.y + dir.y * hitDist,
          z: r.position.z + dir.z * hitDist,
        };
        impactNormal = !hitActor && worldHit ? worldHit.normal : { x: -dir.x, y: -dir.y, z: -dir.z };
      } else {
        r.position.x += stepX;
        r.position.y += stepY;
        r.position.z += stepZ;
      }
    }

    if (exploded) {
      rockets.splice(i, 1);
      visuals.push({
        type: 'explosion',
        weaponId: 4,
        position: impactPoint,
        normal: impactNormal,
        radius: spec.splashRadius,
        color: r.quad ? '#38bdf8' : '#f97316',
        quad: r.quad,
      });

      for (const target of actorList) {
        if (!target.alive) continue;
        const centerY = target.position.y + QUAKE_PHYSICS.playerHeight * 0.5;
        const dx = target.position.x - impactPoint.x;
        const dy = centerY - impactPoint.y;
        const dz = target.position.z - impactPoint.z;
        const dist = Math.hypot(dx, dy, dz);
        if (dist > spec.splashRadius) continue;

        const falloff = Math.max(0.15, 1 - (0.72 * dist) / spec.splashRadius);
        const isSelf = target.id === r.ownerId;
        const rawDamage = spec.damage * falloff * (isSelf ? spec.selfDamageFactor : 1) * (r.quad && !isSelf ? 3 : 1);
        const knockForce =
          spec.knockback * falloff * (isSelf ? spec.selfKnockbackMultiplier : 1);

        // Upward bias makes floor rocket-jumps snappy and high
        const kbY = Math.max(dy, 0.9);
        applyKnockbackImpulse(target, dx, kbY, dz, knockForce);

        const dmgBase = Math.max(1, Math.round(rawDamage / (r.quad && !isSelf ? 3 : 1)));
        const hitEvent = onDamage(r.ownerId, target.id, 4, dmgBase);
        if (hitEvent) hits.push(hitEvent);
      }
    }
  }

  return hits;
}
