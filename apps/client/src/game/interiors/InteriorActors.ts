import { Group, MathUtils, Vector3 } from 'three';
import { BartenderMotion } from './BartenderMotion';
import type { FlirtCue } from './SaloonFlirtShot';
import { InteriorVisitorMotion, type VisitorRole } from './InteriorVisitorMotion';
import type { RoomLayout } from '../buildings/BuildingTypes';

export type ActorState = 'seated' | 'idle_greeting' | 'standing' | 'walking';

export interface InteriorActorOptions {
  baseYaw?: number;
  maxTurnAngle?: number;
  interactionDistance?: number;
  returnDistance?: number;
  isPrisoner?: boolean;
}

interface ActorTracking {
  wrapper: Group;
  inner: Group | null;
  baseX: number;
  baseY: number;
  baseZ: number;
  baseRotX: number;
  baseRotY: number;
  currentTurn: number;
  currentWalkT: number;
  state: ActorState;
  greetingSeconds: number;
  bartender?: BartenderMotion;
  isPrisoner: boolean;
  options: Required<InteriorActorOptions>;
}

/**
 * Procedural animation and proximity behavior for interior actors.
 * Gives life to seated NPCs and cell prisoners (subtle breathing, relaxed posture shifts,
 * pacing between cot and cell bars, and proximity head/torso turn toward visiting player)
 * while maintaining a clean state machine for full NPC roaming/walking cycles.
 */
export class InteriorActors {
  private tracking = new Map<Group, ActorTracking>();
  private readonly visitors = new Map<VisitorRole, InteriorVisitorMotion>();

  bindVisitor(role: VisitorRole, ground: { interior: Group; layout: RoomLayout },
    upper?: { interior: Group; layout: RoomLayout }): void {
    const name = role === 'sheriff' ? 'original-sheriff-npc' : 'original-lobby-lady-seated';
    const actor = ground.interior.getObjectByName(name);
    if (!(actor instanceof Group) || !String(actor.userData.sourceAsset).includes('smart-mesh-')) return;
    const motion = InteriorVisitorMotion.attach(actor, role, ground, upper);
    if (motion) this.visitors.set(role, motion);
  }

  visitorMotion(role: VisitorRole): InteriorVisitorMotion | undefined {
    return this.visitors.get(role);
  }

  visitor(role: VisitorRole): Group | undefined {
    return this.visitors.get(role)?.actor;
  }

  updateVisitor(role: VisitorRole, player: { x: number; y: number; z: number }, delta: number,
    cue?: FlirtCue, blocks?: (from: Vector3, to: Vector3) => boolean): boolean {
    return this.visitors.get(role)?.update(player, delta, cue, blocks) ?? false;
  }

  registerActor(wrapper: Group, options: InteriorActorOptions = {}): void {
    if (!wrapper) return;
    try {
      const inner = (wrapper.children[0] as Group) ?? null;
      const baseX = inner ? inner.position.x : 0;
      const baseY = inner ? inner.position.y : 0;
      const baseZ = inner ? inner.position.z : 0;
      const baseRotY = inner ? inner.rotation.y : 0;
      const sourceAsset = String(wrapper.userData.sourceAsset ?? '');
      const isPrisoner = Boolean(
        options.isPrisoner ||
        wrapper.name.includes('prisoner') ||
        sourceAsset.includes('prisoner') ||
        sourceAsset.includes('anime')
      );

      this.tracking.set(wrapper, {
        wrapper,
        inner,
        baseX,
        baseY,
        baseZ,
        baseRotX: inner?.rotation.x ?? 0,
        baseRotY,
        currentTurn: 0,
        currentWalkT: 0,
        state: isPrisoner ? 'standing' : 'seated',
        greetingSeconds: 0,
        bartender: wrapper.name === 'original-bartender-npc' ? BartenderMotion.attach(wrapper) : undefined,
        isPrisoner,
        options: {
          baseYaw: options.baseYaw ?? wrapper.rotation.y,
          maxTurnAngle: options.maxTurnAngle ?? (isPrisoner ? 0.75 : 0.44), // wider turn for standing prisoners
          interactionDistance: options.interactionDistance ?? (isPrisoner ? 2.8 : 3.0),
          returnDistance: options.returnDistance ?? (isPrisoner ? 3.6 : 3.8),
          isPrisoner
        }
      });
    } catch (err) {
      console.error('[InteriorActors] Failed to register actor:', err);
    }
  }

  unregisterActor(wrapper: Group): void {
    this.tracking.get(wrapper)?.bartender?.dispose();
    this.tracking.delete(wrapper);
  }

  prepareFrame(): void {
    for (const actor of this.tracking.values()) actor.bartender?.restorePose();
  }

