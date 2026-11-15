import { describe, it, expect, vi } from 'vitest';
import { Vector3 } from 'three';
import { StrayAnimalController, type StrayAnimal } from './StrayAnimalController';

describe('StrayAnimalController', () => {
  it('evaluates Maslow hierarchy: roaming when full, begging when hungry with NPCs', () => {
    const controller = new StrayAnimalController();
    const cat: StrayAnimal = {
      id: 'cat_01',
      name: 'Barnaby',
      species: 'cat',
      position: new Vector3(0, 0, 0),
      hunger: 20,
      loyalty: 0,
      state: 'idle_roam'
    };
    controller.registerAnimal(cat);

    // Full -> Roam
    let state = controller.updateNeeds('cat_01', { nearbyNpcCount: 2, localRodentCount: 5 });
    expect(state).toBe('idle_roam');

    // Hunger 50 -> Begging when NPCs nearby
    cat.hunger = 50;
    state = controller.updateNeeds('cat_01', { nearbyNpcCount: 2, localRodentCount: 5 });
    expect(state).toBe('begging');

    // Hunger 70, no NPCs -> Hunting rodents
    cat.hunger = 70;
    state = controller.updateNeeds('cat_01', { nearbyNpcCount: 0, localRodentCount: 3 });
    expect(state).toBe('hunting');

    // Hunger 90, clean zone (no rodents) -> Crime & Burglary
    cat.hunger = 90;
    state = controller.updateNeeds('cat_01', { nearbyNpcCount: 0, localRodentCount: 0, nearestShopId: 'general_store' });
    expect(state).toBe('crime_burglary');
    expect(cat.targetShopId).toBe('general_store');
  });

  it('handles shop burglary escalation: vendor corners cat, player aims gun, whistles cat in to loot', () => {
    const onLootSuccess = vi.fn();
    const onVendorEnmityTriggered = vi.fn();
    const controller = new StrayAnimalController({
      onLootSuccess,
      onVendorEnmityTriggered
    });

    const cat: StrayAnimal = {
      id: 'cat_bandit',
      name: 'Blackie',
      species: 'cat',
      position: new Vector3(440, 0, 320),
      hunger: 95,
      loyalty: 10,
      state: 'crime_burglary'
    };
    controller.registerAnimal(cat);

    // 1. Vendor catches cat
    const caught = controller.triggerShopConfrontation('cat_bandit', 'general_store_clerk');
    expect(caught).toBe(true);
    expect(cat.state).toBe('cornered_by_vendor');

    // Whistle fails if player hasn't intimidated vendor yet
    let heist = controller.playerWhistleCompanion();
    expect(heist.success).toBe(false);

    // 2. Player aims weapon at vendor
    const intimidated = controller.playerAimAtVendor('general_store_clerk');
    expect(intimidated).toBe(true);

    // 3. Player whistles companion in
    heist = controller.playerWhistleCompanion();
    expect(heist.success).toBe(true);
    expect(heist.loot).toContain('smoked_frontier_sausage');
    expect(heist.loyaltyGained).toBe(50);
    expect(cat.loyalty).toBe(60); // 10 + 50
    expect(cat.hunger).toBeLessThan(40); // Fed from loot

    // Callbacks triggered
    expect(onLootSuccess).toHaveBeenCalled();
    expect(onVendorEnmityTriggered).toHaveBeenCalledWith('general_store_clerk', 100);
  });
});
