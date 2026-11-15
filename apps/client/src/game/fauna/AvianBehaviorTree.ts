import { Group, MathUtils, Vector3 } from 'three';
import { FaunaState, FaunaType } from '@rdo-rpg/shared';

export interface AvianAgentContext {
  id: string;
  type: FaunaType;
  group: Group;
  state: FaunaState;
  position: Vector3;
  velocity: Vector3;
  heading: number;
  pitch: number;
  roll: number;
  targetId?: string;
  carriedId?: string;
  carriedGroup?: Group;
  soarAltitude: number;
  diveTarget?: Vector3;
  isDead: boolean;
  wingFoldAmount: number; // 0 = fully spread, 1 = folded
}

/**
 * Procedural Avian Behavior Tree & Flight Kinematics
 * Controls soaring, dive-bombing with wing fold, air-brake flare,
 * talon snatch, and ragdoll fall on bullet impact.
 */
export class AvianBehaviorTree {
  /**
   * Updates an avian agent's behavior and transforms its 3D group.
   */
  public update(agent: AvianAgentContext, delta: number, elapsed: number): void {
    if (!agent || !agent.group) return;

    try {
      switch (agent.state) {
        case FaunaState.SOARING:
          this.executeSoaring(agent, delta, elapsed);
          break;
        case FaunaState.DIVING:
          this.executeDiving(agent, delta);
          break;
        case FaunaState.AIRBRAKE:
          this.executeAirBrake(agent, delta);
          break;
        case FaunaState.SNATCHING:
          this.executeSnatching(agent, delta);
          break;
        case FaunaState.DEAD:
          this.executeRagdollFall(agent, delta);
          break;
        default:
          this.executeSoaring(agent, delta, elapsed);
          break;
      }

      // Apply kinematics to Three.js Group
      agent.group.position.copy(agent.position);
      agent.group.rotation.set(agent.pitch, agent.heading, agent.roll, 'YXZ');

      // Update carried entity transform if holding prey
      if (agent.carriedGroup) {
        agent.carriedGroup.position.set(
          agent.position.x,
          Math.max(0, agent.position.y - 1.2),
          agent.position.z
        );
      }
    } catch (err) {
      console.error(`[AvianBehaviorTree] Error updating agent ${agent.id}:`, err);
    }
  }

  /**
   * Thermal Soaring: Circling trajectory with gentle banking
   */
  private executeSoaring(agent: AvianAgentContext, delta: number, elapsed: number): void {
    const turnSpeed = 0.35; // radians / sec
    agent.heading += turnSpeed * delta;
    const speed = 7.0;

    agent.velocity.set(
      Math.cos(agent.heading) * speed,
      0,
      Math.sin(agent.heading) * speed
    );

    agent.position.addScaledVector(agent.velocity, delta);

    // Thermal updraft bobbing
    const bob = Math.sin(elapsed * 0.0015) * 1.5;
    agent.position.y = MathUtils.lerp(agent.position.y, agent.soarAltitude + bob, delta * 2.0);

    // Natural banking roll into turn
    agent.roll = MathUtils.lerp(agent.roll, 0.28, delta * 3.0);
    agent.pitch = MathUtils.lerp(agent.pitch, 0, delta * 3.0);
    agent.wingFoldAmount = MathUtils.lerp(agent.wingFoldAmount, 0, delta * 4.0);
  }

  /**
   * Dive-bomb: Rapid descent with wings folded
   */
  private executeDiving(agent: AvianAgentContext, delta: number): void {
    if (!agent.diveTarget) {
      agent.state = FaunaState.SOARING;
      return;
    }

    const toTarget = new Vector3().subVectors(agent.diveTarget, agent.position);
    const horizDist = Math.hypot(toTarget.x, toTarget.z);

    agent.heading = Math.atan2(toTarget.z, toTarget.x);
    // Steep nose-down pitch
    agent.pitch = MathUtils.lerp(agent.pitch, -1.1, delta * 6.0); // ~ -63 degrees
    agent.roll = MathUtils.lerp(agent.roll, 0, delta * 5.0);
    agent.wingFoldAmount = MathUtils.lerp(agent.wingFoldAmount, 0.9, delta * 8.0); // Fold wings

    const diveSpeed = 28.0;
    agent.velocity.set(
      (toTarget.x / Math.max(0.1, horizDist)) * (diveSpeed * 0.7),
      -diveSpeed * 0.7,
      (toTarget.z / Math.max(0.1, horizDist)) * (diveSpeed * 0.7)
    );

    agent.position.addScaledVector(agent.velocity, delta);

    // Switch to air-brake when 2.2m above target
    if (agent.position.y <= agent.diveTarget.y + 2.2) {
      agent.state = FaunaState.AIRBRAKE;
    }
  }

  /**
   * Air-Brake: Wings flare open, body flares upright to decelerate
   */
  private executeAirBrake(agent: AvianAgentContext, delta: number): void {
    // Pitch nose up to flare
    agent.pitch = MathUtils.lerp(agent.pitch, 0.75, delta * 12.0); // ~ +43 degrees
    agent.wingFoldAmount = MathUtils.lerp(agent.wingFoldAmount, 0, delta * 14.0); // Full wing flare

    // Strong drag deceleration
    agent.velocity.multiplyScalar(0.72);
    agent.position.addScaledVector(agent.velocity, delta);

    const targetY = agent.diveTarget ? agent.diveTarget.y : 0;
    if (agent.position.y <= targetY + 0.6 || agent.velocity.length() < 3.0) {
      agent.state = FaunaState.SNATCHING;
    }
  }

  /**
   * Snatch: Talons grab target, climb back up
   */
  private executeSnatching(agent: AvianAgentContext, delta: number): void {
    agent.pitch = MathUtils.lerp(agent.pitch, 0.2, delta * 5.0);
    agent.velocity.y = 8.5; // Climb velocity
    agent.position.addScaledVector(agent.velocity, delta);

    if (agent.position.y >= 10.0) {
      agent.state = FaunaState.SOARING;
      agent.diveTarget = undefined;
    }
  }

  /**
   * Ragdoll Fall: Bullet hit causes tumbling gravity fall
   */
  private executeRagdollFall(agent: AvianAgentContext, delta: number): void {
    agent.velocity.y -= 14.0 * delta; // Gravity acceleration
    agent.position.addScaledVector(agent.velocity, delta);

    // Helpless tumbling
    agent.pitch += 4.5 * delta;
    agent.roll += 3.8 * delta;

    if (agent.position.y <= 0) {
      agent.position.y = 0;
      agent.velocity.set(0, 0, 0);
      agent.pitch = 0.5 * Math.PI; // Lying flat on ground
    }
  }

  /**
   * Trigger the Eagle Shot intervention
   */
  public triggerEagleHit(agent: AvianAgentContext): { freedPrey: boolean; freedId?: string } {
    if (!agent || agent.type !== FaunaType.EAGLE || agent.isDead) {
      return { freedPrey: false };
    }

    agent.isDead = true;
    agent.state = FaunaState.DEAD;
    agent.velocity.set(
      (Math.random() - 0.5) * 4.0,
      -2.0,
      (Math.random() - 0.5) * 4.0
    );

    const hadPrey = Boolean(agent.carriedGroup);
    const freedId = agent.carriedId;
    if (agent.carriedGroup) {
      // Detach carried prey to fall and land safely
      agent.carriedGroup = undefined;
      agent.carriedId = undefined;
    }

    return { freedPrey: hadPrey, freedId };
  }
}
