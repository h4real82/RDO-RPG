import { Vector3 } from 'three';

export type StrayNeedState =
  | 'idle_roam'
  | 'begging'
  | 'hunting'
  | 'crime_burglary'
  | 'cornered_by_vendor'
  | 'looting_store';

export interface StrayAnimal {
  id: string;
  name: string;
  species: 'cat' | 'dog';
  position: Vector3;
  hunger: number; // 0..100
  loyalty: number; // 0..100
  state: StrayNeedState;
  targetNpcId?: string;
  targetShopId?: string;
}

export interface StrayEscalationCallbacks {
  onLootSuccess?: (items: string[], loyaltyGained: number) => void;
  onVendorEnmityTriggered?: (vendorId: string, grudgeLevel: number) => void;
  onBeggingFed?: (donorNpcId: string) => void;
}

/**
 * Controller for the Urban Survival Loop (Maslow Hierarchy)
 * Priority 1: Begging NPCs
 * Priority 2: Hunting Rodents
 * Priority 3: Burglary & Crime in Stores
 */
export class StrayAnimalController {
  private animals = new Map<string, StrayAnimal>();
  private activeStoreHeist?: {
    strayId: string;
    vendorId: string;
    vendorHandsUp: boolean;
    heistCompleted: boolean;
  };

  constructor(private callbacks: StrayEscalationCallbacks = {}) {}

  public registerAnimal(animal: StrayAnimal): void {
    if (!animal) return;
    this.animals.set(animal.id, animal);
  }

  public getAnimal(id: string): StrayAnimal | undefined {
    return this.animals.get(id);
  }

  /**
   * Evaluates the Maslow needs hierarchy for a stray animal
   */
  public updateNeeds(
    strayId: string,
    context: {
      nearbyNpcCount: number;
      localRodentCount: number;
      nearestShopId?: string;
    }
  ): StrayNeedState {
    const stray = this.animals.get(strayId);
    if (!stray) return 'idle_roam';

    try {
      // If currently locked in an active heist or cornered, maintain state until resolved
      if (stray.state === 'cornered_by_vendor' || stray.state === 'looting_store') {
        return stray.state;
      }

      // Hunger threshold 1: Begging
      if (stray.hunger >= 40 && stray.hunger < 65) {
        if (context.nearbyNpcCount > 0) {
          stray.state = 'begging';
          return stray.state;
        }
      }

      // Hunger threshold 2: Hunting rodents
      if (stray.hunger >= 65 && stray.hunger < 85) {
        if (context.localRodentCount > 0) {
          stray.state = 'hunting';
          return stray.state;
        }
      }

      // Hunger threshold 3: Crime & Burglary
      if (stray.hunger >= 85) {
        stray.state = 'crime_burglary';
        stray.targetShopId = context.nearestShopId || 'general_store';
        return stray.state;
      }

      stray.state = 'idle_roam';
      return stray.state;
    } catch (err) {
      console.error('[StrayAnimalController] Error evaluating needs:', err);
      return stray.state;
    }
  }

  /**
   * Vendor catches stray in the shop during burglary
   */
  public triggerShopConfrontation(strayId: string, vendorId: string): boolean {
    const stray = this.animals.get(strayId);
    if (!stray || stray.state !== 'crime_burglary') return false;

    stray.state = 'cornered_by_vendor';
    this.activeStoreHeist = {
      strayId,
      vendorId,
      vendorHandsUp: false,
      heistCompleted: false
    };
    return true;
  }

  /**
   * Player intervenes: draws gun and aims at shopkeeper
   */
  public playerAimAtVendor(vendorId: string): boolean {
    if (!this.activeStoreHeist || this.activeStoreHeist.vendorId !== vendorId) {
      return false;
    }

    // Vendor is intimidated!
    this.activeStoreHeist.vendorHandsUp = true;
    return true;
  }

  /**
   * Player whistles the cat in to loot while vendor has hands up
   */
  public playerWhistleCompanion(): {
    success: boolean;
    loot?: string[];
    loyaltyGained?: number;
  } {
    if (
      !this.activeStoreHeist ||
      !this.activeStoreHeist.vendorHandsUp ||
      this.activeStoreHeist.heistCompleted
    ) {
      return { success: false };
    }

    const stray = this.animals.get(this.activeStoreHeist.strayId);
    if (!stray) return { success: false };

    stray.state = 'looting_store';
    stray.hunger = Math.max(0, stray.hunger - 60);
    const loyaltyBoost = 50;
    stray.loyalty = Math.min(100, stray.loyalty + loyaltyBoost);

    const loot = ['smoked_frontier_sausage', 'dried_beef_strip', 'silver_pocketwatch'];
    this.activeStoreHeist.heistCompleted = true;

    // Trigger callbacks
    this.callbacks.onLootSuccess?.(loot, loyaltyBoost);
    this.callbacks.onVendorEnmityTriggered?.(this.activeStoreHeist.vendorId, 100);

    // Reset back to idle follow after heist
    stray.state = 'idle_roam';
    return { success: true, loot, loyaltyGained: loyaltyBoost };
  }
}
