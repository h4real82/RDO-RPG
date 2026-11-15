import {
  WorldState,
  SpecialEntitySchema,
  SpecialEntityType,
  FecesActionType,
  RoomMessage
} from '@rdo-rpg/shared';

export interface ChaosSimulationConfig {
  spawnDefaults?: boolean;
}

export interface DetonationResult {
  success: boolean;
  shockwaveRadius: number;
  stunDurationSeconds: number;
  knockbackImpulse: number;
  gremlinEntityId?: string;
}

export interface FecesActionResult {
  success: boolean;
  action: FecesActionType;
  actorSessionId: string;
  targetEntityId?: string;
  debuffApplied?: string;
}

export interface GSG9CallResult {
  success: boolean;
  squadSpawned: boolean;
  message: string;
}

export interface WallBreakResult {
  success: boolean;
  gremlinEntityId: string;
  shatteredWallId: string;
  aggressionBoost: number;
}

export interface FirearmLootResult {
  success: boolean;
  gremlinEntityId: string;
  firearmId: string;
  learnedFirearms: boolean;
}

export interface SplatterResult {
  success: boolean;
  targetEntityId: string;
  gibCount: number;
  radius: number;
  bloodPool: boolean;
  cause: 'dynamite' | 'animal';
}

export class ChaosSimulation {
  public static readonly BASE_COCAINE_PRICE = 50.0;
  public static readonly COP_KILL_DISCOUNT_FACTOR = 0.08;
  public static readonly MIN_PRICE_MODIFIER = 0.20;
  public static readonly GIZMO_SPAWN_PRICE_THRESHOLD = 0.40;

  private saloonCatTimerSeconds: number = 0;
  private gsg9ReinforcementTimer: number = 0;

  constructor(
    private state: WorldState,
    config: ChaosSimulationConfig = { spawnDefaults: true }
  ) {
    if (config.spawnDefaults) {
      this.initDefaultState();
    }
  }

  /**
   * Initializes baseline socio-economic parameters and default entity configurations
   */
  public initDefaultState(): void {
    if (!this.state.serverRun) return;

    this.state.serverRun.runId = `run_${Date.now()}`;
    this.state.serverRun.copKillCountStation = 0;
    this.state.serverRun.cocainePriceModifier = 1.0;
    this.state.serverRun.cityHygieneLevel = 100.0;
    this.state.serverRun.activeCatCountInSaloon = 0;
    this.state.serverRun.chaosIndex = 0;
  }

  /**
   * 20Hz Authoritative Server Simulation Update
   * @param deltaSeconds Time elapsed in seconds
   */
  public update(deltaSeconds: number): void {
    try {
      this.updateHygieneAndCatSpiral(deltaSeconds);
      this.updateSpecialEntities(deltaSeconds);
      this.updateGSG9Squad(deltaSeconds);
    } catch (err) {
      console.error('[ChaosSimulation] Error in update loop:', err);
    }
  }

  /**
   * 1. Socio-Economic Loops: Record cop kills at station & update cocaine pricing
   */
  public recordCopKillStation(): { newModifier: number; currentPrice: number; gizmoTriggered: boolean } {
    try {
      this.state.serverRun.copKillCountStation += 1;
      this.state.serverRun.chaosIndex = Math.min(100, this.state.serverRun.chaosIndex + 5);

      const rawModifier = 1.0 - (this.state.serverRun.copKillCountStation * ChaosSimulation.COP_KILL_DISCOUNT_FACTOR);
      const modifier = Math.max(ChaosSimulation.MIN_PRICE_MODIFIER, Number(rawModifier.toFixed(2)));
      this.state.serverRun.cocainePriceModifier = modifier;

      const currentPrice = Number((ChaosSimulation.BASE_COCAINE_PRICE * modifier).toFixed(2));
      const gizmoTriggered = this.checkGizmoSpawnCondition();

      return { newModifier: modifier, currentPrice, gizmoTriggered };
    } catch (err) {
      console.error('[ChaosSimulation] Error in recordCopKillStation:', err);
      return { newModifier: 1.0, currentPrice: ChaosSimulation.BASE_COCAINE_PRICE, gizmoTriggered: false };
    }
  }

