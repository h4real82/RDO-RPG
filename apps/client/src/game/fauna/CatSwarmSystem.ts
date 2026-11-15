import { Group, MathUtils, Vector3 } from 'three';

export interface BoidCat {
  id: string;
  position: Vector3;
  velocity: Vector3;
  state: 'flocking' | 'pouncing' | 'claw_storm' | 'snuggling';
  group?: Group;
  perchElevation?: number;
}

export interface SocialEncounterResult {
  npcId: string;
  npcName: string;
  dialogue: string;
  rewardCode: string;
}

export interface CatSwarmCallbacks {
  onFatalityStart?: (targetId: string) => void;
  onFatalityTick?: (targetId: string, damage: number) => void;
  onFatalityEnd?: (targetId: string) => void;
  onSocialEncounter?: (result: SocialEncounterResult) => void;
}

/**
 * Feline Gangs & Kater-Romantik System
 * Manages 15-20 cats forming packs, executing rooftop dive strikes (fatality)
 * and charm-based NPC social engineering.
 */
export class CatSwarmSystem {
  private cats: BoidCat[] = [];
  private fatalityCooldownSeconds = 120;
  private lastFatalityTimestamp = -Infinity;
  private activeFatality?: {
    targetId: string;
    targetPosition: Vector3;
    timer: number;
    duration: number;
  };
  private activeSnuggle?: {
    npcId: string;
    npcName: string;
    timer: number;
  };

  constructor(
    private swarmSize = 16,
    private callbacks: CatSwarmCallbacks = {}
  ) {
    this.initSwarm();
  }

  private initSwarm(): void {
    this.cats = [];
    for (let i = 0; i < this.swarmSize; i++) {
      const angle = (i / this.swarmSize) * Math.PI * 2;
      const dist = 3.0 + Math.random() * 4.0;
      this.cats.push({
        id: `pack_cat_${i + 1}`,
        position: new Vector3(Math.cos(angle) * dist, 0, Math.sin(angle) * dist),
        velocity: new Vector3((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2),
        state: 'flocking',
        perchElevation: i % 4 === 0 ? 3.5 : 0 // Some cats perch on crates/roofs
      });
    }
  }

  public get catCount(): number {
    return this.cats.length;
  }

  public get isFatalityReady(): boolean {
    return (Date.now() - this.lastFatalityTimestamp) / 1000 >= this.fatalityCooldownSeconds;
  }

  public get remainingFatalityCooldown(): number {
    const elapsed = (Date.now() - this.lastFatalityTimestamp) / 1000;
    return Math.max(0, Math.ceil(this.fatalityCooldownSeconds - elapsed));
  }

  /**
   * Command the pack to perform a rooftop dive-bomb fatality attack (Taste 'G')
   */
  public triggerFatalityAttack(targetId: string, targetPosition: Vector3): boolean {
    if (!this.isFatalityReady || this.activeFatality) {
      return false;
    }

    this.lastFatalityTimestamp = Date.now();
    this.activeFatality = {
      targetId,
      targetPosition: targetPosition.clone(),
      timer: 0,
      duration: 6.0 // 6 seconds of claw storm
    };

    // Transition all cats to pounce
    for (const cat of this.cats) {
      cat.state = 'pouncing';
    }

    this.callbacks.onFatalityStart?.(targetId);
    return true;
  }

  /**
   * Command companion cat to snuggle an NPC for social engineering
   */
  public triggerNpcSnuggle(npcId: string, npcName: string, npcPosition: Vector3): boolean {
    if (this.cats.length === 0 || this.activeFatality) return false;

    const leaderCat = this.cats[0];
    leaderCat.state = 'snuggling';
    leaderCat.position.set(npcPosition.x + 0.4, npcPosition.y, npcPosition.z + 0.4);

    this.activeSnuggle = {
      npcId,
      npcName,
      timer: 0
    };
    return true;
  }

  /**
   * Simulation update loop (Boids flocking, leap attacks, snuggle timers)
   */
  public update(playerPosition: Vector3, delta: number): void {
    if (!Number.isFinite(delta) || delta <= 0) return;
    let remaining = delta;
    while (remaining > 0) {
      const step = Math.min(remaining, 0.1);
      this.step(playerPosition, step);
      remaining -= step;
    }
  }

  private step(playerPosition: Vector3, dt: number): void {
    // 1. Fatality Strike Update
    if (this.activeFatality) {
      this.activeFatality.timer += dt;
      const targetPos = this.activeFatality.targetPosition;

      for (const cat of this.cats) {
        const toTarget = new Vector3().subVectors(targetPos, cat.position);
        const dist = toTarget.length();

        if (dist > 0.8) {
          // Leap toward target
          cat.velocity.copy(toTarget.normalize().multiplyScalar(14.0));
          cat.position.addScaledVector(cat.velocity, dt);
        } else {
          // Swarm shredding & claw storm
          cat.state = 'claw_storm';
          cat.position.x = targetPos.x + (Math.random() - 0.5) * 1.2;
          cat.position.z = targetPos.z + (Math.random() - 0.5) * 1.2;
        }
      }

      // Continuous 45 DPS damage tick
      this.callbacks.onFatalityTick?.(this.activeFatality.targetId, 45.0 * dt);

      if (this.activeFatality.timer >= this.activeFatality.duration) {
        const targetId = this.activeFatality.targetId;
        this.activeFatality = undefined;
        for (const cat of this.cats) {
          cat.state = 'flocking';
        }
        this.callbacks.onFatalityEnd?.(targetId);
      }
      return;
    }

    // 2. Snuggle Social Engineering Update
    if (this.activeSnuggle) {
      this.activeSnuggle.timer += dt;
      if (this.activeSnuggle.timer >= 2.5) {
        // Successful social engineering encounter!
        this.callbacks.onSocialEncounter?.({
          npcId: this.activeSnuggle.npcId,
          npcName: this.activeSnuggle.npcName,
          dialogue: `„Ach Gottchen, was für ein charmanter Kater! Kommen Sie doch mit mir nach hinten, Sir... ich habe da etwas Interessantes für Sie.“`,
          rewardCode: 'saloon_safe_code_4421'
        });
        this.activeSnuggle = undefined;
        this.cats[0].state = 'flocking';
      }
    }

    // 3. Normal Boids Flocking around player
    const center = playerPosition;
    for (let i = 0; i < this.cats.length; i++) {
      const cat = this.cats[i];
      if (cat.state === 'snuggling') continue;

      // Cohesion: Pull towards player center
      const toPlayer = new Vector3().subVectors(center, cat.position);
      const distToPlayer = toPlayer.length();

      if (distToPlayer > 8.0) {
        cat.velocity.add(toPlayer.normalize().multiplyScalar(4.0 * dt));
      }

      // Separation: Avoid bumping into pack mates
      for (let j = 0; j < this.cats.length; j++) {
        if (i === j) continue;
        const other = this.cats[j];
        const diff = new Vector3().subVectors(cat.position, other.position);
        const dist = diff.length();
        if (dist > 0 && dist < 1.1) {
          cat.velocity.add(diff.normalize().multiplyScalar((1.1 - dist) * 8.0 * dt));
        }
      }

      // Cap speed
      cat.velocity.clampLength(0, 4.5);
      cat.position.addScaledVector(cat.velocity, dt);

      // Keep height near ground or perched elevation
      const targetY = cat.perchElevation || 0;
      cat.position.y = MathUtils.lerp(cat.position.y, targetY, dt * 3.0);
    }
  }

  public getCat(index: number): BoidCat | undefined {
    return this.cats[index];
  }
}
