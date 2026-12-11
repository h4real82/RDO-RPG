import { ARENA_SPAWN_POINTS } from '../arenaMapConfig';
import type { MovementInput } from '../physics/QuakeMovement';
import type { WorldRaycastFn } from '../weapons/WeaponSystem';
import type { ArenaActorState, QuakeWeaponId, Vec3 } from '../types';

interface BotBrain {
  targetIndex: number;
  strafeSign: number;
  rethinkTimer: number;
  jumpTimer: number;
  losTimer: number;
  cachedTargetId?: string;
  cachedTargetDist: number;
}

export class BotController {
  private readonly brains = new Map<string, BotBrain>();

  stepBots(
    actors: Iterable<ArenaActorState>,
    dt: number,
    raycastWorld: WorldRaycastFn,
    onStepBot: (
      bot: ArenaActorState,
      input: MovementInput,
      firing: boolean,
      origin: Vec3,
      dir: Vec3
    ) => void
  ): void {
    const all = Array.from(actors);
    for (const bot of all) {
      if (!bot.isBot || !bot.alive) continue;
      let brain = this.brains.get(bot.id);
      if (!brain) {
        brain = {
          targetIndex: Math.floor(Math.random() * ARENA_SPAWN_POINTS.length),
          strafeSign: Math.random() > 0.5 ? 1 : -1,
          rethinkTimer: 1.5,
          jumpTimer: 1.2,
          losTimer: 0,
          cachedTargetDist: Infinity,
        };
        this.brains.set(bot.id, brain);
      }

      brain.rethinkTimer -= dt;
      brain.jumpTimer -= dt;
      brain.losTimer -= dt;

      // Refresh line-of-sight target scan at ~15 Hz rather than every 125 Hz substep
      let targetEnemy: ArenaActorState | undefined;
      let targetDist = Infinity;
      if (brain.losTimer <= 0) {
        brain.losTimer = 0.065;
        for (const candidate of all) {
          if (candidate.id === bot.id || !candidate.alive) continue;
          const dx = candidate.position.x - bot.position.x;
          const dy = candidate.position.y - bot.position.y;
          const dz = candidate.position.z - bot.position.z;
          const dist = Math.hypot(dx, dy, dz);
          if (dist > 65 || dist >= targetDist) continue;
          const dir = { x: dx / dist, y: dy / dist, z: dz / dist };
          const wall = raycastWorld({ x: bot.position.x, y: bot.position.y + 1.4, z: bot.position.z }, dir, dist);
          if (!wall || wall.distance >= dist - 0.8) {
            targetDist = dist;
            targetEnemy = candidate;
          }
        }
        brain.cachedTargetId = targetEnemy?.id;
        brain.cachedTargetDist = targetDist;
      } else if (brain.cachedTargetId) {
        const cached = all.find((c) => c.id === brain!.cachedTargetId && c.alive);
        if (cached) {
          targetEnemy = cached;
          targetDist = Math.hypot(
            cached.position.x - bot.position.x,
            cached.position.y - bot.position.y,
            cached.position.z - bot.position.z
          );
        }
      }

      let aimYaw = bot.yaw;
      let aimPitch = 0;
      let forward = 1;
      let right = 0;
      let firing = false;

      if (targetEnemy) {
        const dx = targetEnemy.position.x - bot.position.x;
        const dy = targetEnemy.position.y + 1.0 - (bot.position.y + 1.45);
        const dz = targetEnemy.position.z - bot.position.z;
        const horiz = Math.hypot(dx, dz) || 1;
        aimYaw = Math.atan2(-dx, -dz);
        aimPitch = Math.max(-0.8, Math.min(0.8, Math.atan2(dy, horiz)));

        // Weapon choice by range
        const desired: QuakeWeaponId =
          targetDist < 3.0 ? 1 : targetDist < 13 ? 3 : targetDist < 18 ? 5 : targetDist < 32 ? 4 : 6;
        if (bot.ownedWeapons.has(desired) && (desired === 1 || bot.ammo[desired] > 0)) {
          bot.activeWeapon = desired;
        } else if (bot.ownedWeapons.has(2) && bot.ammo[2] > 0) {
          bot.activeWeapon = 2;
        }

        forward = targetDist > 12 ? 1 : targetDist < 5 ? -1 : 0;
        right = brain.strafeSign;
        firing = true;
      } else {
        const wp = ARENA_SPAWN_POINTS[brain.targetIndex];
        const dx = wp.position.x - bot.position.x;
        const dz = wp.position.z - bot.position.z;
        if (Math.hypot(dx, dz) < 3.5 || brain.rethinkTimer <= 0) {
          brain.targetIndex = Math.floor(Math.random() * ARENA_SPAWN_POINTS.length);
          brain.strafeSign = Math.random() > 0.5 ? 1 : -1;
          brain.rethinkTimer = 4.0 + Math.random() * 3.0;
        }
        aimYaw = Math.atan2(-dx, -dz);
      }

      const jump = brain.jumpTimer <= 0;
      if (jump) {
        brain.jumpTimer = 1.6 + Math.random() * 2.2;
      }

      // Slight aim jitter for fair solo fights
      const jitterYaw = aimYaw + (Math.random() - 0.5) * 0.06;
      const jitterPitch = aimPitch + (Math.random() - 0.5) * 0.04;
      const cosP = Math.cos(jitterPitch);
      const fireDir: Vec3 = {
        x: -Math.sin(jitterYaw) * cosP,
        y: Math.sin(jitterPitch),
        z: -Math.cos(jitterYaw) * cosP,
      };
      const origin: Vec3 = { x: bot.position.x, y: bot.position.y + 1.5, z: bot.position.z };

      onStepBot(bot, { forward, right, jump, yaw: aimYaw }, firing, origin, fireDir);
    }
  }
}