  public getCocainePrice(): { price: number; modifier: number } {
    const modifier = this.state.serverRun?.cocainePriceModifier ?? 1.0;
    return {
      price: Number((ChaosSimulation.BASE_COCAINE_PRICE * modifier).toFixed(2)),
      modifier
    };
  }

  private checkGizmoSpawnCondition(): boolean {
    const modifier = this.state.serverRun?.cocainePriceModifier ?? 1.0;
    const hygiene = this.state.serverRun?.cityHygieneLevel ?? 100.0;

    if (modifier <= ChaosSimulation.GIZMO_SPAWN_PRICE_THRESHOLD && hygiene <= 40.0) {
      const existingGizmo = Array.from(this.state.specialEntities.values()).find(
        (e) => e.entityType === SpecialEntityType.GIZMO || e.entityType === SpecialEntityType.GREMLIN
      );
      if (!existingGizmo) {
        this.spawnGizmo();
        return true;
      }
    }
    return false;
  }

  /**
   * Spawns Gizmo in the alleyways behind Valentine Station
   */
  public spawnGizmo(): SpecialEntitySchema {
    const gizmo = new SpecialEntitySchema();
    gizmo.id = `entity_gizmo_${Date.now()}`;
    gizmo.entityType = SpecialEntityType.GIZMO;
    gizmo.x = 1180;
    gizmo.y = 0;
    gizmo.z = 760;
    gizmo.state = 'begging_alcohol';
    gizmo.aggressionLevel = 0;
    this.state.specialEntities.set(gizmo.id, gizmo);
    console.log(`[ChaosSimulation] Gizmo spawned at (${gizmo.x}, ${gizmo.z}) driven by addiction.`);
    return gizmo;
  }

  /**
   * 2. Hygiene & Cat Spiral Simulation
   */
  public updateHygieneAndCatSpiral(deltaSeconds: number): void {
    if (!this.state.serverRun) return;

    // Hygiene drops faster when chaos is high
    const decayFactor = 0.05 + (this.state.serverRun.chaosIndex * 0.001);
    this.state.serverRun.cityHygieneLevel = Math.max(
      0,
      Number((this.state.serverRun.cityHygieneLevel - (decayFactor * deltaSeconds)).toFixed(2))
    );

    // Count cats in Saloon bounding box (x: 240..420, z: 310..430)
    let catsInSaloon = 0;
    for (const fauna of this.state.fauna.values()) {
      if (fauna.type === 'cat' && fauna.x >= 240 && fauna.x <= 420 && fauna.z >= 310 && fauna.z <= 430) {
        catsInSaloon += 1;
      }
    }
    this.state.serverRun.activeCatCountInSaloon = catsInSaloon;

    // Check ALF spawn conditions (16+ cats for >= 300 seconds)
    if (catsInSaloon >= 16) {
      this.saloonCatTimerSeconds += deltaSeconds;
      if (this.saloonCatTimerSeconds >= 300) {
        const alfExists = Array.from(this.state.specialEntities.values()).some(
          (e) => e.entityType === SpecialEntityType.ALF
        );
        if (!alfExists) {
          this.spawnAlf();
        }
      }
    } else {
      this.saloonCatTimerSeconds = Math.max(0, this.saloonCatTimerSeconds - (deltaSeconds * 0.5));
    }
  }

  public bribeCleaningStaff(npcId: string, bribeAmount: number): { success: boolean; message: string } {
    try {
      if (bribeAmount < 15) {
        return { success: false, message: 'Bribe too low. Cleaners require at least $15.' };
      }

      this.state.serverRun.cityHygieneLevel = Math.max(0, this.state.serverRun.cityHygieneLevel - 15);
      this.state.serverRun.chaosIndex = Math.min(100, this.state.serverRun.chaosIndex + 10);

      return {
        success: true,
        message: `Cleaner ${npcId} took the money, quit the municipal cleaning service, and relocated to the red light district!`
      };
    } catch (err) {
      console.error('[ChaosSimulation] Error in bribeCleaningStaff:', err);
      return { success: false, message: 'Internal error processing bribe.' };
    }
  }

