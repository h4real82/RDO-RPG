import { Vector3 } from 'three';
import { NestStateEnum } from '@rdo-rpg/shared';

export interface NestItem {
  id: string;
  species: string;
  position: Vector3;
  state: NestStateEnum;
  eggCount: number;
  hatchProgress: number; // 0..100
  parentEntityId?: string;
}

export interface PlunderResult {
  success: boolean;
  eggsHarvested: number;
  parentDefending: boolean;
  damageTaken: number;
}

export interface NestManagerCallbacks {
  onParentAttack?: (nestId: string, species: string, damage: number) => void;
  onEggsHatched?: (nestId: string, species: string, chickCount: number) => void;
  onNestRaidedByPredator?: (nestId: string, predatorSpecies: string) => void;
}

/**
 * World Nest, Egg Gathering & Reproductive Life-Cycle Manager
 */
export class NestManager {
  private nests = new Map<string, NestItem>();

  constructor(private callbacks: NestManagerCallbacks = {}) {
    this.seedDefaultValentineNests();
  }

  public seedDefaultValentineNests(): void {
    this.registerNest({
      id: 'church_tower_stork',
      species: 'stork',
      position: new Vector3(625, 16.5, 180),
      state: NestStateEnum.EGGS,
      eggCount: 3,
      hatchProgress: 35
    });

    this.registerNest({
      id: 'pasture_tree_buzzard',
      species: 'buzzard',
      position: new Vector3(350, 8.0, 600),
      state: NestStateEnum.BROODING,
      eggCount: 2,
      hatchProgress: 85
    });

    this.registerNest({
      id: 'station_pond_duck',
      species: 'duck',
      position: new Vector3(1200, 0.4, 820),
      state: NestStateEnum.EGGS,
      eggCount: 4,
      hatchProgress: 10
    });
  }

  public registerNest(nest: NestItem): void {
    if (!nest) return;
    this.nests.set(nest.id, nest);
  }

  public getNest(id: string): NestItem | undefined {
    return this.nests.get(id);
  }

  public getAllNests(): NestItem[] {
    return Array.from(this.nests.values());
  }

  /**
   * Player inspects or plunders a nest ('E' interaction)
   */
  public interact(
    nestId: string,
    action: 'inspect' | 'plunder',
    isParentNearby: boolean
  ): PlunderResult {
    const nest = this.nests.get(nestId);
    if (!nest) {
      return { success: false, eggsHarvested: 0, parentDefending: false, damageTaken: 0 };
    }

    try {
      if (action === 'inspect') {
        return {
          success: true,
          eggsHarvested: 0,
          parentDefending: isParentNearby,
          damageTaken: 0
        };
      }

      // Plunder action
      if (nest.eggCount <= 0 && nest.state !== NestStateEnum.CHICKS) {
        return { success: false, eggsHarvested: 0, parentDefending: false, damageTaken: 0 };
      }

      const harvested = nest.eggCount;
      nest.eggCount = 0;
      nest.state = NestStateEnum.EMPTY;
      nest.hatchProgress = 0;

      let damage = 0;
      if (isParentNearby) {
        // Parent dives and pecks the player in defense
        damage = nest.species === 'swan' || nest.species === 'buzzard' ? 18 : 8;
        this.callbacks.onParentAttack?.(nest.id, nest.species, damage);
      }

      return {
        success: true,
        eggsHarvested: harvested,
        parentDefending: isParentNearby,
        damageTaken: damage
      };
    } catch (err) {
      console.error('[NestManager] Error during nest interaction:', err);
      return { success: false, eggsHarvested: 0, parentDefending: false, damageTaken: 0 };
    }
  }

  /**
   * Progress incubation timers for brooding nests
   */
  public updateIncubation(deltaSeconds: number): void {
    if (!Number.isFinite(deltaSeconds) || deltaSeconds <= 0) return;

    for (const nest of this.nests.values()) {
      if (nest.state === NestStateEnum.BROODING) {
        nest.hatchProgress = Math.min(100, nest.hatchProgress + 2.5 * deltaSeconds);
        if (nest.hatchProgress >= 100) {
          nest.state = NestStateEnum.CHICKS;
          this.callbacks.onEggsHatched?.(nest.id, nest.species, nest.eggCount);
        }
      }
    }
  }

  /**
   * Predators (cats, badgers) raid nests if local rodent density is scarce
   */
  public evaluatePredatorRaid(nestId: string, localRodentDensity: number): boolean {
    const nest = this.nests.get(nestId);
    if (!nest || (nest.eggCount <= 0 && nest.state !== NestStateEnum.CHICKS)) {
      return false;
    }

    try {
      // If rodents are scarce (< 0.2 density), predators raid nests for sustenance
      if (localRodentDensity < 0.2) {
        if (nest.eggCount > 0) {
          nest.eggCount -= 1;
          if (nest.eggCount === 0) nest.state = NestStateEnum.EMPTY;
        }
        this.callbacks.onNestRaidedByPredator?.(nest.id, 'stray_cat');
        return true;
      }
    } catch (err) {
      console.error('[NestManager] Error evaluating predator raid:', err);
    }

    return false;
  }
}