  update(interior: Group, playerPosition: { x: number; y: number; z: number }, delta: number, elapsed: number, flirt?: FlirtCue): void {
    if (!interior || !interior.visible || !playerPosition) return;
    try {
      // Find candidate actor objects if not yet registered
      interior.traverse(child => {
        if (child instanceof Group && child.name.startsWith('original-') && !child.userData.bakedPatrol && !this.tracking.has(child)
          && child !== this.visitor('sheriff') && child !== this.visitor('hotel_guest')) {
          const source = String(child.userData.sourceAsset ?? '');
          if (
            source.includes('woman') ||
            source.includes('guest') ||
            source.includes('npc') ||
            source.includes('prisoner') ||
            source.includes('anime')
          ) {
            this.registerActor(child);
          }
        }
      });

      const playerVec = new Vector3(playerPosition.x, playerPosition.y, playerPosition.z);

      for (const [wrapper, data] of this.tracking.entries()) {
        if (wrapper.parent !== interior || !data.inner) {
          continue;
        }

        const worldPos = new Vector3();
        wrapper.getWorldPosition(worldPos);

        const dist = Math.hypot(playerVec.x - worldPos.x, playerVec.z - worldPos.z);
        const time = elapsed * 0.001;

        // Subtle procedural breathing & micro posture adjustments
        const breathY = Math.sin(time * 1.8) * 0.0035;
        const breathTilt = Math.sin(time * 0.9) * 0.0018;

        data.inner.position.y = data.baseY + breathY;
        data.inner.rotation.z = Math.sin(time * 1.2) * 0.0012;

        if (flirt?.actor === wrapper && data.bartender) {
          const yaw = Math.atan2(playerVec.x - worldPos.x, playerVec.z - worldPos.z);
          const difference = yaw - wrapper.rotation.y - interior.rotation.y - data.currentTurn;
          data.currentTurn += Math.atan2(Math.sin(difference), Math.cos(difference)) * (1 - Math.exp(-8 * delta));
          data.inner.rotation.set(data.baseRotX, data.baseRotY + data.currentTurn, -.035 * flirt.reply);
          data.inner.position.y += flirt.hop / wrapper.scale.y;
          data.bartender.performFlirt(flirt);
          continue;
        }

        let targetTurn = 0;
        let targetWalkT = data.currentWalkT;

        if (data.bartender?.atCounter === false) {
          data.state = 'walking';
          data.greetingSeconds = 0;
        } else if (dist <= data.options.interactionDistance) {
          if (wrapper.name === 'original-bartender-npc' && data.state !== 'idle_greeting') {
            data.greetingSeconds = .65;
          }
          data.state = 'idle_greeting';

          // Direction from actor to player in world coordinates
          const dx = playerVec.x - worldPos.x;
          const dz = playerVec.z - worldPos.z;
          const angleToPlayer = Math.atan2(dx, dz);

          // Difference relative to baseline yaw
          let relativeAngle = angleToPlayer - wrapper.rotation.y - interior.rotation.y;
          // Normalize to [-PI, PI]
          while (relativeAngle > Math.PI) relativeAngle -= 2 * Math.PI;
          while (relativeAngle < -Math.PI) relativeAngle += 2 * Math.PI;

          // Clamp to comfortable human neck/torso turn range
          targetTurn = MathUtils.clamp(relativeAngle, -data.options.maxTurnAngle, data.options.maxTurnAngle);

          // Prisoner steps towards cell bars when player is close
          if (data.isPrisoner) {
            targetWalkT = 1.0;
          }
        } else if (dist > data.options.returnDistance) {
          data.greetingSeconds = 0;
          if (data.isPrisoner) {
            // Periodic patrol/rest cycle inside cell: alternate every 14 seconds between cot and bars
            const cyclePhase = Math.floor(time / 14) % 2;
            if (cyclePhase === 0) {
              data.state = 'seated';
              targetWalkT = 0.0; // Resting near cot
              targetTurn = 0;
            } else {
              data.state = 'standing';
              targetWalkT = 0.7; // Standing and gazing toward sheriff desk
              targetTurn = Math.sin(time * 0.3) * 0.15; // natural glance
            }
          } else {
            data.state = 'seated';
            targetTurn = 0;
          }
        } else {
          // In transition zone: maintain current intent
          targetTurn = data.state === 'idle_greeting' ? data.currentTurn : 0;
        }

        // Smooth interpolation toward target angle & cell walk position
        const blendSpeed = Math.min(1, delta * 3.5);
        data.currentTurn += (targetTurn - data.currentTurn) * blendSpeed;

        if (data.isPrisoner) {
          const walkBlend = Math.min(1, delta * 2.0);
          data.currentWalkT += (targetWalkT - data.currentWalkT) * walkBlend;
          // Move forward along local Z (towards the cell bars, never leaving cell)
          data.inner.position.z = data.baseZ + data.currentWalkT * 0.55;
        }

        data.inner.rotation.y = data.baseRotY + data.currentTurn + breathTilt;
        if (wrapper.name === 'original-bartender-npc') {
          data.greetingSeconds = Math.max(0, data.greetingSeconds - delta);
          data.inner.rotation.x = data.baseRotX + .16 * Math.sin(Math.PI * data.greetingSeconds / .65);
          data.bartender?.update(time, delta, playerVec.clone(), dist <= data.options.returnDistance, data.greetingSeconds);
        }
      }
    } catch (err) {
      console.error('[InteriorActors] Error updating interior actors:', err);
    }
  }

  getActorState(wrapper: Group): ActorState | undefined {
    return this.tracking.get(wrapper)?.state;
  }

  getServiceState(wrapper: Group) {
    return this.tracking.get(wrapper)?.bartender?.serviceState;
  }

  dispose(): void {
    for (const data of this.tracking.values()) data.bartender?.dispose();
    for (const visitor of this.visitors.values()) visitor.dispose();
    this.tracking.clear();
    this.visitors.clear();
  }
}