  /**
   * Spawns Gordon Shumway (ALF) outside the Saloon back alleyway
   */
  public spawnAlf(): SpecialEntitySchema {
    const alf = new SpecialEntitySchema();
    alf.id = `entity_alf_${Date.now()}`;
    alf.entityType = SpecialEntityType.ALF;
    alf.x = 230; // back alley door
    alf.y = 0;
    alf.z = 320;
    alf.state = 'saloon_breach';
    alf.aggressionLevel = 80;
    this.state.specialEntities.set(alf.id, alf);
    console.log('[ChaosSimulation] 🦝 Gordon Shumway (ALF) spawned! Cat feast initiated!');
    return alf;
  }

  /**
   * 3. Gizmo Pickup & Water Trough Transformation Sequence ("YEEEHA!")
   */
  public triggerWaterTroughTransformation(
    gizmoId: string,
    playerSessionId: string,
    troughCoords: { x: number; y: number; z: number }
  ): DetonationResult {
    try {
      const gizmo = this.state.specialEntities.get(gizmoId);
      if (!gizmo || gizmo.entityType !== SpecialEntityType.GIZMO) {
        return { success: false, shockwaveRadius: 0, stunDurationSeconds: 0, knockbackImpulse: 0 };
      }

      // Remove Gizmo
      this.state.specialEntities.delete(gizmoId);

      // Spawn Gremlin at trough coordinates
      const gremlin = new SpecialEntitySchema();
      gremlin.id = `entity_gremlin_${Date.now()}`;
      gremlin.entityType = SpecialEntityType.GREMLIN;
      gremlin.x = troughCoords.x;
      gremlin.y = troughCoords.y;
      gremlin.z = troughCoords.z;
      gremlin.state = 'rampage';
      gremlin.aggressionLevel = 125;
      gremlin.heldItemId = 'dynamite';
      this.state.specialEntities.set(gremlin.id, gremlin);

      // Boost city chaos
      this.state.serverRun.chaosIndex = Math.min(100, this.state.serverRun.chaosIndex + 30);

      console.log(`[ChaosSimulation] 💥 GIZMO DETONATION! Gremlin ${gremlin.id} spawned at 125% aggression!`);

      return {
        success: true,
        shockwaveRadius: 10.0,
        stunDurationSeconds: 4.0,
        knockbackImpulse: 12.0,
        gremlinEntityId: gremlin.id
      };
    } catch (err) {
      console.error('[ChaosSimulation] Error in triggerWaterTroughTransformation:', err);
      return { success: false, shockwaveRadius: 0, stunDurationSeconds: 0, knockbackImpulse: 0 };
    }
  }

  /**
   * 4. Feces Warfare & Care Bear Interactions
   */
  public handleFecesAction(
    actorSessionId: string,
    action: FecesActionType,
    targetEntityId?: string,
    _velocity?: { x: number; y: number; z: number }
  ): FecesActionResult {
    try {
      if (action === FecesActionType.PICKUP) {
        return {
          success: true,
          action,
          actorSessionId,
          debuffApplied: 'feces_equipped'
        };
      }

      if (action === FecesActionType.THROW) {
        return {
          success: true,
          action,
          actorSessionId,
          targetEntityId,
          debuffApplied: 'blinding_brown_vignette'
        };
      }

      if (action === FecesActionType.DUNK_FACE) {
        return {
          success: true,
          action,
          actorSessionId,
          targetEntityId,
          debuffApplied: 'disgust_slow_20_percent'
        };
      }

      return { success: false, action, actorSessionId };
    } catch (err) {
      console.error('[ChaosSimulation] Error in handleFecesAction:', err);
      return { success: false, action, actorSessionId };
    }
  }

