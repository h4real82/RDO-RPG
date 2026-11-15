import {
  WorldState,
  FaunaEntity,
  NestState,
  PetState,
  VendorGrudgeState,
  FaunaType,
  FaunaState,
  NestStateEnum
} from '@rdo-rpg/shared';

export interface FaunaSimulationConfig {
  spawnDefaults?: boolean;
}

export class FaunaSimulation {
  constructor(
    private state: WorldState,
    config: FaunaSimulationConfig = { spawnDefaults: true }
  ) {
    if (config.spawnDefaults) {
      this.seedInitialEntities();
    }
  }

  /**
   * Seed default nests and wildlife in Valentine
   */
  public seedInitialEntities(): void {
    // 1. Initial Buzzard
    const buzzard = new FaunaEntity();
    buzzard.id = 'fauna_buzzard_01';
    buzzard.type = FaunaType.BUZZARD;
    buzzard.x = 580;
    buzzard.y = 45; // 45m elevation
    buzzard.z = 480;
    buzzard.vx = 4;
    buzzard.vy = 0;
    buzzard.vz = 0;
    buzzard.state = FaunaState.SOARING;
    this.state.fauna.set(buzzard.id, buzzard);

    // 2. Initial Golden Eagle
    const eagle = new FaunaEntity();
    eagle.id = 'fauna_eagle_01';
    eagle.type = FaunaType.EAGLE;
    eagle.x = 750;
    eagle.y = 50;
    eagle.z = 350;
    eagle.vx = 3;
    eagle.vy = 0;
    eagle.vz = 2;
    eagle.state = FaunaState.SOARING;
    this.state.fauna.set(eagle.id, eagle);

    // 3. Prey: Town Rat & Mouse
    const rat = new FaunaEntity();
    rat.id = 'fauna_rat_01';
    rat.type = FaunaType.RAT;
    rat.x = 590;
    rat.y = 0;
    rat.z = 490;
    rat.state = FaunaState.PERCHED;
    this.state.fauna.set(rat.id, rat);

    // 4. Stray Cat
    const strayCat = new FaunaEntity();
    strayCat.id = 'fauna_cat_stray_01';
    strayCat.type = FaunaType.CAT;
    strayCat.x = 450;
    strayCat.y = 0;
    strayCat.z = 340;
    strayCat.state = FaunaState.HUNTING;
    this.state.fauna.set(strayCat.id, strayCat);

    // 5. Initial Nests in Valentine
    const churchNest = new NestState();
    churchNest.id = 'nest_church_roof';
    churchNest.species = FaunaType.STORK;
    churchNest.x = 625;
    churchNest.y = 16.5; // Church tower
    churchNest.z = 180;
    churchNest.eggCount = 3;
    churchNest.hatchProgress = 25;
    this.state.nests.set(churchNest.id, churchNest);

    const treeNest = new NestState();
    treeNest.id = 'nest_pasture_tree';
    treeNest.species = FaunaType.BUZZARD;
    treeNest.x = 350;
    treeNest.y = 8.0;
    treeNest.z = 600;
    treeNest.eggCount = 2;
    treeNest.hatchProgress = 60;
    this.state.nests.set(treeNest.id, treeNest);
  }

  /**
   * 20Hz Server Simulation Loop
   * @param deltaSeconds Time elapsed in seconds
   */
  public update(deltaSeconds: number): void {
    if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return;
    const clampedDelta = Math.min(deltaSeconds, 0.1);

    for (const [id, entity] of this.state.fauna.entries()) {
      try {
        switch (entity.state) {
          case FaunaState.SOARING:
            this.updateSoaring(entity, clampedDelta);
            break;
          case FaunaState.DIVING:
            this.updateDiving(entity, clampedDelta);
            break;
          case FaunaState.AIRBRAKE:
            this.updateAirBrake(entity, clampedDelta);
            break;
          case FaunaState.SNATCHING:
            this.updateSnatching(entity, clampedDelta);
            break;
          case FaunaState.DEAD:
            this.updateFalling(entity, clampedDelta);
            break;
          case FaunaState.HUNTING:
          case FaunaState.BEGGING:
          case FaunaState.BURGLARY:
            this.updateStray(entity, clampedDelta);
            break;
        }
      } catch (err) {
        console.error(`[FaunaSimulation] Error updating entity ${id}:`, err);
      }
    }
  }

  private updateSoaring(entity: FaunaEntity, delta: number): void {
    // Circling trajectory
    const speed = 6.0;
    const turnRate = 0.4; // radians per second
    entity.heading += turnRate * delta;
    entity.vx = Math.cos(entity.heading) * speed;
    entity.vz = Math.sin(entity.heading) * speed;

    entity.x += entity.vx * delta;
    entity.z += entity.vz * delta;

    // If carrying an entity, update its position too
    if (entity.carriedEntityId) {
      const carried = this.state.fauna.get(entity.carriedEntityId);
      if (carried) {
        carried.x = entity.x;
        carried.y = Math.max(0, entity.y - 1.2);
        carried.z = entity.z;
        // Slow ascent when carrying
        entity.y = Math.min(60, entity.y + 1.5 * delta);
      }
    } else {
      // Gentle thermal bobbing
      entity.y = 45 + Math.sin(this.state.serverTime * 0.001) * 3;

      // Scan for prey if raptor
      if (entity.type === FaunaType.BUZZARD || entity.type === FaunaType.EAGLE) {
        this.scanForPrey(entity);
      }
    }
  }