  /**
   * 5. GSG9 Smartphone Emergency Call & Tactical Dispatch
   */
  public requestGSG9Intervention(gremlinId: string): GSG9CallResult {
    try {
      const gremlin = this.state.specialEntities.get(gremlinId);
      if (!gremlin || gremlin.entityType !== SpecialEntityType.GREMLIN) {
        return { success: false, squadSpawned: false, message: 'No active Gremlin threat identified.' };
      }

      // Check if squad already deployed
      const existingSquad = Array.from(this.state.specialEntities.values()).filter(
        (e) => e.entityType === SpecialEntityType.GSG9_OPERATIVE
      );

      if (existingSquad.length >= 3) {
        return { success: true, squadSpawned: false, message: 'GSG9 tactical team already engaged on scene.' };
      }

      // Spawn 3-man tactical squad at the northern road entrance (x: 580, z: 50)
      for (let i = 1; i <= 3; i++) {
        const op = new SpecialEntitySchema();
        op.id = `gsg9_op_${Date.now()}_${i}`;
        op.entityType = SpecialEntityType.GSG9_OPERATIVE;
        op.x = 580 + (i * 15);
        op.y = 0;
        op.z = 50 + (i * 10);
        op.state = i === 1 ? 'shield_pointman' : 'assault_mp5';
        op.targetEntityId = gremlinId;
        op.aggressionLevel = 100;
        this.state.specialEntities.set(op.id, op);
      }

      console.log('[ChaosSimulation] 📱🚨 GSG9 Tactical Team deployed to neutralize Gremlin!');
      return { success: true, squadSpawned: true, message: 'GSG9 tactical team deployed to Valentine!' };
    } catch (err) {
      console.error('[ChaosSimulation] Error in requestGSG9Intervention:', err);
      return { success: false, squadSpawned: false, message: 'Call failed.' };
    }
  }

  /** 3b. Gremlin wall-breaking: the enraged creature smashes through town structures. */
  public handleGremlinWallBreak(gremlinId: string, wallId: string): WallBreakResult {
    try {
      const gremlin = this.state.specialEntities.get(gremlinId);
      if (!gremlin || gremlin.entityType !== SpecialEntityType.GREMLIN || !wallId) {
        return { success: false, gremlinEntityId: gremlinId, shatteredWallId: wallId ?? '', aggressionBoost: 0 };
      }
      const aggressionBoost = 10;
      gremlin.aggressionLevel = Math.min(200, gremlin.aggressionLevel + aggressionBoost);
      this.state.serverRun.chaosIndex = Math.min(100, this.state.serverRun.chaosIndex + 2);
      console.log(`[ChaosSimulation] 🧱 Gremlin smashed wall ${wallId}!`);
      return { success: true, gremlinEntityId: gremlinId, shatteredWallId: wallId, aggressionBoost };
    } catch (err) {
      console.error('[ChaosSimulation] Error in handleGremlinWallBreak:', err);
      return { success: false, gremlinEntityId: gremlinId, shatteredWallId: wallId ?? '', aggressionBoost: 0 };
    }
  }

  /** 3c. Gremlin firearm learning via looting weapons or dramatic events. */
  public handleGremlinFirearmLoot(gremlinId: string, firearmId: string): FirearmLootResult {
    try {
      const gremlin = this.state.specialEntities.get(gremlinId);
      if (!gremlin || gremlin.entityType !== SpecialEntityType.GREMLIN || !firearmId) {
        return { success: false, gremlinEntityId: gremlinId, firearmId: firearmId ?? '', learnedFirearms: false };
      }
      gremlin.heldItemId = firearmId;
      gremlin.state = 'armed_rampage';
      gremlin.aggressionLevel = Math.min(200, gremlin.aggressionLevel + 5);
      this.state.serverRun.chaosIndex = Math.min(100, this.state.serverRun.chaosIndex + 5);
      console.log(`[ChaosSimulation] 🔫 Gremlin learned to use ${firearmId}!`);
      return { success: true, gremlinEntityId: gremlinId, firearmId, learnedFirearms: true };
    } catch (err) {
      console.error('[ChaosSimulation] Error in handleGremlinFirearmLoot:', err);
      return { success: false, gremlinEntityId: gremlinId, firearmId: firearmId ?? '', learnedFirearms: false };
    }
  }

  /** 6. Server-side splatter physics for dynamite and animal fatalities. */
  public handleSplatter(cause: 'dynamite' | 'animal', targetEntityId: string): SplatterResult {
    try {
      if (!targetEntityId) return { success: false, targetEntityId: '', gibCount: 0, radius: 0, bloodPool: false, cause };
      const target = this.state.fauna.get(targetEntityId);
      if (!target) return { success: false, targetEntityId, gibCount: 0, radius: 0, bloodPool: false, cause };
      this.state.fauna.delete(targetEntityId);
      const gibCount = cause === 'dynamite' ? 12 : 5;
      const radius = cause === 'dynamite' ? 6 : 2.5;
      console.log(`[ChaosSimulation] 💥 ${cause} splatter removed ${targetEntityId} (${gibCount} gibs).`);
      return { success: true, targetEntityId, gibCount, radius, bloodPool: true, cause };
    } catch (err) {
      console.error('[ChaosSimulation] Error in handleSplatter:', err);
      return { success: false, targetEntityId, gibCount: 0, radius: 0, bloodPool: false, cause };
    }
  }

  private updateSpecialEntities(deltaSeconds: number): void {
    for (const [id, entity] of this.state.specialEntities.entries()) {
      if (entity.entityType === SpecialEntityType.GREMLIN) {
        // Gremlin high-speed wandering / rampage
        entity.heading += (Math.random() - 0.5) * deltaSeconds * 4.0;
        entity.vx = Math.cos(entity.heading) * 9.5;
        entity.vz = Math.sin(entity.heading) * 9.5;
        entity.x += entity.vx * deltaSeconds;
        entity.z += entity.vz * deltaSeconds;
      } else if (entity.entityType === SpecialEntityType.ALF) {
        // ALF hunts cats
        if (entity.state === 'cat_feeding_frenzy' || entity.state === 'saloon_breach') {
          const targetCat = Array.from(this.state.fauna.values()).find((f) => f.type === 'cat');
          if (targetCat) {
            const dx = targetCat.x - entity.x;
            const dz = targetCat.z - entity.z;
            const dist = Math.hypot(dx, dz);
            if (dist > 1.5) {
              entity.x += (dx / dist) * 6.8 * deltaSeconds;
              entity.z += (dz / dist) * 6.8 * deltaSeconds;
            } else {
              // Devour cat
              this.state.fauna.delete(targetCat.id);
              entity.state = 'cat_feeding_frenzy';
            }
          }
        }
      }
    }
  }

  private updateGSG9Squad(deltaSeconds: number): void {
    this.gsg9ReinforcementTimer += deltaSeconds;
    // Check if operatives need reinforcement
    const operatives = Array.from(this.state.specialEntities.values()).filter(
      (e) => e.entityType === SpecialEntityType.GSG9_OPERATIVE
    );

    const gremlin = Array.from(this.state.specialEntities.values()).find(
      (e) => e.entityType === SpecialEntityType.GREMLIN
    );

    if (gremlin && operatives.length > 0 && operatives.length < 3 && this.gsg9ReinforcementTimer >= 10.0) {
      this.gsg9ReinforcementTimer = 0;
      const reinforcement = new SpecialEntitySchema();
      reinforcement.id = `gsg9_reinforce_${Date.now()}`;
      reinforcement.entityType = SpecialEntityType.GSG9_OPERATIVE;
      reinforcement.x = 580;
      reinforcement.y = 0;
      reinforcement.z = 50;
      reinforcement.state = 'assault_mp5';
      reinforcement.targetEntityId = gremlin.id;
      this.state.specialEntities.set(reinforcement.id, reinforcement);
      console.log('[ChaosSimulation] 🛡️ GSG9 reinforcement operator entered Valentine.');
    }
  }
}