  private scanForPrey(raptor: FaunaEntity): void {
    const isEagle = raptor.type === FaunaType.EAGLE;
    const targetType = isEagle ? FaunaType.CAT : FaunaType.RAT;

    for (const [id, candidate] of this.state.fauna.entries()) {
      if (candidate.type === targetType && candidate.state !== FaunaState.DEAD && !candidate.carriedEntityId) {
        const dist = Math.hypot(raptor.x - candidate.x, raptor.z - candidate.z);
        if (dist < 40) {
          raptor.targetId = id;
          raptor.state = FaunaState.DIVING;
          break;
        }
      }
    }
  }

  private updateDiving(raptor: FaunaEntity, delta: number): void {
    const target = this.state.fauna.get(raptor.targetId);
    if (!target) {
      raptor.state = FaunaState.SOARING;
      raptor.targetId = '';
      return;
    }

    const dx = target.x - raptor.x;
    const dz = target.z - raptor.z;
    const distHoriz = Math.hypot(dx, dz);

    // Steep dive
    const diveSpeed = 26.0;
    raptor.heading = Math.atan2(dz, dx);
    raptor.vx = (dx / Math.max(0.1, distHoriz)) * diveSpeed;
    raptor.vz = (dz / Math.max(0.1, distHoriz)) * diveSpeed;
    raptor.vy = -18.0;

    raptor.x += raptor.vx * delta;
    raptor.z += raptor.vz * delta;
    raptor.y += raptor.vy * delta;

    // Air-brake threshold: 2.5m above ground/target
    if (raptor.y <= target.y + 2.5) {
      raptor.state = FaunaState.AIRBRAKE;
    }
  }

  private updateAirBrake(raptor: FaunaEntity, delta: number): void {
    const target = this.state.fauna.get(raptor.targetId);
    // Decelerate dramatically
    raptor.vx *= 0.6;
    raptor.vz *= 0.6;
    raptor.vy = -3.0;

    raptor.x += raptor.vx * delta;
    raptor.z += raptor.vz * delta;
    raptor.y += raptor.vy * delta;

    const targetY = target ? target.y : 0;
    if (raptor.y <= targetY + 0.6) {
      raptor.state = FaunaState.SNATCHING;
    }
  }

  private updateSnatching(raptor: FaunaEntity, delta: number): void {
    const target = this.state.fauna.get(raptor.targetId);
    if (target) {
      raptor.carriedEntityId = target.id;
      target.state = FaunaState.FLEEING;
    }
    // Pull up into climb
    raptor.vy = 8.0;
    raptor.y += raptor.vy * delta;
    raptor.state = FaunaState.SOARING;
  }

  private updateFalling(entity: FaunaEntity, delta: number): void {
    // Gravity ragdoll fall
    entity.vy -= 9.81 * delta;
    entity.y += entity.vy * delta;
    if (entity.y <= 0) {
      entity.y = 0;
      entity.vy = 0;
      entity.vx = 0;
      entity.vz = 0;
    }
  }

  private updateStray(stray: FaunaEntity, delta: number): void {
    // Stray micro movements
    if (stray.state === FaunaState.HUNTING) {
      stray.x += Math.sin(this.state.serverTime * 0.002) * 0.2 * delta;
      stray.z += Math.cos(this.state.serverTime * 0.002) * 0.2 * delta;
    }
  }

  /**
   * Handle the iconic "Eagle Shot" intervention by the player
   */
  public handleEagleShot(eagleEntityId: string, shooterSessionId: string): { success: boolean; pet?: PetState } {
    const eagle = this.state.fauna.get(eagleEntityId);
    if (!eagle || eagle.type !== FaunaType.EAGLE || eagle.state === FaunaState.DEAD) {
      return { success: false };
    }

    // Eagle is shot down!
    eagle.state = FaunaState.DEAD;
    eagle.vy = -2.0;

    const carriedId = eagle.carriedEntityId;
    eagle.carriedEntityId = '';

    let rescuedPet: PetState | undefined;
    if (carriedId) {
      const victim = this.state.fauna.get(carriedId);
      if (victim) {
        victim.state = FaunaState.PERCHED;
        victim.y = 0; // Lands safely on feet

        // Create or promote Pet State with MAX loyalty (100)
        rescuedPet = new PetState();
        rescuedPet.id = `pet_${victim.id}`;
        rescuedPet.ownerSessionId = shooterSessionId;
        rescuedPet.species = victim.type;
        rescuedPet.name = victim.type === FaunaType.CAT ? 'Saved Wildcat' : 'Rescued Hound';
        rescuedPet.loyalty = 100;
        rescuedPet.isRescued = true;
        rescuedPet.hunger = 30;
        rescuedPet.perks.push('eagle_survivor');
        rescuedPet.perks.push('pack_leader');

        this.state.pets.set(rescuedPet.id, rescuedPet);
      }
    }

    return { success: true, pet: rescuedPet };
  }

  /**
   * Register a vendor feud incident and set up stalker state
   */
  public registerVendorGrudge(characterId: string, vendorId: string, robberyEscalation: boolean): VendorGrudgeState {
    const key = `${characterId}_${vendorId}`;
    let grudge = this.state.vendorGrudges.get(key);
    if (!grudge) {
      grudge = new VendorGrudgeState();
      grudge.id = key;
      grudge.characterId = characterId;
      grudge.vendorId = vendorId;
      this.state.vendorGrudges.set(key, grudge);
    }

    grudge.grudgeLevel = Math.min(100, grudge.grudgeLevel + (robberyEscalation ? 50 : 25));
    if (grudge.grudgeLevel >= 80) {
      grudge.assassinationPending = true;
    }
    return grudge;
  }
}
